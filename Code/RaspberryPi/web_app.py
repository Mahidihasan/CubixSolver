"""Local web interface for cube entry, original solver, and Mega execution."""
import argparse
import hmac
import io
import json
import os
import subprocess
import sys
import threading
import time
from email import policy
from email.parser import BytesParser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

from mega_serial import MegaClient, MegaError, move_to_motor_command
from mosaic_solver import MosaicSolver

ROOT = Path(__file__).resolve().parent
FACE_ORDER = "UDFBRL"
FACE_COLORS = {"U": "R", "D": "O", "F": "W", "B": "Y", "R": "G", "L": "B"}
SCAN_LIMIT = 8 * 1024 * 1024

class RetakeRequired(ValueError):
    def __init__(self, face, reason):
        super().__init__(reason)
        self.face = face


def scan_image(face, image_bytes):
    """Classify the center pixel of each cell in a tightly framed 3x3 face image."""
    if face not in FACE_ORDER:
        raise ValueError("face must be one of U,D,F,B,R,L")
    if not image_bytes or len(image_bytes) > SCAN_LIMIT:
        raise ValueError("image must be a non-empty JPEG no larger than 8 MiB")
    try:
        from PIL import Image
    except ImportError as exc:
        raise ValueError("camera scanning requires Pillow (python3 -m pip install Pillow)") from exc
    try:
        image = Image.open(io.BytesIO(image_bytes))
        if image.format != "JPEG":
            raise ValueError("image must be JPEG")
        image = image.convert("RGB")
    except ValueError:
        raise
    except Exception as exc:
        raise ValueError("image is not a readable JPEG") from exc
    width, height = image.size
    if width < 90 or height < 90:
        raise ValueError("JPEG is too small to recognize a 3x3 face")
    # Reference colors are intentionally explicit and tunable for the camera/light.
    refs = {"R": (196, 30, 58), "O": (255, 88, 0), "W": (245, 245, 242),
            "Y": (255, 213, 0), "G": (0, 155, 72), "B": (0, 81, 186)}
    stickers = []
    refs_normalized = {code: tuple(channel * 255 / max(rgb) for channel in rgb) for code, rgb in refs.items()}
    for row in range(3):
        for col in range(3):
            x, y = round(width * (col + .5) / 3), round(height * (row + .5) / 3)
            # Average a small patch so JPEG noise and tiny highlights do not decide a sticker.
            patch = image.crop((max(0, x - 2), max(0, y - 2), min(width, x + 3), min(height, y + 3)))
            pixels = list(patch.getdata())
            rgb = tuple(sum(pixel[channel] for pixel in pixels) / len(pixels) for channel in range(3))
            if max(rgb) < 48:
                raise RetakeRequired(face, f"The {face} face is too dark to read reliably. Add light and retake this face.")
            # Normalize brightness to reduce exposure variation while preserving hue.
            peak = max(rgb) or 1
            normalized = tuple(channel * 255 / peak for channel in rgb)
            distances = sorted((sum((normalized[i] - refs_normalized[code][i]) ** 2 for i in range(3)), code) for code in refs)
            # Reject uncertain sticker reads instead of silently returning a guessed cube face.
            if distances[0][0] > 10500 or distances[1][0] - distances[0][0] < 180:
                raise RetakeRequired(face, f"The {face} face is unclear near row {row + 1}, column {col + 1}. Improve the lighting and keep the stickers in focus, then retake this face.")
            color = distances[0][1]
            stickers.append(color)
    stickers[4] = FACE_COLORS[face]
    return stickers


class App:
    def __init__(self, solver, port, calibration, status_timeout=4.0, boot_settle=2.5):
        self.solver = str(Path(solver).resolve())
        self.mosaic_solver = MosaicSolver(self.solver)
        self.serial_port = port
        self.calibration = calibration
        self.lock = threading.RLock()
        self.serial_lock = threading.RLock()
        self.client = None
        self.client_opened_at = None
        self.status_timeout = status_timeout
        self.boot_settle = boot_settle
        self.resume_event = threading.Event()
        self.resume_event.set()
        self.state = {"phase": "idle", "completed": 0, "total": 0, "error": None, "moves": []}

    def solve(self, cube):
        if not isinstance(cube, str) or len(cube) != 54 or any(c not in "ROWYGB" for c in cube):
            raise ValueError("cube must contain exactly 54 R/O/W/Y/G/B facelets")
        if any(cube[i * 9 + 4] != FACE_COLORS[face] for i, face in enumerate(FACE_ORDER)):
            raise ValueError("face centers do not match the original solver's U,D,F,B,R,L convention")
        if any(cube.count(color) != 9 for color in "ROWYGB"):
            raise ValueError("each color must appear exactly nine times")
        result = subprocess.run([self.solver, cube], check=True, capture_output=True, text=True, timeout=30)
        return result.stdout.strip().split()

    def solve_mosaic(self, target):
        """Return moves from the standard solved cube to the requested Mosaic."""
        return self.mosaic_solver.solve(target)

    def serial(self):
        with self.serial_lock:
            if self.client is None:
                self.client = MegaClient(self.serial_port)
                self.client_opened_at = time.monotonic()
            return self.client

    def query_mega_status(self):
        """Query readiness after allowing a newly opened Mega to reboot."""
        with self.serial_lock:
            client = self.serial()
            elapsed = (time.monotonic() - self.client_opened_at
                       if self.client_opened_at is not None else self.boot_settle)
            settle_remaining = self.boot_settle - elapsed
            if settle_remaining > 0:
                time.sleep(settle_remaining)
            return client.status(timeout=self.status_timeout)

    def status(self):
        with self.lock:
            if self.state["phase"] in ("running", "paused", "stopping"):
                return {"phase": self.state["phase"], "completed": self.state["completed"],
                        "total": self.state["total"], "error": self.state["error"],
                        "moves": self.state["moves"], "mega": "BUSY",
                        "calibration_ready": set(self.calibration) == set(FACE_ORDER),
                        "can_start": self.state["phase"] not in ("error", "stopped")}
        try:
            mega = self.query_mega_status()
        except Exception as exc:
            # A STATUS timeout is recoverable: reopening this USB serial port
            # toggles DTR and restarts the Mega bootloader on the next poll.
            # Drop the client only for actual transport I/O failures.
            if isinstance(exc, (OSError, IOError)) and not isinstance(exc, TimeoutError):
                with self.serial_lock:
                    if self.client:
                        self.client.close()
                        self.client = None
            mega = "DISCONNECTED"
            error = str(exc)
        else:
            error = None
        with self.lock:
            return {**self.state, "mega": mega, "serial_error": error,
                    "calibration_ready": set(self.calibration) == set(FACE_ORDER),
                    "can_start": self.state["phase"] not in ("error", "stopped")}

    def start(self, body):
        cube = body.get("cube")
        if body.get("confirmed_faces") != list(FACE_ORDER):
            raise ValueError("confirm all six faces before solving")
        if body.get("placement") is not True:
            raise ValueError("complete every cube placement and area-clearance check")
        if body.get("confirm_execution") is not True:
            raise ValueError("explicit execution confirmation is required")
        with self.lock:
            if self.state["phase"] in ("running", "stopping"):
                raise ValueError("a solution is already running")
            if self.state["phase"] in ("error", "stopped"):
                raise ValueError("movement state is uncertain; inspect the cube and restart the UI before another run")
        moves = self.solve(cube)
        if set(self.calibration) != set(FACE_ORDER):
            raise ValueError("set calibrated quarter-turn pulse counts for all six faces before execution")
        commands = [move_to_motor_command(move, self.calibration) for move in moves]
        mega = self.query_mega_status()
        if mega != "READY":
            raise ValueError("Mega is " + mega + "; motor execution is disabled")
        with self.lock:
            self.state = {"phase": "running", "completed": 0, "total": len(commands),
                          "error": None, "moves": moves}
            self.resume_event.set()
        threading.Thread(target=self.run, args=(commands,), daemon=True).start()
        return {"moves": moves, "total": len(commands)}

    def start_mosaic(self, body):
        """Run the separate solved-cube-to-Mosaic move sequence on the Mega."""
        target = body.get("cube")
        if body.get("confirmed_faces") != list(FACE_ORDER):
            raise ValueError("confirm all six Mosaic faces before solving")
        if body.get("placement") is not True:
            raise ValueError("complete every cube placement and area-clearance check")
        if body.get("confirm_execution") is not True:
            raise ValueError("explicit execution confirmation is required")
        with self.lock:
            if self.state["phase"] in ("running", "stopping"):
                raise ValueError("a solution is already running")
            if self.state["phase"] in ("error", "stopped"):
                raise ValueError("movement state is uncertain; inspect the cube and restart the UI before another run")
        moves = self.solve_mosaic(target)
        if set(self.calibration) != set(FACE_ORDER):
            raise ValueError("set calibrated quarter-turn pulse counts for all six faces before execution")
        commands = [move_to_motor_command(move, self.calibration) for move in moves]
        mega = self.query_mega_status()
        if mega != "READY":
            raise ValueError("Mega is " + mega + "; motor execution is disabled")
        with self.lock:
            self.state = {"phase": "running", "completed": 0, "total": len(commands),
                          "error": None, "moves": moves}
            self.resume_event.set()
        threading.Thread(target=self.run, args=(commands,), daemon=True).start()
        return {"moves": moves, "total": len(commands)}

    def run(self, commands):
        try:
            for index, (face, steps) in enumerate(commands):
                self.resume_event.wait()
                with self.lock:
                    if self.state["phase"] == "stopping":
                        break
                self.serial().move(face, steps)
                with self.lock:
                    self.state["completed"] = index + 1
            with self.lock:
                if self.state["phase"] == "stopping":
                    self.state["phase"] = "stopped"
                elif self.state["phase"] != "stopped":
                    self.state["phase"] = "complete"
        except Exception as exc:
            with self.lock:
                self.state["phase"] = "stopped" if self.client and self.client._stop_requested.is_set() else "error"
                self.state["error"] = str(exc)

    def stop(self):
        with self.lock:
            if self.state["phase"] not in ("running", "paused"):
                raise ValueError("there is no active movement to stop")
            self.state["phase"] = "stopping"
            self.resume_event.set()
        self.serial().stop()

    def pause(self, paused):
        if not isinstance(paused, bool):
            raise ValueError("paused must be a boolean")
        with self.lock:
            if paused:
                if self.state["phase"] != "running":
                    raise ValueError("there is no running solution to pause")
                self.state["phase"] = "paused"
                self.resume_event.clear()
            else:
                if self.state["phase"] != "paused":
                    raise ValueError("the solution is not paused")
                self.state["phase"] = "running"
                self.resume_event.set()
            return self.state["phase"]


class Handler(SimpleHTTPRequestHandler):
    app = None
    cors_origins = ()
    api_key = ""

    @staticmethod
    def web_directory():
        built = ROOT / "web" / "dist"
        return str(built if (built / "index.html").is_file() else ROOT / "web")

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=self.web_directory(), **kwargs)

    def log_message(self, fmt, *args):
        print("web:", fmt % args)

    def log_api_error(self, path, returncode=None, cube=None, stderr=""):
        diagnostic = {
            "endpoint": path,
            "returncode": returncode,
            "cube_length": len(cube) if isinstance(cube, str) else None,
            "stderr": str(stderr or "").strip(),
        }
        if self.api_key:
            diagnostic["stderr"] = diagnostic["stderr"].replace(self.api_key, "[REDACTED]")
        print("api_error " + json.dumps(diagnostic, ensure_ascii=True), file=sys.stderr, flush=True)

    def send_json(self, status, payload):
        raw = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Cache-Control", "no-store")
        origin = self.headers.get("Origin")
        if origin and origin in self.cors_origins:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
            self.send_header("Access-Control-Allow-Headers", "Content-Type, X-Cubix-Key")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.end_headers()
        self.wfile.write(raw)

    def body(self):
        length = int(self.headers.get("Content-Length", "0"))
        if length < 1 or length > 20000:
            raise ValueError("invalid request body size")
        return json.loads(self.rfile.read(length))

    def scan_body(self):
        length = int(self.headers.get("Content-Length", "0"))
        if length < 1 or length > SCAN_LIMIT + 65536:
            raise ValueError("invalid scan request size (maximum image size is 8 MiB)")
        content_type = self.headers.get("Content-Type", "")
        if not content_type.lower().startswith("multipart/form-data;"):
            raise ValueError("scan request must use multipart/form-data")
        message = BytesParser(policy=policy.default).parsebytes(
            (f"Content-Type: {content_type}\r\nMIME-Version: 1.0\r\n\r\n").encode() + self.rfile.read(length))
        if not message.is_multipart():
            raise ValueError("malformed multipart request")
        fields = {}
        for part in message.iter_parts():
            name = part.get_param("name", header="content-disposition")
            if name in fields:
                raise ValueError("duplicate multipart field: " + str(name))
            fields[name] = part.get_payload(decode=True) if name == "image" else part.get_content()
        face = fields.get("face")
        if not isinstance(face, str) or len(face) != 1 or face not in FACE_ORDER:
            raise ValueError("face must be one of U,D,F,B,R,L")
        if not isinstance(fields.get("image"), bytes):
            raise ValueError("multipart field 'image' must contain a JPEG")
        return face, fields["image"]

    def authorized_control(self, path):
        if path in ("/api/start", "/api/mosaic/start", "/api/pause", "/api/stop") and self.api_key:
            supplied = self.headers.get("X-Cubix-Key", "")
            if not hmac.compare_digest(supplied, self.api_key):
                self.send_json(401, {"error": "missing or invalid X-Cubix-Key"})
                return False
        return True

    def do_OPTIONS(self):
        origin = self.headers.get("Origin")
        if origin not in self.cors_origins:
            self.send_json(403, {"error": "origin is not allowlisted"})
            return
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", origin)
        self.send_header("Vary", "Origin")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, X-Cubix-Key")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_GET(self):
        path = urlparse(self.path).path
        if path == "/api/status":
            self.send_json(200, self.app.status())
        elif path == "/":
            self.path = "/index.html"
            super().do_GET()
        else:
            super().do_GET()

    def do_POST(self):
        path = urlparse(self.path).path
        body = {}
        try:
            if not self.authorized_control(path):
                return
            if path == "/api/cube/scan":
                face, image = self.scan_body()
                try:
                    stickers = scan_image(face, image)
                except RetakeRequired as exc:
                    self.log_api_error(path, cube=None, stderr=str(exc))
                    self.send_json(422, {"error": str(exc), "retake": True, "face": exc.face})
                    return
                self.send_json(200, {"face": face, "stickers": stickers})
                return
            body = self.body()
            if path == "/api/pause":
                self.send_json(200, {"phase": self.app.pause(body.get("paused"))})
            elif path == "/api/validate":
                moves = self.app.solve(body.get("cube"))
                self.send_json(200, {"moves": moves, "count": len(moves)})
            elif path == "/api/mosaic/validate":
                moves = self.app.solve_mosaic(body.get("cube"))
                self.send_json(200, {"moves": moves, "count": len(moves)})
            elif path == "/api/start":
                self.send_json(202, self.app.start(body))
            elif path == "/api/mosaic/start":
                self.send_json(202, self.app.start_mosaic(body))
            elif path == "/api/stop":
                self.app.stop()
                self.send_json(200, {"stopping": True})
            else:
                self.send_json(404, {"error": "not found"})
        except (ValueError, KeyError, json.JSONDecodeError) as exc:
            self.send_json(400, {"error": str(exc)})
        except subprocess.CalledProcessError as exc:
            cube = body.get("cube") if isinstance(body, dict) else None
            self.log_api_error(path, returncode=exc.returncode, cube=cube, stderr=exc.stderr)
            self.send_json(422, {
                "error": exc.stderr.strip() or "original solver rejected this cube",
                "returncode": exc.returncode,
                "replay_failed": exc.returncode == 3,
            })
        except Exception as exc:
            self.send_json(503, {"error": str(exc)})


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--solver", default=str(ROOT / "solver_cli"))
    parser.add_argument("--port", required=True, help="Mega serial device, e.g. /dev/ttyACM0")
    parser.add_argument("--http-port", type=int, default=8080)
    parser.add_argument("--bind", default="127.0.0.1", help="default is local-only; use a trusted network deliberately")
    parser.add_argument("--quarter-turn-steps", help="optional calibrated counts: U=...,D=...,F=...,B=...,R=...,L=...")
    parser.add_argument("--cors-origin", action="append", default=[], help="allow this exact browser origin; may be repeated")
    parser.add_argument("--api-key", default=os.environ.get("CUBIX_API_KEY", ""), help="optional X-Cubix-Key required for robot start, pause, and stop routes (or set CUBIX_API_KEY)")
    args = parser.parse_args()
    calibration = {}
    try:
        if args.quarter_turn_steps:
            for item in args.quarter_turn_steps.split(","):
                face, value = item.split("=", 1)
                if face not in FACE_ORDER or len(face) != 1 or face in calibration:
                    raise ValueError
                calibration[face] = int(value)
            if set(calibration) != set(FACE_ORDER) or any(x <= 0 for x in calibration.values()):
                raise ValueError
            if all(value == 200 for value in calibration.values()):
                parser.error("U=200,D=200,F=200,B=200,R=200,L=200 are placeholders; supply measured per-face calibration")
    except ValueError:
        parser.error("provide six positive per-face values: U=...,D=...,F=...,B=...,R=...,L=...")
    app = App(args.solver, args.port, calibration)
    Handler.app = app
    Handler.cors_origins = tuple(args.cors_origin)
    Handler.api_key = args.api_key
    server = ThreadingHTTPServer((args.bind, args.http_port), Handler)
    print(f"Cube UI: http://{args.bind}:{args.http_port}/ (hardware remains firmware-gated)")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
        if app.client:
            app.client.close()


if __name__ == "__main__":
    main()

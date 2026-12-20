"""Software checks for original-move mapping and simulated serial exchange."""
import sys
import time
import types
import unittest
from collections import deque
from pathlib import Path
from unittest.mock import patch

from mega_serial import MegaClient, MegaError, execute_solution, move_to_motor_command
from cube_solver_app import parse_calibration
from web_app import App, FACE_COLORS, FACE_ORDER, Handler, scan_image
from io import BytesIO

CALIBRATION = {face: 123 for face in "UDFBRL"}


class FakeSerial:
    next_instance = None

    def __init__(self, *args, **kwargs):
        self.writes = []
        self.responses = deque()
        self.flush_count = 0
        FakeSerial.next_instance = self

    def write(self, data):
        self.writes.append(data)
        command = data.decode().strip()
        if command == "STATUS":
            self.responses.append(b"STATUS,READY\n")
        elif command == "STOP":
            self.responses.append(b"STOPPED,IDLE\n")
        else:
            sequence = command.split(",")[1]
            self.responses.extend([f"ACK,{sequence}\n".encode(), f"DONE,{sequence}\n".encode()])
        return len(data)

    def readline(self):
        return self.responses.popleft() if self.responses else b""

    def flush(self):
        self.flush_count += 1

    def close(self):
        pass


class WorkflowTests(unittest.TestCase):
    def test_scan_facelet_validation_handoff_uses_existing_solver_contract(self):
        cube = "".join(FACE_COLORS[face] * 9 for face in FACE_ORDER)
        app = App("solver_cli", "simulated", CALIBRATION)
        with patch("web_app.subprocess.run") as run:
            run.return_value.stdout = "U 2F"
            self.assertEqual(app.solve(cube), ["U", "2F"])
            self.assertEqual(run.call_args.args[0][-1], cube)
        with self.assertRaisesRegex(ValueError, "centers"):
            app.solve("W" * 54)

    def test_scan_multipart_parser_and_face_validation(self):
        boundary = "scan-test-boundary"
        class Request:
            headers = {"Content-Length": "0", "Content-Type": f"multipart/form-data; boundary={boundary}"}
            rfile = BytesIO()
        # Exercise the route parser with a raw MIME body assembled independently.
        body = (f'--{boundary}\r\nContent-Disposition: form-data; name="face"\r\n\r\nF\r\n'
                f'--{boundary}\r\nContent-Disposition: form-data; name="image"; filename="f.jpg"\r\nContent-Type: image/jpeg\r\n\r\nabc\r\n'
                f'--{boundary}--\r\n').encode()
        Request.headers["Content-Length"] = str(len(body)); Request.rfile = BytesIO(body)
        self.assertEqual(Handler.scan_body(Request()), ("F", b"abc"))
        Request.headers["Content-Length"] = str(len(body)); Request.rfile = BytesIO(body.replace(b"\r\n\r\nF\r\n", b"\r\n\r\nX\r\n"))
        with self.assertRaisesRegex(ValueError, "face must"):
            Handler.scan_body(Request())

    def test_scan_classifier_fixes_face_center_and_nine_count(self):
        try:
            from PIL import Image
        except ImportError:
            self.skipTest("Pillow is optional in the developer environment")
        image = Image.new("RGB", (90, 90), (196, 30, 58)); buffer = BytesIO(); image.save(buffer, format="JPEG")
        stickers = scan_image("D", buffer.getvalue())
        self.assertEqual(len(stickers), 9)
        self.assertEqual(stickers[4], "O")

    def test_control_auth_header_guard(self):
        class Dummy:
            api_key = "secret"
            headers = {}
            def send_json(self, status, payload):
                self.result = (status, payload)
        dummy = Dummy()
        self.assertFalse(Handler.authorized_control(dummy, "/api/start"))
        self.assertEqual(dummy.result[0], 401)
        dummy.headers = {"X-Cubix-Key": "secret"}
        self.assertTrue(Handler.authorized_control(dummy, "/api/start"))
        self.assertTrue(Handler.authorized_control(dummy, "/api/validate"))

    def test_all_original_tokens_map_to_one_motor(self):
        calibration = {face: 100 + 10 * index for index, face in enumerate("UDFBRL")}
        for face, quarter_steps in calibration.items():
            self.assertEqual(move_to_motor_command(face, calibration), (face, quarter_steps))
            self.assertEqual(move_to_motor_command("2" + face, calibration), (face, 2 * quarter_steps))
            self.assertEqual(move_to_motor_command("'" + face + "'", calibration), (face, -quarter_steps))

    def test_rejects_unknown_move_and_missing_calibration(self):
        with self.assertRaises(ValueError):
            move_to_motor_command("X", CALIBRATION)
        with self.assertRaises(ValueError):
            move_to_motor_command("U", {**CALIBRATION, "U": 0})
        with self.assertRaises(ValueError):
            move_to_motor_command("U", {"U": 100})

    def test_cli_calibration_requires_all_six_faces(self):
        calibration = parse_calibration("U=101,D=102,F=103,B=104,R=105,L=106")
        self.assertEqual(calibration, {face: 101 + 1 * i for i, face in enumerate("UDFBRL")})
        with self.assertRaises(Exception):
            parse_calibration("U=100")

    def test_firmware_face_order_matches_proposed_pin_table(self):
        firmware = (Path(__file__).parents[1] / "MegaMotorController" / "MegaMotorController.ino").read_text()
        import re
        step = re.search(r"stepPins\[motorCount\]\s*=\s*\{([^}]+)\}", firmware).group(1)
        direction = re.search(r"dirPins\[motorCount\]\s*=\s*\{([^}]+)\}", firmware).group(1)
        self.assertEqual([int(v.strip()) for v in step.split(",")], [22, 24, 26, 28, 30, 32])
        self.assertEqual([int(v.strip()) for v in direction.split(",")], [23, 25, 27, 29, 31, 33])
        inversions = re.search(r"invertDirection\[motorCount\]\s*=\s*\{([^}]+)\}", firmware).group(1)
        self.assertEqual(len(inversions.split(",")), 6)

    def test_client_waits_for_done_and_sends_protocol(self):
        serial_module = types.SimpleNamespace(Serial=FakeSerial)
        with patch.dict(sys.modules, {"serial": serial_module}):
            client = MegaClient("simulated")
            client.move("U", -123)
            self.assertEqual(FakeSerial.next_instance.writes, [b"MOVE,1,U,-123\n"])
            self.assertEqual(FakeSerial.next_instance.flush_count, 1)

    def test_status_and_idle_stop_protocol(self):
        with patch.dict(sys.modules, {"serial": types.SimpleNamespace(Serial=FakeSerial)}):
            client = MegaClient("simulated")
            self.assertEqual(client.status(), "READY")
            self.assertTrue(client.stop())
            self.assertEqual(FakeSerial.next_instance.writes, [b"STATUS\n", b"STOP\n"])

    def test_error_response_rejected(self):
        class ErrorSerial(FakeSerial):
            def write(self, data):
                self.responses.append(b"ERR,CONFIG_UNVERIFIED\n")
                return len(data)
        with patch.dict(sys.modules, {"serial": types.SimpleNamespace(Serial=ErrorSerial)}):
            client = MegaClient("simulated")
            with self.assertRaises(MegaError):
                client.move("U", 100)
            with self.assertRaises(MegaError):
                client.move("U", 100)

    def test_full_solution_sequence_with_simulated_serial(self):
        with patch.dict(sys.modules, {"serial": types.SimpleNamespace(Serial=FakeSerial)}):
            client = MegaClient("simulated")
            execute_solution(["U", "2F", "'L'"], client, CALIBRATION)
            self.assertEqual(FakeSerial.next_instance.writes, [
                b"MOVE,1,U,100\n", b"MOVE,2,F,200\n", b"MOVE,3,L,-100\n"
            ])

    def test_invalid_later_move_prevents_any_partial_execution(self):
        class SpyClient:
            calls = []
            def move(self, face, steps):
                self.calls.append((face, steps))
        client = SpyClient()
        with self.assertRaises(ValueError):
            execute_solution(["U", "not-a-move"], client, CALIBRATION)
        self.assertEqual(client.calls, [])

    def test_wrong_ids_malformed_and_delayed_responses(self):
        class DelayedSerial(FakeSerial):
            def write(self, data):
                self.writes.append(data)
                self.responses.extend([b"garbage\n", b"ACK,99\n", b"ACK,1\n", b"STOPPED,99\n", b"DONE,99\n", b"DONE,1\n"])
                return len(data)
            def readline(self):
                time.sleep(0.02)
                return super().readline()
        with patch.dict(sys.modules, {"serial": types.SimpleNamespace(Serial=DelayedSerial)}):
            MegaClient("simulated").move("D", 45)

    def test_missing_done_times_out_and_latches_client(self):
        class AckOnlySerial(FakeSerial):
            def write(self, data):
                self.writes.append(data)
                self.responses.append(b"ACK,1\n")
                return len(data)
        ticks = iter([0, 0, 2, 3, 4])
        with patch.dict(sys.modules, {"serial": types.SimpleNamespace(Serial=AckOnlySerial)}), \
             patch("mega_serial.time.monotonic", side_effect=lambda: next(ticks)):
            client = MegaClient("simulated")
            with self.assertRaises(TimeoutError):
                client.move("U", 10, timeout=1)
            with self.assertRaises(MegaError):
                client.move("D", 10)
            self.assertEqual(len(FakeSerial.next_instance.writes), 1)

    def test_disconnect_stops_solution_and_latches_client(self):
        class DisconnectedSerial(FakeSerial):
            def write(self, data):
                raise OSError("disconnected")
        with patch.dict(sys.modules, {"serial": types.SimpleNamespace(Serial=DisconnectedSerial)}):
            client = MegaClient("simulated")
            with self.assertRaises(OSError):
                execute_solution(["U", "D"], client, CALIBRATION)
            with self.assertRaises(MegaError):
                client.move("D", 10)

    def test_invalid_timeout_does_not_transmit(self):
        with patch.dict(sys.modules, {"serial": types.SimpleNamespace(Serial=FakeSerial)}):
            client = MegaClient("simulated")
            with self.assertRaises(ValueError):
                client.move("U", 10, timeout=0)
            self.assertEqual(FakeSerial.next_instance.writes, [])


if __name__ == "__main__":
    unittest.main()

"""Small Raspberry Pi USB-serial client for MegaMotorController.ino.

Requires pyserial (`python3 -m pip install pyserial`). The existing cube solver
is still Arduino-specific and is not called by this transport module.
"""
import math
import threading
import time


class MegaError(RuntimeError):
    pass


class MegaClient:
    def __init__(self, port, baud=115200, timeout=2.0):
        try:
            import serial
        except ImportError as exc:
            raise MegaError("Install pyserial: python3 -m pip install pyserial") from exc
        self._read_timeout = timeout
        self._serial = serial.Serial(port, baudrate=baud, timeout=timeout, write_timeout=timeout)
        self._sequence = 0
        self._failed = False
        self._stop_requested = threading.Event()
        self._write_lock = threading.Lock()
        self._state_lock = threading.Lock()
        self._active_sequence = None
        self._active_done = threading.Event()
        self._active_done.set()

    def close(self):
        self._serial.close()

    def status(self, timeout=2.0):
        """Query Mega readiness. Do not call concurrently with move()."""
        if isinstance(timeout, bool) or not isinstance(timeout, (int, float)) or not math.isfinite(timeout) or timeout <= 0:
            raise ValueError("timeout must be a finite positive number")
        with self._state_lock:
            if self._active_sequence is not None:
                return "BUSY"
        try:
            with self._write_lock:
                deadline = time.monotonic() + timeout
                retry_interval = min(0.25, max(0.05, timeout / 3))
                next_retry = time.monotonic() + retry_interval
                # Discard bytes that were already waiting before this query once.
                self._serial.reset_input_buffer()
                previous_timeout = self._serial.timeout
                try:
                    self._serial.timeout = min(self._read_timeout, retry_interval, timeout)
                    self._serial.write(b"STATUS\n")
                    self._serial.flush()
                    while True:
                        now = time.monotonic()
                        if now >= deadline:
                            raise TimeoutError("Mega status response timed out")
                        raw = self._serial.readline()
                        message = raw.decode("ascii", errors="replace").strip() if raw else ""
                        if message in ("STATUS,READY", "STATUS,INHIBITED", "STATUS,BUSY"):
                            state = message.split(",", 1)[1]
                            self._failed = False
                            return state
                        if message.startswith("ERR,"):
                            raise MegaError(message)
                        now = time.monotonic()
                        if now >= next_retry and now < deadline:
                            # Keep input intact: a response may have arrived between reads.
                            self._serial.write(b"STATUS\n")
                            self._serial.flush()
                            next_retry = now + retry_interval
                finally:
                    self._serial.timeout = previous_timeout
        except Exception:
            self._failed = True
            raise

    def stop(self, timeout=3.0):
        """Request an immediate Mega stop; the active move reader confirms it."""
        if isinstance(timeout, bool) or not isinstance(timeout, (int, float)) or not math.isfinite(timeout) or timeout <= 0:
            raise ValueError("timeout must be a finite positive number")
        self._stop_requested.set()
        try:
            with self._write_lock:
                self._serial.write(b"STOP\n")
                self._serial.flush()
                with self._state_lock:
                    active = self._active_sequence is not None
            if active and not self._active_done.wait(timeout):
                raise TimeoutError("Mega did not stop the active movement")
            return True
        except Exception:
            self._failed = True
            raise

    def move(self, face, signed_steps, timeout=60.0):
        """Send one motor command and wait for its matching DONE response.

        face is U/D/F/B/R/L; signed_steps is calibrated motor pulse count.
        A returned ACK alone does not mean motion has completed.
        """
        if face not in "UDFBRL" or len(face) != 1:
            raise ValueError("face must be one of U,D,F,B,R,L")
        if isinstance(signed_steps, bool) or not isinstance(signed_steps, int) or signed_steps == 0:
            raise ValueError("signed_steps must be a non-zero integer")
        if isinstance(timeout, bool) or not isinstance(timeout, (int, float)) or not math.isfinite(timeout) or timeout <= 0:
            raise ValueError("timeout must be a finite positive number")
        if self._failed:
            raise MegaError("serial client is faulted; reconnect and inspect cube position before retrying")
        if self._stop_requested.is_set():
            raise MegaError("stop requested; no further moves are permitted on this client")
        self._sequence = (self._sequence + 1) & 0xFFFFFFFF
        sequence = self._sequence
        try:
            payload = f"MOVE,{sequence},{face},{signed_steps}\n".encode("ascii")
            with self._write_lock:
                if self._stop_requested.is_set():
                    raise MegaError("stop requested; movement was not transmitted")
                with self._state_lock:
                    self._active_sequence = sequence
                    self._active_done.clear()
                if self._serial.write(payload) != len(payload):
                    raise MegaError("serial write was incomplete")
                self._serial.flush()
            deadline = time.monotonic() + timeout
            acknowledged = False
            while True:
                remaining = deadline - time.monotonic()
                if remaining <= 0:
                    break
                self._serial.timeout = min(self._read_timeout, remaining)
                raw = self._serial.readline()
                if not raw:
                    continue
                message = raw.decode("ascii", errors="replace").strip()
                parts = message.split(",")
                if parts[0] == "ERR":
                    raise MegaError(message)
                if parts == ["STOPPED", str(sequence)]:
                    raise MegaError(f"movement {sequence} stopped by operator")
                if len(parts) == 2 and parts[1].isdigit() and int(parts[1]) == sequence:
                    if parts[0] == "ACK":
                        acknowledged = True
                    elif parts[0] == "DONE" and acknowledged:
                        return
            raise TimeoutError(f"Mega did not complete command {sequence}; acknowledged={acknowledged}")
        except Exception:
            self._failed = True
            raise
        finally:
            with self._state_lock:
                self._active_sequence = None
                self._active_done.set()


def move_to_motor_command(move, quarter_turn_steps):
    """Translate the solver's unchanged token to (face, signed pulse count).

    The sign and turn multiplier match the original Cube_Solver.ino mapping;
    quarter_turn_steps must be supplied from physical calibration.
    """
    faces = "UDFBRL"
    if not isinstance(quarter_turn_steps, dict) or set(quarter_turn_steps) != set(faces):
        raise ValueError("provide calibrated quarter-turn pulse counts for all six faces")
    if any(isinstance(value, bool) or not isinstance(value, int) or value <= 0
           for value in quarter_turn_steps.values()):
        raise ValueError("each face calibration must be a positive integer")
    if len(move) == 1 and move in "UDFBRL":
        face, turns = move, 1
    elif len(move) == 2 and move[0] == "2" and move[1] in "UDFBRL":
        face, turns = move[1], 2
    elif len(move) == 3 and move[0] == "'" and move[2] == "'" and move[1] in "UDFBRL":
        face, turns = move[1], -1
    else:
        raise ValueError(f"unsupported original solver move: {move!r}")
    return face, turns * quarter_turn_steps[face]


def execute_solution(moves, client, quarter_turn_steps):
    """Validate the full sequence, then execute and await each matching DONE."""
    commands = [move_to_motor_command(move, quarter_turn_steps) for move in moves]
    for face, signed_steps in commands:
        client.move(face, signed_steps)

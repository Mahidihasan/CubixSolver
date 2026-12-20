# Linux Verification and Raspberry Pi Migration Audit

Audit date: 2026-11-07. Workspace: `E:\Rubix cube project`.

## Executive result

The original C++ solver has a verified Windows-host baseline: its 194-case replay dataset passes, its CLI builds, and all 64 original cases are accepted by the CLI replay guard. The previous solver fix and detailed case data are in `solver_replay_fix_report.md` and `solver_replay_results.csv`.

This request asked for verification inside Ubuntu 24.04. That environment was not accessible from this Windows session: `wsl.exe --list --verbose` returned `Wsl/EnumerateDistros/Service/E_ACCESSDENIED`. Consequently, no Linux, Python, `socat`, pySerial, Arduino CLI, ARM64, Pi camera, or physical motor result is represented as tested here. A pre-audit snapshot was created at `pre_linux_audit_20261107_223010.zip`. The workspace has no Git metadata (`git status` reports it is not a repository).

## Environment and dependency inventory

| Item | Finding | Status |
|---|---|---|
| Host OS | Windows, PowerShell | Confirmed |
| Ubuntu 24.04 / WSL | Distribution enumeration denied by WSL service | NOT TESTED |
| Linux architecture, RAM, CPU, disk | Cannot inspect without VM access | NOT TESTED |
| Host C++ compiler | MinGW-w64 g++ 13.2.0 | Available; not a Linux compiler |
| CMake | Available on host; project has no CMakeLists.txt | Available / project does not use it |
| Make | Not found on PATH | Missing on host; no Makefile in project |
| Python / venv / pip | WindowsApps launchers exist but are inaccessible; no other Python found on PATH | NOT TESTED |
| Git | Executable found, repository metadata absent | No checkpoint; ZIP backup made |
| pySerial | No accessible Python/pip to inspect | NOT TESTED; required for USB serial |
| socat | Not found on PATH; Linux VM inaccessible | NOT TESTED |
| Arduino CLI / AVR core | Not found on PATH | NOT TESTED |
| OpenCV | Not required by current web UI; camera sampling uses browser `getUserMedia` and Canvas | Package not applicable; camera hardware NOT TESTED |
| C++ libraries | Solver uses its bundled `HostCompat.h` on host; Mega firmware includes AccelStepper from `Code/Libraries` | Host solver built; AVR build NOT TESTED |

There is no `requirements.txt`, `pyproject.toml`, CMake project, Makefile, or PlatformIO configuration in the listed project files. Python runtime dependency stated by `mega_serial.py` is `pyserial`; the web app otherwise uses Python standard-library modules. The UI camera code uses browser APIs and does not import OpenCV.

## C++ solver verification

Fresh host commands executed during this audit:

```powershell
g++ -std=gnu++17 -Wall -Wextra -ICode/Libraries/CubeSolver `
  Code/Libraries/CubeSolver/CubeSolver.cpp Code/RaspberryPi/solver_replay_dataset.cpp `
  -o "$env:TEMP/solver_replay_dataset_audit.exe"
& "$env:TEMP/solver_replay_dataset_audit.exe" solver_replay_results.csv

g++ -std=gnu++17 -Wall -Wextra -ICode/Libraries/CubeSolver `
  Code/Libraries/CubeSolver/CubeSolver.cpp Code/RaspberryPi/solver_cli.cpp `
  -o "$env:TEMP/solver_cli_audit.exe"
```

Both builds succeeded. The runner reported `cases=194 replay_failures=0 repeated_solution_match=yes token_failures=0`; the 18 move-token transformations passed. The runner includes all 64 original states, 128 additional deterministic states, and 2 identical repeated runs. The CLI was run against all 64 original CSV states; none failed its replay gate.

Warnings remain. `-Wall -Wextra` reports numerous precedence-parentheses and unused-variable/parameter warnings, plus three non-void functions that can reach end without returning: `cornerCheck`, `edgeCheck`, and `edgeColor` in `CubeSolver.cpp`. The prior regression work also identified these fall-through warnings. They did not cause the tested cases to fail, but malformed or unreachable solver states may exercise undefined behavior. The solver uses GNU variable-length arrays, so the documented `-std=gnu++17` mode is intentional; strict ISO `-std=c++17 -pedantic-errors` is not an expected build mode.

Input validation in `solver_cli.cpp` checks exactly 54 facelets, six known colors, nine of each, and the expected center colors. It does not fully validate Rubik's Cube group reachability (edge/corner orientation and permutation parity) before calling the original solver. The output is protected by a legal-token parser and full cube replay gate. Empty solution output is newline terminated; the Python wrapper explicitly maps empty stdout to an empty token list.

**Linux compatibility conclusion:** source uses a host compatibility shim and ordinary C++/GNU extensions; no Windows-only solver API was found in the Linux CLI path. This is a source-level assessment only. An actual Ubuntu compile and sanitizer run remain unverified. The root cause and minimal solver correction are documented in `solver_replay_fix_report.md`.

## Python application and serial implementation

Inspected `web_app.py`, `cube_solver_app.py`, `mega_serial.py`, `test_workflow.py`, and the browser UI. Python tests and syntax checks could not run because the available WindowsApps Python launchers cannot execute and WSL access is denied.

Source review confirms:

- `cube_solver_app.solve()` passes the cube as a single argv value, checks solver exit status, captures stderr, and has no subprocess timeout. A hung binary could therefore hold the CLI indefinitely.
- `web_app.App.solve()` has a 30-second subprocess timeout and validates length, color count, and center arrangement before invoking the CLI.
- Move conversion preserves the solver tokens: quarter turn `U` => `(U,+q)`, half `2U` => `(U,+2q)`, prime `'U'` => `(U,-q)`, for all six faces.
- `execute_solution()` converts the full sequence before transmitting, preventing partial motor execution when a later token or calibration is invalid.
- `MegaClient.move()` waits for matching `ACK,n` then `DONE,n`, recognizes `ERR,...` and matching `STOPPED,n`, enforces a timeout, and latches a fault after communication/protocol failures.
- The serial interface handles baud 115200 and `READY`, `INHIBITED`, and `BUSY` status responses. A timeout/status error faults the instance. Recovery requires reconnecting and physically accounting for the possibly completed motion.
- The existing Python unit tests use a fake in-memory serial object, not an OS PTY or firmware emulator. They cover face mapping, signed steps, ordering, bad tokens, ACK/DONE matching, timeout, and disconnection, but are still unexecuted here.

Potential Python concerns to validate when a runnable Python is available: `MegaClient.move()` compares `face not in "UDFBRL"` before checking `len(face)`, so a non-string face raises `TypeError` instead of the documented `ValueError`; `App.start()` accepts a JSON value then calls `.get`, so non-object JSON is handled as a generic 503 rather than a client 400; and `cube_solver_app.solve()` lacks the timeout present in the web app. These do not bypass the solver replay gate but should be considered for robustness.

## Mega protocol and virtual serial status

The firmware source confirms 115200 baud and newline-delimited ASCII. Face order is U,D,F,B,R,L. It responds to STATUS with `STATUS,INHIBITED` while `HardwareConfig::verified` is false, otherwise READY or BUSY. A syntactically valid, known-face, nonzero in-range movement receives `ACK,<seq>`, followed by `DONE,<seq>` on completion. It returns `ERR,FORMAT`, `ERR,RANGE`, `ERR,FACE`, `ERR,BUSY`, or `ERR,CONFIG_UNVERIFIED`; STOP returns `STOPPED,<seq>` or `STOPPED,IDLE`.

The Python client matches the normal STATUS, ACK/DONE, ERR, and STOPPED response formats. One protocol edge mismatch is confirmed by inspection: firmware rejects a signed magnitude over 20,000 with `ERR,RANGE`, but `MegaClient.move()` does not pre-check this limit. Firmware does not enforce unique/monotonic sequence values, only echoes them; the client increments a 32-bit sequence. The client’s `stop()` sends STOP concurrently with the active move reader, which is required by its design, but this interaction has only fake-serial source tests and has not been executed.

No virtual Arduino was created because no Linux PTY or `socat` is available and Python could not be run. The requested PTY tests for valid/invalid faces and steps, BUSY, STOP, disconnect, timeout, and recovery are **NOT TESTED**. Do not treat the fake-serial tests or this source review as proving firmware behavior.

## End-to-end workflow

The intended chain exists in source: browser/manual or browser-camera facelet entry -> server-side basic state checks -> native original solver -> solution replay verification -> token/calibration conversion -> readiness check -> serialized MOVE commands -> matching completion responses -> progress counter. Source inspection found explicit human confirmation, physical placement checklist, per-face calibration requirement, and a firmware readiness gate. The browser reports completion of commanded steps, not sensed cube state.

Full workflow status is **PARTIAL**: solver-to-replay and CLI dataset were executed on Windows, while Python, HTTP, PTY serial, firmware, camera, and motor stages were not run. Camera color matching is approximate and depends on lighting, orientation, and user review.

## Raspberry Pi OS / ARM64 migration guide

The Linux build is expected to use GNU C++17 because the solver has variable-length arrays. No architecture-specific assembly, GPIO library, or native image-processing dependency was found in the CLI sources. That is a reasoned portability assessment, not an ARM64 test. The browser camera requires a supported browser and secure context (localhost is allowed); it does not access the Pi camera from Python/OpenCV.

From a clean Raspberry Pi OS 64-bit installation, from the project root:

```sh
sudo apt update
sudo apt install -y build-essential git python3 python3-venv python3-pip
python3 -m venv .venv
. .venv/bin/activate
python -m pip install --upgrade pip
python -m pip install pyserial

g++ -std=gnu++17 -O2 -Wall -Wextra -ILibraries/CubeSolver \
  Libraries/CubeSolver/CubeSolver.cpp RaspberryPi/solver_cli.cpp \
  -o RaspberryPi/solver_cli
python -m unittest discover -s RaspberryPi -v
g++ -std=gnu++17 -O2 -ILibraries/CubeSolver \
  Libraries/CubeSolver/CubeSolver.cpp RaspberryPi/solver_replay_dataset.cpp \
  -o /tmp/solver_replay_dataset
/tmp/solver_replay_dataset solver_replay_results.csv
```

The project CSV is in the root, as are these build paths. The UI can be run from the root with the actual USB device path:

```sh
python RaspberryPi/web_app.py --solver RaspberryPi/solver_cli --port /dev/ttyACM0
```

Open `http://127.0.0.1:8080/` on the Pi. For a camera attached to the Pi, allow browser camera access. For headless use, use manual entry or a browser on the Pi. Do not expose the development HTTP server to an untrusted network.

Serial setup: identify the device with `ls -l /dev/ttyACM* /dev/ttyUSB*`; add the login user to the distro's serial-access group (commonly `dialout` on Debian-derived systems) with `sudo usermod -aG dialout "$USER"`, then log out/in and confirm access. Set `--port` to the observed device; do not assume `ttyACM0`.

Arduino CLI is optional for Pi-hosted solver/application verification but required to compile the Mega firmware. Install Arduino CLI and the `arduino:avr` core using the official installation method for the target OS, then compile with the local library path, for example:

```sh
arduino-cli core update-index
arduino-cli core install arduino:avr
arduino-cli compile --fqbn arduino:avr:mega --libraries Code/Libraries Code/MegaMotorController
```

Run Python tests and the native regression suite before connecting hardware. Firmware ships with `HardwareConfig::verified = false`; it reports INHIBITED and rejects MOVE until a qualified person has verified wiring, directions, driver current, microstep straps, speed/acceleration and pulse calibration and intentionally changes this interlock. Do not treat example calibration numbers or the proposed pins as verified hardware settings. Maintain a physical emergency stop; software STOP is not one.

## Readiness matrix

| Subsystem | Status | Evidence / remaining work |
|---|---|---|
| A. Ubuntu development environment | NOT TESTED | WSL enumeration denied; no OS inventory possible |
| B. C++ cube solver | PARTIAL | Host g++ build and 194 replays pass; Ubuntu compiler, sanitizer, and full invalid-state testing outstanding |
| C. Python application | NOT TESTED | Source inspected; Python runtime/tests unavailable |
| D. Serial communication | PARTIAL | Source protocol mapping reviewed; fake serial tests unexecuted; PTY/real serial absent |
| E. Arduino integration | NOT TESTED | Firmware inspected only; AVR compile and Mega exchange untested |
| F. Camera integration | NOT TESTED | Browser implementation inspected; camera permission, Pi camera, and color accuracy untested |
| G. Raspberry Pi ARM64 compatibility | PARTIAL | No obvious architecture-specific host code; no AArch64 compile or runtime |
| H. Physical hardware readiness | NOT TESTED | Firmware interlock remains off; no motors/drivers/mechanics calibrated or operated |

The software baseline is suitable to begin a Linux migration verification after Ubuntu access is restored. It is not yet a completed Ubuntu baseline and the robot is not declared operational.

## Files changed for this audit

No application source or firmware was changed in this audit. Added this report. Created `pre_linux_audit_20261107_223010.zip` as a pre-edit workspace snapshot. Existing solver changes and test artifacts predate this audit and are described in `solver_replay_fix_report.md`.

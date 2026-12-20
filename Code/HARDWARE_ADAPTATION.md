# Raspberry Pi / Mega hardware adaptation status

## What is in this workspace

`Cube_Solver/Cube_Solver.ino` is the original combined application: it reads
cube state from the CubeCentral Ethernet web UI, calls the original `Cube`
solver, and executes move strings using AccelStepper and MultiStepper. The
solver and its cube representation are in `Libraries/CubeSolver`. The UI and
its Ethernet dependencies are in `Libraries/CubeCentral`. This workspace has
no Git metadata or automated build configuration.

The existing solver algorithm in `Libraries/CubeSolver/CubeSolver.cpp` remains
the implementation used on both Arduino and Linux. `CubeSolver.h` selects the
real Arduino APIs on Arduino and a small host compatibility header on Linux.
One guard was added to the solver's move simplifier: when its move list becomes
empty, it returns rather than reading before the list. The original solve stages,
cube matrix, move catalog, and notation are unchanged. The old combined sketch
remains available with its Ethernet UI. The Pi adds a local standard-library
HTTP interface in `RaspberryPi/web_app.py` and `RaspberryPi/web/index.html`;
it uses the same host solver and serial client. The browser supports manual
sticker entry and local camera color sampling, face-by-face confirmation,
solver preflight, a physical setup checklist, progress, and a software stop
request. Camera matching is approximate; review/correct all samples and face
orientation before confirming.

## Serial protocol

USB serial is 115200 baud, newline terminated ASCII. Only one movement may be
active. Face letters preserve the existing notation: U, D, F, B, R, L.
`MOVE,<sequence>,<face>,<signed_steps>\n` selects one motor; sign selects
direction. For example, `MOVE,7,U,100\n` requests 100 positive pulses on U.
The Mega replies `ACK,7` after accepting a command, then `DONE,7` only after the
stepper reaches its target. It responds `ERR,BUSY`, `ERR,FACE`,
`ERR,RANGE`, `ERR,FORMAT`, or `ERR,CONFIG_UNVERIFIED` on rejection.
`STATUS\n` returns `STATUS,READY`, `STATUS,INHIBITED`, or `STATUS,BUSY`.
`STOP\n` cancels the active target, disables the shared driver enable, and
returns `STOPPED,<sequence>` (or `STOPPED,IDLE`). This software command is not
a substitute for a physical emergency stop.
The Pi client waits for matching ACK and DONE and raises on an error/timeout.
Any write/read/response failure faults that client instance; it will refuse
further moves. Reconnect only after inspecting the cube and accounting for
whether the timed-out movement physically completed; the software cannot infer
position after a communication failure.

## Configuration and safe bring-up

The proposed Mega mapping is U 22/23, D 24/25, F 26/27, B 28/29, R 30/31,
L 32/33 (STEP/DIR), with shared active-low ENABLE on pin 34. Change the arrays
in the Mega sketch if the wiring changes. Direction inversion, speed, and
acceleration each have six per-face entries; verify direction independently for
every motor. Pi quarter-turn calibration is likewise required per face, for
example `U=800,D=802,F=799,B=801,R=810,L=798`. These numbers are examples only.
`verified` is false by default; while false, all movement is rejected and
drivers stay disabled after firmware setup. Add an external pull-up to the
regulated logic supply on shared ENABLE so drivers remain disabled while the
Mega is reset or before its setup code runs. Change `verified` only after
checking every motor, driver, and setting.

The firmware does not control A4988 MS1/MS2/MS3 pins. Set and verify those straps
on each driver; match the mechanical calibration to each driver's actual mode.
The 200 step/revolution and 1/2 microstep figures are not selected here:
confirm motor datasheets and physical MS1/MS2/MS3 straps first. Likewise, the
old sketch's 100 pulses per quarter turn is historical mapping, not a verified
calibration; calibrate quarter, half, and reverse turns on the mechanism before
using solver output. Speed and acceleration in the Mega sketch are conservative
placeholders and need physical calibration. Verify A4988 sense resistor and
motor phase current, and set current limit physically before connecting motors.

Power distinction: 25 V is intended for A4988 VMOT only. Never apply it to Mega,
Pi, or A4988 VDD. Use a suitable regulated logic supply and common ground. Check
driver cooling, motor wiring, supply ratings, and current limits before enabling
drivers. Keep USB/logic power separate from motor supply as appropriate for the
actual board wiring.

## Build/use limits

Build the standalone Mega sketch with Arduino IDE or Arduino CLI for **Arduino
Mega 2560** and the AccelStepper library already present under `Libraries`.
Install Pi dependency with `python3 -m pip install pyserial`, then use
`MegaClient('/dev/ttyACM0')` (the actual device path may vary) and call
`move('U', 100)`. That method returns only after matching completion. Close the
client when finished.

On Raspberry Pi, from the project root, build the solver with the system C++
compiler (GNU mode is required because the original solver uses variable-length
arrays):

```sh
g++ -std=gnu++17 -ILibraries/CubeSolver \
  Libraries/CubeSolver/CubeSolver.cpp RaspberryPi/solver_cli.cpp \
  -o RaspberryPi/solver_cli
```

Install the serial dependency with `python3 -m pip install pyserial`, then run
the end-to-end CLI with a 54-character state in the original face order:

```sh
python3 RaspberryPi/cube_solver_app.py \
  RRRRRRRRROOOOOOOOOWWWWWWWWWYYYYYYYYYGGGGGGGGGBBBBBBBBB \
  --solver RaspberryPi/solver_cli --port /dev/ttyACM0 \
  --quarter-turn-steps U=800,D=802,F=799,B=801,R=810,L=798
```

For the browser interface, build the same native solver and start the local UI
from the project root. The port argument is required for status reporting; it
may name the disconnected expected port while scanning/solving without a Mega.
Pulse counts are optional until motor operation is physically calibrated.

```sh
python3 -m pip install pyserial
python3 RaspberryPi/web_app.py --port /dev/ttyACM0
# then open http://127.0.0.1:8080/ in a browser on the Pi
```

Use `--quarter-turn-steps U=...,D=...,F=...,B=...,R=...,L=...` only with
measured values for each motor. Browser camera access requires localhost or
HTTPS. The server binds to localhost by default; exposing it to a network
requires an intentional trusted-network setup and HTTPS for remote camera use.
The UI will reject movement unless firmware reports `STATUS,READY` (the
firmware's `verified` flag is false by default), all six pulse counts exist,
and each checklist item and final confirmation are complete. UI STOP asks
firmware to cancel its current target and disable driver outputs; it is a
software stop, not a physical emergency-stop circuit.

The CLI calls the original solver and replays its proposed solution through the
original cube transitions before printing it. It refuses to send a sequence
that does not solve the input state. It then validates every token and
calibration before sending any motor command, and waits for a matching `DONE`
before sending the next turn. For face-specific `q` calibrated pulses per
quarter turn: `U` maps to `U,+q`, `2U` to `U,+2q`, and `'U'` to `U,-q` (same
rule for D/F/B/R/L). This reproduces the original sign/multiplier convention
without treating the old 100-pulse value as a calibration.

Run the Python unit tests with `python3 -m unittest discover -s RaspberryPi -v`.
They cover all 18 move tokens, distinct per-face calibration, firmware pin order,
delayed/malformed/wrong-ID replies, missing DONE, error and disconnect handling,
fail-stop behavior, and simulated serial execution. Build/run the solver replay
suite with:

```sh
g++ -std=gnu++17 -ILibraries/CubeSolver \
  Libraries/CubeSolver/CubeSolver.cpp RaspberryPi/solver_regression.cpp \
  -o solver_regression
./solver_regression
```

Compile the Mega firmware after installing the Arduino AVR core and configuring
the local AccelStepper library with:

```sh
arduino-cli core update-index
arduino-cli core install arduino:avr
arduino-cli compile --fqbn arduino:avr:mega --libraries Libraries MegaMotorController
```

The current replay suite passes solved, one-turn, and short-sequence cases, but
has a failing valid five-turn case; the CLI and web preflight refuse any
non-solving output before motor commands are sent. Python runtime tests could
not run because the WindowsApps `python.exe` launcher is inaccessible. No
Arduino build tool or physical hardware was available; firmware compilation,
real USB serial, camera behavior, motor movement, and mechanical calibration
remain unverified. Raspberry Pi USB serial permissions and the actual device
path must be configured on the Pi.

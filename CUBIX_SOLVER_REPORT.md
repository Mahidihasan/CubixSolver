# Cubix Solver: Technical Report

## 1. Project overview

Cubix Solver is a Rubik's Cube solving and motor-control project. The repository contains a legacy all-in-one Arduino/Ethernet sketch and a split system: browser UI, Raspberry Pi HTTP service, native build of the existing C++ solver, Pi USB-serial client, and standalone Mega motor executor.

Intended split-system flow: enter stickers manually or capture six face images; validate a 54-facelet state through the Pi; review the solution and confirm physical setup; Pi translates moves into calibrated pulses and sends them to the Mega one at a time; Mega drives the selected motor and reports completion. Manual entry and solver preflight exist. Camera capture exists, but recognition is **Planned / Not Yet Implemented** because `POST /api/cube/scan` is called by the browser but absent in `web_app.py`. Physical execution is gated because firmware defaults to `HardwareConfig::verified = false`.

### Repository map

| Path | Role |
|---|---|
| `Code/RaspberryPi/web/index.html` | Browser UI, manual entry, camera capture/review UI, checks, status/progress and execution confirmations. |
| `Code/RaspberryPi/web/api.js` | Same-origin HTTP wrapper exposed as `window.CubeAPI`; no serial access. |
| `Code/RaspberryPi/web_app.py` | Pi HTTP server, API routes, cube checks, solver invocation, execution orchestration and serial ownership. |
| `Code/RaspberryPi/solver_cli.cpp` | Linux command-line adapter; checks state, solves, replays moves and prints tokens. |
| `Code/Libraries/CubeSolver/CubeSolver.cpp` | Shared cube representation, face turns and staged solving algorithm. |
| `Code/Libraries/CubeSolver/CubeSolver.h` | `Cube` API and Arduino/host compatibility selection. |
| `Code/Libraries/CubeSolver/HostCompat.h` | Host compatibility types for compiling the Arduino-oriented solver on Linux. |
| `Code/RaspberryPi/mega_serial.py` | PySerial protocol, move-to-pulse mapping, ACK/DONE, stop and fail-stop behavior. |
| `Code/MegaMotorController/MegaMotorController.ino` | Standalone Arduino Mega serial motor firmware and verification gate. |
| `Code/RaspberryPi/cube_solver_app.py` | Command-line Pi solve-and-execute path. |
| `Code/RaspberryPi/test_workflow.py` | Unit tests for move mapping and simulated serial exchange. |
| `Code/RaspberryPi/solver_regression.cpp` | Native solver replay/regression executable source. |
| `Code/RaspberryPi/solver_replay_dataset.cpp` | Solver replay dataset source/support. |
| `Code/Cube_Solver/Cube_Solver.ino` | Legacy combined Arduino sketch using CubeCentral Ethernet, solver and motors. |
| `Code/Libraries/CubeCentral/` | Legacy Ethernet/web server and native network support. |
| `Code/Libraries/AccelStepper/` | Vendored stepper library. |
| `Code/Find_IP_Adress/Find_IP_Adress.ino` | Legacy IP discovery sketch. |
| `Code/HARDWARE_ADAPTATION.md` | Pi/Mega adaptation, wiring/configuration, protocol and build notes. |
| `Code/RaspberryPi/web/WEB_APP_GUIDE.md` | UI and local/Vercel deployment notes. |
| `Code/RaspberryPi/web/API_INTEGRATION.md` | API contracts and proposed scan endpoint. |
| Root CSV/Markdown audit artifacts | Prior conversion, migration and solver replay evidence; not runtime services. |

## 2. System architecture

1. **Browser frontend — `index.html`, `api.js`.** Manual mode stores nine stickers per face, locks center colors to the solver convention, enforces color counts and complete faces. Camera mode captures JPEG blobs. The browser never opens a serial connection.
2. **Raspberry Pi control server — `web_app.py`.** Python `ThreadingHTTPServer` serves files and API routes. `App.solve()` checks basic facelet structure, invokes the native solver, and parses stdout. `App.start()` requires face, placement and execution confirmation, calibration, and Mega READY status. It runs moves on a background thread and owns `MegaClient`.
3. **Solving engine — `CubeSolver.cpp`, `solver_cli.cpp`.** The CLI loads six groups of nine facelets in U,D,F,B,R,L order, solves, replays notation using `Cube::turn()`, and prints moves only if replay is solved.
4. **Hardware bridge — `mega_serial.py`, Mega firmware.** Pi sends newline-terminated ASCII at 115200 baud. Mega accepts one motor command, drives the selected AccelStepper motor, and responds ACK then DONE.

```mermaid
flowchart LR
  U[User: stickers or camera] --> F[Browser index.html]
  F --> A[api.js HTTP client]
  A -->|GET status; POST validate start stop| W[Pi web_app.py]
  A -.->|POST multipart scanFace| M[/api/cube/scan<br/>Planned / Not Yet Implemented]
  W -->|54 facelets via subprocess| S[solver_cli]
  S --> C[CubeSolver.cpp solve and replay]
  C -->|space-separated moves| W
  W -->|face and calibrated signed pulses| P[mega_serial.py]
  P -->|USB serial MOVE STATUS STOP| H[Arduino Mega firmware]
  H -->|STEP DIR ENABLE| N[NEMA stepper motors]
  H -->|ACK DONE STOPPED STATUS| P
  P --> W
  W -->|JSON response| A
  A --> F
```

The scan path is only an intended frontend call; no route exists. The browser communicates with the Pi, never directly with the Mega.

## 3. How the code works

### Frontend workflow

**Manual entry.** `index.html` initializes nine stickers for each U,D,F,B,R,L face. Fixed centers are U=R, D=O, F=W, B=Y, R=G, L=B. Each color is limited to nine; all faces must be complete and counts exactly nine before validate enables. These checks do not prove cube legality; solver preflight is the next check. Editing a sticker invalidates the displayed solution.

**Camera.** The page checks secure context and `getUserMedia`, requests video/no audio, draws frames to canvas and encodes JPEG. Capture order is F,R,B,L,U,D and images remain in page memory for review/retake. Analyze calls `CubeAPI.scanFace(blob, face)` for each face. Expected data is face plus nine valid color codes with the correct center. Then counts are checked and the cube is sent to solver validation. The route is missing, so camera analyze cannot finish against this server. `renderScanReview()` is empty.

**Calls through `api.js`.**

| Wrapper | HTTP request | Status |
|---|---|---|
| `CubeAPI.status()` | `GET /api/status` | Implemented. |
| `CubeAPI.validateCube(cube)` | `POST /api/validate`, JSON `{"cube":"…"}` | Implemented. |
| `CubeAPI.startRobot(payload)` | `POST /api/start`, JSON | Implemented. |
| `CubeAPI.stopRobot()` | `POST /api/stop`, JSON `{}` | Implemented. |
| `CubeAPI.scanFace(image, face)` | `POST /api/cube/scan`, multipart `image`, `face` | **Planned / Not Yet Implemented**. |

Shared request wrapper uses fetch with `cache: "no-store"`, decodes JSON, surfaces server error text, and reports fetch failures as Pi connection errors.

### API reference

Routes from `Handler.do_GET` and `Handler.do_POST` in `web_app.py`:

| Method | Path | Request | Success | Errors/status |
|---|---|---|---|---|
| GET | `/api/status` | None | 200 JSON phase, progress, error/moves, Mega state, calibration readiness and can_start; serial_error on query failure. | Mega query failure is represented as DISCONNECTED in JSON. |
| POST | `/api/validate` | JSON `{"cube":"<54 facelets>"}` | 200 `{"moves":["U","2F"],"count":2}`. | 400 malformed/basic state; 422 solver nonzero (stderr); 503 other failures, including timeout. |
| POST | `/api/start` | JSON `{"cube":"…","confirmed_faces":["U","D","F","B","R","L"],"placement":true,"confirm_execution":true}` | 202 `{"moves":[…],"total":n}`; moves continue asynchronously. | 400 confirmation/state/calibration or active/uncertain state; 422 solver rejection; 503 serial/other failure. |
| POST | `/api/stop` | JSON `{}` | 200 `{"stopping":true}` after request. | 400 no active movement; 503 serial/other failure. |
| POST | `/api/cube/scan` | Intended multipart image + face | None. | **Planned / Not Yet Implemented**; currently unknown POST yields JSON 404. |

POST body parser accepts content lengths 1–20,000 bytes and JSON-decodes bodies, so it cannot currently accept multipart scan requests. Other POST paths return JSON 404. Unhandled exceptions become 503. Unknown GET paths use static-file handling. There is no authentication, TLS or CORS policy in this server.

### Solver pipeline and notation

Solver input is a single 54-character argv string: nine row-major facelets each in U,D,F,B,R,L order. Colors are R,O,W,Y,G,B; expected centers in order are R,O,W,Y,G,B. `App.solve()` checks length, symbols, counts and centers; `solver_cli.cpp` repeats those checks. It calls `Cube::define()`, then `Cube::solve()`.

`CubeSolver.cpp` uses staged methods `whiteCross()`, `F2L()`, `OLL()`, `PLL()`: white cross, first two layers, last-layer orientation, last-layer permutation. Move sequences are simplified. Tokens are `U,D,F,B,R,L`, `2F`-style half turns and apostrophe-wrapped inverse tokens such as `'U'`. CLI reinitializes and replays every token through `Cube::turn(index, turns)`; output is rejected unless all facelets match solved centers. Stdout is space-separated moves and newline; diagnostics use stderr.

Replay prevents emitting an unverified sequence, but does not establish broad solver correctness. Repository audit notes report a valid five-turn case that fails.

### Serial and Mega protocol

`MegaClient` opens PySerial at **115200 baud**, default read/write timeout 2 seconds. ASCII commands are newline-terminated:

| Command | Response / meaning |
|---|---|
| `STATUS\n` | `STATUS,READY`, `STATUS,INHIBITED`, or `STATUS,BUSY`. |
| `MOVE,<sequence>,<face>,<signed_steps>\n` | `ACK,<sequence>`, followed by `DONE,<sequence>` after motion. |
| `STOP\n` | `STOPPED,<sequence>` or `STOPPED,IDLE`. |

Firmware rejects malformed/range/face/busy/config-unverified commands with ERR codes. Input line buffer is 64 bytes; maximum command magnitude 20,000 steps. Pi sequence IDs increment as unsigned 32-bit values. The client requires matching sequence IDs and both ACK and DONE; ACK alone is not completion. Move timeout defaults to 60s. Communication failures fault the client and block further moves on it. Stop sets a local event, writes STOP, and waits for active move reader confirmation. Web phase becomes stopped/error and requires UI restart/manual inspection before another run.

`POST /api/stop` is a software stop, not an independent emergency stop. Firmware holds current reported motor position, raises shared ENABLE (disables drivers), clears moving and replies STOPPED.

### Motor execution

Firmware maps U,D,F,B,R,L to STEP pins 22,24,26,28,30,32 and DIR pins 23,25,27,29,31,33. Six AccelStepper objects use DRIVER mode. Pin 34 is shared active-low ENABLE, set high at startup. Direction inversion, speed and acceleration values are placeholders. Firmware applies optional direction inversion, sets motor parameters, calls relative `move()`, and loops `run()` until distance-to-go is zero, then disables drivers and sends DONE.

`move_to_motor_command()` maps a normal move to +q, `2F` to +2q, and `'F'` to -q for face-specific calibration q. Web execution requires six positive integer calibrations. There is no homing, encoder or closed-loop cube sensing; position may be unknown after communication failure. `verified=false` is a deliberate movement gate.

## 4. Build, setup and execution

Commands assume current directory `Code/`:

```sh
python3 -m pip install pyserial
g++ -std=gnu++17 -O2 -ILibraries/CubeSolver \
  Libraries/CubeSolver/CubeSolver.cpp RaspberryPi/solver_cli.cpp \
  -o RaspberryPi/solver_cli
python3 RaspberryPi/web_app.py \
  --solver RaspberryPi/solver_cli \
  --port /dev/ttyACM0
```

Options: `--solver PATH` (default Pi solver path), required `--port DEVICE` for serial, `--http-port N` (default 8080), `--bind ADDRESS` (default 127.0.0.1), and optional `--quarter-turn-steps U=...,D=...,F=...,B=...,R=...,L=...` (six positive calibrations required for motion). The serial port argument is not the HTTP port.

Open `http://127.0.0.1:8080/`. The separate `cube_solver_app.py` CLI requires cube, solver, port and six calibrations; detailed example is in `Code/HARDWARE_ADAPTATION.md`.

**Deployment choices.**

- **Pi local hosting:** UI/API same origin; default localhost is only Pi-local, and localhost permits browser camera access.
- **LAN access:** bind to a reachable address such as `0.0.0.0`; current server has no auth or TLS. LAN HTTP generally is not a secure camera context.
- **Vercel static frontend:** HTTPS enables camera access, but relative API paths target Vercel. No proxy, rewrite, CORS setup or tunnel exists, so Pi control will not work from this deployment. Secured HTTPS bridge and configurable API routing are **Planned / Not Yet Implemented**.

## 5. Gaps, limitations and action plan

### Known limitations

1. Camera scan endpoint and recognition are missing; current POST parser only supports JSON.
2. Mega motion is disabled by default; calibration, direction and speed entries are unverified placeholders.
3. Solver replay audits report a failing valid five-turn case. CLI replay gate refuses such output, but solver coverage is incomplete.
4. API has no authentication, TLS, origin validation or rate limiting. Network exposure makes start/stop routes reachable.
5. Mobile/remote camera needs HTTPS; Vercel has no backend connection to Pi.
6. STOP is software-only. There is no homing or position feedback; interrupted execution may leave physical state uncertain.
7. Physical motor and end-to-end camera operation are not established by the code alone.
8. Legacy Ethernet Arduino application and Pi/Mega split architecture coexist as distinct paths.

### Prioritized plan for a later implementation and validation phase

1. Keep movement inhibited while checking wiring, enable polarity/pull-up, power separation, microstep straps, current limits and physical emergency stop.
2. Reproduce failing solver replay states; repair algorithm and broaden legal-state regression coverage, retaining CLI replay as hard gate.
3. Implement bounded multipart scan endpoint, image/color recognition, confidence response and useful face review; retain solver preflight as final mathematical check.
4. Before network exposure, add authenticated start/stop authorization, TLS via trusted proxy/tunnel, request limits and appropriate origin policy.
5. Calibrate unloaded motors at low pulse counts; verify each direction and measure quarter/half/reverse turns, speed and acceleration before enabling firmware and entering Pi values.
6. On hardware test READY/INHIBITED/BUSY, malformed/range errors, ACK/DONE matching, timeouts/disconnect and STOP while moving; document recovery where position is uncertain.
7. Perform controlled end-to-end manual workflow and confirm physical cube state; test camera only after endpoint exists.
8. Use Pi same-origin hosting initially. Complete security and API routing before LAN/mobile or Vercel integration.

## Scope and evidence

This report reflects the checked-in files, particularly `web_app.py`, `index.html`, `api.js`, `solver_cli.cpp`, `CubeSolver.cpp`, `mega_serial.py`, `MegaMotorController.ino`, and repository guides/audits. Suggested scan behavior and example calibration values are not represented as implemented features. Only this new report file is intended to be created in this documentation pass.


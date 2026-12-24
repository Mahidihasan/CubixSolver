# Cube Web App Guide

This document describes the browser interface and its Raspberry Pi API. For the full production setup, see [DEPLOYMENT.md](DEPLOYMENT.md).

## Page files

- `index.html` contains the interface and browser-side workflow.
- `api.js` is the HTTP client used by the page. It sends requests to the same origin as the page, using paths such as `/api/status` and `/api/validate`.
- `../web_app.py` provides the Raspberry Pi API and delegates cube solving and robot execution to the solver and Mega serial client. Vercel serves the production Vite build.

Keep `index.html` and `api.js` together when serving or deploying the page.

## How the page works

The page has two ways to enter a cube:

1. **Manual mode:** Select sticker colors on the cube faces. The interface checks that all six colors appear exactly nine times and that every face is complete before enabling validation.
2. **Camera mode:** Grant camera permission, capture the faces in the displayed order, and use the six face tabs to preview or retake saved captures. Analyze sends each JPEG to the Pi. Review the detected 3×3 stickers, tap any non-center sticker to cycle its color, and retake a face if needed before validating.

When Analyze is clicked, the browser sends each captured JPEG and its face letter to `POST /api/cube/scan`. The Pi samples a regular 3×3 grid and maps colors to Cubix color codes, fixing centers to U=R, D=O, F=W, B=Y, R=G, L=B. Pillow is required on the Pi (`python3 -m pip install Pillow`). This classifier expects a tightly framed face and does not correct perspective. After the user reviews or edits the results, the browser submits the 54 facelets to `POST /api/validate`. The original solver validates the cube and returns moves.

Mosaic mode uses a separate Pi path. `POST /api/mosaic/validate` validates the requested target, asks the unchanged original solver for target-to-solved moves, then reverses and inverts those moves to produce solved-to-target moves. `POST /api/mosaic/start` sends that sequence through the same calibrated Mega execution path. This treats the standard solved cube as the starting state and the user Mosaic as the target.

After validation, the interface displays the Raspberry Pi and Mega status. Starting the physical solve requires the placement checks in the page and an explicit confirmation. Cube mode sends the solve request to `/api/start`; Mosaic mode uses `/api/mosaic/start`. A stop request uses `/api/stop` for either mode.

## Raspberry Pi connection

The browser never accesses the Mega serial port directly. `web_app.py` runs on the Pi, serves the page, and owns the API and serial connection. The browser sends HTTP requests to that server; the server invokes the existing solver and communicates with the Mega through `mega_serial.py`.

Current implemented API routes:

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/status` | Reads application and Mega state. |
| `POST` | `/api/validate` | Validates a 54-facelet cube and returns solution moves. |
| `POST` | `/api/start` | Starts a checked robot solve. |
| `POST` | `/api/mosaic/validate` | Returns moves from the standard solved cube to the submitted Mosaic target. |
| `POST` | `/api/mosaic/start` | Starts the checked solved-cube-to-Mosaic run. |
| `POST` | `/api/stop` | Requests a software stop. |
| `POST` | `/api/cube/scan` | Multipart JPEG plus face letter; returns nine sticker color codes. |

The scan endpoint has an 8 MiB image limit and returns a JSON validation error for invalid face letters, malformed uploads, and unsupported images.

### Run the Pi API

From the repository's `Code` directory, build the solver and launch the web server (replace the serial device with the Pi's actual Mega device):

```sh
g++ -std=gnu++17 -O2 -ILibraries/CubeSolver \
  Libraries/CubeSolver/CubeSolver.cpp RaspberryPi/solver_cli.cpp \
  -o RaspberryPi/solver_cli

python3 RaspberryPi/web_app.py \
  --solver RaspberryPi/solver_cli \
  --port /dev/ttyACM0
```

Install the scanner dependency first with `python3 -m pip install Pillow`.

The server defaults to `127.0.0.1:8080`, which is only accessible from the Pi itself. Check `http://127.0.0.1:8080/api/status` on the Pi to verify the API. The React page is built by Vite; deploy its `dist/` output separately as described in [DEPLOYMENT.md](DEPLOYMENT.md). Authentication and HTTPS are not enabled by default; use a trusted authenticated gateway before exposing motor controls.

Camera access requires a secure browser context: HTTPS or localhost. A plain HTTP page opened from another LAN device may not be allowed to use the camera.

## Deploy the web app

Follow [DEPLOYMENT.md](DEPLOYMENT.md) for the current Vite/Vercel build settings, Raspberry Pi API setup, HTTPS tunnel, access control, and troubleshooting steps. The checked-in `vercel.json` still contains a placeholder tunnel hostname that must be replaced before the deployed API routes can work.

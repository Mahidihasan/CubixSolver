# Cube Web App Guide

This document describes the current browser interface, its Raspberry Pi connection, and how to publish the static page with Vercel. It documents the existing implementation; it does not add backend or deployment functionality.

## Page files

- `index.html` contains the interface and browser-side workflow.
- `api.js` is the HTTP client used by the page. It sends requests to the same origin as the page, using paths such as `/api/status` and `/api/validate`.
- `../web_app.py` serves the page and API on the Raspberry Pi. It delegates cube solving and robot execution to the existing solver and Mega serial client.

Keep `index.html` and `api.js` together when serving or deploying the page.

## How the page works

The page has two ways to enter a cube:

1. **Manual mode:** Select sticker colors on the cube faces. The interface checks that all six colors appear exactly nine times and that every face is complete before enabling validation.
2. **Camera mode:** Grant camera permission, capture the faces in the displayed order, and use the six face tabs to preview or retake saved captures. Analyze sends each JPEG to the Pi. Review the detected 3×3 stickers, tap any non-center sticker to cycle its color, and retake a face if needed before validating.

When Analyze is clicked, the browser sends each captured JPEG and its face letter to `POST /api/cube/scan`. The Pi samples a regular 3×3 grid and maps colors to Cubix color codes, fixing centers to U=R, D=O, F=W, B=Y, R=G, L=B. Pillow is required on the Pi (`python3 -m pip install Pillow`). This classifier expects a tightly framed face and does not correct perspective. After the user reviews or edits the results, the browser submits the 54 facelets to `POST /api/validate`. The original solver validates the cube and returns moves.

After validation, the interface displays the Raspberry Pi and Mega status. Starting the physical solve requires the placement checks in the page and an explicit confirmation. The page sends the solve request to `/api/start`; a stop request uses `/api/stop`.

## Raspberry Pi connection

The browser never accesses the Mega serial port directly. `web_app.py` runs on the Pi, serves the page, and owns the API and serial connection. The browser sends HTTP requests to that server; the server invokes the existing solver and communicates with the Mega through `mega_serial.py`.

Current implemented API routes:

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/status` | Reads application and Mega state. |
| `POST` | `/api/validate` | Validates a 54-facelet cube and returns solution moves. |
| `POST` | `/api/start` | Starts a checked robot solve. |
| `POST` | `/api/stop` | Requests a software stop. |
| `POST` | `/api/cube/scan` | Multipart JPEG plus face letter; returns nine sticker color codes. |

The scan endpoint has an 8 MiB image limit and returns a JSON validation error for invalid face letters, malformed uploads, and unsupported images.

### Run locally on the Pi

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

The server defaults to `127.0.0.1:8080`, which is only accessible from the Pi itself. Open `http://127.0.0.1:8080/` on the Pi to use it locally. To use another device on the LAN, the server must bind to an address reachable on that network (for example, `--bind 0.0.0.0`) and the device must open the Pi's LAN address on port `8080`. Authentication and HTTPS are not enabled by default; use the optional API key and a trusted TLS proxy before exposing motor controls.

Camera access requires a secure browser context: HTTPS or localhost. A plain HTTP page opened from another LAN device may not be allowed to use the camera.

## Publish the static page with Vercel

The page is static HTML, CSS, and JavaScript, so it can be hosted as a static site. There is currently no Vercel configuration, API proxy, or backend function in this project.

1. Import the repository into Vercel.
2. Set the project **Root Directory** to `Code/RaspberryPi/web`.
3. Use the static/no-framework setup. There is no build command; serve the root directory as the output directory.
4. Deploy. Vercel serves `index.html` and `api.js` over HTTPS, which allows supported browsers to request camera access.

### Vercel and the Pi API

Publishing the page on Vercel does not publish or connect the Raspberry Pi server. `api.js` uses same-origin relative API paths, so a Vercel-hosted page will request `/api/status`, `/api/validate`, and the other routes from the Vercel domain. Vercel currently has no routes configured for these endpoints; a trusted tunnel or proxy must route the API requests to the Pi.

For a tunnel/proxy, start the Pi service with one or more exact browser origins using repeated `--cors-origin https://...` arguments. Optionally set `CUBIX_API_KEY` (or `--api-key`) to require `X-Cubix-Key` on `/api/start` and `/api/stop`. Protect and configure this secret at the trusted proxy; CORS does not authenticate requests. `api.js` retains same-origin relative paths and should be served through that proxy under the same site origin.

For the current implementation, serving the page and API together from `web_app.py` on the Pi keeps the relative API paths same-origin and avoids needing a separate frontend-to-Pi connection.

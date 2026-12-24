# Cubix Solver Web App Deployment

This guide deploys the Vite web app on Vercel and the solver/API on a Raspberry Pi. The browser talks to same-origin `/api/*` paths; Vercel forwards those requests to the Pi through an HTTPS tunnel. The Pi remains the only machine that opens the Mega serial port.

## What you need

- A Raspberry Pi running Raspberry Pi OS or another supported Linux distribution.
- The CubeSolver source, this repository, and a C++17 compiler on the Pi.
- A Mega connected to the Pi by USB, with the matching firmware installed.
- Calibrated quarter-turn pulse counts for all six faces. Use the values measured for your machine; do not guess them.
- Node.js and npm for the web build.
- A Vercel account and a stable HTTPS hostname that tunnels to the Pi.
- Pillow on the Pi for camera scan requests.

Before connecting hardware, check the frontend build locally:

```sh
cd Code/RaspberryPi/web
npm ci
npm run build
```

This should create `Code/RaspberryPi/web/dist/`, which is the directory Vercel deploys.

The Pi scan endpoint currently classifies a regular 3×3 sample from each image. It is not a trained machine-learning model and expects a clear, close, square-on view. Users can review or retake detected faces before validation.

## 1. Build and prepare the Pi service

Clone the repository on the Pi, then enter its `Code` directory. Install the scanner dependency and build the native solver:

```sh
cd /path/to/CubixSolver/Code
python3 -m pip install Pillow
g++ -std=gnu++17 -O2 -ILibraries/CubeSolver \
  Libraries/CubeSolver/CubeSolver.cpp RaspberryPi/solver_cli.cpp \
  -o RaspberryPi/solver_cli
```

Connect the Mega and identify its serial device. Common device names include `/dev/ttyACM0` and `/dev/ttyUSB0`. The account that runs the service needs permission to open that device; on Raspberry Pi OS this usually means adding the service account to the `dialout` group and signing in again.

Start the Pi web/API service. Replace the device and all calibration placeholders with values measured for your cube mechanism:

```sh
python3 RaspberryPi/web_app.py \
  --solver RaspberryPi/solver_cli \
  --port /dev/ttyACM0 \
  --bind 127.0.0.1 \
  --http-port 8080 \
  --quarter-turn-steps U=VALUE,D=VALUE,F=VALUE,B=VALUE,R=VALUE,L=VALUE
```

The process must stay running. For a persistent install, run it under `systemd` or another service manager. Keep it bound to localhost when a tunnel runs on the same Pi. Do not expose port 8080 directly to the public internet.

Open `http://127.0.0.1:8080/api/status` on the Pi to check that the server responds. A `Mega` status of `READY` requires a live Mega connection. Robot Start also requires all six calibration values.

## 2. Add an HTTPS tunnel to the Pi

Configure a named tunnel with a stable HTTPS hostname, for example `cube-api.example.com`, forwarding to:

```text
http://127.0.0.1:8080
```

Keep the Pi service bound to localhost and expose it through the tunnel only. Confirm these URLs return Pi responses over HTTPS:

```text
https://cube-api.example.com/api/status
```

The tunnel must forward `GET` and `POST` requests, JSON bodies, and multipart uploads. The scan endpoint accepts images up to 8 MiB.

## 3. Point Vercel at the tunnel

In `vercel.json`, replace `your-tunnel-host.example` with the tunnel hostname. Keep the `/api/:path*` suffix intact. For example:

```json
"destination": "https://cube-api.example.com/api/:path*"
```

The committed Vercel config already selects Vite, runs `npm run build`, and publishes `dist/`. Vercel's rewrite documentation describes this external-origin proxy pattern: [Vercel rewrites](https://vercel.com/docs/routing/rewrites).

Import the repository into Vercel with these settings:

| Setting | Value |
| --- | --- |
| Root Directory | `Code/RaspberryPi/web` |
| Framework Preset | Vite |
| Build Command | `npm run build` |
| Output Directory | `dist` |
| Install Command | `npm ci` (or leave the Vercel default) |

Deploy a preview first. Confirm the deployed page and `/api/status` work before promoting it to Production. Vercel documents project environment and deployment settings in its [project configuration guide](https://vercel.com/docs/project-configuration).

## 4. Protect robot controls before public use

The current `vercel.json` rewrite forwards requests, but it does not inject a secret API key. The Pi supports `CUBIX_API_KEY` (or `--api-key`) for `/api/start`, `/api/mosaic/start`, `/api/pause`, and `/api/stop`. If you enable that key, a trusted gateway in front of the Pi must authenticate the caller and add the matching `X-Cubix-Key` header to API requests.

Do not put the shared key in `index.html`, `api.js`, a `VITE_*` variable, or browser storage. Those values are delivered to every browser and are public. Do not expose motor-control endpoints on a public tunnel without an authentication layer. Configure and verify the gateway before enabling public robot control. The Vercel project environment variable feature is documented at [Vercel environment variables](https://vercel.com/docs/environment-variables).

The web app also checks placement confirmations before Start. These checks and the software Stop button do not replace a physical emergency stop or safe machine guarding.

## 5. Camera and Mosaic behavior

- Camera capture requires HTTPS or localhost. The Vercel page is HTTPS, so supported browsers can request camera access.
- The Pi must run the current `web_app.py` and have Pillow installed for `/api/cube/scan`.
- Camera captures are sent to the Pi for sticker classification. Review the recognized colors and retake unclear faces before solving.
- Cube solving uses `/api/validate` and `/api/start`.
- Mosaic solving uses `/api/mosaic/validate` and `/api/mosaic/start`. It treats the standard solved cube as the starting state and the Mosaic as the target. The Pi accepts only targets that the cube solver considers physically reachable.
- Stop uses `/api/stop` for either mode.

## 6. Update and redeploy

When changing the web app, commit or push the changes and let Vercel build from the configured root. When changing Pi code, copy the updated `web_app.py`, `mosaic_solver.py`, and any other changed Raspberry Pi files to the Pi, rebuild `solver_cli` if its source changed, then restart the Pi service. Verify `/api/status`, camera analysis, one cube validation, and one Mosaic validation before making hardware moves.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| `/api/status` shows a Vercel 404 or placeholder hostname | Replace the tunnel hostname in `vercel.json` and redeploy. |
| `/api/status` is unreachable | Check that the Pi service and tunnel are running and the tunnel points to port 8080. |
| Start says calibration is missing | Supply six positive, machine-calibrated pulse counts to the Pi service. |
| Mega is disconnected or not ready | Check USB, serial permissions, firmware, and Mega status before starting. |
| Scan requests fail | Confirm the Pi has Pillow and that the tunnel forwards multipart POST bodies. |
| Camera is unavailable | Open the deployed HTTPS site and grant browser camera permission. |
| Pi returns 401 on a control request | Confirm the trusted gateway injects the exact `X-Cubix-Key` matching `CUBIX_API_KEY`. |
| Solver rejects a face pattern | Review sticker colors, centers, and color counts. Some patterns with nine stickers of each color still cannot exist on a physical cube. |


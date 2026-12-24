# Web UI API integration

The browser uses `api.js` as its HTTP boundary. It never opens a serial port or speaks directly to the Mega. Existing routes are implemented by `RaspberryPi/web_app.py`:

| Request | Current route | Request / response |
|---|---|---|
| GET | `/api/status` | Returns the app execution phase and Mega state (`READY`, `INHIBITED`, `BUSY`, or `DISCONNECTED`) plus progress and calibration readiness. |
| POST | `/api/validate` | JSON `{ "cube": "<54 facelets>" }`; returns `{ "moves": ["U", "2F"], "count": 2 }`. The original solver is also the mathematical validator. |
| POST | `/api/start` | JSON `{ "cube": "...", "confirmed_faces": ["U","D","F","B","R","L"], "placement": true, "confirm_execution": true }`; returns a move list and total after safety checks. |
| POST | `/api/pause` | JSON `{ "paused": true }` to pause between completed moves or `{ "paused": false }` to resume; returns the current phase. |
| POST | `/api/stop` | JSON `{}`; requests a software stop and waits for firmware confirmation through the existing serial client. |
| POST | `/api/cube/scan` | `multipart/form-data` fields `image` (JPEG, max 8 MiB) and `face` (U,D,F,B,R,L); returns `{ "face": "F", "stickers": ["W", "R", "G", "W", "W", "B", "O", "Y", "G"] }`. |

## Camera scan endpoint

The Pi endpoint samples the centers of a regular 3×3 grid in the submitted, tightly framed JPEG and classifies each sample against the six Cubix reference colors. Pillow is required (`python3 -m pip install Pillow`). The requested center is fixed to U=R, D=O, F=W, B=Y, R=G, L=B. This basic classifier expects the cube face to fill the camera frame with stickers aligned to the grid; review and correct results in the browser before validation. It is not a perspective correcting or machine learning recognizer.

The browser posts `multipart/form-data` with fields:

- `image`: captured JPEG image.
- `face`: one requested face letter from `U`, `D`, `F`, `B`, `R`, `L`.

Success response:

```json
{
  "face": "F",
  "stickers": ["W", "R", "G", "W", "W", "B", "O", "Y", "G"]
}
```

`stickers` contains nine color codes from `R`, `O`, `W`, `Y`, `G`, `B` in row-major order. Invalid multipart fields, unsupported formats, and unreadable images return JSON 400 errors. The UI presents a sticker review grid where each non-center sticker can be cycled through colors and any face can be retaken. After review, it checks counts and calls `/api/validate`; the unchanged solver remains the mathematical validator.

For an HTTPS tunnel or reverse proxy, optionally pass repeated exact CORS origins and a shared control key:

```sh
export CUBIX_API_KEY='replace-with-a-long-random-secret'
python3 web_app.py --port /dev/ttyACM0 --bind 127.0.0.1 \
  --cors-origin https://your-static-site.example
```

The key is required only on `/api/start` and `/api/stop`, through `X-Cubix-Key`. Do not embed the shared secret in public static files. Use a trusted gateway to authenticate callers and inject the header, or use an authenticated tunnel. CORS is disabled unless an origin is listed and is not authentication. Vercel's same-origin rewrite normally does not need browser CORS.

The endpoint does not claim mathematical cube validity. After all six face results are reviewed and corrected, the existing `/api/validate` solver route remains the final mathematical check. Uploads are limited to 8 MiB and are not saved.

## Local run

From the project root, build the existing solver and start the current application:

```sh
g++ -std=gnu++17 -O2 -ILibraries/CubeSolver \
  Libraries/CubeSolver/CubeSolver.cpp RaspberryPi/solver_cli.cpp \
  -o RaspberryPi/solver_cli
python3 RaspberryPi/web_app.py --solver RaspberryPi/solver_cli --port /dev/ttyACM0
```

Install Pillow with `python3 -m pip install Pillow`, then open `http://127.0.0.1:8080/`. Camera permission requires localhost or HTTPS.

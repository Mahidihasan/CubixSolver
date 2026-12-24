# React and Vite deployment notes

The production frontend is a React app built by Vite. Deploy the generated `dist/` directory; do not serve `index.html` from the source folder as a production page because it imports JSX through the Vite entry point.

For the complete deployment procedure, including the Pi API, native solver, Mega serial port, HTTPS tunnel, Vercel settings, and access control, see [DEPLOYMENT.md](DEPLOYMENT.md).

The browser uses same-origin `/api/*` requests. Cube mode uses `/api/validate` and `/api/start`; Mosaic mode uses `/api/mosaic/validate` and `/api/mosaic/start`. Camera scanning uses `/api/cube/scan`. The Pi must run the current `web_app.py` and `mosaic_solver.py`, and needs Pillow for scan classification.

The camera workflow requires HTTPS or localhost. The Pi's motor API must remain behind a trusted authentication layer when reachable from the public internet. Never place the shared Pi API key in the frontend bundle or browser storage.

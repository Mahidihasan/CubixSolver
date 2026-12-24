/* Central HTTP boundary for the browser UI. No serial device is exposed here. */
(function () {
    async function request(path, options = {}) {
        let response;
        try {
            response = await fetch(path, { cache: "no-store", ...options });
        } catch (error) {
            throw new Error("Cannot reach the Raspberry Pi web service. Check the connection and try again.");
        }
        const contentType = response.headers.get("content-type") || "";
        const payload = contentType.includes("application/json") ? await response.json() : null;
        if (!response.ok) {
            const error = new Error(payload && payload.error ? payload.error : `Request failed (${response.status})`);
            if (payload && typeof payload === "object") Object.assign(error, payload);
            throw error;
        }
        if (!payload || typeof payload !== "object") throw new Error("The Raspberry Pi returned an invalid response.");
        return payload;
    }

    function controlHeaders() {
        const headers = { "Content-Type": "application/json" };
        const key = window.CUBIX_API_KEY || document.querySelector('meta[name="cubix-api-key"]')?.content || "";
        if (key) headers["X-Cubix-Key"] = key;
        return headers;
    }

    window.CubeAPI = Object.freeze({
        status: () => request("/api/status"),
        validateCube: cube => request("/api/validate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ cube }) }),
        validateMosaic: cube => request("/api/mosaic/validate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ cube }) }),
        startRobot: payload => request("/api/start", { method: "POST", headers: controlHeaders(), body: JSON.stringify(payload) }),
        startMosaic: payload => request("/api/mosaic/start", { method: "POST", headers: controlHeaders(), body: JSON.stringify(payload) }),
        pauseRobot: paused => request("/api/pause", { method: "POST", headers: controlHeaders(), body: JSON.stringify({ paused }) }),
        stopRobot: () => request("/api/stop", { method: "POST", headers: controlHeaders(), body: "{}" }),
        scanFace: (image, face) => {
            const form = new FormData();
            form.append("image", image, `${face.toLowerCase()}-face.jpg`);
            form.append("face", face);
            return request("/api/cube/scan", { method: "POST", body: form });
        }
    });
})();

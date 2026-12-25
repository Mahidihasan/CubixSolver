import "./devHelper.css";

// Isolated fixture tool; remove this module and its stylesheet to remove it.
    const fixtures = {
        SOLVED: "R".repeat(9) + "O".repeat(9) + "W".repeat(9) + "Y".repeat(9) + "G".repeat(9) + "B".repeat(9),
        SINGLE_U: "RRRRRRRRROOOOOOOOOGWWGWWGWWBYYBYYBYYYGGYGGYGGWBBWBBWBB",
        MULTI: "YOBWRGYGWWORWOYGOBWBGYWBOBYBOWRYRRRBGROWGWOYRGGYBBGOYR",
        STRIPE: "RRROROOROOOORORRORWWWYWYYWYYYYWYWWYWGGGBGBBGBBBBGBGGBG"
    };
    const valid = /[^ROWYGB]/g;
    const wrap = document.createElement("div");
    wrap.className = "dev-helper";
    wrap.innerHTML = `
        <button class="dev-helper-fab" type="button" aria-expanded="false" aria-controls="devHelperDrawer">Dev Helper</button>
        <section class="dev-helper-drawer" id="devHelperDrawer" aria-label="Developer cube fixtures" hidden>
            <header><div><strong>Dev Helper</strong><small>Facelet fixtures · API only</small></div><button class="dev-helper-close" type="button" aria-label="Close helper">×</button></header>
            <label for="devFacelets">Manual string <span id="devLength">0 / 54</span></label>
            <textarea id="devFacelets" rows="3" maxlength="54" spellcheck="false" autocomplete="off" placeholder="Paste up to 54 facelets"></textarea>
            <div class="dev-helper-fixtures" aria-label="Quick fixtures"></div>
            <div class="dev-helper-actions">
                <button type="button" data-action="apply">Apply to UI</button>
                <button type="button" data-action="copy">Copy manual cube string</button>
                <button type="button" data-action="validate">Validate API</button>
                <button type="button" data-action="clear">Clear</button>
            </div>
            <output id="devHelperResult" aria-live="polite">Choose a fixture or paste a facelet string.</output>
        </section>`;
    document.body.append(wrap);

    const fab = wrap.querySelector(".dev-helper-fab");
    const drawer = wrap.querySelector(".dev-helper-drawer");
    const input = wrap.querySelector("#devFacelets");
    const length = wrap.querySelector("#devLength");
    const output = wrap.querySelector("#devHelperResult");
    const setOutput = (text, error = false) => { output.textContent = text; output.classList.toggle("error", error); };
    const updateLength = () => { length.textContent = `${input.value.length} / 54`; };
    const setFixture = name => { input.value = fixtures[name]; updateLength(); setOutput(`${name} loaded (${input.value.length} characters).`); };
    Object.keys(fixtures).forEach(name => {
        const button = document.createElement("button");
        button.type = "button"; button.textContent = name;
        button.addEventListener("click", () => setFixture(name));
        wrap.querySelector(".dev-helper-fixtures").append(button);
    });
    const toggle = open => {
        drawer.hidden = !open;
        fab.setAttribute("aria-expanded", String(open));
        if (open) input.focus();
    };
    fab.addEventListener("click", () => toggle(drawer.hidden));
    wrap.querySelector(".dev-helper-close").addEventListener("click", () => toggle(false));
    document.addEventListener("keydown", event => { if (event.key === "Escape" && !drawer.hidden) toggle(false); });
    input.addEventListener("input", () => {
        const raw = input.value;
        const cleaned = raw.toUpperCase().replace(valid, "").slice(0, 54);
        if (cleaned !== raw) setOutput("Input normalized to uppercase R/O/W/Y/G/B and capped at 54 characters.");
        input.value = cleaned;
        updateLength();
    });
    wrap.querySelector('[data-action="apply"]').addEventListener("click", () => {
        let response = { ok: false, message: "The app did not receive the fixture." };
        window.dispatchEvent(new CustomEvent("cubix:apply-facelets", {
            detail: { value: input.value, respond: result => { response = result; } }
        }));
        setOutput(response.message, !response.ok);
    });
    wrap.querySelector('[data-action="copy"]').addEventListener("click", async () => {
        const currentCube = [...document.querySelectorAll('#cube3d .cube-face')]
            .sort((a, b) => 'UDFBRL'.indexOf(a.dataset.face) - 'UDFBRL'.indexOf(b.dataset.face))
            .flatMap(face => [...face.querySelectorAll('.cube-sticker')].map(sticker => {
                const match = sticker.getAttribute('aria-label')?.match(/: ([ROWYGB])$/);
                return match ? match[1] : '?';
            })).join('');
        if (currentCube.length !== 54 || currentCube.includes('?')) {
            return setOutput(`Manual cube needs all 54 stickers filled; found ${currentCube.length} stickers.`, true);
        }
        try {
            await navigator.clipboard.writeText(currentCube);
            setOutput("Copied the current manual cube string (54 facelets).");
        } catch {
            input.value = currentCube; updateLength(); input.focus(); input.select();
            const copied = document.execCommand("copy");
            setOutput(copied ? "Copied the current manual cube string (54 facelets)." : "Clipboard access was denied.", !copied);
        }
    });
    wrap.querySelector('[data-action="clear"]').addEventListener("click", () => {
        input.value = ""; updateLength(); setOutput("Input cleared."); input.focus();
    });
    wrap.querySelector('[data-action="validate"]').addEventListener("click", async event => {
        const button = event.currentTarget;
        button.disabled = true;
        setOutput("Sending POST /api/validate …");
        try {
            const response = await fetch("/api/validate", {
                method: "POST", cache: "no-store",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ cube: input.value })
            });
            const payload = await response.json().catch(() => ({}));
            const details = [
                `HTTP ${response.status}`,
                `returncode: ${payload.returncode ?? "—"}`,
                `replay_failed: ${payload.replay_failed ?? "—"}`,
                JSON.stringify(payload, null, 2)
            ].join("\n");
            setOutput(details, !response.ok);
        } catch (error) {
            setOutput(`Request failed: ${error.message}`, true);
        } finally {
            button.disabled = false;
        }
    });

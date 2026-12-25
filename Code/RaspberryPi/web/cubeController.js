export function initializeCubeUI() {

        const faces = ['U', 'D', 'F', 'B', 'R', 'L'], faceNames = { U: 'Up', D: 'Down', F: 'Front', B: 'Back', R: 'Right', L: 'Left' }, faceColors = { U: 'R', D: 'O', F: 'W', B: 'Y', R: 'G', L: 'B' }, palette = { R: '#c41e3a', O: '#ff5800', W: '#f5f5f2', Y: '#ffd500', G: '#009b48', B: '#0051ba' }, cameraOrder = ['F', 'R', 'B', 'L', 'U', 'D'];
        const cube = Object.fromEntries(faces.map(f => [f, Array(9).fill(null)])); faces.forEach(f => cube[f][4] = faceColors[f]); const confirmed = new Set(); let active = 'U', selected = 'W', cameraStream = null, cameraDevices = [], activeCameraId = '', activeCameraFacing = 'environment', preferredFacing = 'environment', entryMode = 'manual', viewMode = 'cube', mosaicInitialized = false, rotX = -24, rotY = -35, drag = null, suppressClick = false, solvedPreview = false, capturedBlob = null, capturedUrl = null;
        const el = id => document.getElementById(id); function make(tag, cls, text) { const x = document.createElement(tag); if (cls) x.className = cls; if (text !== undefined) x.textContent = text; return x } let toastTimer; function notify(message, type = 'success') { el('toastText').textContent = message; el('toastGlyph').textContent = type === 'error' ? '!' : type === 'info' ? 'i' : '✓'; el('toast').className = 'toast visible' + (type === 'error' ? ' error' : type === 'info' ? ' info' : ''); clearTimeout(toastTimer); toastTimer = setTimeout(() => el('toast').classList.remove('visible'), 2400) }
        function invalidateSolution() { solvedPreview = false; el('solution').dataset.moves = ''; el('moveList').replaceChildren(); renderSolutionTokens([]); el('executionPanel').classList.add('hidden'); el('validationState').classList.remove('error'); el('validationState').textContent = 'Cube changed. Solve again.' }
        function colorHex(c) { return palette[c] || '#45454a' }
        function colorCount(color) { return faces.reduce((count, face) => count + cube[face].filter(sticker => sticker === color).length, 0) }
        function normalizeFacelets(value) { return String(value ?? '').trim().toUpperCase().replace(/\s+/g, '') }
        function manualDiagnostics() {
            const value = normalizeFacelets(facelets());
            const counts = Object.fromEntries(Object.keys(palette).map(color => [color, [...value].filter(sticker => sticker === color).length]));
            const centers = faces.map((face, index) => ({ face, expected: faceColors[face], actual: value[index * 9 + 4] || '—' })).filter(item => item.actual !== item.expected);
            const invalid = [...value].filter(sticker => !Object.hasOwn(palette, sticker));
            const valid = value.length === 54 && invalid.length === 0 && Object.values(counts).every(count => count === 9) && centers.length === 0;
            const countText = Object.entries(counts).map(([color, count]) => `${color} ${count}/9`).join(' · ');
            const centerText = centers.length ? `Centers: ${centers.map(item => `${item.face} needs ${item.expected} (got ${item.actual})`).join('; ')}` : 'Centers: U=R · D=O · F=W · B=Y · R=G · L=B';
            return { valid, text: `Facelets ${value.length}/54 · ${countText} · ${centerText}${invalid.length ? ` · Invalid characters: ${[...new Set(invalid)].join(' ')}` : ''}` };
        }
        function cubeTransform() { el('cube3d').style.transform = `rotateX(${rotX}deg) rotateY(${rotY}deg)` }
        function orientToFace(face) { const orientation = { U: [-90, 0], D: [90, 0], F: [0, 0], B: [0, 180], R: [0, -90], L: [0, 90] }; [rotX, rotY] = orientation[face]; }
        function drawFace(face) {
            const node = make('div', 'cube-face'); node.dataset.face = face;
            const stickers = solvedPreview ? Array(9).fill(faceColors[face]) : cube[face];
            stickers.forEach((color, i) => {
                const tile = make('button', 'cube-sticker' + (i === 4 ? ' center' : ''));
                const editable = i !== 4;
                tile.style.background = colorHex(color);
                tile.setAttribute('aria-label', `${faceNames[face]} sticker ${i + 1}${color ? ': ' + color : ''}`);
                if (editable) tile.onclick = ev => {
                    ev.stopPropagation(); if (suppressClick) return;
                    if (solvedPreview) solvedPreview = false;
                    active = face;
                    if (viewMode !== 'mosaic' && cube[face][i] !== selected && colorCount(selected) >= 9) {
                        const colorNames = { R: 'Red', O: 'Orange', W: 'White', Y: 'Yellow', G: 'Green', B: 'Blue' };
                        const message = `${colorNames[selected]} already has 9 stickers.`; render(); el('colorLimitMessage').textContent = message; return;
                    }
                    cube[face][i] = selected; confirmed.delete(face); el('colorLimitMessage').textContent = ''; invalidateSolution(); render();
                };
                else { tile.disabled = true; tile.tabIndex = -1; }
                node.append(tile);
            });
            return node;
        }
        function setViewMode(nextMode) {
            if (entryMode !== 'manual') return;
            viewMode = nextMode;
            const mosaic = viewMode === 'mosaic';
            if (mosaic) {
                if (!mosaicInitialized) {
                    faces.forEach(face => { cube[face] = Array(9).fill(null); cube[face][4] = faceColors[face]; confirmed.delete(face); });
                    solvedPreview = false; mosaicInitialized = true; invalidateSolution();
                }
                active = 'F'; rotX = -24; rotY = -35;
            }
            el('faceTitle').textContent = mosaic ? 'Mosaic design' : faceNames[active] + ' · ' + active;
            el('cubeStage').classList.remove('hidden');
            el('faceTabs').classList.remove('hidden');
            document.querySelector('.mode').classList.toggle('hidden', mosaic);
            el('cameraMode').classList.toggle('hidden', mosaic);
            el('manualHint').textContent = mosaic ? 'Choose a color, then rotate the cube and tap stickers to design your mosaic.' : 'Drag to turn · tap a tile to color it';
            const toggle = el('viewModeToggle');
            toggle.setAttribute('aria-label', mosaic ? 'Switch to cube view' : 'Switch to mosaic view');
            toggle.title = mosaic ? 'Switch to cube view' : 'Switch to mosaic view';
            toggle.setAttribute('aria-pressed', String(mosaic));
            toggle.innerHTML = mosaic
                ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2.5 9 5.1v8.8l-9 5.1-9-5.1V7.6l9-5.1Z"/><path d="m3.5 7.9 8.5 4.8 8.5-4.8M12 12.7v8.1"/></svg>'
                : '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="13" y="3" width="8" height="8" rx="1.5"/><rect x="3" y="13" width="8" height="8" rx="1.5"/><rect x="13" y="13" width="8" height="8" rx="1.5"/></svg>';
            render();
        }
        function render() { el('faceTitle').textContent = viewMode === 'mosaic' && entryMode === 'manual' ? 'Mosaic design' : faceNames[active] + ' · ' + active; el('scanFaceTitle').textContent = faceNames[active] + ' · ' + active; el('cube3d').replaceChildren(...faces.map(drawFace)); cubeTransform(); el('faceTabs').replaceChildren(); el('scanFaceTabs').replaceChildren(); faces.forEach(f => { const button = make('button', 'face-tab' + (confirmed.has(f) ? ' done' : '') + (active === f ? ' active' : '')); button.type = 'button'; button.setAttribute('aria-pressed', String(active === f)); button.setAttribute('aria-label', `${faceNames[f]} face${confirmed.has(f) ? ', confirmed' : ''}`); button.innerHTML = `<span class="face-mini">${cube[f].map(c => `<i class="face-mini-cell" style="background:${colorHex(c)}"></i>`).join('')}</span><span class="face-letter">${f}</span><span class="tick">${confirmed.has(f) ? '✓' : ''}</span>`; button.title = `${faceNames[f]}${confirmed.has(f) ? ', confirmed' : ''}`; button.onclick = () => { active = f; if (entryMode === 'manual') orientToFace(f); render() }; el('faceTabs').append(button); const scan = button.cloneNode(true); scan.onclick = () => { active = f; capturedBlob = null; el('capturePreview').classList.add('hidden'); el('analyzeCapture').disabled = true; el('retake').classList.add('hidden'); render() }; el('scanFaceTabs').append(scan) }); el('palette').replaceChildren(); Object.entries(palette).forEach(([color, hex]) => { const b = make('button', 'swatch' + (selected === color ? ' active' : '')); b.type = 'button'; b.style.setProperty('--swatch', hex); b.setAttribute('aria-label', color); b.setAttribute('aria-pressed', String(selected === color)); b.title = color; b.onclick = () => { selected = color; el('colorLimitMessage').textContent = ''; render() }; el('palette').append(b) }); el('confirmed').replaceChildren(...faces.map(f => { const wrap = make('div', 'preview-face'); wrap.append(make('span', '', f + (confirmed.has(f) ? ' ✓' : ''))); const g = make('div', 'preview-grid'); cube[f].forEach(c => { const tile = make('span', 'preview-cell'); tile.style.background = colorHex(c); g.append(tile) }); wrap.append(g); wrap.onclick = () => { active = f; render() }; return wrap })); renderColorCounts(); renderScanReview(); const diagnostic = manualDiagnostics(); el('manualDiagnostics').textContent = diagnostic.text; el('manualDiagnostics').classList.toggle('valid', diagnostic.valid); el('validate').disabled = !(entryMode === 'manual' ? allManualFacesComplete() && (viewMode === 'mosaic' || diagnostic.valid) : requireConfirmed()) || (viewMode === 'mosaic' ? !colorCountsValid() : !diagnostic.valid); el('executionPanel').classList.add('hidden') }
        el('clearFace').onclick = () => { cube[active] = Array(9).fill(null); cube[active][4] = faceColors[active]; confirmed.delete(active); invalidateSolution(); render(); notify(faceNames[active] + ' face reset', 'info') };
        function facelets() { return normalizeFacelets(faces.map(f => cube[f].map(c => c || '?').join('')).join('')) }
        function colorCountsValid() { return Object.keys(palette).every(color => colorCount(color) === 9) }
        function renderColorCounts() { el('colorCounts').replaceChildren(...Object.entries(palette).map(([color, hex]) => { const count = colorCount(color), item = make('span', 'color-count ' + (count === 9 ? 'valid' : count > 9 ? 'invalid' : '')); const swatch = make('i'); swatch.style.background = hex; item.append(swatch, document.createTextNode(`${color}: ${count}/9`)); return item })) }
        let scanReady = false;
        function renderScanReview() {
            const panel = el('scanReview');
            panel.classList.toggle('hidden', !scanReady);
            if (!scanReady) return;
            panel.replaceChildren(...faces.map(face => {
                const item = make('div', 'preview-face');
                item.append(make('strong', '', faceNames[face] + ' · ' + face));
                const grid = make('div', 'preview-grid');
                cube[face].forEach((color, index) => {
                    const cell = make('button', 'preview-cell'); cell.type = 'button'; cell.style.background = colorHex(color);
                    cell.title = `${faceNames[face]} sticker ${index + 1}: ${color}`;
                    cell.disabled = index === 4;
                    cell.onclick = () => { const choices = Object.keys(palette), at = choices.indexOf(cube[face][index]); cube[face][index] = choices[(at + 1) % choices.length]; confirmed.delete(face); invalidateSolution(); render() };
                    grid.append(cell)
                });
                item.append(grid);
                if (capturedFaces[face]) { const retake = make('button', 'icon-btn', 'Retake'); retake.type = 'button'; retake.onclick = () => { delete capturedFaces[face]; scanReady = false; confirmed.delete(face); invalidateSolution(); active = face; render(); el('faceState').textContent = `Capture the ${faceNames[face]} face again.` }; item.append(retake) }
                return item
            }))
        }
        function standardMove(move) { if (/^2[UDFBRL]$/.test(move)) return move[1] + '2'; if (/^'[UDFBRL]'$/.test(move)) return move[1] + "'"; return move }
        function renderSolutionTokens(moves, completed = 0) {
            const makeTokens = () => moves.map((move, index) => make('span', 'move-token' + (index < completed ? ' done' : index === completed ? ' current' : ''), standardMove(move)));
            el('moveList').replaceChildren(...makeTokens());
            const total = moves.length;
            el('currentMove').textContent = completed < total ? `Current move: ${standardMove(moves[completed])}` : 'Current move: —';
            el('completedMoves').textContent = `Completed: ${Math.min(completed, total)}`;
            el('remainingMoves').textContent = `Remaining: ${Math.max(0, total - completed)}`;
        }
        function allManualFacesComplete() { return faces.every(f => cube[f].every(Boolean)) }
        function canSubmitCube() { const diagnostic = manualDiagnostics(); return (entryMode === 'manual' ? allManualFacesComplete() : requireConfirmed()) && (viewMode === 'mosaic' ? colorCountsValid() : diagnostic.valid) }
        function requireConfirmed() { return faces.every(f => confirmed.has(f)) && allManualFacesComplete() }
        el('validate').onclick = async () => {
            const state = el('validationState'); state.textContent = '';
            if (!canSubmitCube()) { state.textContent = manualDiagnostics().text; notify('Check the facelet length, color counts, and centers.', 'error'); return; }
            const manualSolve = entryMode === 'manual';
            if (manualSolve) faces.forEach(face => confirmed.add(face));
            el('uploadOverlay').classList.remove('hidden'); el('uploadOverlay').setAttribute('aria-busy', 'true');
            el('uploadOverlay').querySelector('.upload-spinner').classList.remove('hidden');
            if (manualSolve) {
                faces.forEach(face => { processCubeFaces[face] = [...cube[face]]; });
                processRotX = -24; processRotY = -35; processRotZ = 0; renderProcessCube();
                el('scanOverlayMoves').classList.add('hidden'); el('scanOverlayProgress').classList.add('hidden');
                el('scanOverlaySafety').classList.add('hidden'); el('scanPlacementChecks').classList.add('hidden');
                el('scanOverlayTimer').classList.add('hidden'); el('scanOverlayRetake').classList.add('hidden');
                el('scanOverlayStart').classList.add('hidden'); el('scanOverlayStop').classList.add('hidden'); el('scanOverlayClose').classList.add('hidden');
            }
            el('uploadMessage').textContent = manualSolve ? 'Solving manual cube…' : 'Finding solution…'; el('validate').disabled = true;
            try {
                const result = viewMode === 'mosaic' ? await CubeAPI.validateMosaic(facelets()) : await CubeAPI.validateCube(facelets());
                if (!Array.isArray(result.moves) || !Number.isInteger(result.count) || result.count !== result.moves.length) throw Error('The solver returned an invalid solution response.');
                el('solution').textContent = result.count ? result.moves.map(standardMove).join(' ') : 'Solved · 0 moves';
                el('solution').dataset.moves = JSON.stringify(result.moves);
                renderSolutionTokens(result.moves); solvedPreview = viewMode !== 'mosaic'; render();
                if (manualSolve) showManualSolutionOverlay(result.moves);
                state.textContent = '';
                notify(result.count ? 'Solution ready' : 'Cube is already solved');
            } catch (error) {
                el('uploadMessage').textContent = error.message; state.textContent = error.message; notify(error.message, 'error');
            } finally {
                if (!manualSolve || !el('solution').dataset.moves) el('uploadOverlay').classList.add('hidden');
                el('uploadOverlay').setAttribute('aria-busy', 'false'); el('validate').disabled = !canSubmitCube();
            }
        };
        function mode(camera) { if (camera && viewMode === 'mosaic') return; entryMode = camera ? 'camera' : 'manual'; el('viewModeToggle').classList.remove('hidden'); el('manualPane').classList.toggle('hidden', camera); el('cameraPane').classList.toggle('hidden', !camera); el('manualMode').classList.toggle('active', !camera); el('cameraMode').classList.toggle('active', camera); el('manualMode').setAttribute('aria-selected', String(!camera)); el('cameraMode').setAttribute('aria-selected', String(camera)); if (camera) { active = cameraOrder.find(f => !capturedFaces[f]?.blob) || 'F'; render(); startCamera(false) } else { if (cameraStream) cameraStream.getTracks().forEach(track => track.stop()); cameraStream = null; el('video').srcObject = null; render() } }
        window.addEventListener('cubix:apply-facelets', event => {
            const respond = event.detail?.respond || (() => {});
            const value = normalizeFacelets(event.detail?.value);
            const counts = Object.fromEntries(Object.keys(palette).map(color => [color, [...value].filter(sticker => sticker === color).length]));
            const centerErrors = faces.map((face, index) => value[index * 9 + 4] === faceColors[face] ? null : `${face} needs ${faceColors[face]}`).filter(Boolean);
            const invalid = [...value].filter(sticker => !Object.hasOwn(palette, sticker));
            const errors = [];
            if (value.length !== 54) errors.push(`Expected 54 facelets; received ${value.length}.`);
            if (invalid.length) errors.push(`Invalid characters: ${[...new Set(invalid)].join(' ')}.`);
            const wrongCounts = Object.entries(counts).filter(([, count]) => count !== 9).map(([color, count]) => `${color} ${count}/9`);
            if (wrongCounts.length) errors.push(`Color counts: ${wrongCounts.join(' · ')}.`);
            if (centerErrors.length) errors.push(`Center mismatch: ${centerErrors.join(', ')}.`);
            if (errors.length) {
                const message = errors.join(' ');
                el('validationState').textContent = message;
                respond({ ok: false, message });
                return;
            }
            if (entryMode === 'camera') mode(false);
            if (viewMode !== 'cube') setViewMode('cube');
            faces.forEach((face, index) => { cube[face] = [...value.slice(index * 9, index * 9 + 9)]; confirmed.delete(face); });
            active = 'U'; orientToFace(active); invalidateSolution(); render();
            const message = '54 facelets applied. Review the stickers, then validate with the Pi.';
            el('validationState').textContent = message;
            respond({ ok: true, message });
        });
        el('manualMode').onclick = () => mode(false); el('cameraMode').onclick = () => mode(true);
        el('viewModeToggle').onclick = () => {
            if (entryMode === 'camera') mode(false);
            setViewMode(viewMode === 'cube' ? 'mosaic' : 'cube');
        };
        el('cubeStage').addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, moved: false }; el('cube3d').classList.add('dragging') }); el('cubeStage').addEventListener('pointermove', e => { if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (Math.abs(dx) + Math.abs(dy) > 2) drag.moved = true; rotY += dx * .7; rotX -= dy * .7; rotX = Math.max(-85, Math.min(85, rotX)); drag.x = e.clientX; drag.y = e.clientY; cubeTransform() }); el('cubeStage').addEventListener('pointerup', () => { suppressClick = Boolean(drag && drag.moved); drag = null; el('cube3d').classList.remove('dragging'); if (suppressClick) setTimeout(() => suppressClick = false, 0) }); el('cubeStage').addEventListener('pointercancel', () => { drag = null; el('cube3d').classList.remove('dragging') });
        async function listCameras() { try { cameraDevices = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput'); const track = cameraStream && cameraStream.getVideoTracks()[0]; activeCameraId = track && track.getSettings ? track.getSettings().deviceId || '' : ''; const settings = track && track.getSettings ? track.getSettings() : {}; activeCameraFacing = settings.facingMode || (track && /front|user|facetime/i.test(track.label) ? 'user' : 'environment') } catch (e) { cameraDevices = [] } }
        async function startCamera(switchCamera = false) { try { if (!window.isSecureContext) throw Error('Camera access requires HTTPS or localhost.'); if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw Error('Camera access is unavailable in this browser.'); let target = null; if (switchCamera && cameraDevices.length) { const current = cameraDevices.findIndex(d => d.deviceId === activeCameraId); target = cameraDevices[(current + 1) % cameraDevices.length] } if (cameraStream) cameraStream.getTracks().forEach(t => t.stop()); const video = target ? { deviceId: { exact: target.deviceId } } : { facingMode: { ideal: preferredFacing } }; cameraStream = await navigator.mediaDevices.getUserMedia({ video, audio: false }); el('video').srcObject = cameraStream; await el('video').play(); await listCameras(); el('faceState').textContent = `Camera ready. Capture the ${faceNames[active]} face.` } catch (e) { el('faceState').textContent = 'Camera unavailable: ' + e.message; notify(e.message, 'error') } }
        el('capture').onclick = async () => { const v = el('video'); if (!v.videoWidth) { el('faceState').textContent = 'Start the camera before capturing.'; return } const canvas = document.createElement('canvas'); canvas.width = v.videoWidth; canvas.height = v.videoHeight; canvas.getContext('2d').drawImage(v, 0, 0); capturedBlob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', .92)); if (!capturedBlob) { el('faceState').textContent = 'Could not capture this frame. Please try again.'; return } if (capturedUrl) URL.revokeObjectURL(capturedUrl); capturedUrl = URL.createObjectURL(capturedBlob); el('capturePreview').src = capturedUrl; el('capturePreview').classList.remove('hidden'); el('analyzeCapture').disabled = false; el('retake').classList.remove('hidden'); el('faceState').textContent = `Image captured for ${faceNames[active]}. Send it to the Pi for sticker recognition.` };
        el('retake').onclick = () => { capturedBlob = null; el('capturePreview').classList.add('hidden'); el('analyzeCapture').disabled = true; el('retake').classList.add('hidden'); el('faceState').textContent = 'Capture this face again when ready.' };
        let runStartedAt = null, scanRunPendingReset = false, overlaySolveComplete = false; function updateTimer() { if (runStartedAt === null) return; const seconds = Math.floor((Date.now() - runStartedAt) / 1000), mm = String(Math.floor(seconds / 60)).padStart(2, '0'), ss = String(Math.floor(seconds % 60)).padStart(2, '0'), value = 'Solve time · ' + mm + ':' + ss; el('solveTimer').textContent = value; el('scanOverlayTimer').textContent = value; }
        function lowSignal(s, device) { const quality = s[`${device}_signal_quality`] ?? s[`${device}_signal_strength`] ?? s[`${device}_rssi`] ?? (device === 'pi' ? (s.signal_quality ?? s.rssi) : undefined); return typeof quality === 'number' ? quality < 0 ? quality <= -75 : quality < 30 : typeof quality === 'string' && /low|weak|poor/i.test(quality) }
        async function refreshStatus() {
            const setText = (id, value) => { const node = el(id); if (node) node.textContent = value; };
            const setBadge = (dotId, textId, name, tone, detail) => {
                el(dotId).className = `dot ${tone}`;
                el(dotId === 'piDot' ? 'overlayPiDot' : 'overlayMegaDot').className = `dot ${tone}`;
                setText(textId, name);
                el(textId).parentElement.title = `${name}: ${detail}`;
                el(textId).parentElement.setAttribute('aria-label', `${name}: ${detail}`);
            };
            try {
                const s = await CubeAPI.status();
                const piTone = s.pi_error || s.internal_error ? 'error' : lowSignal(s, 'pi') ? 'weak' : 'ready';
                const piDetail = piTone === 'error' ? 'Internal error' : piTone === 'weak' ? 'Weak signal' : 'Online';
                setBadge('piDot', 'piText', 'Pi', piTone, piDetail);
                setText('overlayPiState', piDetail);
                const megaOffline = s.mega === 'DISCONNECTED';
                const megaError = !megaOffline && (s.mega === 'ERROR' || s.phase === 'error');
                const megaWeak = !megaOffline && !megaError && lowSignal(s, 'mega');
                const megaTone = megaOffline ? 'bad' : megaError ? 'error' : megaWeak ? 'weak' : 'ready';
                const megaDetail = megaOffline ? 'Disconnected' : megaError ? 'Internal error' : megaWeak ? 'Weak signal' : 'Online';
                setBadge('megaDot', 'megaText', 'Mega', megaTone, megaDetail);
                const megaLabel = s.mega === 'READY' ? (s.calibration_ready ? 'Ready' : 'Not configured') : s.mega === 'INHIBITED' ? 'Inhibited' : s.mega === 'BUSY' ? 'Busy' : 'Disconnected';
                setText('overlayMegaState', megaLabel);
                setText('overlayCalibration', s.calibration_ready ? 'Ready' : 'Not configured');
                setText('overlayPhase', (s.phase || 'idle').replace(/^./, c => c.toUpperCase()));
                const activeRun = ['running', 'paused', 'stopping'].includes(s.phase);
                const moves = JSON.parse(el('solution').dataset.moves || '[]');
                if (el('runOverlay') && !el('runOverlay').classList.contains('hidden') && ['running', 'paused', 'stopping'].includes(s.phase)) { el('runDialogPause').textContent = s.phase === 'paused' ? 'Resume' : 'Pause'; el('runDialogMessage').textContent = s.phase === 'paused' ? 'Paused after the current move.' : s.phase === 'stopping' ? 'Stop requested. Waiting for the machine…' : 'Machine is running.'; }
                el('stop').disabled = !activeRun;
                const scanControlsReady = Boolean(el('solution').dataset.moves) && !el('uploadOverlay').classList.contains('hidden');
                const scanRunComplete = overlaySolveComplete;
                const overlayChecksMissing = scanControlsReady && !placementChecksComplete();
                const startUnavailable = activeRun || overlayChecksMissing || !s.can_start || s.mega !== 'READY' || !s.calibration_ready || !el('solution').dataset.moves;
                const startReason = activeRun ? 'Solver is running' : overlayChecksMissing ? 'Complete all setup checks to start' : !el('solution').dataset.moves ? 'No solution is ready' : s.mega !== 'READY' ? `Mega ${s.mega === 'DISCONNECTED' ? 'disconnected' : 'not ready'}` : !s.calibration_ready ? 'Set calibration before starting' : !s.can_start ? 'Inspect the machine and restart the Pi service' : 'Start solver';
                el('start').disabled = startUnavailable;
                el('scanOverlayStart').classList.toggle('hidden', !scanControlsReady || activeRun || scanRunComplete);
                el('scanOverlayStart').disabled = startUnavailable;
                el('scanOverlayStart').title = startReason;
                el('scanOverlayStop').classList.toggle('hidden', !scanControlsReady || scanRunComplete);
                el('scanOverlayStop').disabled = !activeRun;
                el('scanOverlayClose').classList.toggle('hidden', activeRun);
                el('scanOverlayAgain').classList.toggle('hidden', !scanControlsReady || !scanRunComplete);
                if (scanControlsReady && activeRun) {
                    const count = Math.max(0, Number(s.completed) || 0);
                    const completedMove = moves[count - 1];
                    if (count > lastProcessMoveIndex && completedMove) animateProcessMove(completedMove, count);
                    const nextMove = moves[count];
                    el('uploadMessage').textContent = s.phase === 'stopping' ? 'Stop requested…' : s.phase === 'paused' ? 'Paused.' : nextMove ? `Running ${count} of ${s.total || moves.length} moves · ${standardMove(nextMove)}` : `Running ${count} of ${s.total || moves.length} moves…`;
                    el('scanOverlayMoves').textContent = nextMove ? `Move ${Math.min(count + 1, moves.length)} / ${moves.length} · ${standardMove(nextMove)}` : `Moves · ${Math.min(count, moves.length)} / ${moves.length}`;
                } else if (scanControlsReady && startUnavailable) {
                    el('uploadMessage').textContent = startReason;
                }
                const displayedCompleted = activeRun || scanRunPendingReset ? Math.max(0, Number(s.completed) || 0) : 0;
                const completed = Math.min(displayedCompleted, moves.length);
                const totalMoves = Math.max(0, Number(s.total) || 0);
                const reportedCompleted = Math.max(0, Number(s.completed) || 0);
                setText('overlayProgressText', `${Math.min(reportedCompleted, totalMoves)} / ${totalMoves}`);
                el('overlayProgressBar').style.width = totalMoves ? `${Math.min(100, 100 * reportedCompleted / totalMoves)}%` : '0%';
                const overlayPercent = totalMoves && (activeRun || scanRunPendingReset) ? Math.min(100, Math.round(100 * reportedCompleted / totalMoves)) : 0;
                el('scanOverlayProgressBar').style.width = `${overlayPercent}%`;
                el('scanOverlayProgress').setAttribute('aria-valuenow', String(overlayPercent));
                renderSolutionTokens(moves, completed);
                if (runStartedAt !== null) {
                    updateTimer();
                    if (!activeRun) {
                        runEndedAt = Date.now();
                        const elapsed = Math.floor((runEndedAt - runStartedAt) / 1000);
                        const timeText = `Solve time · ${String(Math.floor(elapsed / 60)).padStart(2, '0')}:${String(elapsed % 60).padStart(2, '0')}`;
                        el('scanOverlayTimer').textContent = timeText;
                        if (s.phase === 'complete') {
                            overlaySolveComplete = true;
                            el('runDialogTime').textContent = timeText; el('runDialogTime').classList.remove('hidden');
                            el('runDialogMessage').textContent = 'Cube solved.';
                            el('runDialogPause').classList.add('hidden'); el('runDialogStop').classList.add('hidden'); el('runDialogClose').classList.remove('hidden');
                            if (!el('uploadOverlay').classList.contains('hidden')) el('uploadMessage').textContent = 'Solve complete.';
                            if (entryMode === 'camera') {
                                scanRunPendingReset = false;
                                el('scanOverlayMoves').textContent = 'Solved';
                                el('scanOverlayMoves').classList.remove('hidden');
                                el('uploadMessage').textContent = 'Solve complete. Start again to scan another cube.';
                                el('uploadOverlay').setAttribute('aria-busy', 'false');
                                el('uploadOverlay').classList.remove('hidden');
                                el('scanOverlayClose').classList.remove('hidden');
                                el('scanOverlayAgain').dataset.resetMode = 'camera';
                                el('scanOverlayAgain').classList.remove('hidden');
                                el('runState').textContent = 'Solve complete';
                                notify('Solve complete. Start again to scan another cube.');
                            } else {
                                if (viewMode === 'mosaic') faces.forEach(face => { processCubeFaces[face] = [...cube[face]]; });
                                else faces.forEach(face => { processCubeFaces[face] = Array(9).fill(faceColors[face]); });
                                processRotX = -24; processRotY = -35; processRotZ = 0; renderProcessCube();
                                el('scanOverlayMoves').textContent = 'Solved';
                                el('scanOverlayStart').classList.add('hidden');
                                el('scanOverlayStop').classList.add('hidden');
                                el('scanOverlayClose').classList.remove('hidden');
                                el('scanOverlayAgain').dataset.resetMode = 'manual';
                                el('scanOverlayAgain').classList.remove('hidden');
                                el('uploadMessage').textContent = 'Cube solved. Start again to enter a new cube.';
                            }
                        } else {
                            el('runDialogMessage').textContent = s.error || 'Machine stopped.';
                            el('runDialogPause').classList.add('hidden'); el('runDialogStop').classList.add('hidden'); el('runDialogClose').classList.remove('hidden');
                            if (!el('uploadOverlay').classList.contains('hidden')) el('uploadMessage').textContent = s.error || 'Machine stopped.';
                        }
                        el('scanOverlayStop').classList.add('hidden'); runStartedAt = null;
                    }
                }
                if (s.total) {
                    const percent = Math.min(100, 100 * s.completed / s.total);
                    el('progress').style.width = percent + '%';
                    el('progressText').textContent = `${s.completed}/${s.total} · ${Math.round(percent)}%`;
                    el('runState').textContent = s.phase === 'complete' ? 'Complete · physical state not sensed' : s.phase === 'error' || s.phase === 'stopped' ? s.error : activeRun ? s.phase : '';
                }
            } catch (e) {
                const unavailable = e.message.startsWith('Cannot reach');
                const tone = unavailable ? 'bad' : 'error';
                const detail = unavailable ? 'Disconnected' : 'Internal error';
                setBadge('piDot', 'piText', 'Pi', tone, detail);
                setBadge('megaDot', 'megaText', 'Mega', 'bad', 'Disconnected');
                setText('overlayPiState', detail); setText('overlayMegaState', 'Disconnected');
                setText('overlayCalibration', 'Unknown'); setText('overlayPhase', 'Unavailable');
            }
        }
        document.querySelectorAll('.placement').forEach(x => x.onchange = refreshStatus); el('start').onclick = async () => { if (!requireConfirmed() || !colorCountsValid() || !el('solution').dataset.moves) return; if (![...document.querySelectorAll('.placement')].every(x => x.checked)) return; if (!confirm('Run this solution? Keep clear of the machine.')) return; try { const result = await CubeAPI.startRobot({ cube: facelets(), confirmed_faces: faces, placement: true, confirm_execution: true }); runStartedAt = Date.now(); updateTimer(); el('runState').textContent = `Running ${result.total} moves`; refreshStatus() } catch (e) { runStartedAt = null; el('solveTimer').textContent = 'Solve time · 00:00'; el('runState').textContent = e.message; refreshStatus() } }; el('stop').onclick = async () => { try { await CubeAPI.stopRobot(); el('runState').textContent = 'Stop requested'; refreshStatus() } catch (e) { el('runState').textContent = e.message } };
        const capturedFaces = {};
        let analyzingCapturedFaces = false;
        let retakeFace = null;
        const processCubeFaces = {};
        function resetScanSession() {
            Object.keys(capturedFaces).forEach(face => delete capturedFaces[face]);
            Object.keys(processCubeFaces).forEach(face => delete processCubeFaces[face]);
            faces.forEach(face => { cube[face] = Array(9).fill(null); cube[face][4] = faceColors[face]; confirmed.delete(face); });
            active = 'F'; capturedBlob = null; scanReady = false; solvedPreview = false; retakeFace = null;
            el('solution').dataset.moves = ''; el('solution').textContent = ''; el('moveList').replaceChildren();
            el('executionPanel').classList.add('hidden');
            el('analyzeCapture').querySelector('span').textContent = 'Analyze';
            el('capturePreview').removeAttribute('src'); el('capturePreview').classList.add('hidden');
            el('retake').classList.add('hidden');
            el('scanOverlayMoves').textContent = ''; el('scanOverlayMoves').classList.add('hidden');
            el('scanOverlayProgress').classList.add('hidden'); el('scanOverlaySafety').classList.add('hidden');
            el('scanOverlayTimer').textContent = 'Solve time · 00:00'; el('scanOverlayTimer').classList.add('hidden');
            el('scanPlacementChecks').classList.add('hidden');
            document.querySelectorAll('.scan-placement').forEach(check => { check.checked = false; });
            el('scanOverlayRetake').classList.add('hidden'); el('scanOverlayStart').classList.add('hidden'); el('scanOverlayStop').classList.add('hidden'); el('scanOverlayAgain').classList.add('hidden');
            el('scanOverlayClose').classList.add('hidden');
            el('uploadOverlay').classList.add('hidden');
            el('solveTimer').textContent = 'Solve time · 00:00';
            render(); renderProcessCube();
            el('faceState').textContent = 'Solve complete. Scan reset; capture six faces to begin again.';
        }
        function resetManualSession() {
            faces.forEach(face => { cube[face] = Array(9).fill(null); cube[face][4] = faceColors[face]; confirmed.delete(face); processCubeFaces[face] = [...cube[face]]; });
            active = 'U'; solvedPreview = false;
            el('solution').dataset.moves = ''; el('solution').textContent = ''; el('moveList').replaceChildren();
            el('executionPanel').classList.add('hidden');
            el('scanOverlayMoves').textContent = ''; el('scanOverlayMoves').classList.add('hidden');
            el('scanOverlayProgress').classList.add('hidden'); el('scanOverlaySafety').classList.add('hidden');
            el('scanOverlayTimer').textContent = 'Solve time · 00:00'; el('scanOverlayTimer').classList.add('hidden');
            document.querySelectorAll('.scan-placement').forEach(check => { check.checked = false; });
            el('scanOverlayAgain').classList.add('hidden'); el('scanOverlayClose').classList.add('hidden');
            el('uploadOverlay').classList.add('hidden'); el('uploadOverlay').setAttribute('aria-busy', 'false');
            el('faceState').textContent = 'Cube reset. Enter the next cube to begin.';
            render(); renderProcessCube();
        }
        let processRotX = -24, processRotY = -35, processRotZ = 0, processDrag = null, lastProcessMoveIndex = -1;
        function placementChecksComplete() {
            const overlayOpen = !el('uploadOverlay').classList.contains('hidden');
            const selector = overlayOpen || entryMode === 'camera' ? '#scanPlacementChecks .scan-placement' : '#placementChecks .placement';
            return [...document.querySelectorAll(selector)].every(check => check.checked);
        }
        function showManualSolutionOverlay(moves) {
            overlaySolveComplete = false;
            faces.forEach(face => { processCubeFaces[face] = viewMode === 'mosaic' ? Array(9).fill(faceColors[face]) : [...cube[face]]; });
            processRotX = -24; processRotY = -35; processRotZ = 0; renderProcessCube();
            document.querySelectorAll('.scan-placement').forEach(check => { check.checked = false; });
            el('scanOverlayMoves').textContent = `Solution · ${moves.length} moves`;
            el('scanOverlayMoves').classList.remove('hidden');
            el('scanOverlayProgress').classList.remove('hidden');
            el('scanOverlaySafety').classList.remove('hidden');
            el('scanPlacementChecks').classList.remove('hidden');
            el('scanOverlayTimer').textContent = 'Solve time · 00:00'; el('scanOverlayTimer').classList.add('hidden');
            el('scanOverlayRetake').classList.add('hidden');
            el('scanOverlayStart').classList.remove('hidden');
            el('scanOverlayStop').classList.remove('hidden');
            el('scanOverlayClose').classList.remove('hidden');
            el('uploadOverlay').querySelector('.upload-spinner').classList.add('hidden');
            el('uploadOverlay').setAttribute('aria-busy', 'false');
            el('uploadMessage').textContent = 'Manual cube ready';
            el('uploadOverlay').classList.remove('hidden');
            refreshStatus();
        }
        function updateAnalyzeAvailability() {
            el('analyzeCapture').disabled = analyzingCapturedFaces || (!scanReady && !faces.every(f => capturedFaces[f]?.blob));
        }
        function setScanStep(step) {
            const messages = { transfer: 'Sending six face images to the Pi…', recognize: 'Recognizing sticker colors…', assemble: 'Building the cube configuration…', solve: 'Finding a solution…' };
            el('uploadMessage').textContent = messages[step] || 'Processing cube…';
        }
        function renderProcessCube() {
            el('processCube3d').replaceChildren(...faces.map(face => {
                const side = make('div', 'cube-face'); side.dataset.face = face;
                const stickers = processCubeFaces[face] || Array(9).fill(null);
                stickers.forEach(color => { const tile = make('span', 'cube-sticker'); tile.style.background = color ? colorHex(color) : '#f5f5f2'; side.append(tile); });
                return side;
            }));
            el('processCube3d').style.transform = `rotateX(${processRotX}deg) rotateY(${processRotY}deg) rotateZ(${processRotZ}deg)`;
        }
        function animateProcessMove(move, completedIndex) {
            if (!move || completedIndex <= lastProcessMoveIndex) return;
            lastProcessMoveIndex = completedIndex;
            const face = move.replace(/[^UDFBRL]/g, '');
            const turns = move.includes('2') ? 2 : 1;
            const direction = move.includes("'") ? -1 : 1;
            const axis = { U: 'y', D: 'y', F: 'z', B: 'z', R: 'x', L: 'x' }[face];
            if (!axis) return;
            const delta = 90 * turns * direction * (face === 'D' || face === 'B' || face === 'L' ? -1 : 1);
            if (axis === 'x') processRotX += delta;
            if (axis === 'y') processRotY += delta;
            if (axis === 'z') processRotZ += delta;
            const node = el('processCube3d');
            node.style.transition = 'transform 420ms cubic-bezier(.2,.75,.25,1)';
            node.style.transform = `rotateX(${processRotX}deg) rotateY(${processRotY}deg) rotateZ(${processRotZ}deg)`;
            setTimeout(() => { node.style.transition = ''; }, 460);
        }
        const processCubeStage = el('processCubeStage');
        processCubeStage.addEventListener('pointerdown', event => {
            processDrag = { x: event.clientX, y: event.clientY, id: event.pointerId };
            processCubeStage.setPointerCapture(event.pointerId);
            processCubeStage.classList.add('dragging');
        });
        processCubeStage.addEventListener('pointermove', event => {
            if (!processDrag || processDrag.id !== event.pointerId) return;
            processRotY += (event.clientX - processDrag.x) * .7;
            processRotX = Math.max(-85, Math.min(85, processRotX - (event.clientY - processDrag.y) * .7));
            processDrag.x = event.clientX; processDrag.y = event.clientY;
            el('processCube3d').style.transform = `rotateX(${processRotX}deg) rotateY(${processRotY}deg) rotateZ(${processRotZ}deg)`;
        });
        const endProcessCubeDrag = () => { processDrag = null; processCubeStage.classList.remove('dragging'); };
        processCubeStage.addEventListener('pointerup', endProcessCubeDrag);
        processCubeStage.addEventListener('pointercancel', endProcessCubeDrag);
        function updateCameraPreview(face) {
            const capture = capturedFaces[face], preview = el('cameraPreview'), wrap = el('cameraWrap');
            if (capture) {
                preview.src = capture.fullPreview || capture.preview;
                preview.classList.remove('hidden'); wrap.classList.add('showing-preview'); el('capture').disabled = Boolean(capture.blob)
            } else {
                preview.removeAttribute('src'); preview.classList.add('hidden'); wrap.classList.remove('showing-preview'); el('capture').disabled = false
            }
        }
        const renderWithScanThumbnails = render;
        render = function () {
            renderWithScanThumbnails();
            el('scanFaceTabs').replaceChildren(...faces.map(f => {
                const tab = make('button', 'face-tab scan-face-tab' + (active === f ? ' active' : '') + (confirmed.has(f) ? ' done' : ''));
                tab.type = 'button'; tab.setAttribute('aria-pressed', String(active === f)); tab.setAttribute('aria-label', `${faceNames[f]}${capturedFaces[f] ? ', captured' : ', not captured'}`);
                if (capturedFaces[f]) {
                    const thumb = make('img', 'scan-face-thumb'); thumb.src = capturedFaces[f].preview; thumb.alt = `${faceNames[f]} captured`;
                    thumb.width = 30; thumb.height = 30; thumb.loading = 'eager';
                    tab.append(thumb)
                } else {
                    const empty = make('span', 'scan-face-empty'); empty.setAttribute('aria-hidden', 'true'); tab.append(empty)
                }
                tab.append(make('span', 'face-letter', f), make('span', 'tick', capturedFaces[f] ? '✓' : ''));
                tab.title = `${faceNames[f]}${capturedFaces[f] ? ', captured' : ''}${confirmed.has(f) ? ', confirmed' : ''}`;
                tab.onclick = () => {
                    active = f; capturedBlob = capturedFaces[f]?.blob || null;
                    el('capturePreview').classList.add('hidden'); el('analyzeCapture').disabled = !capturedBlob;
                    el('retake').classList.toggle('hidden', !capturedBlob); render()
                };
                return tab
            }))
            updateCameraPreview(active)
            updateAnalyzeAvailability()
        };
        el('capture').onclick = async () => {
            const button = el('capture'); button.disabled = true;
            try {
                const video = el('video');
                if (!video.videoWidth || !video.videoHeight) throw Error('Camera is still starting. Wait for the live picture, then capture again.');
                const face = active, canvas = document.createElement('canvas');
                const side = Math.min(video.videoWidth, video.videoHeight) * .78;
                const sx = (video.videoWidth - side) / 2, sy = (video.videoHeight - side) / 2;
                canvas.width = Math.round(side); canvas.height = Math.round(side);
                const context = canvas.getContext('2d');
                if (!context) throw Error('Could not prepare the camera image.');
                context.drawImage(video, sx, sy, side, side, 0, 0, canvas.width, canvas.height);
                const previewCanvas = document.createElement('canvas');
                const scale = Math.min(1, 96 / Math.max(canvas.width, canvas.height));
                previewCanvas.width = Math.max(1, Math.round(canvas.width * scale));
                previewCanvas.height = Math.max(1, Math.round(canvas.height * scale));
                previewCanvas.getContext('2d').drawImage(canvas, 0, 0, previewCanvas.width, previewCanvas.height);
                capturedFaces[face] = { blob: null, preview: previewCanvas.toDataURL('image/jpeg', .7) };
                render();
                const data = canvas.toDataURL('image/jpeg', .92), encoded = data.slice(data.indexOf(',') + 1);
                capturedFaces[face].fullPreview = data;
                const binary = atob(encoded), bytes = new Uint8Array(binary.length);
                for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
                capturedBlob = new Blob([bytes], { type: 'image/jpeg' });
                capturedFaces[face].blob = capturedBlob;
                const nextFace = cameraOrder.find(f => !capturedFaces[f]?.blob);
                active = nextFace || face;
                capturedBlob = capturedFaces[active]?.blob || null;
                el('retake').classList.toggle('hidden', !capturedBlob);
                render();
                el('faceState').textContent = nextFace
                    ? `${faceNames[face]} captured. Capture the ${faceNames[nextFace]} face next; tap any saved face to review or retake it.`
                    : 'All six faces captured. Tap any saved face to review or retake it, or analyze the cube on Pi.'
            } catch (error) {
                el('faceState').textContent = `Capture failed: ${error.message}`;
            } finally {
                button.disabled = Boolean(capturedFaces[active]?.blob)
            }
        };
        el('retake').onclick = () => {
            if (capturedFaces[active]) delete capturedFaces[active];
            capturedBlob = null; el('capturePreview').classList.add('hidden'); el('analyzeCapture').disabled = true;
            el('retake').classList.add('hidden'); render(); el('faceState').textContent = 'Capture this face again when ready.'
        };
        async function validateScanCube() {
            overlaySolveComplete = false;
            setScanStep('solve');
            el('scanOverlayMoves').classList.add('hidden');
            const solution = await CubeAPI.validateCube(facelets());
            if (!Array.isArray(solution.moves) || !Number.isInteger(solution.count) || solution.count !== solution.moves.length) throw Error('The Pi returned an invalid solution response.');
            el('solution').textContent = solution.count ? solution.moves.map(standardMove).join(' ') : 'Solved · 0 moves';
            el('solution').dataset.moves = JSON.stringify(solution.moves);
            renderSolutionTokens(solution.moves); solvedPreview = true; render();
            el('scanOverlayMoves').textContent = `Solution · ${solution.count} moves`;
            el('scanOverlayMoves').classList.remove('hidden');
            el('scanOverlayProgress').classList.remove('hidden');
            el('scanOverlaySafety').classList.remove('hidden');
            el('scanPlacementChecks').classList.remove('hidden');
            el('scanOverlayStart').classList.remove('hidden'); el('scanOverlayStart').disabled = true;
            el('scanOverlayClose').classList.remove('hidden');
            el('uploadOverlay').querySelector('.upload-spinner').classList.add('hidden');
            el('uploadOverlay').setAttribute('aria-busy', 'false');
            el('uploadMessage').textContent = 'Cube detected · ready';
            el('faceState').textContent = 'Detected configuration is shown in the overlay and review below.';
            notify(solution.count ? 'Cube detected · solution ready' : 'Cube is already solved');
            refreshStatus();
        }
        el('analyzeCapture').onclick = async () => {
            if ((!faces.every(f => capturedFaces[f]?.blob) && !scanReady) || analyzingCapturedFaces) return;
            analyzingCapturedFaces = true; updateAnalyzeAvailability();
            el('uploadOverlay').classList.remove('hidden');
            el('uploadOverlay').setAttribute('aria-busy', 'true');
            el('uploadOverlay').querySelector('.upload-spinner').classList.remove('hidden');
            el('scanOverlayMoves').classList.add('hidden'); el('scanOverlayProgress').classList.add('hidden'); el('scanOverlaySafety').classList.add('hidden'); el('scanPlacementChecks').classList.add('hidden');
            el('scanOverlayRetake').classList.add('hidden'); el('scanOverlayStart').classList.add('hidden');
            el('scanOverlayStop').classList.add('hidden'); el('scanOverlayClose').classList.add('hidden');
            try {
                if (scanReady) {
                    faces.forEach(face => { processCubeFaces[face] = [...cube[face]]; }); renderProcessCube();
                    await validateScanCube();
                    return;
                }
                const scannedFaces = {};
                Object.keys(processCubeFaces).forEach(face => delete processCubeFaces[face]); renderProcessCube();
                setScanStep('transfer');
                for (const face of cameraOrder) {
                    el('uploadMessage').textContent = `Reading ${faceNames[face]} face…`;
                    const result = await CubeAPI.scanFace(capturedFaces[face].blob, face);
                    if (result.face !== face || !Array.isArray(result.stickers) || result.stickers.length !== 9 || result.stickers.some(color => !Object.hasOwn(palette, color)) || result.stickers[4] !== faceColors[face]) {
                        const error = Error(`The Pi could not identify the ${faceNames[face]} face clearly. Retake it and try again.`);
                        error.retake = true; error.face = face; throw error;
                    }
                    scannedFaces[face] = result.stickers;
                    processCubeFaces[face] = result.stickers; renderProcessCube();
                }
                setScanStep('assemble');
                faces.forEach(face => { cube[face] = scannedFaces[face]; confirmed.add(face) });
                invalidateSolution(); scanReady = true; render();
                await validateScanCube();
            } catch (error) {
                el('uploadOverlay').querySelector('.upload-spinner').classList.add('hidden');
                el('scanOverlayClose').classList.remove('hidden');
                if (error.retake && faces.includes(error.face)) {
                    retakeFace = error.face; delete capturedFaces[retakeFace];
                    scanReady = false; invalidateSolution();
                    Object.keys(processCubeFaces).forEach(face => delete processCubeFaces[face]); renderProcessCube();
                    el('scanOverlayRetake').classList.remove('hidden');
                    el('uploadMessage').textContent = `${error.message} Tap ↻ to retake.`;
                    el('faceState').textContent = `${error.message} Your other five captures are saved.`;
                    notify(`${faceNames[retakeFace]} face needs a retake`, 'error');
                } else {
                    el('uploadMessage').textContent = error.message;
                    notify(error.message, 'error');
                }
            } finally {
                analyzingCapturedFaces = false; el('uploadOverlay').setAttribute('aria-busy', 'false'); updateAnalyzeAvailability(); refreshStatus();
            }
        };
        el('scanOverlayRetake').onclick = () => {
            el('uploadOverlay').classList.add('hidden');
            if (!retakeFace) return;
            active = retakeFace; mode(true); active = retakeFace; render();
            el('faceState').textContent = `Retake the ${faceNames[retakeFace]} face, then tap Analyze.`;
        };
        el('scanOverlayClose').onclick = () => el('uploadOverlay').classList.add('hidden');
        el('scanOverlayAgain').onclick = () => {
            overlaySolveComplete = false;
            if (el('scanOverlayAgain').dataset.resetMode === 'camera') resetScanSession();
            else resetManualSession();
        };
        document.querySelectorAll('.scan-placement').forEach(check => check.onchange = refreshStatus);
        el('scanOverlayStart').onclick = async () => {
            if (!el('solution').dataset.moves) return;
            if (!placementChecksComplete()) {
                el('uploadMessage').textContent = 'Confirm setup checks to start.';
                const selector = !el('uploadOverlay').classList.contains('hidden') ? '#scanPlacementChecks .scan-placement:not(:checked)' : '#placementChecks .placement:not(:checked)';
                document.querySelector(selector)?.focus();
                return;
            }
            overlaySolveComplete = false;
            el('scanOverlayStart').disabled = true;
            try {
                const payload = { cube: facelets(), confirmed_faces: faces, placement: true, confirm_execution: true };
                const result = entryMode === 'manual' && viewMode === 'mosaic' ? await CubeAPI.startMosaic(payload) : await CubeAPI.startRobot(payload);
                scanRunPendingReset = entryMode === 'camera';
                lastProcessMoveIndex = 0;
                runStartedAt = Date.now(); runEndedAt = null; updateTimer();
                el('scanOverlayTimer').classList.remove('hidden');
                el('scanOverlayStop').classList.remove('hidden');
                el('uploadMessage').textContent = `Running ${result.total} moves…`;
                refreshStatus();
            } catch (error) { el('uploadMessage').textContent = error.message; refreshStatus(); }
        };
        el('scanOverlayStop').onclick = async () => {
            el('scanOverlayStop').disabled = true;
            try { await CubeAPI.stopRobot(); scanRunPendingReset = false; el('uploadMessage').textContent = 'Stop requested…'; refreshStatus(); }
            catch (error) { el('uploadMessage').textContent = error.message; el('scanOverlayStop').disabled = false; }
        };
        const statusOverlay = el('statusOverlay'), statusTrigger = el('statusTrigger');
        function closeStatusOverlay() { statusOverlay.classList.remove('open'); statusOverlay.setAttribute('aria-hidden', 'true'); statusTrigger.setAttribute('aria-expanded', 'false'); }
        function openStatusOverlay() { statusOverlay.classList.add('open'); statusOverlay.setAttribute('aria-hidden', 'false'); statusTrigger.setAttribute('aria-expanded', 'true'); el('statusClose').focus(); }
        statusTrigger.onclick = openStatusOverlay;
        statusTrigger.onkeydown = event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); openStatusOverlay(); } };
        el('statusClose').onclick = () => { closeStatusOverlay(); statusTrigger.focus(); };
        statusOverlay.onclick = event => { if (event.target === statusOverlay) { closeStatusOverlay(); statusTrigger.focus(); } };
        document.addEventListener('keydown', event => { if (event.key === 'Escape' && statusOverlay.classList.contains('open')) { closeStatusOverlay(); statusTrigger.focus(); } });
        let runEndedAt = null, countdownTimer = null, countdownValue = 0;
        async function beginManualRun() {
            try {
                const result = await CubeAPI.startRobot({ cube: facelets(), confirmed_faces: faces, placement: true, confirm_execution: true });
                runStartedAt = Date.now(); runEndedAt = null; updateTimer();
                el('runDialogMessage').textContent = `Running ${result.total} moves on the machine.`;
                el('runDialogSpinner').classList.add('hidden'); el('runDialogResult').classList.remove('hidden');
                el('runDialogPause').classList.remove('hidden'); el('runDialogPause').textContent = 'Pause'; el('runDialogStop').classList.remove('hidden'); refreshStatus();
            } catch (error) { runDialogError(error.message); el('runDialogMessage').textContent = 'Could not start the machine.'; el('runDialogClose').classList.remove('hidden'); }
        }
        function startManualCountdown() {
            if (![...document.querySelectorAll('.placement')].every(x => x.checked)) { runDialogError('Complete all three placement and clearance checks first.'); return; }
            if (!confirm('Start the machine? Keep clear of moving parts.')) return;
            runDialogError(''); el('runDialogStart').classList.add('hidden'); el('runCountdown').classList.remove('hidden'); countdownValue = 5; el('runCountdown').textContent = String(countdownValue);
            countdownTimer = setInterval(() => { countdownValue -= 1; if (countdownValue <= 0) { clearInterval(countdownTimer); countdownTimer = null; el('runCountdown').classList.add('hidden'); beginManualRun(); } else el('runCountdown').textContent = String(countdownValue); }, 1000);
        }
        el('runDialogStart').onclick = startManualCountdown;
        el('runDialogClose').onclick = () => { el('runOverlay').classList.add('hidden'); el('runOverlay').setAttribute('aria-hidden', 'true'); };
        el('runDialogPause').onclick = async () => { const pause = el('runDialogPause').textContent === 'Pause'; try { await CubeAPI.pauseRobot(pause); el('runDialogPause').textContent = pause ? 'Resume' : 'Pause'; el('runDialogMessage').textContent = pause ? 'Pause queued until the current move finishes.' : 'Machine resumed.'; refreshStatus(); } catch (error) { runDialogError(error.message); } };
        el('runDialogStop').onclick = async () => { el('runDialogStop').disabled = true; try { await CubeAPI.stopRobot(); el('runDialogMessage').textContent = 'Stop requested. Waiting for the machine…'; refreshStatus(); } catch (error) { runDialogError(error.message); el('runDialogStop').disabled = false; } };
        function runDialogError(message) { el('runDialogError').textContent = message; el('runDialogError').classList.toggle('hidden', !message); }
        // Legacy run-dialog validation is inactive; manual solves use the shared cube overlay above.
        if (false) el('validate').onclick = async () => {
            const manualRun = entryMode === 'manual';
            if (!canSubmitCube()) { const message = 'Complete all six faces and ensure every color appears exactly nine times.'; el('validationState').textContent = message; notify(message, 'error'); return; }
            if (manualRun) {
                faces.forEach(face => confirmed.add(face));
                el('runOverlay').classList.remove('hidden'); el('runOverlay').setAttribute('aria-hidden', 'false');
                el('runDialogMessage').textContent = 'Pi is calculating the solution…'; el('runDialogSpinner').classList.remove('hidden');
                el('runDialogResult').classList.add('hidden'); el('runDialogTime').classList.add('hidden'); el('runDialogStart').classList.add('hidden');
                el('runDialogPause').classList.add('hidden'); el('runDialogStop').classList.add('hidden'); el('runDialogClose').classList.add('hidden'); el('runCountdown').classList.add('hidden');
                el('runDialogError').classList.add('hidden');
            } else { el('uploadOverlay').classList.remove('hidden'); el('uploadOverlay').querySelector('.upload-spinner').classList.remove('hidden'); el('uploadOverlay').setAttribute('aria-busy', 'true'); el('uploadMessage').textContent = 'Validating cube and solving on Raspberry Pi…'; }
            el('validate').disabled = true;
            try {
                const result = await CubeAPI.validateCube(facelets());
                if (!Array.isArray(result.moves) || !Number.isInteger(result.count) || result.count !== result.moves.length) throw Error('The solver returned an invalid solution response.');
                el('solution').textContent = result.count ? result.moves.map(standardMove).join(' ') : 'Solved · 0 moves'; el('solution').dataset.moves = JSON.stringify(result.moves);
                renderSolutionTokens(result.moves); solvedPreview = true; render(); el('executionPanel').classList.remove('hidden');
                if (manualRun) {
                    el('runDialogSpinner').classList.add('hidden'); el('runDialogResult').classList.remove('hidden'); el('runMoveCount').textContent = String(result.count);
                    el('runDialogMessage').textContent = result.count ? 'Solution ready on the Pi.' : 'This cube is already solved.';
                    el('runDialogStart').classList.remove('hidden'); el('runDialogClose').classList.remove('hidden');
                } else notify(result.count ? 'Cube validated · solution ready' : 'Cube is already solved');
                refreshStatus();
            } catch (error) {
                el('validationState').textContent = error.message; notify(error.message, 'error');
                if (manualRun) { el('runDialogSpinner').classList.add('hidden'); el('runDialogMessage').textContent = 'Pi could not solve this cube.'; el('runDialogError').textContent = error.message; el('runDialogError').classList.remove('hidden'); el('runDialogClose').classList.remove('hidden'); }
            } finally { if (!manualRun) el('uploadOverlay').classList.add('hidden'); el('validate').disabled = !canSubmitCube(); }
        };
        el('start').onclick = async () => { if (!requireConfirmed() || !colorCountsValid() || !el('solution').dataset.moves) return; if (![...document.querySelectorAll('.placement')].every(x => x.checked)) return; if (!confirm('Run this solution? Keep clear of the machine.')) return; try { const result = await CubeAPI.startRobot({ cube: facelets(), confirmed_faces: faces, placement: true, confirm_execution: true }); runStartedAt = Date.now(); runEndedAt = null; updateTimer(); el('runState').textContent = `Running ${result.total} moves`; refreshStatus() } catch (e) { runStartedAt = null; el('solveTimer').textContent = 'Solve time · 00:00'; el('runState').textContent = e.message; refreshStatus() } };
        el('start').onclick = () => {
            if (!requireConfirmed() || !colorCountsValid() || !el('solution').dataset.moves) return;
            if (entryMode === 'camera') {
                faces.forEach(face => { processCubeFaces[face] = [...cube[face]]; }); renderProcessCube();
                el('scanOverlayMoves').classList.remove('hidden');
                el('scanOverlayMoves').textContent = `Solution · ${JSON.parse(el('solution').dataset.moves || '[]').length} moves`;
                el('scanPlacementChecks').classList.remove('hidden');
                el('scanOverlayStart').classList.remove('hidden'); el('scanOverlayClose').classList.remove('hidden');
                el('uploadMessage').textContent = 'Cube detected. Confirm setup, then start.';
                el('uploadOverlay').classList.remove('hidden'); el('uploadOverlay').setAttribute('aria-busy', 'false');
                refreshStatus();
            } else showManualRunDialog();
        };
        function showManualRunDialog() {
            el('runOverlay').classList.remove('hidden'); el('runOverlay').setAttribute('aria-hidden', 'false');
            el('runDialogSpinner').classList.add('hidden'); el('runDialogResult').classList.remove('hidden'); el('runMoveCount').textContent = String(JSON.parse(el('solution').dataset.moves || '[]').length);
            el('runDialogMessage').textContent = 'Solution ready on the Pi.'; el('runDialogTime').classList.add('hidden'); el('runDialogStart').classList.remove('hidden');
            el('runDialogPause').classList.add('hidden'); el('runDialogStop').classList.add('hidden'); el('runDialogClose').classList.remove('hidden'); el('runDialogError').classList.add('hidden');
        }
        render(); renderProcessCube(); refreshStatus();
    
  const statusTimer = setInterval(refreshStatus, 1200);
  return () => { clearInterval(statusTimer); if (cameraStream) cameraStream.getTracks().forEach(track => track.stop()); };
}

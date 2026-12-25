export const uiMarkup = String.raw`<main>
        <header class="topbar">
            <div class="topbar-leading">
            <div class="brand"><svg class="brandmark" viewBox="0 0 32 32" role="img" aria-label="Rubik's cube">
                    <path d="M16 2.5 29 9.7 16 17 3 9.7 16 2.5Z" fill="#ffd43b" />
                    <path d="M3 9.7 16 17v13L3 22.8v-13Z" fill="#ef5350" />
                    <path d="M29 9.7 16 17v13l13-7.2v-13Z" fill="#4285f4" />
                    <g fill="none" stroke="#fff" stroke-opacity=".9" stroke-width=".8">
                        <path
                            d="m7.3 12.1 13-7.2M11.7 14.6l13-7.2M7.3 9.7v13M11.7 12.1v13M20.3 14.6v13M24.7 12.1v13M3 14.1l13 7.2 13-7.2M3 18.4l13 7.2 13-7.2" />
                    </g>
                </svg><span>CubixSolver</span></div>
            </div>
            <div id="statusTrigger" class="topbar-actions status-trigger" role="button" tabindex="0" aria-haspopup="dialog" aria-controls="statusOverlay" aria-expanded="false" aria-label="Open system status">
            <div class="status-group">
                <div class="status-group" style="display:flex;gap:8px;align-items:center;"><div id="piBadge" class="status" title="Pi: Checking" aria-label="Pi: Checking"><span id="piDot" class="dot"></span><span id="piText">Pi</span></div><div id="megaBadge" class="status" title="Mega: Connecting" aria-label="Mega: Connecting"><span id="megaDot" class="dot"></span><span id="megaText">Mega</span></div></div>
            </div>
            </div>
            <button id="viewModeToggle" class="view-mode-toggle" type="button" aria-label="Switch to mosaic view" title="Switch to mosaic view"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="13" y="3" width="8" height="8" rx="1.5"/><rect x="3" y="13" width="8" height="8" rx="1.5"/><rect x="13" y="13" width="8" height="8" rx="1.5"/></svg></button>
        </header>
        <div id="statusOverlay" class="status-overlay" aria-hidden="true">
            <section class="status-dialog" role="dialog" aria-modal="true" aria-labelledby="statusDialogTitle">
                <div class="status-dialog-header"><h2 id="statusDialogTitle">Status</h2><button id="statusClose" class="status-close" type="button" aria-label="Close system status">×</button></div>
                <div class="status-detail-list">
                    <div class="status-detail"><span><i id="overlayPiDot" class="dot"></i>Pi</span><strong id="overlayPiState">Checking</strong></div>
                    <div class="status-detail"><span><i id="overlayMegaDot" class="dot"></i>Mega</span><strong id="overlayMegaState">Connecting</strong></div>
                    <div class="status-detail"><span>Calibration</span><strong id="overlayCalibration">Checking</strong></div>
                    <div class="status-detail"><span>Solver phase</span><strong id="overlayPhase">Idle</strong></div>
                </div>
                <div class="status-progress-heading"><strong>Progress</strong><span id="overlayProgressText">0 / 0</span></div>
                <div class="status-progress-track"><div id="overlayProgressBar"></div></div>
            </section>
        </div>
        <div id="toast" class="toast" role="status" aria-live="polite"><span id="toastGlyph"
                class="toast-glyph">✓</span><span id="toastText"></span></div>
        <div id="uploadOverlay" class="upload-overlay hidden" role="dialog" aria-modal="true" aria-labelledby="uploadMessage" aria-busy="true">
            <div class="upload-card scan-process-card"><span class="upload-spinner" aria-hidden="true"></span><span
                    id="uploadMessage">Sending cube to Pi…</span>
                <div id="processCubeStage" class="cube-stage process-cube-stage" aria-label="Cube recognition progress">
                    <div id="processCube3d" class="cube process-cube"></div>
                </div>
                <p id="scanOverlayMoves" class="scan-overlay-moves hidden"></p>
                <div id="scanOverlayProgress" class="scan-overlay-progress hidden" role="progressbar" aria-label="Solve progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><div id="scanOverlayProgressBar"></div></div>
                <p id="scanOverlaySafety" class="scan-overlay-safety hidden">Clear area · stop is not an emergency stop.</p>
                <p id="scanOverlayTimer" class="scan-overlay-timer hidden">Solve time · 00:00</p>
                <div id="scanPlacementChecks" class="scan-placement-checks hidden">
                    <label><input type="checkbox" class="scan-placement"><span>Cube mounted</span></label>
                    <label><input type="checkbox" class="scan-placement"><span>Area clear</span></label>
                    <label><input type="checkbox" class="scan-placement"><span>Settings verified</span></label>
                </div>
                <div class="scan-overlay-actions">
                    <button id="scanOverlayRetake" class="icon-btn hidden" type="button" title="Retake unclear face" aria-label="Retake unclear face">↻</button>
                    <button id="scanOverlayStart" class="solve-btn hidden" type="button" disabled><svg class="overlay-control-icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M5 3.6v8.8L12 8z"/></svg><span>Start</span></button>
                    <button id="scanOverlayStop" class="icon-btn danger hidden" type="button" disabled><svg class="overlay-control-icon" viewBox="0 0 16 16" aria-hidden="true"><rect x="4" y="4" width="8" height="8" rx="1.6"/></svg><span>Stop</span></button>
                    <button id="scanOverlayAgain" class="hidden" type="button"><svg class="overlay-control-icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M13 5.5V2.8l-1.2 1.1A5.8 5.8 0 1 0 13.7 9h-1.8a4 4 0 1 1-1.4-3.8l-1.5 1.4H13z"/></svg><span>Start again</span></button>
                    <button id="scanOverlayClose" class="icon-btn scan-overlay-close hidden" type="button" aria-label="Close overlay" title="Close overlay">×</button>
                </div>
            </div>
        </div>
        <div id="runOverlay" class="run-overlay hidden" aria-hidden="true">
            <section class="run-dialog" role="dialog" aria-modal="true" aria-labelledby="runDialogTitle">
                <svg class="run-dialog-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2.8 9 5.1v8.2L12 21.2 3 16.1V7.9l9-5.1Z"/><path d="m3.5 8.2 8.5 4.9 8.5-4.9M12 21V13.1"/></svg>
                <h2 id="runDialogTitle">Cube solution</h2>
                <p id="runDialogMessage" class="run-dialog-message">Pi is calculating the solution…</p>
                <div id="runDialogSpinner" class="upload-spinner run-dialog-spinner" aria-hidden="true"></div>
                <div id="runDialogResult" class="run-dialog-result hidden"><strong id="runMoveCount">—</strong><span>moves in solution</span></div>
                <div id="runCountdown" class="run-countdown hidden" aria-live="polite"></div>
                <p id="runDialogTime" class="run-dialog-time hidden"></p>
                <p id="runDialogError" class="run-dialog-error hidden" role="alert"></p>
                <div class="run-dialog-actions">
                    <button id="runDialogStart" class="solve-btn hidden" type="button">Start in 5 seconds</button>
                    <button id="runDialogPause" class="icon-btn hidden" type="button">Pause</button>
                    <button id="runDialogStop" class="icon-btn danger hidden" type="button">Stop</button>
                    <button id="runDialogClose" class="icon-btn hidden" type="button">Close</button>
                </div>
            </section>
        </div>
        <section class="screen">
            <div class="mode" role="tablist" aria-label="Cube input method"><button id="manualMode" class="active" type="button" role="tab" aria-selected="true" aria-controls="manualPane"><svg class="icon" viewBox="0 0 24 24">
                        <path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z" />
                        <path d="m4.3 7.7 7.7 4.4 7.7-4.4M12 12v9" />
                    </svg>Manual</button><button id="cameraMode" type="button" role="tab" aria-selected="false" aria-controls="cameraPane"><svg class="icon" viewBox="0 0 24 24">
                        <path d="M4 7h3l1.5-2h7L17 7h3v12H4z" />
                        <circle cx="12" cy="13" r="3.5" />
                    </svg>Scan</button></div>
            <div id="manualPane" role="tabpanel" aria-labelledby="manualMode">
                <div class="face-caption" id="faceTitle">Up · U</div>
                <p class="hint" id="manualHint">Drag to turn · tap a tile to color it</p>
                <div id="cubeStage" class="cube-stage" aria-label="Rotatable Rubik's cube">
                    <div id="cube3d" class="cube"></div>
                </div>
                <div class="palette-wrap">
                    <div class="palette" id="palette"></div>
                    <div id="colorCounts" class="color-counts hidden" aria-live="polite"></div>
                </div>
                <p id="manualDiagnostics" class="manual-diagnostics" role="status" aria-live="polite"></p>
                <div class="face-nav" id="faceTabs" aria-label="Cube faces"></div>
                <div class="face-actions"><button id="clearFace" class="icon-btn" aria-label="Reset current face" title="Reset current face"><svg
                            class="icon" viewBox="0 0 24 24">
                            <path d="M3 12a9 9 0 1 0 2.6-6.4L3 8m0-5v5h5" />
                        </svg></button><button id="validate" class="solve-btn"
                        aria-label="Upload cube to Raspberry Pi and solve" title="Upload cube to Pi" disabled><svg
                            class="icon" viewBox="0 0 24 24">
                            <path d="m5 12 4 4L19 6" />
                        </svg><span>Solve cube</span></button></div>
                <p id="validationState" class="message" role="status" aria-live="polite"></p>
                <p id="colorLimitMessage" class="color-limit-message" role="status" aria-live="polite"></p>
                <div id="confirmed" class="faces-preview hidden" aria-hidden="true"></div>
            </div>
            <div id="cameraPane" class="camera-panel hidden" role="tabpanel" aria-labelledby="cameraMode">
                <div class="face-caption" id="scanFaceTitle">Front · F</div>
                <div id="cameraWrap" class="camera-wrap"><video id="video" autoplay muted playsinline></video>
                    <img id="cameraPreview" class="camera-preview hidden" alt="Captured face preview">
                    <button id="retake" class="icon-btn hidden" type="button" aria-label="Retake this face" title="Retake this face"><svg class="icon" viewBox="0 0 24 24"><path d="M20 11a8 8 0 0 0-14.9-3M4 4v4h4M4 13a8 8 0 0 0 14.9 3M20 20v-4h-4" /></svg></button>
                    <div class="scan-frame"></div><span class="scan-dot"></span>
                </div>
                <div class="face-nav" id="scanFaceTabs" aria-label="Scanned faces"></div>
                <div class="camera-toolbar"><button id="capture" class="capture-btn"><svg class="icon"
                            viewBox="0 0 24 24">
                            <circle cx="12" cy="12" r="8" />
                            <circle cx="12" cy="12" r="3" />
                        </svg><span>Capture face</span></button><button id="analyzeCapture" class="solve-btn" aria-label="Analyze captured faces on Raspberry Pi" title="Analyze captured faces on Raspberry Pi" disabled><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2.8 9 5.1v8.2L12 21.2 3 16.1V7.9l9-5.1Z"/><path d="m3.5 8.2 8.5 4.9 8.5-4.9M12 21V13.1M7.7 5.3l8.6 4.9"/></svg><span>Analyze</span></button></div>
                <img id="capturePreview" class="capture-preview hidden" alt="Captured cube face for backend recognition">
                <div id="scanReview" class="faces-preview hidden" aria-label="Recognized sticker review"></div>
                <p id="faceState" class="message" role="status" aria-live="polite"></p>
            </div>
        </section>
        <section id="executionPanel" class="card hidden">
            <div class="face-caption">Solution</div>
            <div id="solution" class="solution"></div>
            <div id="moveList" class="move-list" aria-label="Solution move sequence"></div>
            <div class="solution-stats"><span id="currentMove">Current move: —</span><span id="completedMoves">Completed: 0</span><span id="remainingMoves">Remaining: 0</span></div>
            <div class="safety">Motor output requires verified hardware settings. Keep clear of moving parts. Software
                stop is not an emergency stop.</div>
            <div id="placementChecks"><label class="check"><input type="checkbox" class="placement"><span>Cube mounted
                        and aligned correctly</span></label><label class="check"><input type="checkbox"
                        class="placement"><span>Motion area clear; physical stop accessible</span></label><label
                    class="check"><input type="checkbox" class="placement"><span>Directions, pulse counts, speed and
                        drivers verified</span></label></div>
            <div class="run-actions"><button id="start" class="solve-btn" aria-label="Start machine"
                    title="Start machine" disabled><svg class="icon" viewBox="0 0 24 24">
                        <path d="m8 5 12 7-12 7z" />
                    </svg></button><button id="stop" class="icon-btn danger" disabled>Stop</button></div>
            <p id="solveTimer" class="solve-timer" aria-live="off">Solve time · 00:00</p>
            <p id="runState" class="message"></p>
            <div class="progress">
                <div id="progress"></div>
            </div>
            <p id="progressText" class="message"></p>
        </section>
    </main>`;

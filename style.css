:root {
    /* Flash & Glow Theme */
    --bg-dark: #1e293b;
    /* Dark Slate Blue */
    --bg-panel: #263345;
    /* Slightly lighter panel */
    --primary: #00e5ff;
    /* Cyan Glow */
    --primary-hover: #00b8cc;
    --text-main: #f8fafc;
    --text-muted: #94a3b8;
    --border: #334155;

    --radius-sm: 6px;
    --radius-md: 12px;
    --shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.3), 0 2px 4px -1px rgba(0, 0, 0, 0.15);

    --handle-size: 20px;
    --handle-color: var(--primary);
}

* {
    box-sizing: border-box;
    margin: 0;
    padding: 0;
}

body {
    font-family: 'Inter', sans-serif;
    background-color: #0f172a;
    /* Main backing */
    color: var(--text-main);
    height: 100vh;
    overflow: hidden;
}

.app-container {
    display: flex;
    height: 100vh;
}

/* --- Sidebar --- */
.sidebar {
    width: 320px;
    background-color: var(--bg-dark);
    border-right: 1px solid var(--border);
    padding: 24px;
    display: flex;
    flex-direction: column;
    gap: 24px;
    box-shadow: 4px 0 24px rgba(0, 0, 0, 0.2);
    z-index: 10;
}

.brand h1 {
    font-family: 'Dancing Script', cursive;
    font-size: 36px;
    font-weight: 700;
    color: #fff;
    margin: 0;
    text-shadow: 0 0 10px rgba(0, 229, 255, 0.6), 0 0 20px rgba(0, 229, 255, 0.4);
    letter-spacing: 1px;
}

.brand h1 span.script-amp {
    color: var(--primary);
    font-family: 'Dancing Script', cursive;
    /* Ensure amp uses script */
    font-weight: 400;
}

.control-group {
    display: flex;
    flex-direction: column;
    gap: 8px;
}

.control-group label {
    font-size: 14px;
    font-weight: 500;
    color: var(--text-muted);
}

.file-upload-wrapper {
    width: 100%;
}

.spacer {
    flex-grow: 1;
}

.hint {
    font-size: 12px;
    color: var(--text-muted);
    margin-top: 8px;
    text-align: center;
}

/* Buttons */
button {
    cursor: pointer;
    font-family: inherit;
    border: none;
    border-radius: 8px;
    padding: 12px 16px;
    font-size: 14px;
    font-weight: 500;
    transition: all 0.2s ease;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    width: 100%;
}

.btn-primary {
    background-color: var(--primary);
    color: white;
}

.btn-primary:hover {
    background-color: var(--primary-hover);
    transform: translateY(-1px);
}

.btn-secondary {
    background-color: rgba(255, 255, 255, 0.05);
    color: var(--text-main);
    border: 1px solid var(--border);
}

.btn-secondary:hover {
    background-color: rgba(255, 255, 255, 0.1);
}

select.btn-secondary option {
    background-color: var(--bg-card);
    color: var(--text-main);
}

/* Workspace */
.workspace {
    flex-grow: 1;
    position: relative;
    background-color: var(--bg-dark);
    display: flex;
    flex-direction: row;
    overflow: hidden;
}

.main-stage {
    flex: 1;
    display: flex;
    justify-content: center;
    align-items: center;
    position: relative;
    overflow: hidden;
}

.empty-state {
    position: absolute;
    color: var(--text-muted);
    font-weight: 300;
    pointer-events: none;
}

.canvas-container {
    position: relative;
    box-shadow: 0 0 50px rgba(0, 0, 0, 0.5);
    display: none;
    /* Hidden until image loaded */
    transform-origin: center;
}

.background-layer {
    display: block;
    max-width: 90vw;
    max-height: 90vh;
    pointer-events: none;
    /* Prevent dragging the image itself */
    user-select: none;
}

/* Transform Logic */
.warp-box {
    position: absolute;
    top: 0;
    left: 0;
    width: 100px;
    /* Base size, will be set by JS */
    height: 100px;
    transform-origin: 0 0;
    pointer-events: none;
    /* Allow clicks to pass through to handles if needed, but mostly visual */
    overflow: visible;
}

.svg-content {
    width: 100%;
    height: 100%;
}

.svg-content svg {
    width: 100%;
    height: 100%;
    overflow: visible;
}

/* Handles & Guides */
.handle {
    position: absolute;
    width: var(--handle-size);
    height: var(--handle-size);
    background-color: rgba(255, 255, 255, 0.2);
    border: 2px solid var(--handle-color);
    border-radius: 50%;
    transform: translate(-50%, -50%);
    cursor: crosshair;
    z-index: 100;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.3);
    transition: transform 0.1s;
}

.handle:hover {
    transform: translate(-50%, -50%) scale(1.2);
    background-color: rgba(99, 102, 241, 0.4);
}

.handle:active {
    cursor: grabbing;
}

.guidelines {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
    z-index: 99;
}

.guide-line {
    stroke: var(--handle-color);
    stroke-width: 1;
    stroke-dasharray: 4 2;
    opacity: 0.6;
}

/* Magnifier */
.magnifier {
    position: fixed;
    /* Fixed so it follows mouse easily independent of container scrolling/positioning */
    width: 150px;
    height: 150px;
    border: 3px solid var(--primary);
    border-radius: 50%;
    background-repeat: no-repeat;
    background-color: var(--bg-dark);
    /* Fallback */
    pointer-events: none;
    /* Let clicks pass through */
    z-index: 999;
    display: none;
    /* Hidden by default */
    box-shadow: 0 4px 20px rgba(0, 0, 0, 0.5);
}

/* Crosshair for magnifier */
.magnifier::after {
    content: '';
    position: absolute;
    top: 50%;
    left: 50%;
    width: 10px;
    height: 1px;
    background-color: var(--primary);
    transform: translate(-50%, -50%);
}

/* Replicas Sidebar Layout */
.replicas-sidebar {
    width: 400px;
    background-color: var(--bg-card);
    border-left: 1px solid var(--border);
    display: flex;
    flex-direction: column;
    z-index: 10;
}

.replicas-header {
    padding: 15px;
    border-bottom: 1px solid var(--border);
}

.replicas-header h3 {
    margin: 0;
    font-size: 15px;
    color: var(--primary);
}

.replicas-container {
    flex: 1;
    overflow-y: auto;
    padding: 15px;
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 15px;
    align-content: start;
}

/* Individual Replica Card */
.replica-card {
    background-color: var(--bg-dark);
    border: 2px solid var(--border);
    border-radius: var(--radius-sm);
    overflow: hidden;
    transition: border-color 0.2s;
    flex-shrink: 0;
    display: flex;
    flex-direction: column;
}

.replica-card.is-main {
    border-color: var(--primary);
    box-shadow: 0 0 10px rgba(0, 229, 255, 0.2);
}

.replica-card.disabled-replica {
    opacity: 0.3;
}

.replica-card.disabled-replica.is-main {
    opacity: 0.8;
}

.replica-header {
    background-color: rgba(255, 255, 255, 0.05);
    padding: 8px;
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 11px;
    color: var(--text-main);
}

.replica-header input[type="checkbox"] {
    accent-color: var(--primary);
    cursor: pointer;
}

.replica-header span {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}

.replica-viewer {
    width: 100%;
    position: relative;
    overflow: hidden;
    cursor: pointer;
}

.replica-scaler {
    transform-origin: 0 0;
    position: relative;
}

.replica-bg {
    width: 100%;
    height: 100%;
    object-fit: contain;
    display: block;
    user-select: none;
}

.replica-warp {
    position: absolute;
    top: 0;
    left: 0;
    transform-origin: 0 0;
}

.replica-warp .replica-svg {
    width: 100%;
    height: 100%;
}

/* Kiosk Status */
.batch-status {
    text-align: center;
    font-size: 14px;
    font-weight: 600;
    color: var(--primary);
    padding: 8px 0;
}

button:disabled {
    opacity: 0.5;
    cursor: not-allowed;
}

.magnifier::before {
    content: '';
    position: absolute;
    top: 50%;
    left: 50%;
    width: 1px;
    height: 10px;
    background-color: var(--primary);
    transform: translate(-50%, -50%);
}

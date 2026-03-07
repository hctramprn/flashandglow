/**
 * Flash & Glow - Kiosk Autopilot Edition
 * Uses File System Access API for polling 01_RAW/ 
 * Uses OpenCV.js for automatic contour detection
 */

// --- State ---
const state = {
    // File System
    rawDirHandle: null,
    publishedDirHandle: null,

    // Core Data
    svgFiles: [],       // Array of {name, content, active}
    activePreviewIndex: 0, // Which SVG is the main viewer applying
    processedFiles: new Set(), // Memory of files we've handled

    // Queue System
    queue: [],          // Array of File objects waiting
    currentPhoto: null, // File object currently on screen
    currentImage: null, // HTML Image element currently on screen

    // Kiosk Modes
    mode: 'SETUP',      // SETUP, CALIBRATE, STREAM, RECALIBRATE

    // Geometry
    referenceCorners: null, // The "Active Reference Criteria"
    corners: [
        { x: 100, y: 100 },
        { x: 400, y: 100 },
        { x: 400, y: 400 },
        { x: 100, y: 400 }
    ],
    dragIndex: -1,

    // Polling
    pollingInterval: null
};

// --- DOM Elements ---
const dom = {
    // Panels
    setupPanel: document.getElementById('setup-panel'),
    filtersPanel: document.getElementById('filters-panel'),
    streamControls: document.getElementById('stream-controls'),
    replicasSidebar: document.getElementById('replicas-sidebar'),
    replicasContainer: document.getElementById('replicas-container'),

    // Setup
    btnSelectRaw: document.getElementById('btnSelectRaw'),
    rawStatus: document.getElementById('raw-status'),
    svgInput: document.getElementById('svgInput'),
    opacitySlider: document.getElementById('opacitySlider'),

    // Stream UI
    queueStatus: document.getElementById('queue-status'),
    btnPublish: document.getElementById('btnPublish'),
    btnRecalibrate: document.getElementById('btnRecalibrate'),
    manualInput: document.getElementById('manualInput'),

    // Workspace
    canvasContainer: document.getElementById('canvas-container'),
    bgImgElement: document.getElementById('background-img'),
    warpBox: document.getElementById('warp-box'),
    svgContainer: document.getElementById('svg-content'),
    emptyState: document.getElementById('empty-state'),
    magnifier: document.getElementById('magnifier'),
    cvCanvas: document.getElementById('cv-canvas'),

    handles: [
        document.getElementById('handle-TL'),
        document.getElementById('handle-TR'),
        document.getElementById('handle-BR'),
        document.getElementById('handle-BL')
    ],

    guideLines: {
        svg: document.getElementById('guidelines-svg'),
        top: document.getElementById('line-top'),
        right: document.getElementById('line-right'),
        bottom: document.getElementById('line-bottom'),
        left: document.getElementById('line-left')
    }
};

const handleMap = { 'handle-TL': 0, 'handle-TR': 1, 'handle-BR': 2, 'handle-BL': 3 };

// --- Initialization ---
function init() {
    // Setup Listeners
    dom.btnSelectRaw.addEventListener('click', selectWatchFolder);
    dom.svgInput.addEventListener('change', handleSvgUpload);
    dom.opacitySlider.addEventListener('input', (e) => {
        dom.warpBox.style.opacity = e.target.value;
    });

    // Stream Listeners
    dom.btnPublish.addEventListener('click', handlePublish);
    dom.btnRecalibrate.addEventListener('click', startRecalibrate);
    dom.manualInput.addEventListener('change', handleManualOverride);

    // Drag Logic
    dom.handles.forEach(h => h.addEventListener('mousedown', startDrag));
    window.addEventListener('mousemove', drag);
    window.addEventListener('mouseup', endDrag);

    dom.canvasContainer.style.display = 'none';

    console.log("Flash & Glow Kiosk Initialized");
}

// --- SETUP PHASE ---

async function selectWatchFolder() {
    try {
        if (!window.showDirectoryPicker) {
            alert("Tu navegador no soporta File System Access API. Usa Chrome o Edge para Windows/Mac.");
            return;
        }

        // Ask user for the parent folder
        const dirHandle = await window.showDirectoryPicker({ mode: 'readwrite' });

        // Ensure subfolders exist (01_RAW and 02_PUBLISHED)
        state.rawDirHandle = await dirHandle.getDirectoryHandle('01_RAW', { create: true });
        state.publishedDirHandle = await dirHandle.getDirectoryHandle('02_PUBLISHED', { create: true });

        dom.rawStatus.innerText = `Monitoreando: 01_RAW/`;
        dom.rawStatus.style.color = 'var(--primary)';

        checkSetupComplete();
        startPolling(); // Start looking for files immediately

    } catch (err) {
        console.error("Error setting up folders:", err);
        dom.rawStatus.innerText = "Acceso denegado o cancelado.";
        dom.rawStatus.style.color = '#ef4444';
    }
}

function handleSvgUpload(e) {
    const files = Array.from(e.target.files);

    const validFiles = files.filter(file => file.type === 'image/svg+xml' || file.name.toLowerCase().endsWith('.svg'));
    if (validFiles.length < files.length) {
        alert("Algunos archivos no son SVG y fueron omitidos.");
    }
    if (!validFiles.length) return;

    state.svgFiles = [];
    dom.replicasContainer.innerHTML = '';
    state.activePreviewIndex = 0;

    let promises = validFiles.map((file, i) => {
        return new Promise((resolve) => {
            const reader = new FileReader();
            reader.onload = (evt) => {
                const name = file.name.replace('.svg', '');
                state.svgFiles.push({
                    name: name,
                    content: evt.target.result,
                    active: true // All active by default
                });
                resolve();
            };
            reader.readAsText(file);
        });
    });

    Promise.all(promises).then(() => {
        dom.filtersPanel.style.display = 'block';
        dom.replicasSidebar.style.display = 'flex';
        renderReplicas();
        previewActiveSVG();
        checkSetupComplete();
    });
}

function renderReplicas() {
    dom.replicasContainer.innerHTML = '';
    state.svgFiles.forEach((file, idx) => {
        const card = document.createElement('div');
        card.className = 'replica-card';
        if (idx === state.activePreviewIndex) card.classList.add('is-main');
        if (!file.active) card.classList.add('disabled-replica');

        const header = document.createElement('div');
        header.className = 'replica-header';

        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.checked = file.active;
        checkbox.onclick = (e) => {
            e.stopPropagation();
            file.active = checkbox.checked;
            if (!file.active) card.classList.add('disabled-replica');
            else card.classList.remove('disabled-replica');
        };

        const title = document.createElement('span');
        title.innerText = file.name;
        title.title = file.name;

        header.appendChild(checkbox);
        header.appendChild(title);

        const viewer = document.createElement('div');
        viewer.className = 'replica-viewer';
        viewer.onclick = () => setMainPreview(idx);

        const scaler = document.createElement('div');
        scaler.className = 'replica-scaler';
        scaler.id = `replica-scaler-${idx}`;

        const img = document.createElement('img');
        img.className = 'replica-bg';
        if (state.currentImage) img.src = state.currentImage.src;

        const warp = document.createElement('div');
        warp.className = 'replica-warp';
        warp.id = `replica-warp-${idx}`;

        const svgWrapper = document.createElement('div');
        svgWrapper.className = 'replica-svg';

        const parser = new DOMParser();
        const doc = parser.parseFromString(file.content, "image/svg+xml");
        const svgEl = doc.documentElement;
        svgEl.setAttribute('width', '100%');
        svgEl.setAttribute('height', '100%');
        svgEl.setAttribute('preserveAspectRatio', 'none');
        svgWrapper.appendChild(svgEl);

        warp.appendChild(svgWrapper);
        scaler.appendChild(img);
        scaler.appendChild(warp);
        viewer.appendChild(scaler);

        card.appendChild(header);
        card.appendChild(viewer);

        dom.replicasContainer.appendChild(card);
    });

    updateReplicaTransforms();
}

function updateReplicaTransforms() {
    if (!state.currentImage) return;

    const cw = dom.bgImgElement.getBoundingClientRect().width;
    const ch = dom.bgImgElement.getBoundingClientRect().height;
    if (cw === 0 || ch === 0) return;

    const viewerWidth = 175; // (400px sidebar - 30px padding - 15px gap) / 2 = 177.5
    const scale = viewerWidth / cw;
    const viewerHeight = ch * scale;

    const matrixStr = dom.warpBox.style.transform;
    const opac = dom.warpBox.style.opacity;

    state.svgFiles.forEach((file, idx) => {
        const scaler = document.getElementById(`replica-scaler-${idx}`);
        const warp = document.getElementById(`replica-warp-${idx}`);
        const viewer = scaler ? scaler.parentElement : null;

        if (scaler && warp && viewer) {
            viewer.style.height = viewerHeight + 'px';

            scaler.style.width = cw + 'px';
            scaler.style.height = ch + 'px';
            scaler.style.transform = `scale(${scale})`;

            warp.style.width = cw + 'px';
            warp.style.height = ch + 'px';
            warp.style.transform = matrixStr;
            warp.style.opacity = opac;

            const img = scaler.querySelector('img');
            if (img && img.src !== dom.bgImgElement.src) {
                img.src = dom.bgImgElement.src;
            }
        }
    });
}

function setMainPreview(idx) {
    state.activePreviewIndex = idx;
    previewActiveSVG();

    // Update main highlight
    const cards = dom.replicasContainer.querySelectorAll('.replica-card');
    cards.forEach((card, i) => {
        if (i === idx) card.classList.add('is-main');
        else card.classList.remove('is-main');
    });
}

function previewActiveSVG() {
    const activeFilter = state.svgFiles[state.activePreviewIndex];
    dom.svgContainer.innerHTML = '';

    if (activeFilter) {
        const parser = new DOMParser();
        const doc = parser.parseFromString(activeFilter.content, "image/svg+xml");
        const svgElement = doc.documentElement;
        svgElement.setAttribute('width', '100%');
        svgElement.setAttribute('height', '100%');
        svgElement.setAttribute('preserveAspectRatio', 'none');
        dom.svgContainer.appendChild(svgElement);
    }
}

function checkSetupComplete() {
    if (state.rawDirHandle && state.svgFiles.length > 0) {
        state.mode = 'CALIBRATE';
        dom.setupPanel.style.display = 'none';
        dom.streamControls.style.display = 'flex';
        checkQueue();
    }
}


// --- LOGGING ---
async function appendLog(message) {
    // return; // Uncomment to disable logging
    return; // Disabled for production
    if (!state.publishedDirHandle) return;
    try {
        const fileHandle = await state.publishedDirHandle.getFileHandle('debug_log.txt', { create: true });
        const file = await fileHandle.getFile();

        const now = new Date();
        const ts = String(now.getHours()).padStart(2, '0') + ':' +
            String(now.getMinutes()).padStart(2, '0') + ':' +
            String(now.getSeconds()).padStart(2, '0');

        const logLine = `[${ts}] ${message}\n`;

        const writable = await fileHandle.createWritable({ keepExistingData: true });
        await writable.seek(file.size);
        await writable.write(logLine);
        await writable.close();
    } catch (e) {
        console.error("Debug log failed", e);
    }
}

// --- POLLING & QUEUE LOGIC ---

async function startPolling() {
    if (state.pollingInterval) clearInterval(state.pollingInterval);

    // Poll every 2 seconds
    state.pollingInterval = setInterval(async () => {
        if (!state.rawDirHandle) return;

        try {
            let foundNew = false;
            for await (const entry of state.rawDirHandle.values()) {
                if (entry.kind === 'file' && entry.name.match(/\.(jpg|jpeg|png)$/i)) {
                    if (!state.processedFiles.has(entry.name)) {
                        state.processedFiles.add(entry.name);
                        state.queue.push(entry.name);
                        foundNew = true;
                        appendLog(`POLLER: Found and queued new raw file: ${entry.name}`);
                    }
                }
            }
            if (foundNew) {
                updateQueueStatus();
                // If the app is idle waiting, trigger the next photo
                if (state.currentPhoto === null) {
                    processNextInQueue();
                }
            }
        } catch (err) {
            console.error("Polling error", err);
        }
    }, 2000);
}

function updateQueueStatus() {
    if (state.queue.length > 0) {
        dom.queueStatus.innerText = `En fila: ${state.queue.length}`;
        dom.queueStatus.style.color = '#10b981'; // Green
    } else {
        dom.queueStatus.innerText = `Esperando fotos en RAW...`;
        dom.queueStatus.style.color = 'var(--text-main)';
    }
}

function handleManualOverride(e) {
    const files = Array.from(e.target.files);
    if (!files.length) return;

    const file = files[0];
    if (file.type.startsWith('image/')) {
        // Since the queue is now strings, and this file didn't come from the folder handle,
        // we'll store the actual File object temporarily in a special variable if we need to force it.
        // But for consistency with the Kiosk polling model, it's better to tell the user to drop it in the folder.

        // As a workaround, we can push the explicit File object. The string queue can handle a mix
        // of Strings (from polling) and File objects (from manual override) if we type check.
        state.queue.unshift(file);
        appendLog(`MANUAL: User manually overrode queue with: ${file.name}`);
        updateQueueStatus();

        if (state.currentPhoto) {
            // Optional: User forced an override while viewing another photo.
            // We'll process it next time they hit publish.
            alert("Foto forzada agregada. Aparecerá en el siguiente turno.");
        } else {
            processNextInQueue();
        }
    }
}


// --- THE STREAM LIFECYCLE ---

async function processNextInQueue() {
    if (state.queue.length === 0) {
        state.currentPhoto = null;
        dom.canvasContainer.style.display = 'none';
        dom.emptyState.style.display = 'flex';
        dom.emptyState.innerHTML = '<h2>Esperando...<br><span style="font-size:16px; font-weight:normal;">Toma una foto para continuar</span></h2>';
        hideHandles();
        return;
    }

    const nextItem = state.queue.shift(); // Take first item

    // Resolve the actual File object
    let fileObj;
    if (typeof nextItem === 'string') {
        try {
            const handle = await state.rawDirHandle.getFileHandle(nextItem);
            fileObj = await handle.getFile();
        } catch (e) {
            console.error("File disappeared from RAW folder:", nextItem);
            appendLog(`ERROR: Queued file vanished before processing: ${nextItem}`);
            updateQueueStatus();
            processNextInQueue();
            return;
        }
    } else {
        fileObj = nextItem; // Manual override File object
    }

    state.currentPhoto = fileObj;
    appendLog(`VIEWER: Loaded photo to screen for review: ${fileObj.name}`);
    updateQueueStatus();

    dom.canvasContainer.style.display = 'block';
    dom.emptyState.style.display = 'none';

    dom.queueStatus.innerText = `Cargando...`;

    try {
        const img = await loadImageFile(state.currentPhoto);
        state.currentImage = img;
        dom.bgImgElement.src = img.src;
        dom.magnifier.style.backgroundImage = `url('${img.src}')`;

        if (state.mode === 'CALIBRATE' || !state.referenceCorners) {
            // Very first photo in the session. Force manual calibration.
            initCalibrationBox(img.width, img.height);
            showHandles();
            dom.queueStatus.innerText = "CALIBRACIÓN INICIAL: Ajusta las esquinas";
            dom.queueStatus.style.color = '#f59e0b'; // Amber
            dom.bgImgElement.style.borderColor = 'transparent';
            dom.bgImgElement.style.boxShadow = 'none';
        } else {
            // Normal Stream Mode -> Run OpenCV
            state.mode = 'STREAM';
            hideHandles();
            dom.queueStatus.innerText = `Analizando...`;

            const detectedCorners = runOpenCVAutoDetect(img);
            if (detectedCorners) {
                state.corners = detectedCorners;
                dom.queueStatus.innerText = `Frame Detectado con Éxito`;
                dom.queueStatus.style.color = '#10b981';
                dom.bgImgElement.style.borderColor = '#10b981';
                dom.bgImgElement.style.boxShadow = '0 0 20px rgba(16,185,129,0.5)';
            } else {
                // Fallback to previous
                state.corners = JSON.parse(JSON.stringify(state.referenceCorners));
                dom.queueStatus.innerText = `Auto-Detección falló. Usando anterior.`;
                dom.queueStatus.style.color = '#ef4444';
                dom.bgImgElement.style.borderColor = '#ef4444';
                dom.bgImgElement.style.boxShadow = '0 0 20px rgba(239,68,68,0.5)';
            }
        }

        updateView();

    } catch (err) {
        console.error("Failed to load queued image", err);
        processNextInQueue(); // Skip to next
    }
}

// --- OPENCV AUTOPILOT ---

function runOpenCVAutoDetect(img) {
    if (typeof cv === 'undefined') {
        console.warn("OpenCV not loaded yet");
        return null;
    }

    // Scale image down for massive speed boost
    const scale = 800 / Math.max(img.width, img.height);
    const sw = Math.round(img.width * scale);
    const sh = Math.round(img.height * scale);

    dom.cvCanvas.width = sw;
    dom.cvCanvas.height = sh;
    const ctx = dom.cvCanvas.getContext('2d');
    ctx.drawImage(img, 0, 0, sw, sh);

    let srcMatrix = cv.imread(dom.cvCanvas);
    let gray = new cv.Mat();
    let blur = new cv.Mat();
    let edges = new cv.Mat();
    let contours = new cv.MatVector();
    let hierarchy = new cv.Mat();

    let bestQuad = null;

    try {
        // 1. Grayscale
        cv.cvtColor(srcMatrix, gray, cv.COLOR_RGBA2GRAY, 0);
        // 2. Blur to remove noise
        cv.GaussianBlur(gray, blur, new cv.Size(5, 5), 0, 0, cv.BORDER_DEFAULT);
        // 3. Canny Edge Detection (looking for high contrast white frame vs dark background)
        cv.Canny(blur, edges, 50, 150, 3, false);
        // 4. Find all contours
        cv.findContours(edges, contours, hierarchy, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);

        // We need a baseline area from the reference sample to know what size booth to look for
        let refArea = 0;
        let refCenter = { x: 0, y: 0 };

        if (state.referenceCorners) {
            // Rough area calculation of the reference quad
            const refW = Math.abs(state.referenceCorners[1].x - state.referenceCorners[0].x);
            const refH = Math.abs(state.referenceCorners[3].y - state.referenceCorners[0].y);
            refArea = (refW * scale) * (refH * scale); // Scaled

            refCenter.x = (state.referenceCorners[0].x + state.referenceCorners[2].x) / 2 * scale;
            refCenter.y = (state.referenceCorners[0].y + state.referenceCorners[2].y) / 2 * scale;
        }

        let minArea = refArea > 0 ? refArea * 0.4 : (sw * sh) * 0.1; // 40% of ref, or 10% of total image
        let maxArea = refArea > 0 ? refArea * 1.6 : (sw * sh) * 0.9;

        let maxFoundArea = 0;

        for (let i = 0; i < contours.size(); ++i) {
            let contour = contours.get(i);
            let area = cv.contourArea(contour);

            if (area > minArea && area < maxArea) {
                let perimeter = cv.arcLength(contour, true);
                let approx = new cv.Mat();
                // Approximate polygon
                cv.approxPolyDP(contour, approx, 0.04 * perimeter, true);

                // If it's a quad and it's convex
                if (approx.rows === 4 && cv.isContourConvex(approx)) {

                    // Filter by distance to last known center if we have a reference
                    let M = cv.moments(contour);
                    let cx = M.m10 / M.m00;
                    let cy = M.m01 / M.m00;

                    let useThis = true;
                    if (refCenter.x > 0 && refCenter.y > 0) {
                        let dist = Math.sqrt(Math.pow(cx - refCenter.x, 2) + Math.pow(cy - refCenter.y, 2));
                        // If it jumped wildly (more than 40% of screen width), ignore it
                        if (dist > sw * 0.4) {
                            useThis = false;
                        }
                    }

                    if (useThis && area > maxFoundArea) {
                        maxFoundArea = area;
                        bestQuad = approx.clone();
                    }
                }
                approx.delete();
            }
        }
    } catch (e) {
        console.error("OpenCV Error", e);
    }

    let resultCorners = null;

    if (bestQuad !== null) {
        // Format the OpenCV mat back to our array format, and scale it BACK UP to original resolution
        let points = [];
        for (let i = 0; i < 4; i++) {
            points.push({
                x: bestQuad.data32S[i * 2] / scale,
                y: bestQuad.data32S[i * 2 + 1] / scale
            });
        }
        // Very important: Sort them TL, TR, BR, BL so our math library doesn't twist the SVG
        resultCorners = sortCornersClockwise(points);
        bestQuad.delete();
    }

    // Cleanup
    srcMatrix.delete(); gray.delete(); blur.delete(); edges.delete(); contours.delete(); hierarchy.delete();

    return resultCorners;
}

function sortCornersClockwise(points) {
    // 1. Find center
    const center = points.reduce((acc, p) => ({ x: acc.x + p.x, y: acc.y + p.y }), { x: 0, y: 0 });
    center.x /= 4;
    center.y /= 4;

    // 2. Sort by angle from center
    const sorted = [...points].sort((a, b) => {
        const angleA = Math.atan2(a.y - center.y, a.x - center.x);
        const angleB = Math.atan2(b.y - center.y, b.x - center.y);
        return angleA - angleB;
    });

    // Angle sorting gives us:
    // math.atan2: TR (-pi/4), TL (-3pi/4), BL (3pi/4), BR (pi/4) roughly depending on aspect.
    // So let's just do a simpler box sort: left vs right, top vs bottom

    points.sort((a, b) => a.x - b.x);
    const lefts = [points[0], points[1]].sort((a, b) => a.y - b.y); // TL, BL
    const rights = [points[2], points[3]].sort((a, b) => a.y - b.y); // TR, BR

    return [
        lefts[0],  // TL
        rights[0], // TR
        rights[1], // BR
        lefts[1]   // BL
    ];
}


// --- BUTTON ACTIONS ---

function startRecalibrate() {
    state.mode = 'RECALIBRATE';
    showHandles();
    dom.queueStatus.innerText = "MODO RECALIBRACIÓN. Ajusta y Publica.";
    dom.queueStatus.style.color = '#f59e0b';
    dom.bgImgElement.style.borderColor = '#f59e0b';
    dom.bgImgElement.style.boxShadow = '0 0 20px rgba(245,158,11,0.5)';
}

async function handlePublish() {
    if (!state.currentPhoto || !state.currentImage) return;

    dom.btnPublish.disabled = true;
    dom.btnPublish.innerHTML = `Generando...`;

    // 1. UPDATE REFERENCE: Whatever the corners are *right now* becomes the new law
    state.referenceCorners = JSON.parse(JSON.stringify(state.corners));
    hideHandles(); // Hide if they were open from recalibrate
    state.mode = 'STREAM';

    try {
        const activeFilters = state.svgFiles.filter(f => f.active);
        if (activeFilters.length === 0) {
            alert("No hay filtros activos seleccionados.");
            dom.btnPublish.disabled = false;
            dom.btnPublish.innerText = "Aprobar y Publicar";
            return;
        }

        // Get Timestamp logic like "153045"
        const now = new Date();
        const ts = String(now.getHours()).padStart(2, '0') +
            String(now.getMinutes()).padStart(2, '0') +
            String(now.getSeconds()).padStart(2, '0');

        // Verify output folder access
        if (!state.publishedDirHandle) {
            throw new Error("No hay acceso a la carpeta 02_PUBLISHED");
        }

        // Loop through all ACTIVE filters
        for (let filter of activeFilters) {
            const canvas = await renderCanvasForExport(state.currentImage, state.corners, filter.content);
            const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));

            // File Naming: [Timestamp]_[FilterName].png
            // This ensures the OS sorts them chronologically by source image, keeping the group together
            const finalName = `${ts}_${filter.name}.png`;

            // Save directly using File Handle API
            const fileHandle = await state.publishedDirHandle.getFileHandle(finalName, { create: true });
            const writable = await fileHandle.createWritable();
            await writable.write(blob);
            await writable.close();
            console.log("Published: ", finalName);
            appendLog(`PUBLISH: Generated and saved [${finalName}] for raw image [${state.currentPhoto.name}]`);
        }

        // Mark the raw photo as processed in our fast lookup set
        state.processedFiles.add(state.currentPhoto.name);

        // Loop complete, move to next
        dom.btnPublish.disabled = false;
        dom.btnPublish.innerHTML = `
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" style="margin-right: 8px;">
                <polyline points="20 6 9 17 4 12"></polyline>
            </svg>
            Aprobar y Publicar
        `;

        processNextInQueue();

    } catch (err) {
        console.error(err);
        alert("Error al publicar: " + err.message);
        dom.btnPublish.disabled = false;
        dom.btnPublish.innerText = "Intentar Nuevamente";
    }
}


// --- VIEW & INTERACTION UTILS ---

function initCalibrationBox(w, h) {
    const padX = w * 0.25;
    const padY = h * 0.25;
    state.corners = [
        { x: padX, y: padY },
        { x: w - padX, y: padY },
        { x: w - padX, y: h - padY },
        { x: padX, y: h - padY }
    ];
}

function showHandles() {
    dom.handles.forEach(h => h.style.display = 'block');
    dom.guideLines.svg.style.display = 'block';
}

function hideHandles() {
    dom.handles.forEach(h => h.style.display = 'none');
    dom.guideLines.svg.style.display = 'none';
}

function startDrag(e) {
    const id = e.target.id;
    if (handleMap[id] !== undefined) {
        state.dragIndex = handleMap[id];
        e.preventDefault();
        dom.magnifier.style.display = 'block';
        updateMagnifier(e);
    }
}

function drag(e) {
    if (state.dragIndex === -1) return;
    if (!state.currentImage) return;

    const rect = dom.bgImgElement.getBoundingClientRect();
    const scaleX = state.currentImage.width / rect.width;
    const scaleY = state.currentImage.height / rect.height;

    // Strict boundary restriction relative to the image bounding rect on the screen
    const relX = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
    const relY = Math.max(0, Math.min(rect.height, e.clientY - rect.top));

    let natX = relX * scaleX;
    let natY = relY * scaleY;

    state.corners[state.dragIndex] = { x: natX, y: natY };

    updateView();
    updateMagnifier(e, natX, natY);
}

function endDrag() {
    state.dragIndex = -1;
    dom.magnifier.style.display = 'none';
}

function updateMagnifier(e, natX, natY) {
    if (!dom.magnifier.style.display || dom.magnifier.style.display === 'none') return;

    const magSize = 150;
    const offset = 20;
    let top = e.clientY - magSize - offset;
    let left = e.clientX - magSize / 2;
    if (top < 0) top = e.clientY + offset;

    dom.magnifier.style.top = top + 'px';
    dom.magnifier.style.left = left + 'px';

    const zoom = 4;
    const bgW = state.currentImage.width * zoom;
    const bgH = state.currentImage.height * zoom;

    dom.magnifier.style.backgroundSize = `${bgW}px ${bgH}px`;

    if (natX !== undefined) {
        const posX = -(natX * zoom - magSize / 2);
        const posY = -(natY * zoom - magSize / 2);
        dom.magnifier.style.backgroundPosition = `${posX}px ${posY}px`;
    }
}

function updateView() {
    if (!state.currentImage) return;

    const rect = dom.bgImgElement.getBoundingClientRect();
    const scaleX = rect.width / state.currentImage.width;
    const scaleY = rect.height / state.currentImage.height;

    state.corners.forEach((corner, idx) => {
        const handleEl = dom.handles[idx];
        const screenX = corner.x * scaleX;
        const screenY = corner.y * scaleY;
        handleEl.style.left = screenX + 'px';
        handleEl.style.top = screenY + 'px';
    });

    updateGuidelines(scaleX, scaleY);
    applyWarpTransform();
}

function updateGuidelines(sx, sy) {
    const c = state.corners;
    const lines = dom.guideLines;
    setLine(lines.top, c[0], c[1], sx, sy);
    setLine(lines.right, c[1], c[2], sx, sy);
    setLine(lines.bottom, c[2], c[3], sx, sy);
    setLine(lines.left, c[3], c[0], sx, sy);
}

function setLine(lineEl, p1, p2, sx, sy) {
    lineEl.setAttribute('x1', p1.x * sx);
    lineEl.setAttribute('y1', p1.y * sy);
    lineEl.setAttribute('x2', p2.x * sx);
    lineEl.setAttribute('y2', p2.y * sy);
}

function applyWarpTransform() {
    if (!state.currentImage) return;

    const rect = dom.bgImgElement.getBoundingClientRect();
    const W = rect.width;
    const H = rect.height;

    const src = [0, 0, W, 0, W, H, 0, H];

    const scaleX = W / state.currentImage.width;
    const scaleY = H / state.currentImage.height;

    const dst = [];
    state.corners.forEach(c => {
        dst.push(c.x * scaleX);
        dst.push(c.y * scaleY);
    });

    const transform = computeHomography(src, dst);

    const val = [
        transform[0], transform[3], 0, transform[6],
        transform[1], transform[4], 0, transform[7],
        0, 0, 1, 0,
        transform[2], transform[5], 0, transform[8]
    ];

    const matrixStr = `matrix3d(${val.join(',')})`;
    dom.warpBox.style.transform = matrixStr;
    dom.warpBox.style.transformOrigin = '0 0';
    dom.warpBox.style.width = W + 'px';
    dom.warpBox.style.height = H + 'px';

    // Also scale and update the replicas in the sidebar
    if (typeof updateReplicaTransforms === 'function') {
        updateReplicaTransforms();
    }
}


// --- HOMOGRAPHY & RENDER ---

function computeHomography(src, dst) {
    let a = [], b = [];
    for (let i = 0; i < 4; i++) {
        let x = src[2 * i], y = src[2 * i + 1];
        let X = dst[2 * i], Y = dst[2 * i + 1];
        a.push([x, y, 1, 0, 0, 0, -x * X, -y * X]);
        a.push([0, 0, 0, x, y, 1, -x * Y, -y * Y]);
        b.push(X);
        b.push(Y);
    }
    let h = solveLinearSystem(a, b);
    h.push(1);
    return h;
}

function solveLinearSystem(A, B) {
    let n = A.length;
    for (let i = 0; i < n; i++) {
        let maxEl = Math.abs(A[i][i]), maxRow = i;
        for (let k = i + 1; k < n; k++) {
            if (Math.abs(A[k][i]) > maxEl) {
                maxEl = Math.abs(A[k][i]);
                maxRow = k;
            }
        }
        for (let k = i; k < n; k++) {
            let tmp = A[maxRow][k]; A[maxRow][k] = A[i][k]; A[i][k] = tmp;
        }
        let tmp = B[maxRow]; B[maxRow] = B[i]; B[i] = tmp;
        for (let k = i + 1; k < n; k++) {
            let c = -A[k][i] / A[i][i];
            for (let j = i; j < n; j++) {
                if (i === j) A[k][j] = 0;
                else A[k][j] += c * A[i][j];
            }
            B[k] += c * B[i];
        }
    }
    let x = new Array(n);
    for (let i = n - 1; i > -1; i--) {
        let sum = 0;
        for (let j = i + 1; j < n; j++) sum += A[i][j] * x[j];
        x[i] = (B[i] - sum) / A[i][i];
    }
    return x;
}

function loadImageFile(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (e) => {
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = reject;
            img.src = e.target.result;
        };
        reader.readAsDataURL(file);
    });
}

function renderCanvasForExport(bgImage, cornerCoords, svgString) {
    return new Promise((resolve) => {
        if (!bgImage || !svgString) return resolve(null);

        const canvas = document.createElement('canvas');
        canvas.width = bgImage.width;
        canvas.height = bgImage.height;

        const glCanvas = document.createElement('canvas');
        glCanvas.width = canvas.width;
        glCanvas.height = canvas.height;

        const gl = glCanvas.getContext('webgl', { preserveDrawingBuffer: true });

        const TEX_W = 2048;
        const TEX_H = 2048;
        const svgImg = new Image();
        const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
        const url = URL.createObjectURL(svgBlob);

        svgImg.onload = () => {
            const texCvs = document.createElement('canvas');
            texCvs.width = TEX_W;
            texCvs.height = TEX_H;
            const tCtx = texCvs.getContext('2d');
            tCtx.drawImage(svgImg, 0, 0, TEX_W, TEX_H);

            warpImageWebGL(gl, texCvs, cornerCoords, canvas.width, canvas.height);

            const ctx = canvas.getContext('2d');
            ctx.drawImage(bgImage, 0, 0);
            ctx.globalAlpha = parseFloat(dom.opacitySlider.value);
            ctx.drawImage(glCanvas, 0, 0);

            URL.revokeObjectURL(url);
            resolve(canvas);
        };
        svgImg.src = url;
    });
}

function warpImageWebGL(gl, textureImage, corners, outW, outH) {
    if (!gl) return;

    // WebGL setup details preserved perfectly from previous implementation
    const vsSource = `
        attribute vec2 a_position;
        attribute vec2 a_texCoord;
        varying vec2 v_texCoord;
        void main() {
            vec2 zeroToOne = a_position / vec2(${outW}.0, ${outH}.0);
            vec2 zeroToTwo = zeroToOne * 2.0;
            vec2 clipSpace = zeroToTwo * vec2(1, -1) + vec2(-1, 1);
            gl_Position = vec4(clipSpace, 0, 1);
            v_texCoord = a_texCoord;
        }
    `;

    const fsSource = `
        precision mediump float;
        uniform sampler2D u_image;
        varying vec2 v_texCoord;
        void main() {
            gl_FragColor = texture2D(u_image, v_texCoord);
        }
    `;

    const vs = createShader(gl, gl.VERTEX_SHADER, vsSource);
    const fs = createShader(gl, gl.FRAGMENT_SHADER, fsSource);
    const program = createProgram(gl, vs, fs);
    gl.useProgram(program);

    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, textureImage);

    const GRID_SIZE = 20;
    const positions = [];
    const texCoords = [];

    const src = [0, 0, 1, 0, 1, 1, 0, 1];
    const dst = [];
    corners.forEach(c => { dst.push(c.x); dst.push(c.y); });
    const H = computeHomography(src, dst);

    for (let y = 0; y < GRID_SIZE; y++) {
        for (let x = 0; x < GRID_SIZE; x++) {
            const u0 = x / GRID_SIZE;
            const v0 = y / GRID_SIZE;
            const u1 = (x + 1) / GRID_SIZE;
            const v1 = (y + 1) / GRID_SIZE;

            addVert(u0, v0, H, positions, texCoords);
            addVert(u1, v0, H, positions, texCoords);
            addVert(u0, v1, H, positions, texCoords);

            addVert(u0, v1, H, positions, texCoords);
            addVert(u1, v0, H, positions, texCoords);
            addVert(u1, v1, H, positions, texCoords);
        }
    }

    const positionLocation = gl.getAttribLocation(program, "a_position");
    const texCoordLocation = gl.getAttribLocation(program, "a_texCoord");

    const positionBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(positions), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(positionLocation);
    gl.vertexAttribPointer(positionLocation, 2, gl.FLOAT, false, 0, 0);

    const texCoordBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, texCoordBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(texCoords), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(texCoordLocation);
    gl.vertexAttribPointer(texCoordLocation, 2, gl.FLOAT, false, 0, 0);

    gl.viewport(0, 0, outW, outH);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, positions.length / 2);
}

function addVert(u, v, H, posArr, texArr) {
    const z = H[6] * u + H[7] * v + H[8];
    const x = (H[0] * u + H[1] * v + H[2]) / z;
    const y = (H[3] * u + H[4] * v + H[5]) / z;
    posArr.push(x, y);
    texArr.push(u, v);
}

function createShader(gl, type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return null;
    return shader;
}

function createProgram(gl, vs, fs) {
    const program = gl.createProgram();
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
    return program;
}

init();

/**
 * Web Warper Logic - Multi-Batch Edition
 * Handles multi-file loading (BG & SVG), interactive handles, homography calc, and NxM batch export.
 */

// --- State ---
const state = {
    bgImage: null,      // Current Image Object
    bgFiles: [],        // Array of File objects (Backgrounds)
    currentIndex: 0,    // Current background index

    // Sessions store the corner coordinates for each background
    sessions: [],

    svgFiles: [],
    svgContent: null,
    svgName: 'overlay',

    // Active Corners (Natural Coordinates)
    corners: [
        { x: 100, y: 100 },
        { x: 400, y: 100 },
        { x: 400, y: 400 },
        { x: 100, y: 400 }
    ],

    dragIndex: -1
};

// --- DOM Elements ---
const dom = {
    bgInput: document.getElementById('bgInput'),
    svgInput: document.getElementById('svgInput'),
    opacitySlider: document.getElementById('opacitySlider'),

    // Panels
    batchControls: document.getElementById('batch-controls'),
    singleControls: document.getElementById('single-controls'),

    // Batch UI
    batchCounter: document.getElementById('batch-counter'),
    prevBtn: document.getElementById('prevBtn'),
    nextBtn: document.getElementById('nextBtn'),
    batchFinishBtn: document.getElementById('batchFinishBtn'),
    saveBtn: document.getElementById('saveBtn'),

    canvasContainer: document.getElementById('canvas-container'),
    bgImgElement: document.getElementById('background-img'),
    warpBox: document.getElementById('warp-box'),
    svgContainer: document.getElementById('svg-content'),
    emptyState: document.getElementById('empty-state'),
    magnifier: document.getElementById('magnifier'),

    handles: [
        document.getElementById('handle-TL'),
        document.getElementById('handle-TR'),
        document.getElementById('handle-BR'),
        document.getElementById('handle-BL')
    ],

    guideLines: {
        top: document.getElementById('line-top'),
        right: document.getElementById('line-right'),
        bottom: document.getElementById('line-bottom'),
        left: document.getElementById('line-left')
    }
};

const handleMap = { 'handle-TL': 0, 'handle-TR': 1, 'handle-BR': 2, 'handle-BL': 3 };

// --- Initialization ---
function init() {
    dom.bgInput.addEventListener('change', handleBgUpload);
    dom.svgInput.addEventListener('change', handleSvgUpload);

    dom.opacitySlider.addEventListener('input', (e) => {
        dom.warpBox.style.opacity = e.target.value;
    });

    // Controls
    dom.prevBtn.addEventListener('click', () => navigateBatch(-1));
    dom.nextBtn.addEventListener('click', () => navigateBatch(1));
    dom.batchFinishBtn.addEventListener('click', handleBatchExport);
    dom.saveBtn.addEventListener('click', handleSingleExport);

    // Drag Logic
    dom.handles.forEach(h => h.addEventListener('mousedown', startDrag));
    window.addEventListener('mousemove', drag);
    window.addEventListener('mouseup', endDrag);

    dom.canvasContainer.style.display = 'none';
}

// --- Batch & Upload Logic ---

function handleBgUpload(e) {
    const files = Array.from(e.target.files);
    if (!files.length) return;

    // Reset State
    state.bgFiles = files;
    state.currentIndex = 0;
    state.sessions = new Array(files.length).fill(null);

    checkBatchMode();
    loadImageAtIndex(0);
}

function handleSvgUpload(e) {
    const files = Array.from(e.target.files);
    if (!files.length) return;

    state.svgFiles = files;

    const firstFile = files[0];
    state.svgName = firstFile.name.replace('.svg', '');

    loadSvgForPreview(firstFile);
    checkBatchMode();
}

function checkBatchMode() {
    const hasMultiBg = state.bgFiles.length > 1;

    if (hasMultiBg) {
        dom.batchControls.style.display = 'flex';
        dom.singleControls.style.display = 'none';
    } else {
        if (state.svgFiles.length > 1) {
            dom.batchControls.style.display = 'flex';
            dom.singleControls.style.display = 'none';
            dom.prevBtn.disabled = true;
            dom.nextBtn.disabled = true;
        } else {
            dom.batchControls.style.display = 'none';
            dom.singleControls.style.display = 'flex';
        }
    }

    updateUIState();
}


function loadSvgForPreview(file) {
    const reader = new FileReader();
    reader.onload = (evt) => {
        const parser = new DOMParser();
        const doc = parser.parseFromString(evt.target.result, "image/svg+xml");
        const svgElement = doc.documentElement;

        svgElement.setAttribute('width', '100%');
        svgElement.setAttribute('height', '100%');
        svgElement.setAttribute('preserveAspectRatio', 'none');

        dom.svgContainer.innerHTML = '';
        dom.svgContainer.appendChild(svgElement);
        state.svgContent = evt.target.result;

        updateView();
    };
    reader.readAsText(file);
}

function loadImageAtIndex(index) {
    if (index < 0 || index >= state.bgFiles.length) return;

    const file = state.bgFiles[index];
    const reader = new FileReader();

    reader.onload = (evt) => {
        const img = new Image();
        img.onload = () => {
            state.bgImage = img;
            dom.bgImgElement.src = evt.target.result;
            dom.magnifier.style.backgroundImage = `url('${evt.target.result}')`;

            dom.canvasContainer.style.display = 'block';
            dom.emptyState.style.display = 'none';

            restoreOrInitHandlePositions(index, img.width, img.height);
            updateUIState();
            updateView();
        };
        img.src = evt.target.result;
    };
    reader.readAsDataURL(file);
}

function restoreOrInitHandlePositions(index, w, h) {
    if (state.sessions[index]) {
        state.corners = JSON.parse(JSON.stringify(state.sessions[index].corners));
    }
    else {
        if (index > 0 && state.sessions[index - 1]) {
            state.corners = JSON.parse(JSON.stringify(state.sessions[index - 1].corners));
        } else {
            const padX = w * 0.25;
            const padY = h * 0.25;
            state.corners = [
                { x: padX, y: padY },
                { x: w - padX, y: padY },
                { x: w - padX, y: h - padY },
                { x: padX, y: h - padY }
            ];
        }
    }
}

function saveCurrentState() {
    if (state.bgFiles.length === 0) return;
    state.sessions[state.currentIndex] = {
        corners: JSON.parse(JSON.stringify(state.corners)),
        visited: true
    };
}

function navigateBatch(delta) {
    saveCurrentState();
    const newIndex = state.currentIndex + delta;
    if (newIndex >= 0 && newIndex < state.bgFiles.length) {
        state.currentIndex = newIndex;
        loadImageAtIndex(newIndex);
    }
}

function updateUIState() {
    if (state.bgFiles.length === 0) return;

    const total = state.bgFiles.length;
    const current = state.currentIndex + 1;
    dom.batchCounter.innerText = `Fotografía ${current} de ${total}`; // [LOC] Spanish

    if (total > 1) {
        dom.prevBtn.disabled = (state.currentIndex === 0);
        dom.nextBtn.disabled = (state.currentIndex === total - 1);
    }
}

// --- Interaction ---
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
    if (!state.bgImage) return;

    const rect = dom.bgImgElement.getBoundingClientRect();
    const scaleX = state.bgImage.width / rect.width;
    const scaleY = state.bgImage.height / rect.height;

    const relX = e.clientX - rect.left;
    const relY = e.clientY - rect.top;

    let natX = relX * scaleX;
    let natY = relY * scaleY;

    natX = Math.max(0, Math.min(state.bgImage.width, natX));
    natY = Math.max(0, Math.min(state.bgImage.height, natY));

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
    const bgW = state.bgImage.width * zoom;
    const bgH = state.bgImage.height * zoom;

    dom.magnifier.style.backgroundSize = `${bgW}px ${bgH}px`;

    if (natX !== undefined) {
        const posX = -(natX * zoom - magSize / 2);
        const posY = -(natY * zoom - magSize / 2);
        dom.magnifier.style.backgroundPosition = `${posX}px ${posY}px`;
    }
}

// --- View ---
function updateView() {
    if (!state.bgImage) return;

    const rect = dom.bgImgElement.getBoundingClientRect();
    const scaleX = rect.width / state.bgImage.width;
    const scaleY = rect.height / state.bgImage.height;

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
    if (!state.bgImage) return;

    const rect = dom.bgImgElement.getBoundingClientRect();
    const W = rect.width;
    const H = rect.height;

    const src = [0, 0, W, 0, W, H, 0, H];

    const scaleX = W / state.bgImage.width;
    const scaleY = H / state.bgImage.height;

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
}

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

// --- Export Logic ---

function handleSingleExport() {
    renderCanvasForExport(state.bgImage, state.corners, state.svgContent)
        .then(canvas => {
            const link = document.createElement('a');
            link.download = `${state.svgName}_result.png`;
            link.href = canvas.toDataURL('image/png');
            link.click();
        });
}

// Combinatorial Batch Export
async function handleBatchExport() {
    saveCurrentState();

    if (!state.bgFiles.length) return;
    const hasManySvgs = state.svgFiles.length > 0;
    const svgsToProcess = hasManySvgs ? state.svgFiles : [{ name: state.svgName, content: state.svgContent }];

    if (!window.JSZip) return;

    const zip = new JSZip();
    const folder = zip.folder("warped_images");

    dom.batchFinishBtn.innerText = "Procesando..."; // [LOC] Spanish
    dom.batchFinishBtn.disabled = true;

    try {
        // Double Loop: backgrounds * svgs
        for (let i = 0; i < state.bgFiles.length; i++) {
            const bgFile = state.bgFiles[i];
            const img = await loadImageFile(bgFile);

            let corners = null;
            if (state.sessions[i]) {
                corners = state.sessions[i].corners;
            } else {
                for (let k = i - 1; k >= 0; k--) {
                    if (state.sessions[k]) {
                        corners = state.sessions[k].corners;
                        break;
                    }
                }
                if (!corners) {
                    corners = [
                        { x: img.width * 0.25, y: img.height * 0.25 },
                        { x: img.width * 0.75, y: img.height * 0.25 },
                        { x: img.width * 0.75, y: img.height * 0.75 },
                        { x: img.width * 0.25, y: img.height * 0.75 }
                    ];
                }
                state.sessions[i] = { corners: corners, visited: false };
            }

            // Inner Loop: SVGs
            for (let j = 0; j < svgsToProcess.length; j++) {
                let svgString, svgName;

                if (hasManySvgs) {
                    const sFile = svgsToProcess[j];
                    svgName = sFile.name.replace('.svg', '');
                    svgString = await loadTextFile(sFile);
                } else {
                    svgName = svgsToProcess[j].name;
                    svgString = svgsToProcess[j].content;
                }

                const canvas = await renderCanvasForExport(img, corners, svgString);
                const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));

                const fileName = `${svgName}_${i + 1}.png`;
                folder.file(fileName, blob);
            }
        }

        const content = await zip.generateAsync({ type: "blob" });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(content);
        link.download = "batch_overlays.zip";
        link.click();

    } catch (err) {
        console.error(err);
        alert("Error durante el procesamiento"); // [LOC] Spanish
    } finally {
        dom.batchFinishBtn.innerText = "Terminar y descargar"; // [LOC] Spanish
        dom.batchFinishBtn.disabled = false;
    }
}

// Helpers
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

function loadTextFile(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (e) => resolve(e.target.result);
        reader.onerror = reject;
        reader.readAsText(file);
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

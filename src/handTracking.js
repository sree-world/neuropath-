
import {
  FilesetResolver,
  HandLandmarker
} from '@mediapipe/tasks-vision';

// =====================================================
// NEUROPATH 4.0
// STABLE HAND TRACKING + COMPACT CAMERA UI
// =====================================================

let handLandmarker = null;
let cameraStream = null;
let animationFrameId = null;

let isRunning = false;
let isStarting = false;
let lastVideoTime = -1;

let video = null;
let canvas = null;
let ctx = null;
let statusText = null;
let startButton = null;
let stopButton = null;

let gestureCallback = () => {};

// Gesture state
let wasPinching = false;
let candidateMode = 'neutral';
let candidateFrames = 0;
let stableMode = 'neutral';

// Smoothing state
let smoothedX = null;
let smoothedY = null;
let smoothedPinchDistance = null;
let smoothedIndexX = null;
let smoothedIndexY = null;

// =====================================================
// CONFIGURATION
// =====================================================

const SMOOTHING_FACTOR = 0.18;
const REQUIRED_STABLE_FRAMES = 4;

const PINCH_ENTER_THRESHOLD = 0.25;
const PINCH_EXIT_THRESHOLD = 0.35;

// =====================================================
// 1. CALLBACK CONNECTION
// =====================================================

export function setHandGestureCallback(callback) {
  gestureCallback =
    typeof callback === 'function' ? callback : () => {};
}

// =====================================================
// 2. CREATE CAMERA PANEL
// =====================================================

function createCameraPanel() {
  if (document.getElementById('neuropath-camera-panel')) return;

  const panel = document.createElement('div');
  panel.id = 'neuropath-camera-panel';

  panel.innerHTML = `
    <div class="np-camera-header">
      <span>NEUROPATH HAND CONTROL</span>
      <span id="np-camera-status">OFFLINE</span>
    </div>

    <div class="np-camera-view">
      <video id="np-hand-video" autoplay playsinline muted></video>
      <canvas id="np-hand-canvas"></canvas>
      <div id="np-camera-placeholder">Camera preview</div>
    </div>

    <div class="np-camera-controls">
      <button id="np-camera-start">Start Camera</button>
      <button id="np-camera-stop" disabled>Stop</button>
    </div>

    <div id="np-active-gesture">
      Gesture: Inactive
    </div>

    <div class="np-camera-footer">
      Open palm: Rotate | Pinch: Zoom<br>
      Fist: Pause | Index finger: Point-Select
    </div>
  `;

  document.body.appendChild(panel);

  const style = document.createElement('style');

  style.textContent = `
    /* =========================================
       COMPACT CAMERA PANEL
    ========================================= */

    #neuropath-camera-panel {
      position: fixed !important;

      left: 20px !important;
      bottom: 20px !important;
      right: auto !important;

      width: 250px;

      padding: 11px;

      z-index: 25;

      background: rgba(8, 18, 38, 0.97);

      border: 1px solid #2878c8;
      border-radius: 12px;

      color: white;

      font-family: Arial, sans-serif;

      box-shadow: 0 8px 28px rgba(0,0,0,0.35);

      box-sizing: border-box;
    }

    /* HEADER */

    .np-camera-header {
      display: flex;

      justify-content: space-between;
      align-items: center;

      gap: 8px;

      font-size: 10px;
      font-weight: bold;

      letter-spacing: 0.6px;

      margin-bottom: 8px;
    }

    #np-camera-status {
      color: #ffb74d;
      font-size: 9px;
      white-space: nowrap;
    }

    /* CAMERA PREVIEW */

    .np-camera-view {
      position: relative;

      width: 100%;

      aspect-ratio: 4 / 3;

      overflow: hidden;

      border-radius: 8px;

      background: #101b2c;
    }

    #np-hand-video,
    #np-hand-canvas {
      position: absolute;

      inset: 0;

      width: 100%;
      height: 100%;

      object-fit: cover;

      transform: scaleX(-1);
    }

    #np-hand-canvas {
      pointer-events: none;
    }

    #np-camera-placeholder {
      position: absolute;

      inset: 0;

      display: flex;

      align-items: center;
      justify-content: center;

      color: #9aacc5;

      font-size: 11px;

      pointer-events: none;
    }

    /* BUTTONS */

    .np-camera-controls {
      display: flex;

      gap: 7px;

      margin-top: 9px;
    }

    .np-camera-controls button {
      flex: 1;

      padding: 8px 5px;

      border: none;

      border-radius: 6px;

      font-size: 10px;
      font-weight: bold;

      cursor: pointer;

      transition: background 0.2s;
    }

    #np-camera-start {
      background: #1685e8;
      color: white;
    }

    #np-camera-start:hover:not(:disabled) {
      background: #2998fa;
    }

    #np-camera-stop {
      background: #26374e;
      color: white;
    }

    #np-camera-stop:hover:not(:disabled) {
      background: #354d69;
    }

    .np-camera-controls button:disabled {
      opacity: 0.45;
      cursor: not-allowed;
    }

    /* ACTIVE GESTURE */

    #np-active-gesture {
      margin-top: 8px;

      padding: 7px;

      background: rgba(40, 120, 200, 0.15);

      border-radius: 6px;

      color: #55e6a5;

      font-size: 10px;
      font-weight: bold;
    }

    /* FOOTER */

    .np-camera-footer {
      color: #9aacc5;

      font-size: 9px;

      margin-top: 8px;

      line-height: 1.5;
    }

    /* MOBILE */

    @media (max-width: 600px) {
      #neuropath-camera-panel {
        width: 210px;

        left: 10px !important;
        bottom: 10px !important;

        right: auto !important;

        padding: 9px;
      }

      .np-camera-header {
        font-size: 9px;
      }

      .np-camera-footer {
        font-size: 9px;
      }
    }
  `;

  document.head.appendChild(style);

  video = document.getElementById('np-hand-video');
  canvas = document.getElementById('np-hand-canvas');
  ctx = canvas.getContext('2d');

  statusText = document.getElementById('np-camera-status');

  startButton = document.getElementById('np-camera-start');
  stopButton = document.getElementById('np-camera-stop');

  startButton.addEventListener('click', startHandTracking);
  stopButton.addEventListener('click', stopHandTracking);
}

// =====================================================
// 3. RESET GESTURE STATE
// =====================================================

function resetGestureState() {
  wasPinching = false;

  candidateMode = 'neutral';
  candidateFrames = 0;
  stableMode = 'neutral';

  smoothedX = null;
  smoothedY = null;
  smoothedPinchDistance = null;
  smoothedIndexX = null;
  smoothedIndexY = null;
}

// =====================================================
// 4. MEDIAPIPE INITIALIZATION
// =====================================================

async function initializeHandLandmarker() {
  if (handLandmarker) return handLandmarker;

  statusText.textContent = 'LOADING MODEL';

  const vision = await FilesetResolver.forVisionTasks(
    'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/wasm'
  );

  const modelUrl =
    'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

  const options = {
    baseOptions: {
      modelAssetPath: modelUrl,
      delegate: 'GPU'
    },

    runningMode: 'VIDEO',

    numHands: 1,

    minHandDetectionConfidence: 0.65,
    minHandPresenceConfidence: 0.65,
    minTrackingConfidence: 0.65
  };

  try {
    handLandmarker = await HandLandmarker.createFromOptions(
      vision,
      options
    );

  } catch (error) {
    console.warn(
      'GPU initialization failed. Trying CPU.',
      error
    );

    options.baseOptions.delegate = 'CPU';

    handLandmarker = await HandLandmarker.createFromOptions(
      vision,
      options
    );
  }

  return handLandmarker;
}

// =====================================================
// 5. START CAMERA
// =====================================================

async function startHandTracking() {
  if (isRunning || isStarting) return;

  isStarting = true;

  if (startButton) {
    startButton.disabled = true;
  }

  try {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Camera requires localhost or HTTPS.');
    }

    statusText.textContent = 'STARTING';

    await initializeHandLandmarker();

    cameraStream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: 'user',

        width: { ideal: 640 },
        height: { ideal: 480 }
      },

      audio: false
    });

    video.srcObject = cameraStream;

    await new Promise((resolve, reject) => {
      if (video.readyState >= HTMLMediaElement.HAVE_METADATA) {
        resolve();
        return;
      }

      video.onloadedmetadata = resolve;
      video.onerror = reject;
    });

    await video.play();

    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;

    document.getElementById(
      'np-camera-placeholder'
    ).style.display = 'none';

    resetGestureState();

    isRunning = true;
    lastVideoTime = -1;

    statusText.textContent = 'CAMERA ACTIVE';
    statusText.style.color = '#55e6a5';

    stopButton.disabled = false;

    detectHands();

  } catch (error) {
    console.error('NeuroPath camera error:', error);

    statusText.textContent = 'CAMERA ERROR';
    statusText.style.color = '#ff7777';

    stopCameraStream();

    if (startButton) startButton.disabled = false;
    if (stopButton) stopButton.disabled = true;

    alert(
      'Unable to start hand tracking. Check camera permissions and Console.'
    );

  } finally {
    isStarting = false;
  }
}

// =====================================================
// 6. DISTANCE CALCULATION
// =====================================================

function distance(a, b) {
  return Math.hypot(
    a.x - b.x,
    a.y - b.y
  );
}

// =====================================================
// 7. FINGER EXTENSION DETECTION
// =====================================================

function getFingerState(landmarks) {
  const wrist = landmarks[0];

  const fingerPairs = [
    [8, 6],
    [12, 10],
    [16, 14],
    [20, 18]
  ];

  const fingerStates = fingerPairs.map(([tip, pip]) => {
    const tipDistance = distance(wrist, landmarks[tip]);
    const pipDistance = distance(wrist, landmarks[pip]);

    return tipDistance > pipDistance * 1.15;
  });

  return {
    fingerStates,

    extendedFingers: fingerStates.filter(Boolean).length,

    indexExtended: fingerStates[0],
    middleExtended: fingerStates[1],
    ringExtended: fingerStates[2],
    littleExtended: fingerStates[3]
  };
}

// =====================================================
// 8. GESTURE CLASSIFICATION
// =====================================================

function classifyGesture(landmarks) {
  const {
    extendedFingers,
    indexExtended,
    middleExtended,
    ringExtended,
    littleExtended
  } = getFingerState(landmarks);

  const pinchDistance = distance(
    landmarks[4],
    landmarks[8]
  );

  const palmSize = Math.max(
    distance(landmarks[0], landmarks[9]),
    0.001
  );

  const pinchRatio = pinchDistance / palmSize;

  let mode = 'neutral';

  if (extendedFingers >= 4) {
    mode = 'open';
    wasPinching = false;

  } else if (
    indexExtended &&
    !middleExtended &&
    !ringExtended &&
    !littleExtended
  ) {
    mode = 'point';
    wasPinching = false;

  } else {
    if (wasPinching) {
      wasPinching = pinchRatio < PINCH_EXIT_THRESHOLD;

    } else {
      wasPinching = pinchRatio < PINCH_ENTER_THRESHOLD;
    }

    if (wasPinching && extendedFingers >= 2) {
      mode = 'pinch';

    } else {
      wasPinching = false;

      if (extendedFingers <= 1) {
        mode = 'fist';
      }
    }
  }

  const palmPoints = [
    landmarks[0],
    landmarks[5],
    landmarks[9],
    landmarks[13],
    landmarks[17]
  ];

  const palmX =
    palmPoints.reduce((sum, point) => sum + point.x, 0) /
    palmPoints.length;

  const palmY =
    palmPoints.reduce((sum, point) => sum + point.y, 0) /
    palmPoints.length;

  const indexX = 1 - landmarks[8].x;
  const indexY = landmarks[8].y;

  return {
    mode,

    x: 1 - palmX,
    y: palmY,

    pinchDistance,
    pinchRatio,

    extendedFingers,

    indexX,
    indexY
  };
}

// =====================================================
// 9. EXPONENTIAL SMOOTHING
// =====================================================

function smoothValue(previous, current) {
  if (previous === null) return current;

  const difference = current - previous;

  if (Math.abs(difference) < 0.004) {
    return previous;
  }

  return previous + difference * SMOOTHING_FACTOR;
}

// =====================================================
// 10. SMOOTH COMPLETE GESTURE
// =====================================================

function smoothGesture(gesture) {
  smoothedX = smoothValue(smoothedX, gesture.x);
  smoothedY = smoothValue(smoothedY, gesture.y);

  smoothedPinchDistance = smoothValue(
    smoothedPinchDistance,
    gesture.pinchDistance
  );

  smoothedIndexX = smoothValue(
    smoothedIndexX,
    gesture.indexX
  );

  smoothedIndexY = smoothValue(
    smoothedIndexY,
    gesture.indexY
  );

  return {
    ...gesture,

    x: smoothedX,
    y: smoothedY,

    pinchDistance: smoothedPinchDistance,

    indexX: smoothedIndexX,
    indexY: smoothedIndexY
  };
}

// =====================================================
// 11. GESTURE STABILIZATION
// =====================================================

function stabilizeGesture(gesture) {
  if (gesture.mode === candidateMode) {
    candidateFrames++;

  } else {
    candidateMode = gesture.mode;
    candidateFrames = 1;
  }

  if (candidateFrames >= REQUIRED_STABLE_FRAMES) {
    stableMode = candidateMode;
  }

  return {
    ...gesture,
    mode: stableMode
  };
}

// =====================================================
// 12. HAND DETECTION LOOP
// =====================================================

function detectHands() {
  if (!isRunning) return;

  try {
    if (
      video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA &&
      video.currentTime !== lastVideoTime
    ) {
      lastVideoTime = video.currentTime;

      const results = handLandmarker.detectForVideo(
        video,
        performance.now()
      );

      ctx.clearRect(0, 0, canvas.width, canvas.height);

      if (results.landmarks && results.landmarks.length > 0) {
        const landmarks = results.landmarks[0];

        drawHandLandmarks(landmarks);

        const rawGesture = classifyGesture(landmarks);

        const stableGesture = stabilizeGesture(rawGesture);

        const finalGesture = smoothGesture(stableGesture);

        gestureCallback(finalGesture);

        statusText.textContent =
          finalGesture.mode.toUpperCase() + ' DETECTED';

        statusText.style.color = '#55e6a5';

        const activeGesture = document.getElementById(
          'np-active-gesture'
        );

        if (activeGesture) {
          activeGesture.textContent =
            'Gesture: ' + finalGesture.mode.toUpperCase();
        }

      } else {
        resetGestureState();

        gestureCallback({ mode: 'none' });

        statusText.textContent = 'SEARCHING HAND';
        statusText.style.color = '#ffb74d';

        const activeGesture = document.getElementById(
          'np-active-gesture'
        );

        if (activeGesture) {
          activeGesture.textContent =
            'Gesture: No hand detected';
        }
      }
    }

    animationFrameId = requestAnimationFrame(detectHands);

  } catch (error) {
    console.error('Hand detection error:', error);

    stopHandTracking();

    if (statusText) {
      statusText.textContent = 'DETECTION ERROR';
      statusText.style.color = '#ff7777';
    }
  }
}

// =====================================================
// 13. DRAW HAND LANDMARKS
// =====================================================

function drawHandLandmarks(landmarks) {
  const connections = HandLandmarker.HAND_CONNECTIONS;

  if (!connections) return;

  ctx.lineWidth = 3;
  ctx.strokeStyle = '#24c8ff';

  for (const connection of connections) {
    const start = landmarks[connection.start];
    const end = landmarks[connection.end];

    ctx.beginPath();

    ctx.moveTo(
      start.x * canvas.width,
      start.y * canvas.height
    );

    ctx.lineTo(
      end.x * canvas.width,
      end.y * canvas.height
    );

    ctx.stroke();
  }

  const indexTip = landmarks[8];

  ctx.beginPath();

  ctx.arc(
    indexTip.x * canvas.width,
    indexTip.y * canvas.height,
    8,
    0,
    Math.PI * 2
  );

  ctx.fillStyle = '#55e6a5';
  ctx.fill();

  for (const point of landmarks) {
    ctx.beginPath();

    ctx.arc(
      point.x * canvas.width,
      point.y * canvas.height,
      4,
      0,
      Math.PI * 2
    );

    ctx.fillStyle = '#ffffff';
    ctx.fill();
  }
}

// =====================================================
// 14. STOP CAMERA STREAM
// =====================================================

function stopCameraStream() {
  if (cameraStream) {
    cameraStream.getTracks().forEach(track => track.stop());

    cameraStream = null;
  }

  if (video) {
    video.pause();
    video.srcObject = null;
  }

  if (ctx && canvas) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  }
}

// =====================================================
// 15. STOP HAND TRACKING
// =====================================================

function stopHandTracking() {
  isRunning = false;

  resetGestureState();

  gestureCallback({ mode: 'none' });

  if (animationFrameId !== null) {
    cancelAnimationFrame(animationFrameId);

    animationFrameId = null;
  }

  stopCameraStream();

  if (statusText) {
    statusText.textContent = 'OFFLINE';
    statusText.style.color = '#ffb74d';
  }

  const activeGesture = document.getElementById(
    'np-active-gesture'
  );

  if (activeGesture) {
    activeGesture.textContent = 'Gesture: Inactive';
  }

  if (startButton) startButton.disabled = false;
  if (stopButton) stopButton.disabled = true;

  const placeholder = document.getElementById(
    'np-camera-placeholder'
  );

  if (placeholder) {
    placeholder.style.display = 'flex';
  }
}

// =====================================================
// 16. INITIALIZE CAMERA PANEL
// =====================================================

if (document.readyState === 'loading') {
  document.addEventListener(
    'DOMContentLoaded',
    createCameraPanel,
    { once: true }
  );

} else {
  createCameraPanel();
}

// =====================================================
// 17. CLEANUP
// =====================================================

window.addEventListener('pagehide', stopHandTracking);

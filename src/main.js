import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';

// 1. Scene & Camera Setup
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1a1a1a);

const camera = new THREE.PerspectiveCamera(
  75,
  window.innerWidth / window.innerHeight,
  0.1,
  1000
);
camera.position.set(0, 0, 10);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);

// 2. Lighting
const ambientLight = new THREE.AmbientLight(0xffffff, 0.8);
scene.add(ambientLight);

const directionalLight = new THREE.DirectionalLight(0xffffff, 1.5);
directionalLight.position.set(5, 5, 5);
scene.add(directionalLight);

// Global references
let brainModel = null;
let handLandmarker = undefined;
let webcamRunning = false;
let prevX = null;
let prevY = null;
let lastVideoTime = -1;

// Target rotation for smooth lerping
let targetRotationX = 0;
let targetRotationY = 0;

// JSON Data Storage
let brainstemData = {};

const videoElement = document.getElementById('webcam-video');

// Load Brainstem JSON Data
fetch('/brainstem_data.json')
  .then(response => response.json())
  .then(data => {
    brainstemData = data;
    console.log("Brainstem Data Loaded Successfully:", brainstemData);
  })
  .catch(error => console.error("Error loading JSON:", error));

// 3. Load GLTF Model (with transparency to reveal internal structures)
const loader = new GLTFLoader();

loader.load(
  '/models/brain.glb',
  function (gltf) {
    brainModel = gltf.scene;

    // Center and scale model automatically
    const box = new THREE.Box3().setFromObject(brainModel);
    const center = box.getCenter(new THREE.Vector3());
    
    brainModel.position.x -= center.x;
    brainModel.position.y -= center.y;
    brainModel.position.z -= center.z;

    brainModel.scale.set(2, 2, 2);

    // Make outer layers semi-transparent so internal structures are visible
    brainModel.traverse((child) => {
      if (child.isMesh) {
        console.log("Mesh found:", child.name);
        child.material.transparent = true;
        child.material.opacity = 0.5;
      }
    });

    scene.add(brainModel);
    console.log('Brain model loaded successfully!');
  },
  undefined,
  function (error) {
    console.error('Brain model could not load:', error);
  }
);

// 4. Raycasting Setup for Clicking Structures
const raycaster = new THREE.Raycaster();
const mouse = new THREE.Vector2();

window.addEventListener('click', (event) => {
  if (!brainModel) return;

  mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
  mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;

  raycaster.setFromCamera(mouse, camera);
  const intersects = raycaster.intersectObject(brainModel, true);

  if (intersects.length > 0) {
    const selectedMesh = intersects[0].object;
    console.log("Selected Mesh Name:", selectedMesh.name);

    if (brainstemData.structures) {
      const matchedStructure = brainstemData.structures.find(
        s => s.id.toLowerCase() === selectedMesh.name.toLowerCase()
      );

      if (matchedStructure) {
        console.log(`Found Structure: ${matchedStructure.name}`);
        console.log(`Description: ${matchedStructure.description}`);
      } else {
        console.log("Clicked mesh does not match a defined JSON structure ID yet.");
      }
    }
  }
});

// 5. MediaPipe Hand Landmarker Setup & Smooth Webcam Handling
async function createHandLandmarker() {
  const vision = await FilesetResolver.forVisionTasks(
    "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm"
  );
  
  handLandmarker = await HandLandmarker.createFromOptions(vision, {
    baseOptions: {
      modelAssetPath: `https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task`,
      delegate: "GPU"
    },
    runningMode: "VIDEO",
    numHands: 1
  });
  
  console.log("MediaPipe HandLandmarker loaded successfully!");
  startWebcam();
}

function startWebcam() {
  navigator.mediaDevices.getUserMedia({ video: true }).then((stream) => {
    videoElement.srcObject = stream;
    videoElement.addEventListener("loadeddata", predictWebcam);
    webcamRunning = true;
  }).catch((err) => {
    console.error("Error accessing webcam:", err);
  });
}

async function predictWebcam() {
  if (!handLandmarker) return;

  let startTimeMs = performance.now();
  if (videoElement.currentTime !== lastVideoTime) {
    lastVideoTime = videoElement.currentTime;
    const detectorResults = handLandmarker.detectForVideo(videoElement, startTimeMs);

    if (detectorResults.landmarks && detectorResults.landmarks.length > 0) {
      const indexFinger = detectorResults.landmarks[0][8];

      if (prevX !== null) {
        const deltaX = indexFinger.x - prevX;
        const deltaY = indexFinger.y - prevY;

        // Smooth accumulation with reduced sensitivity
        targetRotationY += deltaX * 2;
        targetRotationX += deltaY * 2;
      }

      prevX = indexFinger.x;
      prevY = indexFinger.y;
    } else {
      prevX = null;
      prevY = null;
    }
  }

  if (webcamRunning) {
    window.requestAnimationFrame(predictWebcam);
  }
}

createHandLandmarker();

// 6. Animation Loop with Smooth Lerping
function animate() {
  requestAnimationFrame(animate);

  if (brainModel) {
    // Smoothly glide current rotation towards target rotation
    brainModel.rotation.y += (targetRotationY - brainModel.rotation.y) * 0.1;
    brainModel.rotation.x += (targetRotationX - brainModel.rotation.x) * 0.1;
  }

  renderer.render(scene, camera);
}
animate();

// 7. Window Resize Handler
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});
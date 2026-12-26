
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

// =====================================================
// NEUROPATH 3.1
// WHOLE BRAIN + BRAINSTEM + SMART ANATOMICAL LABELS
// =====================================================

// 1. SCENE
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x171b24);

// 2. CAMERA
const camera = new THREE.PerspectiveCamera(
  45,
  window.innerWidth / window.innerHeight,
  0.01,
  10000
);

// 3. RENDERER
const renderer = new THREE.WebGLRenderer({
  antialias: true,
  alpha: false,
  powerPreference: 'high-performance'
});

renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.3;

document.body.style.margin = '0';
document.body.style.overflow = 'hidden';

renderer.domElement.style.display = 'block';
renderer.domElement.style.width = '100%';
renderer.domElement.style.height = '100%';

document.body.appendChild(renderer.domElement);

// 4. CONTROLS
const controls = new OrbitControls(camera, renderer.domElement);

controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.enableZoom = true;
controls.enableRotate = true;
controls.enablePan = false;
controls.minDistance = 0.1;
controls.maxDistance = 10000;

// 5. LIGHTING
scene.add(new THREE.AmbientLight(0xffffff, 1.5));
scene.add(new THREE.HemisphereLight(0xffffff, 0x596070, 1.2));

const mainLight = new THREE.DirectionalLight(0xffffff, 2.5);
mainLight.position.set(5, 8, 10);
scene.add(mainLight);

const fillLight = new THREE.DirectionalLight(0xb5cfff, 1.5);
fillLight.position.set(-7, 2, -5);
scene.add(fillLight);

const backLight = new THREE.DirectionalLight(0xffffff, 1.5);
backLight.position.set(0, -5, -8);
scene.add(backLight);

// =====================================================
// 6. HTML ELEMENTS
// =====================================================

const infoName = document.getElementById('structure-name');
const infoDescription = document.getElementById('structure-description');
const infoRelation = document.getElementById('structure-relation');

const resetButton = document.getElementById('reset-view');
const brainButton = document.getElementById('show-brain');
const brainstemButton = document.getElementById('show-brainstem');

function showInfo(name, description, relation) {
  if (infoName) infoName.textContent = name;
  if (infoDescription) infoDescription.textContent = description;
  if (infoRelation) infoRelation.textContent = relation;
}

showInfo(
  'NeuroPath Explorer',
  'Loading the 3D brain models...',
  'Please wait.'
);

// =====================================================
// 7. ANATOMICAL LABEL INTERFACE
// =====================================================

const labelOverlay = document.createElement('div');

labelOverlay.id = 'neuropath-label-overlay';

Object.assign(labelOverlay.style, {
  position: 'fixed',
  inset: '0',
  width: '100%',
  height: '100%',
  pointerEvents: 'none',
  overflow: 'hidden',
  zIndex: '30'
});

document.body.appendChild(labelOverlay);

const labelStyle = document.createElement('style');

labelStyle.textContent = `
  .anatomical-label {
    position: absolute;
    display: flex;
    align-items: center;
    padding: 8px 13px;
    background: rgba(15, 23, 42, 0.96);
    color: #ffffff;
    border: 1px solid #60a5fa;
    border-radius: 8px;
    font-family: Arial, sans-serif;
    font-size: 13px;
    font-weight: 600;
    letter-spacing: 0.3px;
    white-space: nowrap;
    box-shadow: 0 4px 15px rgba(0,0,0,0.35);
    pointer-events: none;
    transform: translateY(-50%);
    opacity: 0;
    transition: opacity 0.12s ease;
    z-index: 32;
  }

  .anatomical-label::before {
    content: '';
    position: absolute;
    width: 7px;
    height: 7px;
    left: -4px;
    top: 50%;
    transform: translateY(-50%);
    background: #60a5fa;
    border-radius: 50%;
  }

  .anatomical-label.visible {
    opacity: 1;
  }

  .anatomical-label-line {
    position: absolute;
    height: 2px;
    transform-origin: 0 50%;
    background: #60a5fa;
    opacity: 0;
    z-index: 31;
    border-radius: 2px;
  }

  .anatomical-label-line.visible {
    opacity: 0.9;
  }

  .anatomical-label-dot {
    position: absolute;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: #93c5fd;
    box-shadow: 0 0 8px rgba(96,165,250,0.9);
    transform: translate(-50%, -50%);
    opacity: 0;
    z-index: 33;
  }

  .anatomical-label-dot.visible {
    opacity: 1;
  }
`;

document.head.appendChild(labelStyle);

// Label definitions
const labelDefinitions = [
  { id: 'midbrain', name: 'Midbrain', side: 1 },
  { id: 'pons', name: 'Pons', side: 1 },
  { id: 'medulla', name: 'Medulla', side: 1 }
];

const anatomicalLabels = new Map();

const projectedPosition = new THREE.Vector3();

// =====================================================
// 8. MODEL STATE
// =====================================================

const loader = new GLTFLoader();

let brainModel = null;
let brainstemModel = null;
let activeModel = null;
let selectedMesh = null;

let brainstemData = {
  region: 'Brainstem',
  structures: []
};

// =====================================================
// 9. MODEL WRAPPER
// =====================================================

function makeModelWrapper(model) {
  const wrapper = new THREE.Group();
  scene.add(wrapper);
  wrapper.add(model);
  return wrapper;
}

// =====================================================
// 10. LOAD BRAINSTEM INFORMATION
// =====================================================

async function loadBrainstemData() {
  try {
    const response = await fetch('/models/brainstem_data.json');

    if (!response.ok) {
      throw new Error('Could not load brainstem_data.json');
    }

    brainstemData = await response.json();

    if (!Array.isArray(brainstemData.structures)) {
      throw new Error('Invalid brainstem data format');
    }

    console.log('Brainstem data loaded successfully');

  } catch (error) {
    console.error('Brainstem data error:', error);

    showInfo(
      'Anatomy Data Warning',
      'The model can load, but anatomy descriptions are unavailable.',
      error.message
    );
  }
}

// =====================================================
// 11. NORMALIZE MESH NAMES
// =====================================================

function normalizeName(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

// =====================================================
// 12. FIND ANATOMICAL STRUCTURE
// =====================================================

const extraStructureInfo = {
  cerebral_aqueduct: {
    id: 'cerebral_aqueduct',
    name: 'Cerebral Aqueduct',
    description:
      'A narrow channel in the midbrain that carries cerebrospinal fluid between the third and fourth ventricles.',
    spatial_relation:
      'Passes through the midbrain and connects the third ventricle to the fourth ventricle.'
  }
};

function findStructure(meshName) {
  const wanted = normalizeName(meshName);

  return brainstemData.structures.find(item =>
    normalizeName(item.id) === wanted ||
    normalizeName(item.name) === wanted
  ) || extraStructureInfo[wanted] || null;
}

// =====================================================
// 13. PREPARE MODEL
// =====================================================

function prepareModel(model, label) {
  let meshCount = 0;

  model.traverse(child => {
    if (!child.isMesh) return;

    meshCount++;

    child.visible = true;
    child.frustumCulled = false;
    child.userData.originalMaterial = child.material;

    child.castShadow = true;
    child.receiveShadow = true;

    console.log(label + ' mesh:', child.name);
  });

  console.log(label + ' total meshes:', meshCount);
  return meshCount;
}

// =====================================================
// 14. CREATE ANATOMICAL LABELS
// =====================================================

function createAnatomicalLabels(root) {

  anatomicalLabels.forEach(item => {
    item.element.remove();
    item.line.remove();
    item.dot.remove();
  });

  anatomicalLabels.clear();

  const wrapper = brainstemModel.wrapper;
  wrapper.updateMatrixWorld(true);

  labelDefinitions.forEach(definition => {

    let targetMesh = null;

    root.traverse(child => {
      if (!child.isMesh || targetMesh) return;

      if (normalizeName(child.name) === definition.id) {
        targetMesh = child;
      }
    });

    if (!targetMesh) {
      console.warn('Label target not found:', definition.name);
      return;
    }

    const bounds = new THREE.Box3().setFromObject(targetMesh);

    if (bounds.isEmpty()) return;

    const worldAnchor = bounds.getCenter(new THREE.Vector3());

    const localAnchor = wrapper.worldToLocal(
      worldAnchor.clone()
    );

    // Label
    const element = document.createElement('div');
    element.className = 'anatomical-label';
    element.textContent = definition.name;

    labelOverlay.appendChild(element);

    // Leader line
    const line = document.createElement('div');
    line.className = 'anatomical-label-line';

    labelOverlay.appendChild(line);

    // Anchor dot
    const dot = document.createElement('div');
    dot.className = 'anatomical-label-dot';

    labelOverlay.appendChild(dot);

    anatomicalLabels.set(definition.id, {
      element,
      line,
      dot,
      mesh: targetMesh,
      anchor: localAnchor,
      side: definition.side,
      screenX: 0,
      screenY: 0,
      visible: false
    });

    console.log('Created smart label:', definition.name);
  });

  console.log('Total labels:', anatomicalLabels.size);
}

// =====================================================
// 15. CHECK ANCESTOR VISIBILITY
// =====================================================

function isEffectivelyVisible(object) {
  let current = object;

  while (current) {
    if (!current.visible) return false;
    current = current.parent;
  }

  return true;
}

// =====================================================
// 16. HIDE LABEL ELEMENTS
// =====================================================

function hideLabel(item) {
  item.visible = false;
  item.element.classList.remove('visible');
  item.line.classList.remove('visible');
  item.dot.classList.remove('visible');
}

// =====================================================
// 17. UPDATE LEADER LINE
// =====================================================

function updateLeaderLine(item, startX, startY, endX, endY) {

  const dx = endX - startX;
  const dy = endY - startY;

  const length = Math.hypot(dx, dy);
  const angle = Math.atan2(dy, dx);

  item.line.style.left = `${startX}px`;
  item.line.style.top = `${startY}px`;
  item.line.style.width = `${length}px`;
  item.line.style.transform = `rotate(${angle}rad)`;
}

// =====================================================
// 18. UPDATE ANATOMICAL LABEL POSITIONS
// =====================================================

function updateAnatomicalLabels() {

  const rect = renderer.domElement.getBoundingClientRect();

  if (activeModel !== brainstemModel || !brainstemModel) {
    anatomicalLabels.forEach(hideLabel);
    return;
  }

  const candidates = [];

  anatomicalLabels.forEach(item => {

    if (!isEffectivelyVisible(item.mesh)) {
      hideLabel(item);
      return;
    }

    projectedPosition.copy(item.anchor);

    brainstemModel.wrapper.localToWorld(projectedPosition);

    projectedPosition.project(camera);

    if (
      projectedPosition.z < -1 ||
      projectedPosition.z > 1
    ) {
      hideLabel(item);
      return;
    }

    const x = rect.left +
      (projectedPosition.x * 0.5 + 0.5) * rect.width;

    const y = rect.top +
      (-projectedPosition.y * 0.5 + 0.5) * rect.height;

    if (
      x < rect.left + 5 ||
      x > rect.right - 5 ||
      y < rect.top + 5 ||
      y > rect.bottom - 5
    ) {
      hideLabel(item);
      return;
    }

    item.screenX = x;
    item.screenY = y;
    item.visible = true;

    candidates.push(item);
  });

  // Sort labels by their projected vertical position
  candidates.sort((a, b) => a.screenY - b.screenY);

  const minimumGap = 48;
  const margin = 35;

  const topLimit = rect.top + margin;
  const bottomLimit = rect.bottom - margin;

  // Initial label positions
  candidates.forEach(item => {
    item.labelY = THREE.MathUtils.clamp(
      item.screenY,
      topLimit,
      bottomLimit
    );
  });

  // Separate labels that are too close
  for (let i = 1; i < candidates.length; i++) {

    const previous = candidates[i - 1];
    const current = candidates[i];

    if (current.labelY - previous.labelY < minimumGap) {
      current.labelY = previous.labelY + minimumGap;
    }
  }

  // Pull labels back inside the bottom boundary
  if (candidates.length) {

    const last = candidates[candidates.length - 1];

    if (last.labelY > bottomLimit) {

      const shift = last.labelY - bottomLimit;

      candidates.forEach(item => {
        item.labelY -= shift;
      });

    }

  }

  candidates.forEach(item => {

    const labelX = THREE.MathUtils.clamp(
      item.screenX + 75,
      rect.left + 20,
      rect.right - 145
    );

    const labelY = item.labelY;

    item.element.style.left = `${labelX}px`;
    item.element.style.top = `${labelY}px`;

    item.element.classList.add('visible');
    item.line.classList.add('visible');
    item.dot.classList.add('visible');

    // Connect projected anatomical anchor to label
    const labelHeight = 18;
    const lineEndX = labelX;
    const lineEndY = labelY;

    updateLeaderLine(
      item,
      item.screenX,
      item.screenY,
      lineEndX,
      lineEndY
    );

    item.dot.style.left = `${item.screenX}px`;
    item.dot.style.top = `${item.screenY}px`;

  });

  // Hide elements not included in current candidates
  anatomicalLabels.forEach(item => {
    if (!item.visible || !candidates.includes(item)) {
      hideLabel(item);
    }
  });
}

// =====================================================
// 19. FRAME MODEL
// =====================================================

function frameModel(model) {

  model.wrapper.position.set(0, 0, 0);
  model.wrapper.scale.setScalar(1);

  model.wrapper.updateMatrixWorld(true);

  const bounds = new THREE.Box3().setFromObject(model.root);

  if (bounds.isEmpty()) {
    throw new Error('No visible model geometry found.');
  }

  const size = bounds.getSize(new THREE.Vector3());
  const center = bounds.getCenter(new THREE.Vector3());

  const largestDimension = Math.max(
    size.x,
    size.y,
    size.z
  );

  if (!Number.isFinite(largestDimension) || largestDimension <= 0) {
    throw new Error('Invalid model dimensions.');
  }

  const scale = 4 / largestDimension;

  model.wrapper.scale.setScalar(scale);

  model.wrapper.position.copy(center).multiplyScalar(-scale);

  model.wrapper.updateMatrixWorld(true);

  const fittedBounds = new THREE.Box3().setFromObject(model.root);

  const sphere = fittedBounds.getBoundingSphere(new THREE.Sphere());

  if (!Number.isFinite(sphere.radius) || sphere.radius <= 0) {
    throw new Error('Could not calculate camera distance.');
  }

  controls.target.set(0, 0, 0);

  const verticalFov = THREE.MathUtils.degToRad(camera.fov);

  const horizontalFov = 2 * Math.atan(
    Math.tan(verticalFov / 2) * camera.aspect
  );

  const limitingFov = Math.min(verticalFov, horizontalFov);

  const distance =
    (sphere.radius / Math.sin(limitingFov / 2)) * 1.4;

  camera.position.set(0, 0, distance);

  camera.near = Math.max(0.001, distance / 100);
  camera.far = Math.max(1000, distance * 100);

  camera.updateProjectionMatrix();

  controls.minDistance = Math.max(0.01, sphere.radius * 0.1);
  controls.maxDistance = distance * 5;

  controls.update();
}

// =====================================================
// 20. HIGHLIGHT SELECTED PART
// =====================================================

function clearHighlight() {

  if (!selectedMesh) return;

  selectedMesh.material =
    selectedMesh.userData.originalMaterial;

  selectedMesh = null;
}

function highlightMesh(mesh) {

  clearHighlight();

  selectedMesh = mesh;

  const original = mesh.userData.originalMaterial;

  function makeHighlighted(material) {

    const copy = material.clone();

    if (copy.emissive) {
      copy.emissive.set(0x2455aa);
      copy.emissiveIntensity = 0.7;
    }

    return copy;
  }

  if (Array.isArray(original)) {
    mesh.material = original.map(makeHighlighted);
  } else if (original) {
    mesh.material = makeHighlighted(original);
  }
}

// =====================================================
// 21. UPDATE MODEL BUTTONS
// =====================================================

function updateModelButtons(which) {

  if (brainButton) {
    brainButton.classList.toggle('active', which === 'brain');
  }

  if (brainstemButton) {
    brainstemButton.classList.toggle('active', which === 'brainstem');
  }
}

// =====================================================
// 22. SWITCH MODELS
// =====================================================

function activateModel(which) {

  const next = which === 'brainstem'
    ? brainstemModel
    : brainModel;

  if (!next) return;

  clearHighlight();

  if (brainModel) {
    brainModel.wrapper.visible = which === 'brain';
  }

  if (brainstemModel) {
    brainstemModel.wrapper.visible = which === 'brainstem';
  }

  activeModel = next;

  try {

    frameModel(activeModel);

    updateModelButtons(which);

    showInfo(
      which === 'brainstem'
        ? 'Brainstem Explorer'
        : 'Whole Brain Explorer',

      which === 'brainstem'
        ? 'Explore the midbrain, pons, medulla and cerebral aqueduct.'
        : 'Your whole-brain model is ready. Explore it using your mouse.',

      'Drag to rotate, scroll to zoom, and click to inspect.'
    );

  } catch (error) {

    console.error(error);

    showInfo(
      'Model View Error',
      error.message,
      'Check the model file and try again.'
    );
  }
}

// =====================================================
// 23. LOAD WHOLE BRAIN
// =====================================================

function loadBrainModel() {

  loader.load(
    '/models/brain-nih3d.glb',

    gltf => {

      const root = gltf.scene;
      const wrapper = makeModelWrapper(root);

      brainModel = { root, wrapper };

      if (prepareModel(root, 'Whole brain') === 0) {

        showInfo(
          'Whole Brain Error',
          'No mesh geometry was found.',
          'Check brain-nih3d.glb.'
        );

        return;
      }

      wrapper.visible = true;
      activateModel('brain');

      console.log('Whole brain loaded successfully');
    },

    xhr => {

      if (xhr.total) {
        console.log(
          'Whole brain loading:',
          (xhr.loaded / xhr.total * 100).toFixed(1) + '%'
        );
      }
    },

    error => {

      console.error('Whole brain loading failed:', error);

      showInfo(
        'Whole Brain Loading Error',
        'The whole-brain model could not be loaded.',
        'Check public/models/brain-nih3d.glb.'
      );
    }
  );
}

// =====================================================
// 24. LOAD BRAINSTEM
// =====================================================

function loadBrainstemModel() {

  loader.load(
    '/models/brainstem.glb',

    gltf => {

      const root = gltf.scene;
      const wrapper = makeModelWrapper(root);

      brainstemModel = { root, wrapper };

      const meshCount = prepareModel(root, 'Brainstem');

      if (meshCount === 0) {

        showInfo(
          'Brainstem Model Error',
          'No mesh geometry was found.',
          'Check brainstem.glb.'
        );

        return;
      }

      createAnatomicalLabels(root);

      wrapper.visible = false;

      if (brainstemButton) {
        brainstemButton.disabled = false;
      }

      console.log('Brainstem loaded successfully');
      console.log('Available labels:', [...anatomicalLabels.keys()]);

      showInfo(
        'NeuroPath Explorer',
        'Both 3D models are loaded.',
        'Use the Whole Brain and Brainstem buttons to switch views.'
      );
    },

    xhr => {

      if (xhr.total) {
        console.log(
          'Brainstem loading:',
          (xhr.loaded / xhr.total * 100).toFixed(1) + '%'
        );
      }
    },

    error => {

      console.error('Brainstem loading failed:', error);

      showInfo(
        'Brainstem Loading Error',
        'The brainstem model could not be loaded.',
        'Check public/models/brainstem.glb.'
      );
    }
  );
}

// =====================================================
// 25. MODEL SWITCH BUTTON EVENTS
// =====================================================

if (brainButton) {
  brainButton.addEventListener('click', () => {
    activateModel('brain');
  });
}

if (brainstemButton) {
  brainstemButton.addEventListener('click', () => {
    activateModel('brainstem');
  });

  brainstemButton.disabled = true;
}

// =====================================================
// 26. RAYCASTER - CLICK TO INSPECT
// =====================================================

const raycaster = new THREE.Raycaster();
const mouse = new THREE.Vector2();

let pointerStart = null;

renderer.domElement.addEventListener('pointerdown', event => {

  if (event.button !== 0) return;

  pointerStart = {
    x: event.clientX,
    y: event.clientY
  };
});

renderer.domElement.addEventListener('pointerup', event => {

  if (!pointerStart || !activeModel) return;

  const movement = Math.hypot(
    event.clientX - pointerStart.x,
    event.clientY - pointerStart.y
  );

  pointerStart = null;

  if (movement > 5) return;

  const rect = renderer.domElement.getBoundingClientRect();

  if (!rect.width || !rect.height) return;

  mouse.x =
    ((event.clientX - rect.left) / rect.width) * 2 - 1;

  mouse.y =
    -((event.clientY - rect.top) / rect.height) * 2 + 1;

  raycaster.setFromCamera(mouse, camera);

  const hits = raycaster.intersectObject(activeModel.root, true);

  if (!hits.length) return;

  const mesh = hits[0].object;

  console.log('Selected mesh:', mesh.name);

  if (activeModel === brainModel) {

    clearHighlight();

    showInfo(
      'Whole Brain',
      'You selected the whole-brain model. Its current GLB is a combined mesh, so its internal anatomical regions cannot yet be selected separately.',
      'Switch to Brainstem to select individual structures.'
    );

    return;
  }

  const structure = findStructure(mesh.name);

  if (structure) {

    highlightMesh(mesh);

    showInfo(
      structure.name || structure.id,
      structure.description || 'Description is not available yet.',
      structure.spatial_relation || 'Spatial relation is not available yet.'
    );

  } else {

    clearHighlight();

    showInfo(
      'Brainstem Structure',
      'Selected mesh: ' + mesh.name +
      '. A description has not been added for this mesh yet.',
      'Check the anatomy data for this structure.'
    );
  }
});

// =====================================================
// 27. RESET VIEW
// =====================================================

if (resetButton) {

  resetButton.addEventListener('click', () => {

    clearHighlight();

    if (activeModel) {
      frameModel(activeModel);
    }

    showInfo(
      activeModel === brainstemModel
        ? 'Brainstem Explorer'
        : 'NeuroPath Explorer',

      'View reset. Select a structure to explore its anatomy.',

      'Drag to rotate, scroll to zoom, and click to inspect.'
    );
  });
}

// =====================================================
// 28. ISOLATION CONTROLS
// =====================================================

const isolationStyle = document.createElement('style');

isolationStyle.textContent = `
  #isolation-controls {
    position: fixed;
    left: 50%;
    bottom: 24px;
    transform: translateX(-50%);
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 8px;
    padding: 10px;
    background: rgba(15, 23, 42, 0.96);
    border: 1px solid #334155;
    border-radius: 12px;
    z-index: 40;
  }

  #isolation-controls button {
    padding: 10px 14px;
    border: 1px solid #475569;
    border-radius: 8px;
    background: #1e293b;
    color: white;
    cursor: pointer;
    font-size: 12px;
  }

  #isolation-controls button.active {
    background: #2563eb;
    border-color: #60a5fa;
  }

  @media (max-width: 600px) {
    #isolation-controls {
      bottom: 10px;
      width: calc(100% - 20px);
    }

    #isolation-controls button {
      padding: 8px 10px;
      font-size: 11px;
    }
  }
`;

document.head.appendChild(isolationStyle);

const isolationPanel = document.createElement('div');
isolationPanel.id = 'isolation-controls';

const isolationOptions = [
  { label: 'Show All', value: 'all' },
  { label: 'Midbrain', value: 'midbrain' },
  { label: 'Pons', value: 'pons' },
  { label: 'Medulla', value: 'medulla' }
];

isolationOptions.forEach(option => {

  const button = document.createElement('button');

  button.textContent = option.label;
  button.dataset.part = option.value;

  if (option.value === 'all') {
    button.classList.add('active');
  }

  button.addEventListener('click', () => {

    if (!brainstemModel) return;

    if (activeModel !== brainstemModel) {
      activateModel('brainstem');
    }

    clearHighlight();

    let found = false;

    brainstemModel.root.traverse(child => {

      if (!child.isMesh) return;

      const meshName = normalizeName(child.name);

      child.visible =
        option.value === 'all' ||
        meshName === option.value;

      if (meshName === option.value) {
        found = true;
      }
    });

    isolationPanel.querySelectorAll('button').forEach(item => {

      item.classList.toggle(
        'active',
        item.dataset.part === option.value
      );
    });

    if (option.value === 'all') {

      showInfo(
        'Complete Brainstem',
        'All brainstem structures are visible. Select any structure to inspect it.',
        'Midbrain, pons, medulla and cerebral aqueduct.'
      );

    } else {

      const structure = findStructure(option.value);

      if (found && structure) {

        showInfo(
          structure.name,
          structure.description,
          structure.spatial_relation
        );

      } else {

        showInfo(
          'Structure Not Found',
          'Could not find the requested mesh in the 3D model.',
          'Check the mesh name in the browser console.'
        );
      }
    }

    console.log('Brainstem isolation:', option.value);
  });

  isolationPanel.appendChild(button);
});

document.body.appendChild(isolationPanel);

// =====================================================
// 29. ANIMATION
// =====================================================

function animate() {

  requestAnimationFrame(animate);

  controls.update();

  updateAnatomicalLabels();

  renderer.render(scene, camera);
}

animate();

// =====================================================
// 30. RESPONSIVE RESIZE
// =====================================================

window.addEventListener('resize', () => {

  camera.aspect = window.innerWidth / window.innerHeight;

  camera.updateProjectionMatrix();

  renderer.setSize(
    window.innerWidth,
    window.innerHeight
  );

  renderer.setPixelRatio(
    Math.min(window.devicePixelRatio, 2)
  );

});

// =====================================================
// 31. INITIALIZE NEUROPATH
// =====================================================

async function initialize() {

  console.log('Starting NeuroPath 3.1...');

  await loadBrainstemData();

  loadBrainModel();

  loadBrainstemModel();
}

initialize();

console.log('NeuroPath 3.1 initialized.');

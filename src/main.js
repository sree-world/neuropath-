
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { setHandGestureCallback } from './handTracking.js';
import { ANATOMY_MODULES } from './anatomy/anatomyRegistry.js';

// =====================================================
// NEUROPATH 4.1
// SMART ANATOMICAL SELECTION
// BLUE GLOW HIGHLIGHTING
// WHOLE BRAIN + BRAINSTEM
// HAND GESTURES + POINT SELECTION
// =====================================================

// =====================================================
// 1. THREE.JS SCENE
// =====================================================

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x171b24);

const camera = new THREE.PerspectiveCamera(
  45,
  window.innerWidth / window.innerHeight,
  0.01,
  10000
);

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

// =====================================================
// 2. ORBIT CONTROLS
// =====================================================

const controls = new OrbitControls(camera, renderer.domElement);

controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.enableZoom = true;
controls.enableRotate = true;
controls.enablePan = false;
controls.minDistance = 0.1;
controls.maxDistance = 10000;

// =====================================================
// 3. MODEL STATE
// =====================================================

const loader = new GLTFLoader();

let brainModel = null;
let brainstemModel = null;
let activeModel = null;

let selectedMesh = null;
let highlightedMaterials = [];

const selectableStructures = new Map();

let brainstemData = {
  region: 'Brainstem',
  version: '4.1.0',
  structures: []
};

const STRUCTURE_ALIASES = {
  midbrain: [
    'midbrain',
    'mesencephalon'
  ],

  pons: [
    'pons',
    'pontine'
  ],

  medulla: [
    'medulla',
    'medullaoblongata'
  ],

  cerebral_aqueduct: [
    'cerebralaqueduct',
    'aqueduct',
    'cerebralaqueductofmidbrain'
  ],

  superior_colliculi: [
    'superiorcolliculi',
    'superiorcolliculus'
  ],

  inferior_colliculi: [
    'inferiorcolliculi',
    'inferiorcolliculus'
  ],

  cerebral_peduncles: [
    'cerebralpeduncles',
    'cerebralpeduncle'
  ],

  pyramids: [
    'pyramids',
    'medullarypyramids'
  ],

  olive: [
    'olive',
    'olivarybody'
  ]
};

function normalizeName(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

// =====================================================
// 4. GESTURE STATE
// =====================================================

let gestureMode = 'none';

let currentHandX = 0;
let currentHandY = 0;
let currentPinchDistance = 0;

let previousHandX = null;
let previousHandY = null;
let previousPinchDistance = null;

let previousGestureMode = 'none';

const gestureRotationSensitivity = 4;
const gestureZoomSensitivity = 4;

function resetGestureReferences() {
  previousHandX = null;
  previousHandY = null;
  previousPinchDistance = null;
}

// =====================================================
// 5. POINT SELECTION STATE
// =====================================================

let selectionMode = 'rotate';

const SELECTION_DWELL_TIME = 700;
const GESTURE_POINT_TIMEOUT = 300;

let gestureIndexX = null;
let gestureIndexY = null;
let lastGesturePointTime = 0;

let dwellStartTime = null;
let dwellCandidate = null;

let dwellIndicator = null;
let dwellProgressBar = null;
let selectionStatus = null;

function resetDwellSelection() {
  dwellStartTime = null;
  dwellCandidate = null;

  if (dwellProgressBar) {
    dwellProgressBar.style.width = '0%';
  }

  if (dwellIndicator) {
    dwellIndicator.style.opacity = '0';
  }

  if (selectionStatus) {
    selectionStatus.textContent = 'Point at a structure';
  }
}

// =====================================================
// 6. HTML ELEMENTS
// =====================================================

const infoName = document.getElementById('structure-name');
const infoDescription = document.getElementById('structure-description');
const infoRelation = document.getElementById('structure-relation');

const infoFunctions = document.getElementById('structure-functions');
const infoFeatures = document.getElementById('structure-features');
const infoConnections = document.getElementById('structure-connections');
const infoClinical = document.getElementById('structure-clinical');
const infoLearningTip = document.getElementById('structure-learning-tip');

const resetButton = document.getElementById('reset-view');
const brainButton = document.getElementById('show-brain');
const brainstemButton = document.getElementById('show-brainstem');

const moduleList = document.getElementById('module-list');

// =====================================================
// 7. INFORMATION PANEL
// =====================================================

function updateInfoList(element, items, fallback) {
  if (!element) return;

  element.replaceChildren();

  if (!Array.isArray(items) || items.length === 0) {
    const li = document.createElement('li');
    li.textContent = fallback;
    element.appendChild(li);
    return;
  }

  items.forEach(item => {
    const li = document.createElement('li');
    li.textContent = item;
    element.appendChild(li);
  });
}

function showInfo(name, description, relation, structure = null) {
  if (infoName) {
    infoName.textContent = name || 'NeuroPath Explorer';
  }

  if (infoDescription) {
    infoDescription.textContent =
      description || 'Description is not available yet.';
  }

  if (infoRelation) {
    infoRelation.textContent =
      relation || 'Spatial relation is not available yet.';
  }

  updateInfoList(
    infoFunctions,
    structure?.functions,
    'Function information is not available yet.'
  );

  updateInfoList(
    infoFeatures,
    structure?.key_features,
    'Key features are not available yet.'
  );

  updateInfoList(
    infoConnections,
    structure?.connections,
    'Connection information is not available yet.'
  );

  if (infoClinical) {
    infoClinical.textContent =
      structure?.clinical_relevance ||
      'Clinical information is not available yet.';
  }

  if (infoLearningTip) {
    infoLearningTip.textContent =
      structure?.learning_tip ||
      'Learning tip is not available yet.';
  }
}

showInfo(
  'NeuroPath Explorer',
  'Loading the anatomical models...',
  'Please wait.'
);

// =====================================================
// 8. MODULE NAVIGATION
// =====================================================

const MODULE_ICONS = {
  whole_brain: '🧠',
  brainstem: '🔬',
  cerebrum: '🧩',
  cerebellum: '⚙️',
  diencephalon: '🔹',
  limbic_system: '💡',
  basal_ganglia: '🔗',
  ventricular_system: '💧'
};

function updateModuleNavigation(activeModuleId) {
  if (!moduleList) return;

  moduleList.querySelectorAll('.module-button').forEach(button => {
    button.classList.toggle(
      'active',
      button.dataset.moduleId === activeModuleId
    );
  });
}

function renderModuleNavigation() {
  if (!moduleList) {
    console.warn('Module navigation not found.');
    return;
  }

  moduleList.replaceChildren();

  Object.values(ANATOMY_MODULES).forEach(module => {
    const button = document.createElement('button');

    button.type = 'button';
    button.className = 'module-button';
    button.dataset.moduleId = module.id;

    const icon = document.createElement('span');
    icon.className = 'module-icon';
    icon.textContent = MODULE_ICONS[module.id] || '🧠';

    const details = document.createElement('span');
    details.className = 'module-details';

    const name = document.createElement('span');
    name.className = 'module-name';
    name.textContent = module.name;

    const status = document.createElement('span');
    status.className = 'module-status';

    const available = module.status === 'available';

    status.textContent = available
      ? 'AVAILABLE'
      : 'COMING SOON';

    details.append(name, status);
    button.append(icon, details);

    button.disabled = !available;

    if (available) {
      button.addEventListener('click', () => {
        if (module.id === 'whole_brain') {
          activateModel('brain');
        } else if (module.id === 'brainstem') {
          activateModel('brainstem');
        }
      });
    }

    moduleList.appendChild(button);
  });

  updateModuleNavigation('whole_brain');

  console.log('NeuroPath modules rendered:', Object.keys(ANATOMY_MODULES).length);
}

// =====================================================
// 9. LOAD BRAINSTEM DATABASE
// =====================================================

async function loadBrainstemData() {
  try {
    const response = await fetch('/models/brainstem_data.json');

    if (!response.ok) {
      throw new Error('Could not load brainstem_data.json');
    }

    const data = await response.json();

    if (!Array.isArray(data.structures)) {
      throw new Error('Invalid anatomy database.');
    }

    brainstemData = data;

    console.log('Brainstem data loaded successfully');
    console.log('Anatomical records available:', data.structures.length);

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
// 10. ANATOMICAL STRUCTURE RECOGNITION
// =====================================================

function findStructure(meshName) {
  const wanted = normalizeName(meshName);

  if (!wanted) return null;

  // Exact database ID or name match
  const exact = brainstemData.structures.find(item => {
    return (
      normalizeName(item.id) === wanted ||
      normalizeName(item.name) === wanted
    );
  });

  if (exact) return exact;

  // Alias recognition
  for (const [key, aliases] of Object.entries(STRUCTURE_ALIASES)) {
    const allNames = [key, ...aliases].map(normalizeName);

    if (!allNames.includes(wanted)) continue;

    const match = brainstemData.structures.find(item => {
      const itemId = normalizeName(item.id);
      const itemName = normalizeName(item.name);

      return allNames.includes(itemId) ||
        allNames.includes(itemName);
    });

    if (match) return match;
  }

  return null;
}

// =====================================================
// 11. MODEL WRAPPER
// =====================================================

function makeModelWrapper(model) {
  const wrapper = new THREE.Group();

  scene.add(wrapper);
  wrapper.add(model);

  return wrapper;
}

// =====================================================
// 12. PREPARE MODEL
// =====================================================

function prepareModel(model, label) {
  let count = 0;

  model.traverse(child => {
    if (!child.isMesh) return;

    count++;

    child.visible = true;
    child.frustumCulled = false;

    child.castShadow = true;
    child.receiveShadow = true;

    // Keep a permanent reference to original materials.
    if (!child.userData.originalMaterial) {
      child.userData.originalMaterial = child.material;
    }

    console.log(label + ' mesh:', child.name);
  });

  console.log(label + ' total meshes:', count);

  return count;
}

// =====================================================
// 13. REGISTER SELECTABLE STRUCTURES
// =====================================================

function registerSelectableStructures(root) {
  selectableStructures.clear();

  root.traverse(child => {
    if (!child.isMesh) return;

    const structure = findStructure(child.name);

    if (!structure) return;

    const key = normalizeName(child.name);

    selectableStructures.set(key, child);
    child.userData.anatomicalStructure = structure;

    console.log(
      'Registered selectable structure:',
      structure.name
    );
  });

  console.log(
    'Total selectable structures:',
    selectableStructures.size
  );
}

// =====================================================
// 14. ANATOMICAL LABELS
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
    background: rgba(15,23,42,.96);
    color: white;
    border: 1px solid #60a5fa;
    border-radius: 8px;
    font: 600 13px Arial,sans-serif;
    white-space: nowrap;
    box-shadow: 0 4px 15px rgba(0,0,0,.35);
    transform: translateY(-50%);
    opacity: 0;
    transition: opacity .12s ease;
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
    border-radius: 2px;
  }

  .anatomical-label-line.visible {
    opacity: .9;
  }

  .anatomical-label-dot {
    position: absolute;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: #93c5fd;
    box-shadow: 0 0 8px #60a5fa;
    transform: translate(-50%,-50%);
    opacity: 0;
  }

  .anatomical-label-dot.visible {
    opacity: 1;
  }
`;

document.head.appendChild(labelStyle);

const labelDefinitions = [
  { id: 'midbrain', name: 'Midbrain' },
  { id: 'pons', name: 'Pons' },
  { id: 'medulla', name: 'Medulla' },
  { id: 'cerebral_aqueduct', name: 'Cerebral Aqueduct' }
];

const anatomicalLabels = new Map();
const projectedPosition = new THREE.Vector3();

function createAnatomicalLabels(root) {
  anatomicalLabels.forEach(item => {
    item.element.remove();
    item.line.remove();
    item.dot.remove();
  });

  anatomicalLabels.clear();

  if (!brainstemModel) return;

  const wrapper = brainstemModel.wrapper;
  wrapper.updateMatrixWorld(true);

  labelDefinitions.forEach(definition => {
    let targetMesh = null;

    root.traverse(child => {
      if (!child.isMesh || targetMesh) return;

      if (
        normalizeName(child.name) ===
        normalizeName(definition.id)
      ) {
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

    const element = document.createElement('div');
    element.className = 'anatomical-label';
    element.textContent = definition.name;

    const line = document.createElement('div');
    line.className = 'anatomical-label-line';

    const dot = document.createElement('div');
    dot.className = 'anatomical-label-dot';

    labelOverlay.append(element, line, dot);

    anatomicalLabels.set(definition.id, {
      element,
      line,
      dot,
      mesh: targetMesh,
      anchor: localAnchor,
      screenX: 0,
      screenY: 0,
      labelY: 0
    });

    console.log('Created smart label:', definition.name);
  });

  console.log('Total labels:', anatomicalLabels.size);
}

// =====================================================
// 15. LABEL VISIBILITY
// =====================================================

function isEffectivelyVisible(object) {
  let current = object;

  while (current) {
    if (!current.visible) return false;
    current = current.parent;
  }

  return true;
}

function hideLabel(item) {
  item.element.classList.remove('visible');
  item.line.classList.remove('visible');
  item.dot.classList.remove('visible');
}

function updateLeaderLine(item, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;

  item.line.style.left = `${x1}px`;
  item.line.style.top = `${y1}px`;
  item.line.style.width = `${Math.hypot(dx, dy)}px`;
  item.line.style.transform =
    `rotate(${Math.atan2(dy, dx)}rad)`;
}

function updateAnatomicalLabels() {
  if (!brainstemModel || activeModel !== brainstemModel) {
    anatomicalLabels.forEach(hideLabel);
    return;
  }

  const rect = renderer.domElement.getBoundingClientRect();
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
      (projectedPosition.x * .5 + .5) * rect.width;

    const y = rect.top +
      (-projectedPosition.y * .5 + .5) * rect.height;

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
    item.labelY = y;

    candidates.push(item);
  });

  candidates.sort((a, b) => a.screenY - b.screenY);

  const gap = 48;
  const top = rect.top + 35;
  const bottom = rect.bottom - 35;

  candidates.forEach(item => {
    item.labelY = THREE.MathUtils.clamp(
      item.labelY,
      top,
      bottom
    );
  });

  for (let i = 1; i < candidates.length; i++) {
    if (
      candidates[i].labelY -
      candidates[i - 1].labelY < gap
    ) {
      candidates[i].labelY =
        candidates[i - 1].labelY + gap;
    }
  }

  if (candidates.length) {
    const overflow =
      candidates[candidates.length - 1].labelY - bottom;

    if (overflow > 0) {
      candidates.forEach(item => {
        item.labelY -= overflow;
      });
    }
  }

  candidates.forEach(item => {
    const labelX = THREE.MathUtils.clamp(
      item.screenX + 75,
      rect.left + 20,
      Math.max(rect.left + 20, rect.right - 145)
    );

    item.element.style.left = `${labelX}px`;
    item.element.style.top = `${item.labelY}px`;

    item.element.classList.add('visible');
    item.line.classList.add('visible');
    item.dot.classList.add('visible');

    updateLeaderLine(
      item,
      item.screenX,
      item.screenY,
      labelX,
      item.labelY
    );

    item.dot.style.left = `${item.screenX}px`;
    item.dot.style.top = `${item.screenY}px`;
  });
}

// =====================================================
// 16. FRAME MODEL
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

  const largest = Math.max(size.x, size.y, size.z);

  if (!Number.isFinite(largest) || largest <= 0) {
    throw new Error('Invalid model dimensions.');
  }

  const scale = 4 / largest;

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

  camera.near = Math.max(.001, distance / 100);
  camera.far = Math.max(1000, distance * 100);

  camera.updateProjectionMatrix();

  controls.minDistance = Math.max(.01, sphere.radius * .1);
  controls.maxDistance = distance * 5;

  controls.update();

  resetGestureReferences();
  resetDwellSelection();
}

// =====================================================
// 17. BLUE GLOW HIGHLIGHT SYSTEM
// =====================================================

function disposeHighlightMaterial(material) {
  if (!material) return;

  if (Array.isArray(material)) {
    material.forEach(item => item?.dispose());
  } else {
    material.dispose();
  }
}

function clearHighlight() {
  if (!selectedMesh) return;

  // Restore the exact original material.
  selectedMesh.material =
    selectedMesh.userData.originalMaterial;

  // Dispose only the temporary highlight materials.
  highlightedMaterials.forEach(material => {
    material.dispose();
  });

  highlightedMaterials = [];
  selectedMesh = null;
}

function createGlowMaterial(original) {
  const highlighted = original.clone();

  // Blue emissive illumination.
  if ('emissive' in highlighted) {
    highlighted.emissive.set(0x1769ff);
    highlighted.emissiveIntensity = 1.35;
  }

  // Preserve the original base colour and texture.
  highlighted.needsUpdate = true;

  highlightedMaterials.push(highlighted);

  return highlighted;
}

function highlightMesh(mesh) {
  if (!mesh || !mesh.isMesh) return;

  if (selectedMesh === mesh) return;

  clearHighlight();

  const original = mesh.userData.originalMaterial;

  if (!original) {
    console.warn('Original material not found:', mesh.name);
    return;
  }

  selectedMesh = mesh;

  if (Array.isArray(original)) {
    mesh.material = original.map(createGlowMaterial);
  } else {
    mesh.material = createGlowMaterial(original);
  }

  console.log('Blue glow applied:', mesh.name);
}

// =====================================================
// 18. ANATOMICAL SELECTION
// =====================================================

function selectAnatomicalMesh(mesh) {
  if (!mesh || !mesh.isMesh) return;

  const structure =
    mesh.userData.anatomicalStructure ||
    findStructure(mesh.name);

  if (!structure) {
    clearHighlight();

    showInfo(
      'Unmapped 3D Structure',
      'Selected mesh: ' + mesh.name +
      '. Anatomical information is not currently mapped.',
      'This mesh requires an anatomical database record.'
    );

    console.warn('Unmapped mesh:', mesh.name);
    return;
  }

  if (selectedMesh === mesh) return;

  highlightMesh(mesh);

  showInfo(
    structure.name || structure.id,
    structure.description,
    structure.spatial_relation,
    structure
  );

  if (selectionStatus) {
    selectionStatus.textContent =
      'Selected: ' + (structure.name || structure.id);
  }

  console.log(
    'Anatomical structure selected:',
    structure.name
  );
}

// =====================================================
// 19. MODEL BUTTONS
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
// 20. MODEL ACTIVATION
// =====================================================

function activateModel(which) {
  const next = which === 'brainstem'
    ? brainstemModel
    : brainModel;

  if (!next) {
    showInfo(
      'Model Not Ready',
      'This anatomy model has not finished loading.',
      'Please wait and try again.'
    );
    return;
  }

  clearHighlight();
  resetDwellSelection();

  if (brainModel) {
    brainModel.wrapper.visible = which === 'brain';
  }

  if (brainstemModel) {
    brainstemModel.wrapper.visible = which === 'brainstem';
  }

  activeModel = next;

  try {
    // Restore all structures when changing models.
    if (which === 'brainstem') {
      restoreAllBrainstemMeshes();
    }

    frameModel(activeModel);
    updateModelButtons(which);

    updateModuleNavigation(
      which === 'brainstem' ? 'brainstem' : 'whole_brain'
    );

    showInfo(
      which === 'brainstem'
        ? 'Brainstem Explorer'
        : 'Whole Brain Explorer',

      which === 'brainstem'
        ? 'Explore the midbrain, pons, medulla and cerebral aqueduct.'
        : 'Your whole-brain model is ready.',

      'Drag to rotate, scroll to zoom, open palm to rotate and pinch to zoom.'
    );

  } catch (error) {
    console.error(error);

    showInfo(
      'Model View Error',
      error.message,
      'Check the model file.'
    );
  }
}

// =====================================================
// 21. LOAD WHOLE BRAIN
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
// 22. LOAD BRAINSTEM
// =====================================================

function loadBrainstemModel() {
  loader.load(
    '/models/brainstem.glb',

    gltf => {
      const root = gltf.scene;
      const wrapper = makeModelWrapper(root);

      brainstemModel = { root, wrapper };

      const count = prepareModel(root, 'Brainstem');

      if (count === 0) {
        showInfo(
          'Brainstem Model Error',
          'No mesh geometry was found.',
          'Check brainstem.glb.'
        );
        return;
      }

      registerSelectableStructures(root);
      createAnatomicalLabels(root);

      wrapper.visible = false;

      if (brainstemButton) {
        brainstemButton.disabled = false;
      }

      console.log('Brainstem loaded successfully');
      console.log('Available labels:', [...anatomicalLabels.keys()]);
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
// 23. MODEL SWITCH EVENTS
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
// 24. RAYCASTER
// =====================================================

const raycaster = new THREE.Raycaster();
const mouse = new THREE.Vector2();
const pointNDC = new THREE.Vector2();

let pointerStart = null;

raycaster.params.Mesh = {
  threshold: 0
};

// =====================================================
// 25. MOUSE SELECTION
// =====================================================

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

  // Avoid selecting after camera dragging.
  if (movement > 5) return;

  const rect = renderer.domElement.getBoundingClientRect();

  if (!rect.width || !rect.height) return;

  mouse.set(
    ((event.clientX - rect.left) / rect.width) * 2 - 1,
    -((event.clientY - rect.top) / rect.height) * 2 + 1
  );

  raycaster.setFromCamera(mouse, camera);

  const hits = raycaster.intersectObject(activeModel.root, true);

  if (!hits.length) {
    return;
  }

  const mesh = hits[0].object;

  console.log('Mouse selected mesh:', mesh.name);

  if (activeModel === brainModel) {
    clearHighlight();

    showInfo(
      'Whole Brain',
      'You selected the whole-brain model. Its current GLB is a combined mesh, so internal regions cannot yet be selected separately.',
      'Switch to Brainstem to select individual structures.'
    );

    return;
  }

  selectAnatomicalMesh(mesh);
});

// =====================================================
// 26. POINT-SELECTION INTERFACE
// =====================================================

const selectionStyle = document.createElement('style');

selectionStyle.textContent = `
  #np-selection-mode {
    position: fixed;
    top: 20px;
    right: 20px;
    display: flex;
    flex-direction: column;
    gap: 9px;
    padding: 12px;
    min-width: 190px;
    background: rgba(15,23,42,.96);
    border: 1px solid #334155;
    border-radius: 12px;
    color: white;
    font-family: Arial,sans-serif;
    z-index: 50;
    box-shadow: 0 5px 20px rgba(0,0,0,.3);
  }

  #np-selection-mode .np-heading {
    font-size: 12px;
    font-weight: 700;
    color: #93c5fd;
    letter-spacing: .8px;
  }

  #np-selection-mode .np-mode-buttons {
    display: flex;
    gap: 7px;
  }

  #np-selection-mode button {
    flex: 1;
    padding: 9px 10px;
    border: 1px solid #475569;
    border-radius: 7px;
    background: #1e293b;
    color: white;
    font-size: 11px;
    cursor: pointer;
  }

  #np-selection-mode button.active {
    background: #2563eb;
    border-color: #60a5fa;
  }

  #np-dwell-indicator {
    opacity: 0;
    transition: opacity .15s ease;
    display: flex;
    flex-direction: column;
    gap: 7px;
  }

  #np-selection-status {
    font-size: 11px;
    color: #cbd5e1;
  }

  #np-progress-track {
    width: 100%;
    height: 5px;
    background: #334155;
    border-radius: 10px;
    overflow: hidden;
  }

  #np-progress-bar {
    width: 0%;
    height: 100%;
    background: #60a5fa;
    border-radius: 10px;
    transition: width .05s linear;
  }

  @media(max-width:600px) {
    #np-selection-mode {
      top: auto;
      right: 10px;
      bottom: 100px;
      min-width: 165px;
      padding: 9px;
    }

    #np-selection-mode button {
      padding: 8px 6px;
      font-size: 10px;
    }
  }
`;

document.head.appendChild(selectionStyle);

const selectionModePanel = document.createElement('div');
selectionModePanel.id = 'np-selection-mode';

const selectionHeading = document.createElement('div');
selectionHeading.className = 'np-heading';
selectionHeading.textContent = 'INTERACTION MODE';

const modeButtons = document.createElement('div');
modeButtons.className = 'np-mode-buttons';

const rotateModeButton = document.createElement('button');
rotateModeButton.textContent = 'Rotate';
rotateModeButton.classList.add('active');

const pointModeButton = document.createElement('button');
pointModeButton.textContent = 'Point-Select';

modeButtons.append(rotateModeButton, pointModeButton);

dwellIndicator = document.createElement('div');
dwellIndicator.id = 'np-dwell-indicator';

selectionStatus = document.createElement('div');
selectionStatus.id = 'np-selection-status';
selectionStatus.textContent = 'Point at a structure';

const progressTrack = document.createElement('div');
progressTrack.id = 'np-progress-track';

dwellProgressBar = document.createElement('div');
dwellProgressBar.id = 'np-progress-bar';

progressTrack.appendChild(dwellProgressBar);

dwellIndicator.append(selectionStatus, progressTrack);

selectionModePanel.append(
  selectionHeading,
  modeButtons,
  dwellIndicator
);

document.body.appendChild(selectionModePanel);

// =====================================================
// 27. CHANGE INTERACTION MODE
// =====================================================

function setSelectionMode(mode) {
  if (!['rotate', 'point'].includes(mode)) return;

  selectionMode = mode;

  resetDwellSelection();
  resetGestureReferences();

  rotateModeButton.classList.toggle('active', mode === 'rotate');
  pointModeButton.classList.toggle('active', mode === 'point');

  controls.enabled = true;

  if (mode === 'rotate') {
    showInfo(
      'Rotate Mode',
      'Use your open palm to rotate and pinch to zoom.',
      'Fist or neutral hand pauses gesture control.'
    );
  } else {
    showInfo(
      'Point-Select Mode',
      'Switch to Brainstem and point your index finger at an anatomical structure.',
      'Hold your finger steady for 700 milliseconds.'
    );
  }

  console.log('Interaction mode:', mode);
}

rotateModeButton.addEventListener('click', () => {
  setSelectionMode('rotate');
});

pointModeButton.addEventListener('click', () => {
  setSelectionMode('point');
});

// =====================================================
// 28. UPDATE POINT SELECTION
// =====================================================

function updatePointSelection() {
  if (selectionMode !== 'point') {
    resetDwellSelection();
    return;
  }

  if (activeModel !== brainstemModel || !brainstemModel) {
    resetDwellSelection();

    if (selectionStatus) {
      selectionStatus.textContent = 'Switch to Brainstem';
    }

    return;
  }

  if (gestureMode !== 'point') {
    resetDwellSelection();
    return;
  }

  const pointAge = performance.now() - lastGesturePointTime;

  if (
    gestureIndexX === null ||
    gestureIndexY === null ||
    pointAge > GESTURE_POINT_TIMEOUT
  ) {
    resetDwellSelection();
    return;
  }

  if (selectableStructures.size === 0) {
    resetDwellSelection();

    if (selectionStatus) {
      selectionStatus.textContent = 'No selectable meshes found';
    }

    return;
  }

  // Coordinates are normalized to the mirrored camera preview.
  pointNDC.set(
    THREE.MathUtils.clamp(gestureIndexX, 0, 1) * 2 - 1,
    -(THREE.MathUtils.clamp(gestureIndexY, 0, 1) * 2 - 1)
  );

  raycaster.setFromCamera(pointNDC, camera);

  const targets = [...selectableStructures.values()]
    .filter(mesh => isEffectivelyVisible(mesh));

  const hits = raycaster.intersectObjects(targets, false);

  if (!hits.length) {
    resetDwellSelection();
    return;
  }

  const hitMesh = hits[0].object;

  if (dwellCandidate !== hitMesh) {
    dwellCandidate = hitMesh;
    dwellStartTime = performance.now();

    if (dwellIndicator) {
      dwellIndicator.style.opacity = '1';
    }
  }

  const elapsed = performance.now() - dwellStartTime;

  const progress = THREE.MathUtils.clamp(
    elapsed / SELECTION_DWELL_TIME,
    0,
    1
  );

  if (selectionStatus) {
    const structure =
      hitMesh.userData.anatomicalStructure;

    selectionStatus.textContent =
      'Selecting ' + (structure?.name || hitMesh.name) + '...';
  }

  if (dwellProgressBar) {
    dwellProgressBar.style.width =
      (progress * 100) + '%';
  }

  if (elapsed >= SELECTION_DWELL_TIME) {
    selectAnatomicalMesh(hitMesh);

    resetDwellSelection();

    if (selectionStatus) {
      selectionStatus.textContent =
        'Selected: ' + hitMesh.name;
    }
  }
}

// =====================================================
// 29. GESTURE CALLBACK
// =====================================================

setHandGestureCallback(gesture => {
  if (!gesture || !gesture.mode) return;

  const nextMode = gesture.mode;

  if (nextMode !== previousGestureMode) {
    resetGestureReferences();
  }

  previousGestureMode = nextMode;
  gestureMode = nextMode;

  if (typeof gesture.x === 'number') {
    currentHandX = gesture.x;
  }

  if (typeof gesture.y === 'number') {
    currentHandY = gesture.y;
  }

  if (typeof gesture.pinchDistance === 'number') {
    currentPinchDistance = gesture.pinchDistance;
  }

  if (typeof gesture.indexX === 'number') {
    gestureIndexX = gesture.indexX;
    lastGesturePointTime = performance.now();
  }

  if (typeof gesture.indexY === 'number') {
    gestureIndexY = gesture.indexY;
    lastGesturePointTime = performance.now();
  }

  if (selectionMode === 'rotate') {
    controls.enabled =
      gestureMode !== 'open' &&
      gestureMode !== 'pinch';
  } else {
    controls.enabled = gestureMode !== 'point';
  }

  if (gestureMode !== 'point') {
    resetDwellSelection();
  }
});

// =====================================================
// 30. GESTURE MOVEMENT
// =====================================================

function updateGestureControls() {
  if (!activeModel) return;

  if (selectionMode === 'rotate' && gestureMode === 'open') {
    if (
      previousHandX !== null &&
      previousHandY !== null
    ) {
      const deltaX = currentHandX - previousHandX;
      const deltaY = currentHandY - previousHandY;

      const offset = camera.position.clone()
        .sub(controls.target);

      const spherical = new THREE.Spherical()
        .setFromVector3(offset);

      spherical.theta -= deltaX * gestureRotationSensitivity;
      spherical.phi -= deltaY * gestureRotationSensitivity;

      spherical.phi = THREE.MathUtils.clamp(
        spherical.phi,
        .1,
        Math.PI - .1
      );

      camera.position
        .setFromSpherical(spherical)
        .add(controls.target);
    }

    previousHandX = currentHandX;
    previousHandY = currentHandY;
    previousPinchDistance = null;
  }

  else if (
    selectionMode === 'rotate' &&
    gestureMode === 'pinch'
  ) {
    if (previousPinchDistance !== null) {
      const offset = camera.position.clone()
        .sub(controls.target);

      const spherical = new THREE.Spherical()
        .setFromVector3(offset);

      const zoomFactor = Math.exp(
        (currentPinchDistance - previousPinchDistance) *
        gestureZoomSensitivity
      );

      spherical.radius = THREE.MathUtils.clamp(
        spherical.radius * zoomFactor,
        controls.minDistance,
        controls.maxDistance
      );

      camera.position
        .setFromSpherical(spherical)
        .add(controls.target);
    }

    previousPinchDistance = currentPinchDistance;
    previousHandX = null;
    previousHandY = null;
  }

  else {
    resetGestureReferences();
  }
}

// =====================================================
// 31. RESET VIEW
// =====================================================

if (resetButton) {
  resetButton.addEventListener('click', () => {
    clearHighlight();
    resetDwellSelection();

    if (activeModel) {
      frameModel(activeModel);
    }

    showInfo(
      activeModel === brainstemModel
        ? 'Brainstem Explorer'
        : 'NeuroPath Explorer',

      'View reset. Select a structure to explore its anatomy.',

      'Drag to rotate, scroll to zoom and use hand gestures.'
    );
  });
}

// =====================================================
// 32. BRAINSTEM ISOLATION CONTROLS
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
    background: rgba(15,23,42,.96);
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

  @media(max-width:600px) {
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
  { label: 'Medulla', value: 'medulla' },
  { label: 'Cerebral Aqueduct', value: 'cerebral_aqueduct' }
];

function restoreAllBrainstemMeshes() {
  if (!brainstemModel) return;

  brainstemModel.root.traverse(child => {
    if (child.isMesh) {
      child.visible = true;
    }
  });
}

function isolateBrainstemStructure(value) {
  if (!brainstemModel) return;

  if (activeModel !== brainstemModel) {
    activateModel('brainstem');
  }

  const targetName = normalizeName(value);
  const matchingMeshes = [];

  brainstemModel.root.traverse(child => {
    if (!child.isMesh) return;

    if (
      value === 'all' ||
      normalizeName(child.name) === targetName
    ) {
      matchingMeshes.push(child);
    }
  });

  if (value !== 'all' && matchingMeshes.length === 0) {
    showInfo(
      'Structure Not Found',
      'The requested structure does not have a matching separate mesh.',
      'Check the actual GLB mesh names.'
    );

    console.warn('Isolation target not found:', value);
    return;
  }

  clearHighlight();
  resetDwellSelection();

  brainstemModel.root.traverse(child => {
    if (!child.isMesh) return;

    child.visible =
      value === 'all' ||
      normalizeName(child.name) === targetName;
  });

  isolationPanel.querySelectorAll('button').forEach(button => {
    button.classList.toggle(
      'active',
      button.dataset.part === value
    );
  });

  if (value === 'all') {
    showInfo(
      'Complete Brainstem',
      'All brainstem structures are visible.',
      'Midbrain, pons, medulla and cerebral aqueduct.'
    );
  } else {
    const structure = findStructure(value);

    if (structure) {
      showInfo(
        structure.name,
        structure.description,
        structure.spatial_relation,
        structure
      );
    } else {
      showInfo(
        'Brainstem Structure',
        'The selected mesh is visible.',
        'Anatomical description is not available.'
      );
    }
  }

  console.log('Brainstem isolation:', value);
}

isolationOptions.forEach(option => {
  const button = document.createElement('button');

  button.textContent = option.label;
  button.dataset.part = option.value;

  if (option.value === 'all') {
    button.classList.add('active');
  }

  button.addEventListener('click', () => {
    isolateBrainstemStructure(option.value);
  });

  isolationPanel.appendChild(button);
});

document.body.appendChild(isolationPanel);

// =====================================================
// 33. LIGHTING
// =====================================================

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
// 34. ANIMATION LOOP
// =====================================================

function animate() {
  requestAnimationFrame(animate);

  updateGestureControls();
  updatePointSelection();

  controls.update();
  updateAnatomicalLabels();

  renderer.render(scene, camera);
}

animate();

// =====================================================
// 35. RESPONSIVE RESIZE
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
// 36. INITIALIZE NEUROPATH 4.1
// =====================================================

async function initialize() {
  console.log('Starting NeuroPath 4.1.0...');

  renderModuleNavigation();

  await loadBrainstemData();

  loadBrainModel();
  loadBrainstemModel();
}

initialize();

console.log('NeuroPath 4.1.0 initialized.');

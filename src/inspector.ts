import * as THREE from 'three';
import { BALL_RADIUS, BALL_THEMES, FUR_THEMES } from './config/ballThemes.js';
import { HamsterBallModel } from './models/hamsterBall.js';
import { HouseWorld } from './world/houseWorld.js';

type InspectorSceneId =
  | 'house-full'
  | 'house-floor1'
  | 'house-floor2'
  | 'house-xray'
  | 'hamster-ball';

type ModelGroupId = 'house' | 'hamster-ball';

interface FeedbackPin {
  id: string;
  number: number;
  modelGroup: ModelGroupId;
  sceneId: InspectorSceneId;
  locationLabel: string;
  tag: string;
  note: string;
  position: [number, number, number];
  normal: [number, number, number];
  camera: {
    target: [number, number, number];
    yaw: number;
    pitch: number;
    distance: number;
  };
}

interface CameraPreset {
  label: string;
  target: [number, number, number];
  yaw: number;
  pitch: number;
  distance: number;
}

interface SceneEntry {
  id: InspectorSceneId;
  label: string;
  bgHex: number;
  gridSize: number;
  gridDivisions: number;
  gridY: number;
  specs: string;
  presets: CameraPreset[];
}

const STORAGE_KEY = 'hamster-vr-inspector-pins-v1';

const SCENES: SceneEntry[] = [
  {
    id: 'house-full',
    label: '2-Story House (Full Exterior)',
    bgHex: 0x87ceeb,
    gridSize: 32,
    gridDivisions: 32,
    gridY: 0.01,
    specs: [
      'Style: Low-Poly Middle America Suburban',
      'Footprint: 16m wide x 12m deep (2 Stories)',
      'Rooms: 4 Bedrooms, 2 Full Baths, Living, Kitchen',
      'Secrets: 3 Secret Tunnels & Hideouts',
      'Collectibles: 12 Golden Sunflower Seeds',
      'Grid Square = 1m x 1m',
    ].join('\n'),
    presets: [
      { label: 'Front 3/4 Hero', target: [0, 3.2, 0], yaw: 0.55, pitch: 0.34, distance: 25 },
      { label: 'Front Porch', target: [0, 2.6, 5.5], yaw: 0.08, pitch: 0.16, distance: 15 },
      { label: 'Back Yard / Deck', target: [0, 3.2, 0], yaw: Math.PI - 0.5, pitch: 0.34, distance: 24 },
      { label: 'Top-Down Site', target: [0, 2.0, 0], yaw: 0, pitch: 1.5, distance: 30 },
    ],
  },
  {
    id: 'house-floor1',
    label: 'House Cutaway: 1st Floor Plan',
    bgHex: 0x162033,
    gridSize: 20,
    gridDivisions: 20,
    gridY: 0.01,
    specs: [
      '1st Floor (y = 0.0m):',
      '- Living Room + Fireplace (Front-Left)',
      '- Foyer & Main Staircase (Front-Center)',
      '- Kitchen & Dining (Back-Left)',
      '- Bedroom 1 Playroom (Back-Right)',
      '- Bathroom 1 Full Bath (Front-Right)',
      '- Secret Mouse-Hole & Under-Stairs Fort',
    ].join('\n'),
    presets: [
      { label: 'Top-Down Plan', target: [0, 0.5, 0], yaw: 0, pitch: 1.48, distance: 18 },
      { label: '3/4 Dollhouse', target: [0, 1.0, 0], yaw: 0.52, pitch: 0.62, distance: 19 },
      { label: 'Living & Mouse-Hole', target: [-5.2, 0.8, 1.8], yaw: 0.65, pitch: 0.45, distance: 8.5 },
      { label: 'Kitchen & Dining', target: [-3.0, 0.8, -3.2], yaw: -0.6, pitch: 0.5, distance: 9.0 },
    ],
  },
  {
    id: 'house-floor2',
    label: 'House Cutaway: 2nd Floor Plan',
    bgHex: 0x162033,
    gridSize: 20,
    gridDivisions: 20,
    gridY: 3.21,
    specs: [
      '2nd Floor (y = 3.2m):',
      '- Master Bedroom (Back-Left)',
      "- Hamster's Bedroom + Cage (Front-Left)",
      "- Brother's Bedroom + Poster (Back-Right)",
      '- Bathroom 2 + Rubber Ducky (Front-Right)',
      '- CritterTrail Tube arrives in Front-Left!',
    ].join('\n'),
    presets: [
      { label: 'Top-Down 2nd Fl', target: [0, 3.6, 0], yaw: 0, pitch: 1.48, distance: 18 },
      { label: '3/4 Upstairs', target: [0, 4.0, 0], yaw: 0.55, pitch: 0.58, distance: 19 },
      { label: "Hamster's Room", target: [-4.8, 3.9, 3.2], yaw: 0.65, pitch: 0.48, distance: 7.5 },
      { label: "Brother's Room", target: [5.0, 3.9, -3.0], yaw: -0.7, pitch: 0.48, distance: 7.5 },
    ],
  },
  {
    id: 'house-xray',
    label: 'Secret Tunnels X-Ray View',
    bgHex: 0x0f172a,
    gridSize: 20,
    gridDivisions: 20,
    gridY: 0.01,
    specs: [
      'Walls ghosted to show all 3 Secrets:',
      '1. Wall Mouse-Hole (x=-7.5, z=0)',
      '2. Rainbow CritterTrail Tube (Kitchen -> 2nd Fl)',
      '3. Under-Stairs Pillow Fort (x=-0.6, z=-1.0)',
      'Plus all 12 Golden Sunflower Seeds!',
    ].join('\n'),
    presets: [
      { label: 'CritterTrail Tube', target: [-7.0, 1.8, -0.5], yaw: -1.15, pitch: 0.22, distance: 11 },
      { label: 'Under-Stairs Fort', target: [-0.6, 0.8, -0.8], yaw: 0.85, pitch: 0.25, distance: 8.5 },
      { label: 'Full House X-Ray', target: [0, 2.5, 0], yaw: 0.6, pitch: 0.42, distance: 21 },
      { label: 'Top-Down X-Ray', target: [0, 2.0, 0], yaw: 0, pitch: 1.48, distance: 20 },
    ],
  },
  {
    id: 'hamster-ball',
    label: 'Hamster Ball & Buddy (Playable)',
    bgHex: 0x131c31,
    gridSize: 2.0,
    gridDivisions: 20,
    gridY: -BALL_RADIUS,
    specs: [
      `Ball Radius: ${BALL_RADIUS}m (${(BALL_RADIUS * 200).toFixed(0)}cm diameter)`,
      'Outer Shell: Rolls physically w/ velocity',
      'Inner Hamster: Stays upright for VR comfort!',
      'Features: Snap-lid, vent louvers, scampering paws',
      'Grid Square = 10cm x 10cm',
    ].join('\n'),
    presets: [
      { label: '3/4 Hero View', target: [0, -0.02, 0], yaw: 0.65, pitch: 0.28, distance: 0.95 },
      { label: 'Front Cute Face', target: [0, -0.04, 0], yaw: Math.PI, pitch: 0.1, distance: 0.82 },
      { label: 'Inside Ball POV', target: [0, -0.08, -0.18], yaw: 0, pitch: 0.14, distance: 0.26 },
      { label: 'Top Lid View', target: [0, 0, 0], yaw: 0, pitch: 1.48, distance: 0.95 },
    ],
  },
];

// --- DOM ---
const viewportEl = document.getElementById('viewport')!;
const pinOverlayEl = document.getElementById('pin-overlay')!;
const pinModeBannerEl = document.getElementById('pin-mode-banner')!;
const pinEditorEl = document.getElementById('pin-editor')!;
const pinEditorTitleEl = document.getElementById('pin-editor-title')!;
const pinEditorMetaEl = document.getElementById('pin-editor-meta')!;
const pinTagRowEl = document.getElementById('pin-tag-row')!;
const pinNoteInput = document.getElementById('pin-note-input') as HTMLTextAreaElement;
const btnPinSave = document.getElementById('btn-pin-save') as HTMLButtonElement;
const btnPinCancel = document.getElementById('btn-pin-cancel') as HTMLButtonElement;
const btnPinMode = document.getElementById('btn-pin-mode') as HTMLButtonElement;
const btnCopyPins = document.getElementById('btn-copy-pins') as HTMLButtonElement;
const btnClearPins = document.getElementById('btn-clear-pins') as HTMLButtonElement;
const pinListEl = document.getElementById('pin-list')!;
const pinCountEl = document.getElementById('pin-count')!;
const pinSyncStatusEl = document.getElementById('pin-sync-status')!;
const chkShowPins = document.getElementById('chk-show-pins') as HTMLInputElement;

const sceneListEl = document.getElementById('scene-list')!;
const cameraPresetsEl = document.getElementById('camera-presets')!;
const modelOptionsSecEl = document.getElementById('model-options-section')!;
const modelOptionsEl = document.getElementById('model-options')!;
const specsEl = document.getElementById('scene-specs')!;
const camReadoutEl = document.getElementById('cam-readout')!;
const chkGrid = document.getElementById('chk-grid') as HTMLInputElement;
const chkWireframe = document.getElementById('chk-wireframe') as HTMLInputElement;
const chkAutoRotate = document.getElementById('chk-autorotate') as HTMLInputElement;
const chkRollDemo = document.getElementById('chk-roll-demo') as HTMLInputElement;

// --- Renderer & Studio Scene ---
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
viewportEl.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87ceeb);
const camera = new THREE.PerspectiveCamera(56, 1, 0.03, 400);

const hemi = new THREE.HemisphereLight(0xfffdf5, 0x7094b8, 1.25);
const keyLight = new THREE.DirectionalLight(0xfff6e0, 1.55);
keyLight.position.set(16, 26, 18);
const fillLight = new THREE.DirectionalLight(0x93c5fd, 0.65);
fillLight.position.set(-14, 10, -16);
scene.add(hemi, keyLight, fillLight);

const contentRoot = new THREE.Group();
const pins3DRoot = new THREE.Group();
scene.add(contentRoot, pins3DRoot);

const houseWorld = new HouseWorld();
let selectedBallIdx = 0;
let selectedFurIdx = 0;
let showFullHamster = true;
const hamsterBall = new HamsterBallModel(BALL_THEMES[selectedBallIdx], FUR_THEMES[selectedFurIdx], showFullHamster);

let currentGrid: THREE.GridHelper | null = null;
let activeSceneId: InspectorSceneId = 'house-full';

// --- Feedback Annotation State ---
let pins: FeedbackPin[] = [];
let pinModeActive = false;
let selectedPinId: string | null = null;
let editingPinId: string | null = null;
let draftPin: Omit<FeedbackPin, 'id' | 'number' | 'note' | 'tag'> | null = null;
let activeTag = 'Change';

const pinBadgeElements = new Map<string, HTMLButtonElement>();
const raycaster = new THREE.Raycaster();
const pointerNDC = new THREE.Vector2();
const tmpProj = new THREE.Vector3();

function getModelGroup(sceneId: InspectorSceneId): ModelGroupId {
  return sceneId === 'hamster-ball' ? 'hamster-ball' : 'house';
}

function renumberPins(): void {
  pins.forEach((p, idx) => {
    p.number = idx + 1;
  });
}

async function savePinsToStorage(): Promise<void> {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(pins));
  } catch {
    // ignore storage quota errors
  }
  try {
    pinSyncStatusEl.textContent = 'saving...';
    const res = await fetch('/api/annotations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(pins),
    });
    pinSyncStatusEl.textContent = res.ok ? 'saved to annotations.json' : 'saved locally';
  } catch {
    pinSyncStatusEl.textContent = 'saved locally';
  }
}

async function loadPinsFromStorage(): Promise<void> {
  try {
    const res = await fetch('/api/annotations');
    if (res.ok) {
      const serverPins = (await res.json()) as FeedbackPin[];
      if (Array.isArray(serverPins) && serverPins.length > 0) {
        pins = serverPins;
        renumberPins();
        rebuildPinsUIAnd3D();
        pinSyncStatusEl.textContent = 'loaded annotations.json';
        return;
      }
    }
  } catch {
    // fallback to localStorage
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as FeedbackPin[];
      if (Array.isArray(parsed)) {
        pins = parsed;
        renumberPins();
      }
    }
  } catch {
    pins = [];
  }
  rebuildPinsUIAnd3D();
}

function setPinMode(active: boolean): void {
  pinModeActive = active;
  btnPinMode.classList.toggle('active', active);
  btnPinMode.textContent = active ? 'Pin Mode: ON (Esc)' : '+ Drop Pin (P)';
  pinModeBannerEl.classList.toggle('hidden', !active);
  viewportEl.classList.toggle('pin-cursor', active);
}

function openPinEditor(
  title: string,
  meta: string,
  initialTag: string,
  initialNote: string,
): void {
  pinEditorTitleEl.textContent = title;
  pinEditorMetaEl.textContent = meta;
  activeTag = initialTag;
  pinTagRowEl.querySelectorAll('.tag-chip').forEach((el) => {
    el.classList.toggle('active', el.getAttribute('data-tag') === activeTag);
  });
  pinNoteInput.value = initialNote;
  pinEditorEl.classList.remove('hidden');
  setTimeout(() => pinNoteInput.focus(), 20);
}

function closePinEditor(): void {
  pinEditorEl.classList.add('hidden');
  draftPin = null;
  editingPinId = null;
}

function buildPinMarker3D(pin: FeedbackPin): THREE.Group {
  const g = new THREE.Group();
  const isBall = pin.modelGroup === 'hamster-ball';
  const scale = isBall ? 0.14 : 1.0;

  const isSelected = pin.id === selectedPinId;
  const headColor = isSelected ? 0xfde047 : 0xff5fa2;

  const stem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.025 * scale, 0.012 * scale, 0.42 * scale, 8),
    new THREE.MeshBasicMaterial({ color: 0xffffff }),
  );
  stem.position.y = 0.21 * scale;

  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.11 * scale, 12, 10),
    new THREE.MeshBasicMaterial({ color: headColor }),
  );
  head.position.y = 0.44 * scale;

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.08 * scale, 0.13 * scale, 14),
    new THREE.MeshBasicMaterial({ color: headColor, side: THREE.DoubleSide }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.015 * scale;

  g.add(stem, head, ring);
  g.position.set(pin.position[0], pin.position[1], pin.position[2]);

  // Orient pin slightly along hit surface normal (with gentle upward bias)
  const n = new THREE.Vector3(pin.normal[0], pin.normal[1], pin.normal[2]).normalize();
  if (n.lengthSq() > 0.1) {
    const blended = n.clone().lerp(new THREE.Vector3(0, 1, 0), 0.35).normalize();
    g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), blended);
  }

  return g;
}

function focusOnPin(pin: FeedbackPin): void {
  selectedPinId = pin.id;
  if (activeSceneId !== pin.sceneId) {
    loadScene(pin.sceneId);
  }
  applyCameraPreset({
    label: `Pin #${pin.number}`,
    target: pin.camera.target,
    yaw: pin.camera.yaw,
    pitch: pin.camera.pitch,
    distance: pin.camera.distance,
  });
  rebuildPinsUIAnd3D();
}

function rebuildPinsUIAnd3D(): void {
  const currentGroup = getModelGroup(activeSceneId);
  pinCountEl.textContent = String(pins.length);

  // 1. Rebuild 3D markers & 2D projected overlay badges for active model group
  pins3DRoot.clear();
  pinOverlayEl.innerHTML = '';
  pinBadgeElements.clear();

  const showPins = chkShowPins.checked;
  pins3DRoot.visible = showPins;
  pinOverlayEl.style.display = showPins ? 'block' : 'none';

  for (const pin of pins) {
    if (pin.modelGroup !== currentGroup) continue;
    pins3DRoot.add(buildPinMarker3D(pin));

    const badge = document.createElement('button');
    badge.className = `pin-badge${pin.id === selectedPinId ? ' selected' : ''}`;
    badge.title = `#${pin.number} [${pin.tag}] ${pin.locationLabel}: ${pin.note}`;
    const shortNote = pin.note.length > 22 ? `${pin.note.slice(0, 22)}...` : pin.note;
    badge.innerHTML = `<span>#${pin.number}</span><span class="pin-badge-text">${escapeHtml(shortNote)}</span>`;
    badge.addEventListener('click', (e) => {
      e.stopPropagation();
      focusOnPin(pin);
    });
    pinOverlayEl.appendChild(badge);
    pinBadgeElements.set(pin.id, badge);
  }

  // 2. Rebuild Sidebar Pin List (shows ALL pins across house & ball!)
  pinListEl.innerHTML = '';
  if (pins.length === 0) {
    pinListEl.innerHTML =
      '<div class="pin-empty">No pins yet! Click <strong>+ Drop Pin</strong> (or <strong>Alt+Click</strong>) anywhere on the 3D house or hamster ball to leave feedback.</div>';
    return;
  }

  for (const pin of pins) {
    const item = document.createElement('div');
    item.className = `pin-item${pin.id === selectedPinId ? ' selected' : ''}`;
    const [x, y, z] = pin.position;
    item.innerHTML = `
      <div class="pin-item-top">
        <span class="pin-item-title">#${pin.number} [${escapeHtml(pin.tag)}] ${escapeHtml(pin.locationLabel)}</span>
        <div class="pin-item-actions">
          <button class="pin-mini-btn edit">Edit</button>
          <button class="pin-mini-btn del">Del</button>
        </div>
      </div>
      <div class="pin-item-note">${escapeHtml(pin.note)}</div>
      <div class="pin-item-coords">(${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)}) &bull; ${pin.sceneId}</div>
    `;

    item.addEventListener('click', () => focusOnPin(pin));
    item.querySelector('.edit')!.addEventListener('click', (e) => {
      e.stopPropagation();
      editingPinId = pin.id;
      draftPin = null;
      openPinEditor(
        `EDIT PIN #${pin.number}`,
        `${pin.locationLabel} • (${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)})`,
        pin.tag,
        pin.note,
      );
    });
    item.querySelector('.del')!.addEventListener('click', (e) => {
      e.stopPropagation();
      pins = pins.filter((p) => p.id !== pin.id);
      if (selectedPinId === pin.id) selectedPinId = null;
      renumberPins();
      rebuildPinsUIAnd3D();
      void savePinsToStorage();
    });

    pinListEl.appendChild(item);
  }
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatPinsForAI(): string {
  if (pins.length === 0) {
    return 'No 3D inspector feedback pins have been placed yet.';
  }
  const lines: string[] = ['### 3D Inspector Feedback — Hamster Ball VR', ''];
  for (const pin of pins) {
    const [x, y, z] = pin.position;
    lines.push(
      `${pin.number}. **[${pin.tag}] ${pin.locationLabel}** — coords \`(x: ${x.toFixed(2)}, y: ${y.toFixed(2)}, z: ${z.toFixed(2)})\` (view: \`${pin.sceneId}\`)`,
    );
    lines.push(`   - ${pin.note}`);
  }
  return lines.join('\n');
}

function tryDropPinAtClientPos(clientX: number, clientY: number): void {
  const rect = renderer.domElement.getBoundingClientRect();
  pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;

  raycaster.setFromCamera(pointerNDC, camera);
  const hits = raycaster.intersectObjects(contentRoot.children, true);

  // Find first hit on a visible object
  let hit: THREE.Intersection | null = null;
  for (const h of hits) {
    let visible = true;
    let cur: THREE.Object3D | null = h.object;
    while (cur) {
      if (!cur.visible) {
        visible = false;
        break;
      }
      cur = cur.parent;
    }
    if (visible) {
      hit = h;
      break;
    }
  }

  if (!hit) return;

  const pt = hit.point;
  const worldNormal = new THREE.Vector3(0, 1, 0);
  if (hit.face) {
    worldNormal.copy(hit.face.normal).transformDirection(hit.object.matrixWorld).normalize();
  }

  const modelGroup = getModelGroup(activeSceneId);
  const locationLabel =
    modelGroup === 'hamster-ball' ? 'Hamster Ball' : houseWorld.getRoomNameAt(pt);

  draftPin = {
    modelGroup,
    sceneId: activeSceneId,
    locationLabel,
    position: [Number(pt.x.toFixed(2)), Number(pt.y.toFixed(2)), Number(pt.z.toFixed(2))],
    normal: [Number(worldNormal.x.toFixed(2)), Number(worldNormal.y.toFixed(2)), Number(worldNormal.z.toFixed(2))],
    camera: {
      target: [Number(pt.x.toFixed(2)), Number(pt.y.toFixed(2)), Number(pt.z.toFixed(2))],
      yaw: Number(orbit.yaw.toFixed(3)),
      pitch: Number(orbit.pitch.toFixed(3)),
      distance: Number(Math.min(orbit.distance, modelGroup === 'hamster-ball' ? 1.1 : 10).toFixed(2)),
    },
  };
  editingPinId = null;

  openPinEditor(
    `NEW FEEDBACK PIN #${pins.length + 1}`,
    `${locationLabel} • (${pt.x.toFixed(2)}, ${pt.y.toFixed(2)}, ${pt.z.toFixed(2)})`,
    activeTag,
    '',
  );
}

function commitPinEditor(): void {
  const note = pinNoteInput.value.trim();
  if (!note) {
    pinNoteInput.focus();
    return;
  }

  if (editingPinId) {
    const existing = pins.find((p) => p.id === editingPinId);
    if (existing) {
      existing.note = note;
      existing.tag = activeTag;
      selectedPinId = existing.id;
    }
  } else if (draftPin) {
    const newPin: FeedbackPin = {
      ...draftPin,
      id: `pin-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      number: pins.length + 1,
      tag: activeTag,
      note,
    };
    pins.push(newPin);
    selectedPinId = newPin.id;
  }

  renumberPins();
  closePinEditor();
  setPinMode(false);
  rebuildPinsUIAnd3D();
  void savePinsToStorage();
}

// --- Smooth Spherical Orbit / Pan / Zoom Controller ---
const orbit = {
  target: new THREE.Vector3(0, 3.2, 0),
  desiredTarget: new THREE.Vector3(0, 3.2, 0),
  yaw: 0.55,
  desiredYaw: 0.55,
  pitch: 0.34,
  desiredPitch: 0.34,
  distance: 25,
  desiredDistance: 25,
};

let draggingMode: 'none' | 'orbit' | 'pan' = 'none';
let prevMouseX = 0;
let prevMouseY = 0;
const keys = new Set<string>();

function applyCameraPreset(p: CameraPreset): void {
  orbit.desiredTarget.set(p.target[0], p.target[1], p.target[2]);
  orbit.desiredYaw = p.yaw;
  orbit.desiredPitch = p.pitch;
  orbit.desiredDistance = p.distance;
}

function applyWireframe(enabled: boolean): void {
  contentRoot.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if ('wireframe' in m) {
          (m as THREE.MeshStandardMaterial).wireframe = enabled;
        }
      }
    }
  });
}

function rebuildModelOptions(): void {
  if (activeSceneId !== 'hamster-ball') {
    modelOptionsSecEl.style.display = 'none';
    return;
  }

  modelOptionsSecEl.style.display = 'block';
  modelOptionsEl.innerHTML = '';

  BALL_THEMES.forEach((theme, idx) => {
    const btn = document.createElement('button');
    btn.className = `ui-btn${idx === selectedBallIdx ? ' active' : ''}`;
    btn.textContent = theme.name;
    btn.addEventListener('click', () => {
      selectedBallIdx = idx;
      hamsterBall.setTheme(theme);
      rebuildModelOptions();
    });
    modelOptionsEl.appendChild(btn);
  });

  FUR_THEMES.forEach((fur, idx) => {
    const btn = document.createElement('button');
    btn.className = `ui-btn${idx === selectedFurIdx ? ' active' : ''}`;
    btn.textContent = `Fur: ${fur.name}`;
    btn.addEventListener('click', () => {
      selectedFurIdx = idx;
      hamsterBall.setFurTheme(fur);
      rebuildModelOptions();
    });
    modelOptionsEl.appendChild(btn);
  });

  const bodyBtn = document.createElement('button');
  bodyBtn.className = `ui-btn${showFullHamster ? ' active' : ''}`;
  bodyBtn.textContent = showFullHamster ? 'Body: Full Hamster' : 'Body: VR Paws Only';
  bodyBtn.addEventListener('click', () => {
    showFullHamster = !showFullHamster;
    hamsterBall.setFullBodyVisible(showFullHamster);
    rebuildModelOptions();
  });
  modelOptionsEl.appendChild(bodyBtn);
}

function loadScene(id: InspectorSceneId): void {
  activeSceneId = id;
  const entry = SCENES.find((s) => s.id === id)!;

  contentRoot.clear();
  if (currentGrid) {
    scene.remove(currentGrid);
    currentGrid = null;
  }

  scene.background = new THREE.Color(entry.bgHex);

  if (id === 'hamster-ball') {
    contentRoot.add(hamsterBall.root);
  } else {
    contentRoot.add(houseWorld.root);
    if (id === 'house-full') houseWorld.setViewMode('full');
    else if (id === 'house-floor1') houseWorld.setViewMode('floor1');
    else if (id === 'house-floor2') houseWorld.setViewMode('floor2');
    else if (id === 'house-xray') houseWorld.setViewMode('xray');
  }

  currentGrid = new THREE.GridHelper(entry.gridSize, entry.gridDivisions, 0x38bdf8, 0x334155);
  currentGrid.position.y = entry.gridY;
  currentGrid.visible = chkGrid.checked;
  scene.add(currentGrid);

  applyWireframe(chkWireframe.checked);
  specsEl.textContent = entry.specs;

  sceneListEl.innerHTML = '';
  for (const s of SCENES) {
    const btn = document.createElement('button');
    btn.className = `ui-btn${s.id === id ? ' active' : ''}`;
    btn.textContent = s.label;
    btn.addEventListener('click', () => loadScene(s.id));
    sceneListEl.appendChild(btn);
  }

  cameraPresetsEl.innerHTML = '';
  for (const p of entry.presets) {
    const btn = document.createElement('button');
    btn.className = 'ui-btn preset-btn';
    btn.textContent = p.label;
    btn.addEventListener('click', () => applyCameraPreset(p));
    cameraPresetsEl.appendChild(btn);
  }

  rebuildModelOptions();
  rebuildPinsUIAnd3D();
  applyCameraPreset(entry.presets[0]);
}

// --- Pin UI Events ---
btnPinMode.addEventListener('click', () => setPinMode(!pinModeActive));
btnPinSave.addEventListener('click', () => commitPinEditor());
btnPinCancel.addEventListener('click', () => closePinEditor());
chkShowPins.addEventListener('change', () => rebuildPinsUIAnd3D());

pinTagRowEl.querySelectorAll('.tag-chip').forEach((chip) => {
  chip.addEventListener('click', () => {
    activeTag = chip.getAttribute('data-tag') || 'Change';
    pinTagRowEl.querySelectorAll('.tag-chip').forEach((el) => {
      el.classList.toggle('active', el === chip);
    });
  });
});

pinNoteInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    commitPinEditor();
  } else if (e.key === 'Escape') {
    closePinEditor();
  }
});

btnCopyPins.addEventListener('click', async () => {
  const md = formatPinsForAI();
  try {
    await navigator.clipboard.writeText(md);
    btnCopyPins.textContent = 'Copied!';
    setTimeout(() => {
      btnCopyPins.textContent = 'Copy for AI';
    }, 1800);
  } catch {
    window.prompt('Copy your 3D feedback notes:', md);
  }
});

btnClearPins.addEventListener('click', () => {
  if (pins.length === 0) return;
  if (!window.confirm(`Clear all ${pins.length} feedback pins?`)) return;
  pins = [];
  selectedPinId = null;
  closePinEditor();
  rebuildPinsUIAnd3D();
  void savePinsToStorage();
});

// --- Viewport Pointer & Keyboard Controls ---
renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());

renderer.domElement.addEventListener('mousedown', (e) => {
  if (e.button === 0 && (pinModeActive || e.altKey)) {
    e.preventDefault();
    tryDropPinAtClientPos(e.clientX, e.clientY);
    return;
  }
  prevMouseX = e.clientX;
  prevMouseY = e.clientY;
  draggingMode = e.button === 2 || e.shiftKey ? 'pan' : 'orbit';
});

window.addEventListener('mouseup', () => {
  draggingMode = 'none';
});

window.addEventListener('mousemove', (e) => {
  if (draggingMode === 'none') return;
  const dx = e.clientX - prevMouseX;
  const dy = e.clientY - prevMouseY;
  prevMouseX = e.clientX;
  prevMouseY = e.clientY;

  if (draggingMode === 'orbit') {
    orbit.desiredYaw -= dx * 0.0075;
    orbit.desiredPitch = THREE.MathUtils.clamp(orbit.desiredPitch + dy * 0.0075, -1.45, 1.54);
  } else {
    const panScale = orbit.desiredDistance * 0.0018;
    const right = new THREE.Vector3(Math.cos(orbit.yaw), 0, -Math.sin(orbit.yaw));
    const up = new THREE.Vector3(0, 1, 0);
    orbit.desiredTarget.addScaledVector(right, -dx * panScale);
    orbit.desiredTarget.addScaledVector(up, dy * panScale);
  }
});

renderer.domElement.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    const factor = e.deltaY > 0 ? 1.12 : 0.89;
    orbit.desiredDistance = THREE.MathUtils.clamp(orbit.desiredDistance * factor, 0.2, 85);
  },
  { passive: false },
);

window.addEventListener('keydown', (e) => {
  if (document.activeElement === pinNoteInput) return;
  keys.add(e.code);
  if (e.code === 'KeyP' && !e.repeat) {
    setPinMode(!pinModeActive);
  } else if (e.code === 'Escape') {
    if (pinModeActive) setPinMode(false);
    if (!pinEditorEl.classList.contains('hidden')) closePinEditor();
  }
});

window.addEventListener('keyup', (e) => keys.delete(e.code));

chkGrid.addEventListener('change', () => {
  if (currentGrid) currentGrid.visible = chkGrid.checked;
});
chkWireframe.addEventListener('change', () => applyWireframe(chkWireframe.checked));

function handleResize(): void {
  const w = viewportEl.clientWidth || window.innerWidth;
  const h = viewportEl.clientHeight || window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
}

window.addEventListener('resize', handleResize);
handleResize();
loadScene('house-full');
void loadPinsFromStorage();

// --- Studio Render Loop ---
let prevTime = performance.now();
const demoVel = new THREE.Vector3(0, 0, -1.45);
const zeroVel = new THREE.Vector3(0, 0, 0);

function updateProjectedPinBadges(): void {
  if (!chkShowPins.checked) return;
  const w = viewportEl.clientWidth || window.innerWidth;
  const h = viewportEl.clientHeight || window.innerHeight;
  const currentGroup = getModelGroup(activeSceneId);

  for (const pin of pins) {
    if (pin.modelGroup !== currentGroup) continue;
    const badge = pinBadgeElements.get(pin.id);
    if (!badge) continue;

    const lift = pin.modelGroup === 'hamster-ball' ? 0.08 : 0.55;
    tmpProj.set(pin.position[0], pin.position[1] + lift, pin.position[2]);
    tmpProj.project(camera);

    if (tmpProj.z > 1) {
      badge.style.display = 'none';
      continue;
    }

    const sx = (tmpProj.x * 0.5 + 0.5) * w;
    const sy = (-tmpProj.y * 0.5 + 0.5) * h;
    badge.style.display = 'inline-flex';
    badge.style.left = `${sx}px`;
    badge.style.top = `${sy}px`;
  }
}

function animate(now: number): void {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, Math.max(0.001, (now - prevTime) / 1000));
  prevTime = now;
  const elapsedSec = now * 0.001;

  const moveSpeed = orbit.desiredDistance * 0.65 * dt;
  const fwd = new THREE.Vector3(-Math.sin(orbit.yaw), 0, -Math.cos(orbit.yaw));
  const right = new THREE.Vector3(Math.cos(orbit.yaw), 0, -Math.sin(orbit.yaw));
  if (keys.has('KeyW')) orbit.desiredTarget.addScaledVector(fwd, moveSpeed);
  if (keys.has('KeyS')) orbit.desiredTarget.addScaledVector(fwd, -moveSpeed);
  if (keys.has('KeyD')) orbit.desiredTarget.addScaledVector(right, moveSpeed);
  if (keys.has('KeyA')) orbit.desiredTarget.addScaledVector(right, -moveSpeed);
  if (keys.has('KeyE')) orbit.desiredTarget.y += moveSpeed;
  if (keys.has('KeyQ')) orbit.desiredTarget.y -= moveSpeed;

  if (chkAutoRotate.checked) {
    orbit.desiredYaw += dt * 0.35;
  }

  const damp = Math.min(1, dt * 10);
  orbit.target.lerp(orbit.desiredTarget, damp);
  orbit.yaw = THREE.MathUtils.lerp(orbit.yaw, orbit.desiredYaw, damp);
  orbit.pitch = THREE.MathUtils.lerp(orbit.pitch, orbit.desiredPitch, damp);
  orbit.distance = THREE.MathUtils.lerp(orbit.distance, orbit.desiredDistance, damp);

  const cosP = Math.cos(orbit.pitch);
  camera.position.set(
    orbit.target.x + Math.sin(orbit.yaw) * cosP * orbit.distance,
    orbit.target.y + Math.sin(orbit.pitch) * orbit.distance,
    orbit.target.z + Math.cos(orbit.yaw) * cosP * orbit.distance,
  );
  camera.lookAt(orbit.target);

  houseWorld.update(elapsedSec, dt);
  if (activeSceneId === 'hamster-ball') {
    hamsterBall.updateRoll(dt, chkRollDemo.checked ? demoVel : zeroVel, 0, false);
  }

  updateProjectedPinBadges();

  camReadoutEl.textContent = `Target (${orbit.target.x.toFixed(1)}, ${orbit.target.y.toFixed(1)}, ${orbit.target.z.toFixed(1)}) | Dist ${orbit.distance.toFixed(1)}m`;

  renderer.render(scene, camera);
}

requestAnimationFrame(animate);

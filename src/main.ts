import * as THREE from 'three';
import { SoundEngine } from './audio/soundEngine.js';
import { BALL_RADIUS, BALL_THEMES, FUR_THEMES } from './config/ballThemes.js';
import { HamsterController } from './engine/hamsterController.js';
import { HamsterBallModel } from './models/hamsterBall.js';
import { HouseWorld } from './world/houseWorld.js';

// --- DOM Elements ---
const appEl = document.getElementById('app')!;
const launchPanel = document.getElementById('launch-panel')!;
const playHint = document.getElementById('play-hint')!;
const btnEnterVR = document.getElementById('btn-enter-vr') as HTMLButtonElement;
const btnPlayDesktop = document.getElementById('btn-play-desktop') as HTMLButtonElement;
const ballThemeButtonsEl = document.getElementById('ball-theme-buttons')!;
const furThemeButtonsEl = document.getElementById('fur-theme-buttons')!;
const roomLabelEl = document.getElementById('room-label')!;
const seedsValEl = document.getElementById('seeds-val')!;
const secretsValEl = document.getElementById('secrets-val')!;
const floorValEl = document.getElementById('floor-val')!;
const toastBannerEl = document.getElementById('toast-banner')!;
const toastTitleEl = document.getElementById('toast-title')!;
const toastDescEl = document.getElementById('toast-desc')!;

// --- Renderer & Bright Wobbly-Life Daytime Scene ---
const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local');
appEl.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87ceeb); // Cheerful suburban sky blue!
scene.fog = new THREE.Fog(0x87ceeb, 28, 72);

const camera = new THREE.PerspectiveCamera(74, window.innerWidth / window.innerHeight, 0.04, 160);

// Warm sunlit lighting (clean & fast for Quest 2!)
const hemiLight = new THREE.HemisphereLight(0xfffdf5, 0x86b898, 1.25);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xfff5dc, 1.45);
sunLight.position.set(14, 24, 16);
scene.add(sunLight);

// Soft warm interior fill so all rooms & secret tunnels feel cozy and readable!
const roomFill1 = new THREE.PointLight(0xfff1d0, 1.1, 22, 1.4);
roomFill1.position.set(-2.5, 2.5, 1.0);
const roomFill2 = new THREE.PointLight(0xfff1d0, 1.0, 22, 1.4);
roomFill2.position.set(4.5, 2.5, 0.0);
const roomFill3 = new THREE.PointLight(0xfff4e0, 1.1, 22, 1.4);
roomFill3.position.set(-2.5, 5.7, 0.0);
const roomFill4 = new THREE.PointLight(0xfff4e0, 1.0, 22, 1.4);
roomFill4.position.set(4.5, 5.7, 0.0);
scene.add(roomFill1, roomFill2, roomFill3, roomFill4);

// --- Core Game Systems ---
const sound = new SoundEngine();
const house = new HouseWorld();
scene.add(house.root);

const controller = new HamsterController();
scene.add(controller.rig);

// Seat offset group allows seated VR recentering inside the hamster ball!
const seatOffsetGroup = new THREE.Group();
seatOffsetGroup.add(camera);
controller.rig.add(seatOffsetGroup);

// Hamster ball attached to world position of rig (stays at rig origin, shell spins independently!)
let selectedBallIdx = 0;
let selectedFurIdx = 0;
const hamsterBall = new HamsterBallModel(BALL_THEMES[selectedBallIdx], FUR_THEMES[selectedFurIdx], false);
scene.add(hamsterBall.root);

controller.resetToSpawn(house.spawnPosition, house.spawnYaw);

let isDesktopPlaying = false;
let isEnteringVR = false;
let toastTimer = 0;

function showToast(title: string, desc: string, duration = 3.2): void {
  toastTitleEl.textContent = title;
  toastDescEl.textContent = desc;
  toastBannerEl.classList.remove('hidden');
  toastTimer = duration;
}

function updateStatsHud(): void {
  const collected = house.seeds.filter((s) => s.collected).length;
  const foundSecrets = house.secrets.filter((s) => s.discovered).length;
  seedsValEl.textContent = `${collected} / ${house.seeds.length}`;
  secretsValEl.textContent = `${foundSecrets} / ${house.secrets.length}`;
}

// --- Picker UI ---
function rebuildPickers(): void {
  ballThemeButtonsEl.innerHTML = '';
  BALL_THEMES.forEach((theme, idx) => {
    const btn = document.createElement('button');
    btn.className = `pill-btn${idx === selectedBallIdx ? ' active' : ''}`;
    btn.innerHTML = `<span class="swatch" style="background:${theme.accentHex}"></span>${theme.name}`;
    btn.addEventListener('click', () => {
      selectedBallIdx = idx;
      hamsterBall.setTheme(theme);
      sound.unlock();
      sound.playSqueak();
      rebuildPickers();
    });
    ballThemeButtonsEl.appendChild(btn);
  });

  furThemeButtonsEl.innerHTML = '';
  FUR_THEMES.forEach((fur, idx) => {
    const btn = document.createElement('button');
    btn.className = `pill-btn${idx === selectedFurIdx ? ' active' : ''}`;
    btn.innerHTML = `<span class="swatch" style="background:${fur.accentHex}"></span>${fur.name}`;
    btn.addEventListener('click', () => {
      selectedFurIdx = idx;
      hamsterBall.setFurTheme(fur);
      sound.unlock();
      sound.playSqueak();
      rebuildPickers();
    });
    furThemeButtonsEl.appendChild(btn);
  });
}

rebuildPickers();
updateStatsHud();

// --- WebXR Launch Setup (Same Proven Pattern as Starfighter VR!) ---
async function setupWebXRButton(): Promise<void> {
  if (!('xr' in navigator) || !navigator.xr) {
    btnEnterVR.disabled = true;
    btnEnterVR.textContent = 'OPEN ON META QUEST FOR VR';
    return;
  }

  try {
    const supported = await navigator.xr.isSessionSupported('immersive-vr');
    if (!supported) {
      btnEnterVR.disabled = true;
      btnEnterVR.textContent = 'OPEN ON META QUEST FOR VR';
      return;
    }

    btnEnterVR.disabled = false;
    btnEnterVR.textContent = 'ROLL IN VR (QUEST)';
    btnEnterVR.addEventListener('click', async () => {
      isEnteringVR = true;
      sound.unlock();
      try {
        const session = await navigator.xr!.requestSession('immersive-vr', {
          optionalFeatures: ['local-floor', 'local'],
        });
        await renderer.xr.setSession(session);
        isEnteringVR = false;
        launchPanel.classList.add('hidden');
        playHint.classList.add('hidden');
        controller.setDesktopActive(false);
        isDesktopPlaying = false;

        sound.unlock();
        sound.setRollingActive(true);
        sound.playSqueak();

        session.addEventListener('visibilitychange', () => {
          if (session.visibilityState === 'visible') {
            sound.unlock();
            sound.setRollingActive(true);
          } else {
            sound.setRollingActive(false);
            sound.suspend();
          }
        });

        session.addEventListener('end', () => {
          sound.setRollingActive(false);
          sound.suspend();
          launchPanel.classList.remove('hidden');
          seatOffsetGroup.position.set(0, 0, 0);
        });
      } catch (err) {
        isEnteringVR = false;
        console.error('Failed to start WebXR session:', err);
        btnEnterVR.textContent = 'VR LAUNCH FAILED — TRY AGAIN';
      }
    });
  } catch {
    btnEnterVR.disabled = true;
    btnEnterVR.textContent = 'OPEN ON META QUEST FOR VR';
  }
}

void setupWebXRButton();

function setDesktopPlayMode(active: boolean): void {
  isDesktopPlaying = active;
  controller.setDesktopActive(active);
  launchPanel.classList.toggle('hidden', active);
  playHint.classList.toggle('hidden', !active);
  if (active) {
    sound.unlock();
    sound.setRollingActive(true);
    sound.playSqueak();
  } else {
    sound.setRollingActive(false);
    sound.suspend();
  }
}

btnPlayDesktop.addEventListener('click', () => setDesktopPlayMode(true));

window.addEventListener('keydown', (e) => {
  if (e.code === 'Escape' && isDesktopPlaying) {
    setDesktopPlayMode(false);
  } else if (e.code === 'KeyC' && !e.repeat) {
    selectedBallIdx = (selectedBallIdx + 1) % BALL_THEMES.length;
    hamsterBall.setTheme(BALL_THEMES[selectedBallIdx]);
    rebuildPickers();
    sound.unlock();
    sound.playSqueak();
  } else if (e.code === 'KeyR' && !e.repeat && isDesktopPlaying) {
    controller.resetToSpawn(house.spawnPosition, house.spawnYaw);
    house.people.resetAllChases();
    sound.playSqueak();
    showToast('BACK IN HAMSTER CAGE!', 'Roll out the open gate to escape!', 2.2);
  }
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

window.addEventListener('pagehide', () => sound.dispose());
window.addEventListener('beforeunload', () => sound.dispose());
window.addEventListener('blur', () => {
  if (!renderer.xr.isPresenting && !isEnteringVR) {
    sound.setRollingActive(false);
    sound.suspend();
  }
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && !renderer.xr.isPresenting && !isEnteringVR) {
    sound.setRollingActive(false);
    sound.suspend();
  }
});

function recenterVRSeat(): void {
  if (!renderer.xr.isPresenting) return;
  const frame = renderer.xr.getFrame();
  const refSpace = renderer.xr.getReferenceSpace();
  if (frame && refSpace) {
    const pose = frame.getViewerPose(refSpace);
    if (pose) {
      const p = pose.transform.position;
      seatOffsetGroup.position.set(
        THREE.MathUtils.clamp(-p.x, -2.5, 2.5),
        THREE.MathUtils.clamp(-p.y, -2.5, 2.5),
        THREE.MathUtils.clamp(-p.z, -2.5, 2.5),
      );
      sound.playSqueak();
      return;
    }
  }
  seatOffsetGroup.position.set(0, 0, 0);
}

// --- Main Animation Loop ---
let prevTime = performance.now();
let lastRoomName = '';
let catchCooldown = 0;

renderer.setAnimationLoop((now) => {
  const dt = Math.min(0.05, Math.max(0.001, (now - prevTime) / 1000));
  prevTime = now;
  const elapsedSec = now * 0.001;
  if (catchCooldown > 0) catchCooldown = Math.max(0, catchCooldown - dt);

  const inVR = renderer.xr.isPresenting;
  const active = inVR || isDesktopPlaying;

  const peopleResult = house.update(elapsedSec, dt, active ? controller.rig.position : undefined);

  if (active) {
    if (peopleResult.justSpottedBy && catchCooldown <= 0) {
      sound.playAlertSpot();
      controller.pulseHaptics(renderer, 'both', 0.45, 70);
      showToast(
        `${peopleResult.justSpottedBy.toUpperCase()} SPOTTED YOU!`,
        'Roll away, hide in a secret tunnel, or escape through the dog door!',
        2.6,
      );
    }

    if (peopleResult.caughtBy && catchCooldown <= 0) {
      catchCooldown = 2.0;
      sound.playCaught();
      controller.pulseHaptics(renderer, 'both', 0.9, 180);
      controller.resetToSpawn(house.spawnPosition, house.spawnYaw);
      house.people.resetAllChases();
      showToast(
        `CAUGHT BY ${peopleResult.caughtBy.toUpperCase()}!`,
        'They scooped you up and put you back in your hamster cage!',
        3.6,
      );
    }
    const input = controller.readInputs(renderer);
    if (input.recenterPressed) {
      recenterVRSeat();
    }

    const step = controller.updatePhysics(dt, input, house, camera, inVR);

    if (!inVR) {
      camera.rotation.set(controller.getDesktopPitch(), 0, 0);
    }

    if (step.hopped) {
      sound.playSqueak();
      controller.pulseHaptics(renderer, 'both', 0.35, 45);
    }
    if (step.bouncedStrength > 0) {
      sound.playBonk(step.bouncedStrength);
      controller.pulseHaptics(renderer, 'both', step.bouncedStrength * 0.5, 55);
    }

    sound.updateRolling(step.speed, step.grounded, step.turbo);

    // Sync hamster ball world position + rolling shell rotation!
    hamsterBall.root.position.copy(controller.rig.position);
    hamsterBall.updateRoll(dt, controller.velocity, controller.headingYaw, step.turbo);

    // Check Golden Sunflower Seed pickups!
    const ballPos = controller.rig.position;
    for (const seed of house.seeds) {
      if (seed.collected) continue;
      if (ballPos.distanceTo(seed.position) < BALL_RADIUS + 0.38) {
        seed.collected = true;
        seed.mesh.visible = false;
        sound.playSeedCollect();
        controller.pulseHaptics(renderer, 'both', 0.65, 85);
        updateStatsHud();
        const remaining = house.seeds.filter((s) => !s.collected).length;
        if (remaining === 0) {
          showToast('ALL 12 SEEDS COLLECTED!', 'You are the Ultimate House Hamster!', 5.0);
          sound.playSecretFound();
        } else {
          showToast('GOLDEN SEED FOUND!', `${seed.label} (${house.seeds.length - remaining}/${house.seeds.length})`, 2.2);
        }
      }
    }

    // Check Secret Tunnel / Hideout discoveries!
    for (const sec of house.secrets) {
      if (sec.discovered) continue;
      if (
        ballPos.x >= sec.minX &&
        ballPos.x <= sec.maxX &&
        ballPos.y >= sec.minY &&
        ballPos.y <= sec.maxY &&
        ballPos.z >= sec.minZ &&
        ballPos.z <= sec.maxZ
      ) {
        sec.discovered = true;
        sound.playSecretFound();
        controller.pulseHaptics(renderer, 'both', 0.8, 130);
        updateStatsHud();
        showToast(`SECRET FOUND: ${sec.name.toUpperCase()}!`, sec.description, 4.0);
      }
    }

    // Update Room & Floor HUD
    const roomName = house.getRoomNameAt(ballPos);
    if (roomName !== lastRoomName) {
      lastRoomName = roomName;
      roomLabelEl.textContent = roomName.toUpperCase();
    }
    floorValEl.textContent = ballPos.y >= 2.6 ? '2ND' : '1ST';
  } else {
    // Gentle idle showcase inside Living Room behind the launch panel!
    hamsterBall.root.position.copy(controller.rig.position);
    hamsterBall.updateRoll(dt, new THREE.Vector3(0, 0, 0), controller.headingYaw, false);
    camera.rotation.set(-0.05, Math.sin(elapsedSec * 0.22) * 0.28, 0);
  }

  // Toast fade timer
  if (toastTimer > 0) {
    toastTimer -= dt;
    if (toastTimer <= 0) {
      toastBannerEl.classList.add('hidden');
    }
  }

  renderer.render(scene, camera);
});

import * as THREE from 'three';
import { BALL_RADIUS } from '../config/ballThemes.js';
import { HouseWorld } from '../world/houseWorld.js';

export interface HamsterInputState {
  moveX: number; // -1..1 (right positive)
  moveZ: number; // -1..1 (forward negative)
  turnYaw: number; // -1..1 (left positive)
  turbo: boolean;
  hopPressed: boolean;
  recenterPressed: boolean;
}

export interface RollStepResult {
  speed: number;
  grounded: boolean;
  turbo: boolean;
  bouncedStrength: number;
  hopped: boolean;
}

/**
 * Smooth, comfort-first Hamster Ball physics & Quest 2 WebXR + Desktop controller.
 * - Left thumbstick (or WASD/Arrows): rolls smoothly in the direction you look!
 * - Right thumbstick (or Mouse/Q/E): comfortable yaw turning.
 * - Trigger / Shift: Turbo Roll burst!
 * - A/X / Space: Cute Hamster Hop!
 * - Sphere-vs-AABB collision with gentle playful bounce & smooth staircase/tube ramp climbing.
 */
export class HamsterController {
  public readonly rig = new THREE.Group();
  public readonly velocity = new THREE.Vector3();
  public headingYaw = 0;
  public grounded = true;

  // Desktop input state
  private keys = new Set<string>();
  private desktopActive = false;
  private isDraggingLook = false;
  private lastMouseX = 0;
  private pendingMouseYaw = 0;
  private desktopPitch = -0.06;

  // Edge latches
  private prevHopBtn = false;
  private prevRecenterBtn = false;
  private pendingHopKey = false;
  private pendingRecenterKey = false;
  private bumpCooldown = 0;

  private readonly tmpMoveDir = new THREE.Vector3();
  private readonly tmpForward = new THREE.Vector3();
  private readonly tmpRight = new THREE.Vector3();
  private readonly tmpCamQuat = new THREE.Quaternion();
  private readonly tmpEuler = new THREE.Euler(0, 0, 0, 'YXZ');

  constructor() {
    this.bindDesktopEvents();
  }

  public resetToSpawn(pos: THREE.Vector3, yaw: number): void {
    this.rig.position.copy(pos);
    this.velocity.set(0, 0, 0);
    this.headingYaw = yaw;
    this.rig.rotation.set(0, yaw, 0);
    this.desktopPitch = -0.06;
    this.grounded = true;
  }

  public setDesktopActive(active: boolean): void {
    this.desktopActive = active;
    if (!active) {
      this.isDraggingLook = false;
      this.pendingMouseYaw = 0;
    }
  }

  public getDesktopPitch(): number {
    return this.desktopPitch;
  }

  public pulseHaptics(
    renderer: THREE.WebGLRenderer,
    hand: 'left' | 'right' | 'both',
    intensity: number,
    durationMs: number,
  ): void {
    const session = renderer.xr.getSession();
    if (!session) return;
    for (const source of session.inputSources) {
      if (hand !== 'both' && source.handedness !== hand) continue;
      const gp = source.gamepad as Gamepad & {
        hapticActuators?: Array<{ pulse?: (value: number, duration: number) => Promise<boolean> }>;
      };
      const actuator = gp?.hapticActuators?.[0];
      if (actuator && typeof actuator.pulse === 'function') {
        void actuator.pulse(THREE.MathUtils.clamp(intensity, 0, 1), durationMs);
      }
    }
  }

  public readInputs(renderer: THREE.WebGLRenderer): HamsterInputState {
    if (renderer.xr.isPresenting) {
      return this.readVRInputs(renderer);
    }
    return this.readDesktopInputs();
  }

  public updatePhysics(
    dt: number,
    input: HamsterInputState,
    house: HouseWorld,
    camera: THREE.Camera,
    inVR: boolean,
  ): RollStepResult {
    if (this.bumpCooldown > 0) this.bumpCooldown = Math.max(0, this.bumpCooldown - dt);

    // 1. Turning (comfortable yaw rotation)
    const turnSpeed = 2.05;
    this.headingYaw += input.turnYaw * turnSpeed * dt + this.pendingMouseYaw;
    this.pendingMouseYaw = 0;
    this.rig.rotation.y = this.headingYaw;

    // 2. Determine horizontal move basis from camera gaze in VR (or rig heading on desktop)
    let lookYaw = this.headingYaw;
    if (inVR) {
      camera.getWorldQuaternion(this.tmpCamQuat);
      this.tmpEuler.setFromQuaternion(this.tmpCamQuat, 'YXZ');
      lookYaw = this.tmpEuler.y;
    }

    this.tmpForward.set(-Math.sin(lookYaw), 0, -Math.cos(lookYaw));
    this.tmpRight.set(Math.cos(lookYaw), 0, -Math.sin(lookYaw));

    this.tmpMoveDir
      .set(0, 0, 0)
      .addScaledVector(this.tmpForward, -input.moveZ)
      .addScaledVector(this.tmpRight, input.moveX);

    const inputMag = Math.min(1, this.tmpMoveDir.length());
    if (inputMag > 0.001) {
      this.tmpMoveDir.normalize();
    }

    // 3. Hamster ball rolling acceleration + cozy inertia/friction
    const maxSpeed = input.turbo ? 5.2 : 3.2;
    const accel = input.turbo ? 16.0 : 10.5;
    const friction = this.grounded ? 5.4 : 1.4;

    if (inputMag > 0.01) {
      this.velocity.x += this.tmpMoveDir.x * inputMag * accel * dt;
      this.velocity.z += this.tmpMoveDir.z * inputMag * accel * dt;
    } else {
      const damp = Math.max(0, 1 - friction * dt);
      this.velocity.x *= damp;
      this.velocity.z *= damp;
    }

    // Clamp horizontal speed smoothly
    const horizSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    if (horizSpeed > maxSpeed) {
      const scale = THREE.MathUtils.lerp(horizSpeed, maxSpeed, Math.min(1, dt * 8)) / horizSpeed;
      this.velocity.x *= scale;
      this.velocity.z *= scale;
    }

    // 4. Hop + Gravity
    let hopped = false;
    if (input.hopPressed && this.grounded) {
      this.velocity.y = 4.2;
      this.grounded = false;
      hopped = true;
    }
    this.velocity.y -= 11.5 * dt;

    // 5. Integrate position
    this.rig.position.x += this.velocity.x * dt;
    this.rig.position.z += this.velocity.z * dt;
    this.rig.position.y += this.velocity.y * dt;

    // 6. Resolve horizontal & ceiling AABB collisions against house walls & furniture
    let bouncedStrength = 0;
    const R = BALL_RADIUS;
    const pos = this.rig.position;

    for (let pass = 0; pass < 2; pass++) {
      for (const box of house.colliders) {
        // Quick vertical overlap rejection
        if (pos.y + R <= box.minY + 0.02 || pos.y - R >= box.maxY - 0.02) continue;

        const cx = THREE.MathUtils.clamp(pos.x, box.minX, box.maxX);
        const cy = THREE.MathUtils.clamp(pos.y, box.minY, box.maxY);
        const cz = THREE.MathUtils.clamp(pos.z, box.minZ, box.maxZ);

        const dx = pos.x - cx;
        const dy = pos.y - cy;
        const dz = pos.z - cz;
        const distSq = dx * dx + dy * dy + dz * dz;

        if (distSq < R * R) {
          const dist = Math.sqrt(distSq);
          let nx = 0;
          let ny = 0;
          let nz = 0;
          let overlap = 0;

          if (dist > 0.0001) {
            nx = dx / dist;
            ny = dy / dist;
            nz = dz / dist;
            overlap = R - dist;
          } else {
            // Ball center somehow inside box: push out along shallowest horizontal axis
            const penLeft = Math.abs(pos.x - box.minX);
            const penRight = Math.abs(box.maxX - pos.x);
            const penBack = Math.abs(pos.z - box.minZ);
            const penFront = Math.abs(box.maxZ - pos.z);
            const minPen = Math.min(penLeft, penRight, penBack, penFront);
            if (minPen === penLeft) nx = -1;
            else if (minPen === penRight) nx = 1;
            else if (minPen === penBack) nz = -1;
            else nz = 1;
            overlap = R;
          }

          pos.x += nx * overlap;
          pos.z += nz * overlap;
          if (Math.abs(ny) > 0.5) {
            pos.y += ny * overlap;
          }

          const vn = this.velocity.x * nx + this.velocity.y * ny + this.velocity.z * nz;
          if (vn < 0) {
            const impact = -vn;
            // Playful gentle hamster-ball bounce!
            const bounce = impact > 1.2 ? 0.36 : 0.08;
            this.velocity.x -= (1 + bounce) * vn * nx;
            this.velocity.z -= (1 + bounce) * vn * nz;
            if (Math.abs(ny) > 0.5) {
              this.velocity.y -= (1 + bounce) * vn * ny;
            }
            if (impact > 1.1 && this.bumpCooldown <= 0) {
              bouncedStrength = Math.max(bouncedStrength, Math.min(1, impact / 4.2));
              this.bumpCooldown = 0.22;
            }
          }
        }
      }
    }

    // 6b. Gentle bounce off strolling family members' sneakers (skip when they are actively catching you!)
    for (const person of house.people.getPersonColliders()) {
      if (person.chasing) continue;
      if (pos.y < person.y - 0.2 || pos.y > person.y + 1.55) continue;
      const dx = pos.x - person.x;
      const dz = pos.z - person.z;
      const distSq = dx * dx + dz * dz;
      const minDist = R + person.radius;
      if (distSq < minDist * minDist && distSq > 0.0001) {
        const dist = Math.sqrt(distSq);
        const nx = dx / dist;
        const nz = dz / dist;
        const overlap = minDist - dist;
        pos.x += nx * overlap;
        pos.z += nz * overlap;
        const vn = this.velocity.x * nx + this.velocity.z * nz;
        if (vn < 0) {
          this.velocity.x -= 1.38 * vn * nx;
          this.velocity.z -= 1.38 * vn * nz;
          if (-vn > 0.8 && this.bumpCooldown <= 0) {
            bouncedStrength = Math.max(bouncedStrength, Math.min(1, -vn / 3.8));
            this.bumpCooldown = 0.25;
          }
        }
      }
    }

    // 7. Resolve Floor & Stair/Tube Ramp support height!
    const feetY = pos.y - R;
    let supportY = -999;

    // Check smooth walkable ramps (Staircase & Rainbow CritterTrail Express Tube)
    for (const ramp of house.ramps) {
      if (pos.x >= ramp.minX && pos.x <= ramp.maxX && pos.z >= ramp.minZ && pos.z <= ramp.maxZ) {
        const coord = ramp.axis === 'z' ? pos.z : pos.x;
        const t = THREE.MathUtils.clamp(
          (coord - ramp.startCoord) / (ramp.endCoord - ramp.startCoord),
          0,
          1,
        );
        const rampY = THREE.MathUtils.lerp(ramp.startY, ramp.endY, t);
        // Only snap onto ramp if ball is near its surface (so walking UNDER the stairs stays on 1st floor!)
        if (Math.abs(feetY - rampY) < 0.78) {
          supportY = Math.max(supportY, rampY);
        }
      }
    }

    // Check flat walkable floor slabs (1st floor & 2nd floor)
    for (const fl of house.floors) {
      if (pos.x >= fl.minX && pos.x <= fl.maxX && pos.z >= fl.minZ && pos.z <= fl.maxZ) {
        if (fl.y <= feetY + 0.36) {
          supportY = Math.max(supportY, fl.y);
        }
      }
    }

    // Fallback ground safety net
    if (supportY < -10) supportY = 0;

    if (feetY <= supportY + 0.04 && this.velocity.y <= 0.15) {
      pos.y = supportY + R;
      this.velocity.y = 0;
      this.grounded = true;
    } else if (feetY > supportY + 0.12) {
      this.grounded = false;
    }

    // Keep safely inside the fenced yard bounds (allows rolling out the dog door!)
    pos.x = THREE.MathUtils.clamp(pos.x, -14.6 + R, 14.6 - R);
    pos.z = THREE.MathUtils.clamp(pos.z, -12.2 + R, 14.2 - R);

    return {
      speed: Math.hypot(this.velocity.x, this.velocity.z),
      grounded: this.grounded,
      turbo: input.turbo && Math.hypot(this.velocity.x, this.velocity.z) > 0.3,
      bouncedStrength,
      hopped,
    };
  }

  private readVRInputs(renderer: THREE.WebGLRenderer): HamsterInputState {
    const state: HamsterInputState = {
      moveX: 0,
      moveZ: 0,
      turnYaw: 0,
      turbo: false,
      hopPressed: false,
      recenterPressed: false,
    };

    const session = renderer.xr.getSession();
    if (!session) return state;

    let hopBtnDown = false;
    let recenterBtnDown = false;
    const deadzone = (v: number) => (Math.abs(v) < 0.15 ? 0 : (v - Math.sign(v) * 0.15) / 0.85);

    for (const source of session.inputSources) {
      const gp = source.gamepad;
      if (!gp) continue;

      // Quest 2 Touch thumbsticks are axes [2, 3] (fallback [0, 1])
      const stickX = deadzone(gp.axes.length >= 4 ? gp.axes[2] : gp.axes[0] ?? 0);
      const stickY = deadzone(gp.axes.length >= 4 ? gp.axes[3] : gp.axes[1] ?? 0);
      const triggerPressed = Boolean(gp.buttons[0]?.pressed || (gp.buttons[0]?.value ?? 0) > 0.35);
      const btnA = Boolean(gp.buttons[4]?.pressed);
      const btnB = Boolean(gp.buttons[5]?.pressed);

      if (triggerPressed) state.turbo = true;
      if (btnA) hopBtnDown = true;
      if (btnB) recenterBtnDown = true;

      if (source.handedness === 'left') {
        state.moveX += stickX;
        state.moveZ += stickY;
      } else if (source.handedness === 'right') {
        state.turnYaw += -stickX;
        // Also allow pushing right stick forward/back slightly if playing one-handed!
        if (Math.abs(state.moveZ) < 0.05 && Math.abs(stickY) > 0.2) {
          state.moveZ += stickY;
        }
      }
    }

    state.hopPressed = hopBtnDown && !this.prevHopBtn;
    state.recenterPressed = recenterBtnDown && !this.prevRecenterBtn;
    this.prevHopBtn = hopBtnDown;
    this.prevRecenterBtn = recenterBtnDown;
    return state;
  }

  private readDesktopInputs(): HamsterInputState {
    const state: HamsterInputState = {
      moveX: 0,
      moveZ: 0,
      turnYaw: 0,
      turbo: false,
      hopPressed: this.pendingHopKey,
      recenterPressed: this.pendingRecenterKey,
    };
    this.pendingHopKey = false;
    this.pendingRecenterKey = false;

    if (!this.desktopActive) return state;

    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) state.moveZ -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) state.moveZ += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) state.moveX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) state.moveX += 1;
    if (this.keys.has('KeyQ')) state.turnYaw += 1;
    if (this.keys.has('KeyE')) state.turnYaw -= 1;
    if (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) state.turbo = true;

    return state;
  }

  private bindDesktopEvents(): void {
    window.addEventListener('keydown', (e) => {
      this.keys.add(e.code);
      if (e.code === 'Space' && !e.repeat && this.desktopActive) {
        e.preventDefault();
        this.pendingHopKey = true;
      }
      if (e.code === 'KeyB' && !e.repeat && this.desktopActive) {
        this.pendingRecenterKey = true;
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    window.addEventListener('mousedown', (e) => {
      if (!this.desktopActive) return;
      if (e.button === 0) {
        this.isDraggingLook = true;
        this.lastMouseX = e.clientX;
      }
    });

    window.addEventListener('mouseup', () => {
      this.isDraggingLook = false;
    });

    window.addEventListener('mousemove', (e) => {
      if (!this.desktopActive || !this.isDraggingLook) return;
      const dx = e.clientX - this.lastMouseX;
      this.lastMouseX = e.clientX;
      this.pendingMouseYaw -= dx * 0.0065;
      this.desktopPitch = THREE.MathUtils.clamp(this.desktopPitch - e.movementY * 0.003, -0.55, 0.55);
    });
  }
}

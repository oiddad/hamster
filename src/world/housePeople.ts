import * as THREE from 'three';
import { BoxCollider } from './houseTypes.js';

export interface PersonConfig {
  id: string;
  name: string;
  floor: 1 | 2;
  scale: number; // 1.0 = adult (~1.68m), 0.78 = kid (~1.32m)
  walkSpeed: number;
  chaseSpeed: number;
  shirtColor: number;
  pantsColor: number;
  skinColor: number;
  hairColor: number;
  shoeColor: number;
  hairStyle: 'short' | 'bob' | 'ponytail' | 'cap';
  waypoints: Array<[number, number, number]>;
}

export interface PeopleUpdateResult {
  caughtBy: string | null;
  anyChasing: boolean;
  justSpottedBy: string | null;
}

interface ActivePerson {
  config: PersonConfig;
  root: THREE.Group;
  bodyGroup: THREE.Group;
  alertGroup: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  waypointIdx: number;
  walkPhase: number;
  pauseTimer: number;
  chasing: boolean;
  surpriseTimer: number;
  loseSightTimer: number;
  currentYaw: number;
}

/**
 * Low-poly "Wobbly Life"-inspired family members strolling around the 2-story house!
 * - Normally patrol rooms on 1st and 2nd floors.
 * - If they spot your hamster ball loose outside the cage (and not hiding in a secret tunnel
 *   or outside through the dog door!), a bright "!" pops over their head and they jog after
 *   you to scoop you up and put you back in your hamster cage!
 */
export class HousePeopleManager {
  public readonly floor1Group = new THREE.Group();
  public readonly floor2Group = new THREE.Group();

  private readonly people: ActivePerson[] = [];
  private readonly tmpTarget = new THREE.Vector3();
  private readonly tmpDir = new THREE.Vector3();

  constructor() {
    const configs: PersonConfig[] = [
      {
        id: 'mom',
        name: 'Mom',
        floor: 1,
        scale: 0.96,
        walkSpeed: 0.85,
        chaseSpeed: 1.2,
        shirtColor: 0x34d399,
        pantsColor: 0x3b82f6,
        skinColor: 0xf6c9a5,
        hairColor: 0x6b3e26,
        shoeColor: 0xffffff,
        hairStyle: 'bob',
        waypoints: [
          [-3.5, 0, -1.2],
          [-5.7, 0, -1.4],
          [-5.7, 0, -4.0],
          [-2.4, 0, -4.1],
          [-2.4, 0, -1.3],
          [-3.5, 0, 1.5],
          [-5.7, 0, 2.0],
          [-5.7, 0, 4.1],
          [-3.5, 0, 1.5],
        ],
      },
      {
        id: 'dad',
        name: 'Dad',
        floor: 1,
        scale: 1.04,
        walkSpeed: 0.82,
        chaseSpeed: 1.15,
        shirtColor: 0xf97316,
        pantsColor: 0x475569,
        skinColor: 0xf1be96,
        hairColor: 0x4a3525,
        shoeColor: 0x334155,
        hairStyle: 'short',
        waypoints: [
          [1.1, 0, 4.5],
          [1.1, 0, 3.1],
          [3.6, 0, 3.1],
          [1.1, 0, 3.1],
          [1.1, 0, -2.05],
          [3.5, 0, -2.05],
          [4.6, 0, -1.4],
          [3.5, 0, -2.05],
          [1.1, 0, -2.05],
        ],
      },
      {
        id: 'sister',
        name: 'Sister',
        floor: 2,
        scale: 0.78,
        walkSpeed: 0.88,
        chaseSpeed: 1.22,
        shirtColor: 0xff5fa2,
        pantsColor: 0x8b5cf6,
        skinColor: 0xf8d0b0,
        hairColor: 0x7c4a2d,
        shoeColor: 0xfde047,
        hairStyle: 'ponytail',
        // Starts out in the upstairs hallway so she doesn't immediately camp the hamster cage at spawn!
        waypoints: [
          [1.1, 3.2, 4.8],
          [1.1, 3.2, -3.0],
          [-0.6, 3.2, -3.0],
          [-2.8, 3.2, -3.0],
          [-0.6, 3.2, -3.0],
          [1.1, 3.2, -3.0],
          [1.1, 3.2, 4.8],
          [-2.5, 3.2, 4.8],
          [-2.5, 3.2, 2.6],
          [-2.5, 3.2, 4.8],
        ],
      },
      {
        id: 'brother',
        name: 'Brother',
        floor: 2,
        scale: 0.82,
        walkSpeed: 0.9,
        chaseSpeed: 1.25,
        shirtColor: 0x38bdf8,
        pantsColor: 0x1e3a8a,
        skinColor: 0xf5c8a2,
        hairColor: 0x5c3a21,
        shoeColor: 0xef4444,
        hairStyle: 'cap',
        waypoints: [
          [4.6, 3.2, -2.1],
          [3.4, 3.2, -2.65],
          [1.1, 3.2, -2.65],
          [1.1, 3.2, 2.85],
          [3.5, 3.2, 2.85],
          [1.1, 3.2, 2.85],
          [1.1, 3.2, -2.65],
          [3.4, 3.2, -2.65],
        ],
      },
    ];

    for (const cfg of configs) {
      const person = this.buildPerson(cfg);
      this.people.push(person);
      if (cfg.floor === 1) {
        this.floor1Group.add(person.root);
      } else {
        this.floor2Group.add(person.root);
      }
    }
  }

  private mat(color: number, roughness = 0.78): THREE.MeshStandardMaterial {
    return new THREE.MeshStandardMaterial({
      color,
      roughness,
      metalness: 0.03,
      flatShading: true,
    });
  }

  private buildPerson(cfg: PersonConfig): ActivePerson {
    const root = new THREE.Group();
    const bodyGroup = new THREE.Group();
    root.add(bodyGroup);

    const s = cfg.scale;
    const shirtMat = this.mat(cfg.shirtColor);
    const pantsMat = this.mat(cfg.pantsColor);
    const skinMat = this.mat(cfg.skinColor, 0.82);
    const hairMat = this.mat(cfg.hairColor, 0.85);
    const shoeMat = this.mat(cfg.shoeColor, 0.65);
    const eyeMat = this.mat(0x111827, 0.25);

    const makeLeg = (xOffset: number): THREE.Group => {
      const hip = new THREE.Group();
      hip.position.set(xOffset, 0.72, 0);
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.58, 0.16), pantsMat);
      leg.position.y = -0.29;
      hip.add(leg);
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.28), shoeMat);
      shoe.position.set(0, -0.65, 0.05);
      hip.add(shoe);
      return hip;
    };

    const leftLeg = makeLeg(-0.11);
    const rightLeg = makeLeg(0.11);
    bodyGroup.add(leftLeg, rightLeg);

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.54, 0.24), shirtMat);
    torso.position.y = 0.99;
    bodyGroup.add(torso);

    const makeArm = (xOffset: number): THREE.Group => {
      const shoulder = new THREE.Group();
      shoulder.position.set(xOffset, 1.2, 0);
      const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.28, 0.13), shirtMat);
      sleeve.position.y = -0.14;
      shoulder.add(sleeve);
      const forearm = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.22, 0.11), skinMat);
      forearm.position.y = -0.36;
      shoulder.add(forearm);
      const hand = new THREE.Mesh(new THREE.DodecahedronGeometry(0.065, 0), skinMat);
      hand.position.y = -0.5;
      shoulder.add(hand);
      return shoulder;
    };

    const leftArm = makeArm(-0.28);
    const rightArm = makeArm(0.28);
    bodyGroup.add(leftArm, rightArm);

    const headGroup = new THREE.Group();
    headGroup.position.y = 1.46;
    bodyGroup.add(headGroup);

    const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.21, 1), skinMat);
    head.scale.set(1.0, 1.04, 0.96);
    headGroup.add(head);

    for (const sx of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 6), eyeMat);
      eye.position.set(sx * 0.075, 0.03, 0.185);
      headGroup.add(eye);
    }

    if (cfg.hairStyle === 'short') {
      const topHair = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.12, 0.36), hairMat);
      topHair.position.set(0, 0.17, -0.02);
      headGroup.add(topHair);
    } else if (cfg.hairStyle === 'bob') {
      const topHair = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.4), hairMat);
      topHair.position.set(0, 0.16, -0.02);
      const backHair = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.34, 0.14), hairMat);
      backHair.position.set(0, 0.0, -0.16);
      headGroup.add(topHair, backHair);
    } else if (cfg.hairStyle === 'ponytail') {
      const topHair = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.14, 0.38), hairMat);
      topHair.position.set(0, 0.16, -0.02);
      const pony = new THREE.Mesh(new THREE.DodecahedronGeometry(0.11, 0), hairMat);
      pony.position.set(0, 0.06, -0.24);
      const bow = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.05, 0.05), this.mat(0xfde047));
      bow.position.set(0, 0.13, -0.2);
      headGroup.add(topHair, pony, bow);
    } else if (cfg.hairStyle === 'cap') {
      const capMat = this.mat(0xef4444, 0.7);
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.22, 0.12, 10), capMat);
      crown.position.set(0, 0.17, 0);
      const brim = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.04, 0.2), capMat);
      brim.position.set(0, 0.12, 0.18);
      headGroup.add(crown, brim);
    }

    // Floating bright "!" Alert Sign above head when chasing the escaped hamster!
    const alertGroup = new THREE.Group();
    const alertMat = new THREE.MeshBasicMaterial({ color: 0xff3b30 });
    const alertBar = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.32, 0.1), alertMat);
    alertBar.position.y = 0.22;
    const alertDot = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), alertMat);
    alertDot.position.y = 0.0;
    alertGroup.add(alertBar, alertDot);
    alertGroup.position.y = 1.98 * s;
    alertGroup.visible = false;
    root.add(alertGroup);

    bodyGroup.scale.setScalar(s);

    const start = cfg.waypoints[0];
    root.position.set(start[0], start[1], start[2]);

    return {
      config: cfg,
      root,
      bodyGroup,
      alertGroup,
      leftLeg,
      rightLeg,
      leftArm,
      rightArm,
      waypointIdx: 1 % cfg.waypoints.length,
      walkPhase: Math.random() * Math.PI * 2,
      pauseTimer: 0,
      chasing: false,
      surpriseTimer: 0,
      loseSightTimer: 0,
      currentYaw: 0,
    };
  }

  public resetAllChases(): void {
    for (const p of this.people) {
      p.chasing = false;
      p.surpriseTimer = 0;
      p.loseSightTimer = 0;
      p.alertGroup.visible = false;
      const start = p.config.waypoints[0];
      p.root.position.set(start[0], start[1], start[2]);
      p.waypointIdx = 1 % p.config.waypoints.length;
      p.pauseTimer = 0.8;
    }
  }

  private hasLineOfSight(
    px: number,
    py: number,
    pz: number,
    hx: number,
    hz: number,
    colliders: BoxCollider[],
  ): boolean {
    const checkY = py + 0.9;
    const steps = 6;
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const sx = px + (hx - px) * t;
      const sz = pz + (hz - pz) * t;
      for (const box of colliders) {
        if (box.tag !== 'wall') continue;
        if (
          checkY >= box.minY &&
          checkY <= box.maxY &&
          sx >= box.minX &&
          sx <= box.maxX &&
          sz >= box.minZ &&
          sz <= box.maxZ
        ) {
          return false;
        }
      }
    }
    return true;
  }

  private resolvePersonObstacles(pos: THREE.Vector3, radius: number, colliders: BoxCollider[]): void {
    const bodyMinY = pos.y + 0.1;
    const bodyMaxY = pos.y + 1.5;
    for (const box of colliders) {
      if (bodyMaxY <= box.minY || bodyMinY >= box.maxY) continue;
      const cx = THREE.MathUtils.clamp(pos.x, box.minX, box.maxX);
      const cz = THREE.MathUtils.clamp(pos.z, box.minZ, box.maxZ);
      const dx = pos.x - cx;
      const dz = pos.z - cz;
      const distSq = dx * dx + dz * dz;
      if (distSq < radius * radius && distSq > 0.00001) {
        const dist = Math.sqrt(distSq);
        const overlap = radius - dist;
        pos.x += (dx / dist) * overlap;
        pos.z += (dz / dist) * overlap;
      }
    }
    // Keep people safely inside the house (never chase outside the dog door!)
    pos.x = THREE.MathUtils.clamp(pos.x, -7.5, 7.5);
    pos.z = THREE.MathUtils.clamp(pos.z, -5.5, 5.4);
  }

  public update(
    dt: number,
    hamsterPos?: THREE.Vector3,
    hamsterSafe = true,
    colliders: BoxCollider[] = [],
  ): PeopleUpdateResult {
    let caughtBy: string | null = null;
    let anyChasing = false;
    let justSpottedBy: string | null = null;

    for (const p of this.people) {
      const personY = p.config.floor === 1 ? 0.0 : 3.2;

      // 1. Check if they spot the escaped hamster!
      let seesHamster = false;
      let distToHamster = 999;

      if (hamsterPos && !hamsterSafe) {
        const dy = Math.abs(hamsterPos.y - (personY + 0.3));
        const dx = hamsterPos.x - p.root.position.x;
        const dz = hamsterPos.z - p.root.position.z;
        distToHamster = Math.hypot(dx, dz);

        if (dy < 1.25 && distToHamster < 3.8) {
          // Forgiving front vision cone so you can sneak behind or zip past them!
          const fwdX = Math.sin(p.currentYaw);
          const fwdZ = Math.cos(p.currentYaw);
          const dot = distToHamster > 0.01 ? (dx * fwdX + dz * fwdZ) / distToHamster : 1;
          if (
            (distToHamster < 1.2 || dot > 0.35) &&
            this.hasLineOfSight(p.root.position.x, personY, p.root.position.z, hamsterPos.x, hamsterPos.z, colliders)
          ) {
            seesHamster = true;
          }
        }
      }

      if (seesHamster) {
        if (!p.chasing) {
          p.chasing = true;
          p.surpriseTimer = 0.65; // Brief "Huh?!" surprise pause so you get a fair head start!
          justSpottedBy = p.config.name;
        }
        p.loseSightTimer = 1.2;
      } else if (p.chasing) {
        p.loseSightTimer -= dt;
        if (hamsterSafe || p.loseSightTimer <= 0 || distToHamster > 5.2) {
          p.chasing = false;
          p.surpriseTimer = 0;
          p.pauseTimer = 0.8;
        }
      }

      // Update floating "!" alert badge
      p.alertGroup.visible = p.chasing;
      if (p.chasing) {
        anyChasing = true;
        p.alertGroup.rotation.y += dt * 4.5;
        p.alertGroup.position.y = 1.98 * p.config.scale + Math.sin(p.walkPhase * 1.5) * 0.06;
      }

      // 2. CHASE MODE: Brief surprise pause, then gentle jog toward the escaped hamster!
      if (p.chasing && hamsterPos) {
        const dx = hamsterPos.x - p.root.position.x;
        const dz = hamsterPos.z - p.root.position.z;
        const d = Math.hypot(dx, dz);

        if (p.surpriseTimer > 0) {
          p.surpriseTimer -= dt;
          const desiredYaw = Math.atan2(dx, dz);
          p.currentYaw = lerpAngle(p.currentYaw, desiredYaw, Math.min(1, dt * 8));
          p.root.rotation.y = p.currentYaw;
          // Little surprised hop!
          p.bodyGroup.position.y = Math.sin((p.surpriseTimer / 0.65) * Math.PI) * 0.12;
          p.leftArm.rotation.x = -1.4;
          p.rightArm.rotation.x = -1.4;
          continue;
        }

        if (distToHamster < 0.62) {
          caughtBy = p.config.name;
        }

        if (d > 0.25) {
          const step = Math.min(d, p.config.chaseSpeed * dt);
          p.root.position.x += (dx / d) * step;
          p.root.position.z += (dz / d) * step;
          p.root.position.y = personY;

          // Keep people away from the 2nd-floor stairwell hole & walls
          this.resolvePersonObstacles(p.root.position, 0.34, colliders);
          if (p.config.floor === 2) {
            // Avoid walking into stairwell cutout (X: -1.5..0.3, Z: -2.0..3.6)
            if (
              p.root.position.x > -1.55 &&
              p.root.position.x < 0.35 &&
              p.root.position.z > -2.0 &&
              p.root.position.z < 3.6
            ) {
              p.root.position.x = p.root.position.x < -0.6 ? -1.6 : 0.4;
            }
          }

          const desiredYaw = Math.atan2(dx, dz);
          p.currentYaw = lerpAngle(p.currentYaw, desiredYaw, Math.min(1, dt * 9));
          p.root.rotation.y = p.currentYaw;
        }

        // Fast excited chase jog animation (arms reaching out to scoop up the hamster!)
        p.walkPhase += dt * (7.2 * p.config.chaseSpeed);
        const swing = Math.sin(p.walkPhase) * 0.72;
        p.leftLeg.rotation.x = swing;
        p.rightLeg.rotation.x = -swing;
        p.leftArm.rotation.x = -0.95 - swing * 0.45;
        p.rightArm.rotation.x = -0.95 + swing * 0.45;
        p.bodyGroup.position.y = Math.abs(Math.sin(p.walkPhase)) * 0.08;
        p.bodyGroup.rotation.x = 0.14;
        continue;
      }

      p.bodyGroup.rotation.x = THREE.MathUtils.lerp(p.bodyGroup.rotation.x, 0, Math.min(1, dt * 8));

      // 3. NORMAL PATROL MODE
      if (p.pauseTimer > 0) {
        p.pauseTimer -= dt;
        p.leftLeg.rotation.x = THREE.MathUtils.lerp(p.leftLeg.rotation.x, 0, Math.min(1, dt * 8));
        p.rightLeg.rotation.x = THREE.MathUtils.lerp(p.rightLeg.rotation.x, 0, Math.min(1, dt * 8));
        p.leftArm.rotation.x = THREE.MathUtils.lerp(p.leftArm.rotation.x, 0, Math.min(1, dt * 8));
        p.rightArm.rotation.x = THREE.MathUtils.lerp(p.rightArm.rotation.x, 0, Math.min(1, dt * 8));
        p.bodyGroup.position.y = THREE.MathUtils.lerp(p.bodyGroup.position.y, 0, Math.min(1, dt * 8));
        continue;
      }

      const wp = p.config.waypoints[p.waypointIdx];
      this.tmpTarget.set(wp[0], wp[1], wp[2]);
      this.tmpDir.subVectors(this.tmpTarget, p.root.position);
      this.tmpDir.y = 0;
      const dist = this.tmpDir.length();

      if (dist < 0.18) {
        p.waypointIdx = (p.waypointIdx + 1) % p.config.waypoints.length;
        p.pauseTimer = 0.7 + Math.random() * 1.0;
        continue;
      }

      this.tmpDir.divideScalar(dist);
      const step = Math.min(dist, p.config.walkSpeed * dt);
      p.root.position.x += this.tmpDir.x * step;
      p.root.position.z += this.tmpDir.z * step;
      p.root.position.y = wp[1];

      const desiredYaw = Math.atan2(this.tmpDir.x, this.tmpDir.z);
      p.currentYaw = lerpAngle(p.currentYaw, desiredYaw, Math.min(1, dt * 7));
      p.root.rotation.y = p.currentYaw;

      p.walkPhase += dt * (4.8 * p.config.walkSpeed);
      const swing = Math.sin(p.walkPhase) * 0.58;
      p.leftLeg.rotation.x = swing;
      p.rightLeg.rotation.x = -swing;
      p.leftArm.rotation.x = -swing * 0.78;
      p.rightArm.rotation.x = swing * 0.78;
      p.bodyGroup.position.y = Math.abs(Math.sin(p.walkPhase)) * 0.05;
      p.bodyGroup.rotation.z = Math.sin(p.walkPhase) * 0.04;
    }

    return { caughtBy, anyChasing, justSpottedBy };
  }

  public getPersonColliders(): Array<{ x: number; y: number; z: number; radius: number; chasing: boolean }> {
    return this.people.map((p) => ({
      x: p.root.position.x,
      y: p.root.position.y,
      z: p.root.position.z,
      radius: 0.22 * p.config.scale,
      chasing: p.chasing && p.surpriseTimer <= 0,
    }));
  }
}

function lerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

import * as THREE from 'three';
import { BALL_RADIUS, BALL_THEMES, BallTheme, FUR_THEMES, HamsterFurTheme } from '../config/ballThemes.js';

/**
 * Low-poly Wobbly-Life-inspired Hamster Ball + Cute Hamster Buddy.
 *
 * Comfort-first VR design:
 * - `ballShell` spins physically in the direction of rolling velocity (so you see the seam,
 *   vent slots, and snap-lid tumbling around you!).
 * - `hamsterCockpit` stays upright with your heading so the VR camera NEVER tumbles,
 *   preventing motion sickness while tiny hamster paws scamper at the bottom of your view.
 * - `fullHamsterBody` is shown in the 3D Model Inspector (external view) and hidden in 1st-person VR.
 */
export class HamsterBallModel {
  public readonly root = new THREE.Group();
  public readonly ballShell = new THREE.Group();
  public readonly hamsterRig = new THREE.Group();
  public readonly fullHamsterBody = new THREE.Group();

  private readonly shellMat: THREE.MeshStandardMaterial;
  private readonly trimMat: THREE.MeshStandardMaterial;
  private readonly lidMat: THREE.MeshStandardMaterial;
  private readonly ventMat: THREE.MeshStandardMaterial;

  private readonly furMat: THREE.MeshStandardMaterial;
  private readonly bellyMat: THREE.MeshStandardMaterial;
  private readonly earInnerMat: THREE.MeshStandardMaterial;

  private readonly leftPaw = new THREE.Group();
  private readonly rightPaw = new THREE.Group();
  private readonly backLeftFoot = new THREE.Group();
  private readonly backRightFoot = new THREE.Group();
  private readonly turboRing: THREE.Mesh;

  private scamperPhase = 0;
  private readonly tmpAxis = new THREE.Vector3();
  private readonly tmpDeltaQuat = new THREE.Quaternion();

  constructor(
    initialTheme: BallTheme = BALL_THEMES[0],
    initialFur: HamsterFurTheme = FUR_THEMES[0],
    showFullBody = false,
  ) {
    this.shellMat = new THREE.MeshStandardMaterial({
      color: initialTheme.shellColor,
      transparent: true,
      opacity: initialTheme.shellOpacity,
      roughness: 0.14,
      metalness: 0.08,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    this.trimMat = new THREE.MeshStandardMaterial({
      color: initialTheme.trimColor,
      roughness: 0.35,
      metalness: 0.05,
      flatShading: true,
    });

    this.lidMat = new THREE.MeshStandardMaterial({
      color: initialTheme.lidColor,
      roughness: 0.32,
      metalness: 0.06,
      flatShading: true,
    });

    this.ventMat = new THREE.MeshStandardMaterial({
      color: initialTheme.ventColor,
      roughness: 0.35,
      metalness: 0.05,
      flatShading: true,
    });

    this.furMat = new THREE.MeshStandardMaterial({
      color: initialFur.primaryColor,
      roughness: 0.82,
      metalness: 0.0,
      flatShading: true,
    });

    this.bellyMat = new THREE.MeshStandardMaterial({
      color: initialFur.bellyColor,
      roughness: 0.85,
      metalness: 0.0,
      flatShading: true,
    });

    this.earInnerMat = new THREE.MeshStandardMaterial({
      color: initialFur.earInnerColor,
      roughness: 0.75,
      metalness: 0.0,
      flatShading: true,
    });

    this.buildBallShell();
    this.buildHamsterPawsAndBody();

    // Subtle speed glow ring underneath the ball when turbo-dashing
    const ringGeo = new THREE.RingGeometry(BALL_RADIUS * 0.72, BALL_RADIUS * 1.15, 20);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffe066,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.turboRing = new THREE.Mesh(ringGeo, ringMat);
    this.turboRing.position.y = -BALL_RADIUS + 0.015;
    this.root.add(this.turboRing);

    this.root.add(this.ballShell);
    this.root.add(this.hamsterRig);

    this.setFullBodyVisible(showFullBody);
  }

  private buildBallShell(): void {
    const R = BALL_RADIUS;

    // 1. Translucent outer plastic hamster sphere
    const sphereGeo = new THREE.SphereGeometry(R, 20, 14);
    const sphereMesh = new THREE.Mesh(sphereGeo, this.shellMat);
    sphereMesh.renderOrder = 10;
    this.ballShell.add(sphereMesh);

    // 2. Equatorial plastic snap-together seam flange
    const seamGeo = new THREE.TorusGeometry(R * 1.005, 0.011, 6, 24);
    seamGeo.rotateX(Math.PI / 2);
    const seam = new THREE.Mesh(seamGeo, this.trimMat);
    this.ballShell.add(seam);

    // 3. Two thin meridian grip ribs (helps you feel the ball rolling in VR without blocking sight!)
    for (let i = 0; i < 2; i++) {
      const ribGeo = new THREE.TorusGeometry(R * 0.998, 0.0055, 5, 24);
      ribGeo.rotateY((i * Math.PI) / 2);
      const rib = new THREE.Mesh(ribGeo, this.ventMat);
      this.ballShell.add(rib);
    }

    // 4. Ventilation louver bars around upper & lower hemispheres
    const ventGeo = new THREE.BoxGeometry(0.048, 0.009, 0.012);
    for (const lat of [-0.52, 0.52]) {
      const count = 8;
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2 + (lat > 0 ? 0.2 : 0);
        const vent = new THREE.Mesh(ventGeo, this.ventMat);
        const ringR = Math.cos(lat) * (R * 0.995);
        const y = Math.sin(lat) * (R * 0.995);
        vent.position.set(Math.cos(angle) * ringR, y, Math.sin(angle) * ringR);
        vent.lookAt(0, 0, 0);
        this.ballShell.add(vent);
      }
    }

    // 5. Twist-lock Snap Lid at the top pole (+Y) & bottom grip cap (-Y)
    const lidRingGeo = new THREE.TorusGeometry(R * 0.34, 0.012, 6, 16);
    lidRingGeo.rotateX(Math.PI / 2);
    const topLidRing = new THREE.Mesh(lidRingGeo, this.lidMat);
    topLidRing.position.y = R * 0.94;
    this.ballShell.add(topLidRing);

    const lidCapGeo = new THREE.CylinderGeometry(R * 0.32, R * 0.34, 0.012, 12);
    const topLidCap = new THREE.Mesh(lidCapGeo, this.lidMat);
    topLidCap.position.y = R * 0.96;
    this.ballShell.add(topLidCap);

    // Cute star-shaped vent emblem on the lid
    const tabGeo = new THREE.BoxGeometry(0.085, 0.015, 0.022);
    const tab1 = new THREE.Mesh(tabGeo, this.ventMat);
    tab1.position.y = R * 0.975;
    const tab2 = tab1.clone();
    tab2.rotation.y = Math.PI / 2;
    this.ballShell.add(tab1, tab2);

    // Bottom twist-cap ring
    const botLidRing = new THREE.Mesh(lidRingGeo, this.trimMat);
    botLidRing.position.y = -R * 0.94;
    this.ballShell.add(botLidRing);
  }

  private buildHamsterPawsAndBody(): void {
    const makePaw = (): THREE.Group => {
      const g = new THREE.Group();
      const palm = new THREE.Mesh(new THREE.DodecahedronGeometry(0.026, 0), this.earInnerMat);
      palm.scale.set(1.0, 0.65, 1.3);
      g.add(palm);

      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.06, 6), this.furMat);
      arm.rotation.x = Math.PI * 0.35;
      arm.position.set(0, 0.018, 0.032);
      g.add(arm);
      return g;
    };

    // Front scampering paws (visible in both VR first-person & inspector!)
    this.leftPaw.add(makePaw());
    this.leftPaw.position.set(-0.075, -0.175, -0.145);

    this.rightPaw.add(makePaw());
    this.rightPaw.position.set(0.075, -0.175, -0.145);

    this.hamsterRig.add(this.leftPaw, this.rightPaw);

    // --- Full Cute Low-Poly Hamster Body (visible in 3D Inspector / external views!) ---
    // Chubby round hamster torso
    const torso = new THREE.Mesh(new THREE.DodecahedronGeometry(0.115, 1), this.furMat);
    torso.scale.set(1.05, 0.92, 1.22);
    torso.position.set(0, -0.115, 0.02);
    this.fullHamsterBody.add(torso);

    // Cream fluffy belly patch
    const belly = new THREE.Mesh(new THREE.DodecahedronGeometry(0.088, 1), this.bellyMat);
    belly.scale.set(0.95, 0.8, 1.0);
    belly.position.set(0, -0.135, -0.02);
    this.fullHamsterBody.add(belly);

    // Cute round head
    const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.085, 1), this.furMat);
    head.scale.set(1.12, 0.95, 1.0);
    head.position.set(0, -0.04, -0.085);
    this.fullHamsterBody.add(head);

    // Chubby puffy hamster cheeks!
    const cheekGeo = new THREE.DodecahedronGeometry(0.042, 0);
    const leftCheek = new THREE.Mesh(cheekGeo, this.bellyMat);
    leftCheek.position.set(-0.065, -0.058, -0.115);
    const rightCheek = new THREE.Mesh(cheekGeo, this.bellyMat);
    rightCheek.position.set(0.065, -0.058, -0.115);
    this.fullHamsterBody.add(leftCheek, rightCheek);

    // Tiny pink boopable nose
    const nose = new THREE.Mesh(new THREE.DodecahedronGeometry(0.017, 0), this.earInnerMat);
    nose.position.set(0, -0.045, -0.165);
    this.fullHamsterBody.add(nose);

    // Big shiny low-poly dark eyes + sparkle dots
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0x111522, roughness: 0.12, metalness: 0.2 });
    const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    for (const sx of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.017, 8, 6), eyeMat);
      eye.position.set(sx * 0.042, -0.022, -0.15);
      const glint = new THREE.Mesh(new THREE.SphereGeometry(0.005, 6, 4), glintMat);
      glint.position.set(sx * 0.046, -0.016, -0.164);
      this.fullHamsterBody.add(eye, glint);

      // Cute round ears!
      const earOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.014, 8), this.furMat);
      earOuter.rotation.x = Math.PI / 2;
      earOuter.rotation.z = sx * 0.35;
      earOuter.position.set(sx * 0.064, 0.032, -0.075);

      const earInner = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.016, 8), this.earInnerMat);
      earInner.rotation.x = Math.PI / 2;
      earInner.rotation.z = sx * 0.35;
      earInner.position.set(sx * 0.064, 0.032, -0.077);
      this.fullHamsterBody.add(earOuter, earInner);
    }

    // Little fluffy pom-pom tail!
    const tail = new THREE.Mesh(new THREE.DodecahedronGeometry(0.026, 0), this.bellyMat);
    tail.position.set(0, -0.12, 0.16);
    this.fullHamsterBody.add(tail);

    // Back little feet
    this.backLeftFoot.add(makePaw());
    this.backLeftFoot.position.set(-0.07, -0.205, 0.06);
    this.backRightFoot.add(makePaw());
    this.backRightFoot.position.set(0.07, -0.205, 0.06);
    this.fullHamsterBody.add(this.backLeftFoot, this.backRightFoot);

    this.hamsterRig.add(this.fullHamsterBody);
  }

  public setTheme(theme: BallTheme): void {
    this.shellMat.color.setHex(theme.shellColor);
    this.shellMat.opacity = theme.shellOpacity;
    this.trimMat.color.setHex(theme.trimColor);
    this.lidMat.color.setHex(theme.lidColor);
    this.ventMat.color.setHex(theme.ventColor);
  }

  public setFurTheme(fur: HamsterFurTheme): void {
    this.furMat.color.setHex(fur.primaryColor);
    this.bellyMat.color.setHex(fur.bellyColor);
    this.earInnerMat.color.setHex(fur.earInnerColor);
  }

  public setFullBodyVisible(visible: boolean): void {
    this.fullHamsterBody.visible = visible;
  }

  /**
   * Rolls the plastic shell physically matching horizontal world velocity,
   * and animates the hamster's little scampering paws!
   */
  public updateRoll(dt: number, worldVelocityXZ: THREE.Vector3, headingYaw: number, turboActive: boolean): void {
    const speed = Math.hypot(worldVelocityXZ.x, worldVelocityXZ.z);

    // Keep the hamster rig facing the player's current heading yaw
    this.hamsterRig.rotation.y = headingYaw;

    // Physically roll the outer sphere shell around axis perpendicular to velocity
    if (speed > 0.015) {
      const distance = speed * dt;
      const angle = distance / BALL_RADIUS;
      // Axis = up x velocity = (vz, 0, -vx) normalized
      this.tmpAxis.set(worldVelocityXZ.z, 0, -worldVelocityXZ.x).normalize();
      this.tmpDeltaQuat.setFromAxisAngle(this.tmpAxis, angle);
      this.ballShell.quaternion.premultiply(this.tmpDeltaQuat).normalize();
    }

    // Animate cute scampering paws!
    const scamperRate = 4.0 + speed * 7.5;
    if (speed > 0.05) {
      this.scamperPhase += dt * scamperRate;
    } else {
      // Gentle idle breathing bob
      this.scamperPhase += dt * 1.8;
    }

    const amp = THREE.MathUtils.clamp(speed * 0.016, 0.004, 0.036);
    const sL = Math.sin(this.scamperPhase);
    const sR = Math.sin(this.scamperPhase + Math.PI);

    this.leftPaw.position.y = -0.175 + Math.max(0, sL) * amp;
    this.leftPaw.position.z = -0.145 + Math.cos(this.scamperPhase) * amp * 0.85;
    this.rightPaw.position.y = -0.175 + Math.max(0, sR) * amp;
    this.rightPaw.position.z = -0.145 + Math.cos(this.scamperPhase + Math.PI) * amp * 0.85;

    this.backLeftFoot.position.y = -0.205 + Math.max(0, sR) * amp * 0.7;
    this.backRightFoot.position.y = -0.205 + Math.max(0, sL) * amp * 0.7;

    // Turbo ring visual feedback
    const ringMat = this.turboRing.material as THREE.MeshBasicMaterial;
    const targetOpacity = turboActive ? 0.55 : 0.0;
    ringMat.opacity = THREE.MathUtils.lerp(ringMat.opacity, targetOpacity, Math.min(1, dt * 10));
    if (ringMat.opacity > 0.01) {
      const pulse = 1.0 + Math.sin(this.scamperPhase * 2) * 0.08;
      this.turboRing.scale.set(pulse, 1, pulse);
    }
  }
}

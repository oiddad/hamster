import * as THREE from 'three';
import { BALL_RADIUS } from '../config/ballThemes.js';
import { HousePeopleManager, PeopleUpdateResult } from './housePeople.js';
import {
  BoxCollider,
  CollectibleSeed,
  FloorZone,
  HouseViewMode,
  RampZone,
  SecretZone,
} from './houseTypes.js';

/**
 * Low-poly "Wobbly Life"-inspired 2-Story, 4-Bedroom, 2-Bath Middle America House!
 * Includes:
 * - 1st Floor: Living Room, Foyer & Main Staircase, Kitchen & Dining, Bedroom 1 (Guest/Play), Bathroom 1
 * - 2nd Floor: Landing/Hall, Bedroom 2 (Master), Bedroom 3 (Daughter's Room + Hamster Cage),
 *              Bedroom 4 (Brother's Room + Starfighter Poster), Bathroom 2
 * - 3 Secret Tunnels / Hideouts:
 *   1. Secret Wall Mouse-Hole Tunnel (Living Room -> Kitchen)
 *   2. Rainbow CritterTrail Express Tube (Kitchen -> Upstairs Daughter's Room)
 *   3. Under-Stairs Cozy Hamster Hideout
 * - 12 Collectible Golden Sunflower Seeds!
 */
export class HouseWorld {
  public readonly root = new THREE.Group();
  public readonly yardGroup = new THREE.Group();
  public readonly floor1Group = new THREE.Group();
  public readonly floor2Group = new THREE.Group();
  public readonly roofGroup = new THREE.Group();
  public readonly tunnelsGroup = new THREE.Group();
  public readonly seedsGroup = new THREE.Group();

  public readonly colliders: BoxCollider[] = [];
  public readonly floors: FloorZone[] = [];
  public readonly ramps: RampZone[] = [];
  public readonly secrets: SecretZone[] = [];
  public readonly seeds: CollectibleSeed[] = [];
  public readonly people = new HousePeopleManager();

  // Story heights
  public static readonly FLOOR1_Y = 0.0;
  public static readonly FLOOR2_Y = 3.2;
  public static readonly CEILING2_Y = 6.4;

  public readonly spawnPosition = new THREE.Vector3(-5.45, HouseWorld.FLOOR2_Y + BALL_RADIUS, 2.8);
  public readonly spawnYaw = -Math.PI * 0.5; // Facing +X right out the open hamster cage door!

  private readonly wallMaterials: THREE.MeshStandardMaterial[] = [];
  private readonly fairyLights: THREE.Mesh[] = [];
  private dogDoorFlapPivot: THREE.Group | null = null;
  private dogDoorAngle = 0;
  private readonly roomLabels: Array<{ name: string; minX: number; maxX: number; minY: number; maxY: number; minZ: number; maxZ: number }> = [];

  constructor() {
    this.root.add(
      this.yardGroup,
      this.floor1Group,
      this.floor2Group,
      this.roofGroup,
      this.tunnelsGroup,
      this.seedsGroup,
    );

    this.buildSkyAndYard();
    this.buildFirstFloor();
    this.buildStaircaseAndHideout();
    this.buildSecondFloor();
    this.buildRoofAndExteriorDetails();
    this.buildSecretTunnels();
    this.buildCollectibleSeeds();
    this.defineRoomLabels();

    // Attach family members to their floor groups so cutaways in /inspector.html match cleanly!
    this.floor1Group.add(this.people.floor1Group);
    this.floor2Group.add(this.people.floor2Group);
  }

  // --- Material Helpers (Chunky Flat-Shaded Wobbly Life Palette!) ---
  private mat(color: number, roughness = 0.78, isWall = false): THREE.MeshStandardMaterial {
    const m = new THREE.MeshStandardMaterial({
      color,
      roughness,
      metalness: 0.03,
      flatShading: true,
    });
    if (isWall) {
      this.wallMaterials.push(m);
    }
    return m;
  }

  private addBox(
    parent: THREE.Group,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    material: THREE.Material,
    collide = true,
    tag?: string,
  ): THREE.Mesh {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    if (collide) {
      this.colliders.push({
        minX: x - w / 2,
        maxX: x + w / 2,
        minY: y - h / 2,
        maxY: y + h / 2,
        minZ: z - d / 2,
        maxZ: z + d / 2,
        tag,
      });
    }
    return mesh;
  }

  /**
   * Builds a wall segment from (x1, z1) to (x2, z2) at floor baseY with thickness t and height h.
   */
  private addWallSpan(
    parent: THREE.Group,
    minX: number,
    maxX: number,
    minZ: number,
    maxZ: number,
    baseY: number,
    height: number,
    material: THREE.Material,
    collide = true,
  ): THREE.Mesh {
    const w = Math.max(0.05, maxX - minX);
    const d = Math.max(0.05, maxZ - minZ);
    return this.addBox(parent, (minX + maxX) / 2, baseY + height / 2, (minZ + maxZ) / 2, w, height, d, material, collide, 'wall');
  }

  private buildSkyAndYard(): void {
    // Cheerful green suburban lawn
    const grassMat = this.mat(0x6ec95b, 0.9);
    const lawn = new THREE.Mesh(new THREE.BoxGeometry(64, 0.4, 64), grassMat);
    lawn.position.set(0, -0.22, 0);
    this.yardGroup.add(lawn);

    // Subtle darker grass stripes (mowed suburban lawn!)
    const stripeMat = this.mat(0x61ba50, 0.92);
    for (let i = -24; i <= 24; i += 6) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(3, 0.02, 56), stripeMat);
      stripe.position.set(i, -0.015, 0);
      this.yardGroup.add(stripe);
    }

    // Front concrete walkway + driveway
    const stoneMat = this.mat(0xd7dce2, 0.85);
    this.addBox(this.yardGroup, 0.8, -0.01, 12.5, 2.2, 0.04, 12.5, stoneMat, false);
    this.addBox(this.yardGroup, 10.5, -0.01, 10.0, 4.4, 0.04, 18.0, stoneMat, false);

    // Front covered porch deck
    const porchMat = this.mat(0xc99362, 0.8);
    this.addBox(this.yardGroup, 0.0, -0.02, 7.1, 10.4, 0.14, 2.2, porchMat, false);
    // Porch columns
    const whiteTrim = this.mat(0xfaf8f2, 0.65);
    for (const px of [-4.8, -1.6, 1.6, 4.8]) {
      this.addBox(this.yardGroup, px, 1.5, 8.0, 0.24, 3.0, 0.24, whiteTrim, false);
    }
    // Porch awning roof
    const shingleMat = this.mat(0x4b5563, 0.85);
    const awning = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.22, 2.5), shingleMat);
    awning.position.set(0, 3.08, 7.15);
    awning.rotation.x = 0.12;
    this.yardGroup.add(awning);

    // Back wooden deck
    this.addBox(this.yardGroup, -2.5, -0.02, -7.4, 7.5, 0.14, 2.8, porchMat, false);

    // White picket fence around yard!
    const fenceMat = this.mat(0xf8fafc, 0.72);
    for (let x = -15; x <= 15; x += 1.2) {
      if (Math.abs(x - 0.8) < 1.5) continue; // Gate opening at front walkway
      this.addBox(this.yardGroup, x, 0.55, 14.5, 0.18, 1.1, 0.08, fenceMat, false);
      this.addBox(this.yardGroup, x, 0.55, -12.5, 0.18, 1.1, 0.08, fenceMat, false);
    }
    this.addBox(this.yardGroup, -7.8, 0.75, 14.5, 14.5, 0.12, 0.1, fenceMat, false);
    this.addBox(this.yardGroup, 8.8, 0.75, 14.5, 12.8, 0.12, 0.1, fenceMat, false);
    this.addBox(this.yardGroup, 0, 0.75, -12.5, 30.2, 0.12, 0.1, fenceMat, false);

    // Cute chunky low-poly trees around the yard
    const trunkMat = this.mat(0x8b5a3c, 0.88);
    const leafMat1 = this.mat(0x3fb950, 0.8);
    const leafMat2 = this.mat(0x56d364, 0.8);
    const treeCoords: Array<[number, number, number]> = [
      [-12.5, 0, 9.5],
      [-13.0, 0, -4.5],
      [13.2, 0, -6.5],
      [12.8, 0, 4.0],
      [-6.5, 0, -10.8],
      [7.5, 0, -10.5],
    ];
    for (const [tx, ty, tz] of treeCoords) {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 2.2, 6), trunkMat);
      trunk.position.set(tx, ty + 1.1, tz);
      const canopy1 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.65, 0), leafMat1);
      canopy1.position.set(tx, ty + 3.0, tz);
      const canopy2 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.15, 0), leafMat2);
      canopy2.position.set(tx + 0.6, ty + 3.9, tz - 0.3);
      this.yardGroup.add(trunk, canopy1, canopy2);
    }

    // Fluffy low-poly clouds in the sky!
    const cloudMat = this.mat(0xffffff, 0.95);
    const cloudSpots: Array<[number, number, number, number]> = [
      [-16, 17, -18, 1.3],
      [14, 19, -14, 1.5],
      [-18, 16, 14, 1.1],
      [16, 18, 16, 1.2],
      [0, 21, -24, 1.6],
    ];
    for (const [cx, cy, cz, sc] of cloudSpots) {
      const cg = new THREE.Group();
      const b1 = new THREE.Mesh(new THREE.DodecahedronGeometry(2.0 * sc, 0), cloudMat);
      const b2 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.5 * sc, 0), cloudMat);
      b2.position.set(1.6 * sc, -0.3 * sc, 0.2);
      const b3 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.4 * sc, 0), cloudMat);
      b3.position.set(-1.5 * sc, -0.35 * sc, -0.1);
      cg.add(b1, b2, b3);
      cg.position.set(cx, cy, cz);
      this.yardGroup.add(cg);
    }
  }

  private buildFirstFloor(): void {
    const H = 3.12;
    const T = 0.22;
    const y0 = HouseWorld.FLOOR1_Y;

    // 1st Floor + Front Porch + Entire Fenced Yard walkable slab!
    this.floors.push({ minX: -15.0, maxX: 15.0, minZ: -12.5, maxZ: 14.5, y: 0.0 });

    // Room floor surfaces (bright Wobbly Life color coding!)
    const oakMat = this.mat(0xd6a674, 0.72);
    const tileMat = this.mat(0xf2efe9, 0.6);
    const sageTileMat = this.mat(0xb8e0c8, 0.62);
    const bathTileMat = this.mat(0xc8ecff, 0.55);
    const carpetBed1Mat = this.mat(0xd7c8f2, 0.92);

    // Living Room & Foyer oak hardwood
    this.addBox(this.floor1Group, -3.0, -0.04, 3.0, 10.0, 0.08, 6.0, oakMat, false);
    // Kitchen & Dining floor
    this.addBox(this.floor1Group, -3.0, -0.04, -3.0, 10.0, 0.08, 6.0, tileMat, false);
    // Cute checkered kitchen tiles accent
    for (let x = -7.5; x <= 1.5; x += 1.0) {
      for (let z = -5.5; z <= -0.5; z += 1.0) {
        if ((Math.round(x) + Math.round(z)) % 2 === 0) {
          this.addBox(this.floor1Group, x, 0.002, z, 0.98, 0.006, 0.98, sageTileMat, false);
        }
      }
    }
    // Bedroom 1 (Back-Right) carpet
    this.addBox(this.floor1Group, 5.0, -0.04, -3.0, 6.0, 0.08, 6.0, carpetBed1Mat, false);
    // Bathroom 1 (Front-Right) tile
    this.addBox(this.floor1Group, 5.0, -0.04, 3.0, 6.0, 0.08, 6.0, bathTileMat, false);

    // --- Exterior Walls (1st Floor) ---
    const extWallMat = this.mat(0xf7efe0, 0.78, true); // Warm cream siding/interior
    const intWallMat = this.mat(0xfff9f0, 0.82, true); // Soft warm white drywall

    // Left wall (x = -8), Right wall (x = +8), Back wall (z = -6), Front wall (z = +6 with Dog Door opening!)
    this.addWallSpan(this.floor1Group, -8.12, -7.88, -6.12, 6.12, y0, H, extWallMat);
    this.addWallSpan(this.floor1Group, 7.88, 8.12, -6.12, 6.12, y0, H, extWallMat);
    this.addWallSpan(this.floor1Group, -8.12, 8.12, -6.12, -5.88, y0, H, extWallMat);
    // Front wall split around Dog Door opening at X in [0.55, 1.35], Y in [0, 0.88]!
    this.addWallSpan(this.floor1Group, -8.12, 0.55, 5.88, 6.12, y0, H, extWallMat);
    this.addWallSpan(this.floor1Group, 1.35, 8.12, 5.88, 6.12, y0, H, extWallMat);
    this.addWallSpan(this.floor1Group, 0.55, 1.35, 5.88, 6.12, y0 + 0.88, H - 0.88, extWallMat);

    // Cheerful Red Front Door with Swinging Dog Door at bottom (x = 0.95, z = 6.0)!
    const doorMat = this.mat(0xe05d44, 0.65);
    const dogFrameMat = this.mat(0xf8fafc, 0.55);
    // Upper door panel above dog door + narrow side stiles
    this.addBox(this.floor1Group, 0.95, 1.62, 5.95, 1.18, 1.48, 0.14, doorMat, false);
    this.addBox(this.floor1Group, 0.46, 0.44, 5.95, 0.2, 0.88, 0.14, doorMat, false);
    this.addBox(this.floor1Group, 1.44, 0.44, 5.95, 0.2, 0.88, 0.14, doorMat, false);
    // Brass doorknob
    this.addBox(this.floor1Group, 1.42, 1.05, 5.84, 0.08, 0.08, 0.1, this.mat(0xfde047, 0.35), false);
    // White Dog Door Frame
    this.addBox(this.floor1Group, 0.95, 0.87, 5.98, 0.88, 0.07, 0.28, dogFrameMat, false); // Top lintel
    this.addBox(this.floor1Group, 0.55, 0.44, 5.98, 0.07, 0.88, 0.28, dogFrameMat, false); // Left jamb
    this.addBox(this.floor1Group, 1.35, 0.44, 5.98, 0.07, 0.88, 0.28, dogFrameMat, false); // Right jamb
    // Swinging Translucent Dog Door Flap (pivoted at top hinge y = 0.84)
    this.dogDoorFlapPivot = new THREE.Group();
    this.dogDoorFlapPivot.position.set(0.95, 0.84, 6.0);
    const flapMat = new THREE.MeshStandardMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.48,
      roughness: 0.25,
      side: THREE.DoubleSide,
    });
    const flapMesh = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.78, 0.03), flapMat);
    flapMesh.position.y = -0.39;
    this.dogDoorFlapPivot.add(flapMesh);
    this.floor1Group.add(this.dogDoorFlapPivot);
    // Welcome mat inside & outside
    this.addBox(this.floor1Group, 0.95, 0.015, 5.2, 1.1, 0.03, 0.65, this.mat(0xb87c4b, 0.9), false);
    this.addBox(this.floor1Group, 0.95, 0.055, 6.75, 1.1, 0.03, 0.65, this.mat(0xb87c4b, 0.9), false);

    // --- Interior Walls (1st Floor) ---
    // 1. Living Room / Kitchen dividing wall at z = 0 (X from -7.88 to -1.6)
    //    - Leaves SECRET MOUSE-HOLE opening at X in [-7.88, -7.12] (height 0.78)!
    //    - Leaves pass-through opening for the Rainbow CritterTrail Tube at X in [-7.65, -6.55], Y in [1.55, 2.65]!
    //    - Leaves wide open archway to Kitchen at X in [-4.6, -2.4]!
    this.addWallSpan(this.floor1Group, -7.88, -7.12, -T / 2, T / 2, y0 + 0.78, 0.78, intWallMat); // Between mouse-hole & tube
    this.addWallSpan(this.floor1Group, -7.88, -6.55, -T / 2, T / 2, y0 + 2.65, H - 2.65, intWallMat); // Above tube
    this.addWallSpan(this.floor1Group, -7.12, -6.55, -T / 2, T / 2, y0, 1.55, intWallMat); // Below tube
    this.addWallSpan(this.floor1Group, -6.55, -4.6, -T / 2, T / 2, y0, H, intWallMat);
    this.addWallSpan(this.floor1Group, -2.4, -1.6, -T / 2, T / 2, y0, H, intWallMat);
    // Archway header beam
    this.addWallSpan(this.floor1Group, -4.6, -2.4, -T / 2, T / 2, y0 + 2.3, H - 2.3, intWallMat, false);

    // 2. Right Wing Hall Wall at x = +2.0 (Z from -6 to +6)
    //    - Doorway into Bedroom 1 (Back-Right) at Z in [-2.8, -1.3]
    //    - Doorway into Bathroom 1 (Front-Right) at Z in [+2.4, +3.9]
    this.addWallSpan(this.floor1Group, 2.0 - T / 2, 2.0 + T / 2, -5.88, -2.8, y0, H, intWallMat);
    this.addWallSpan(this.floor1Group, 2.0 - T / 2, 2.0 + T / 2, -1.3, 2.4, y0, H, intWallMat);
    this.addWallSpan(this.floor1Group, 2.0 - T / 2, 2.0 + T / 2, 3.9, 5.88, y0, H, intWallMat);
    // Door headers
    this.addWallSpan(this.floor1Group, 2.0 - T / 2, 2.0 + T / 2, -2.8, -1.3, y0 + 2.25, H - 2.25, intWallMat, false);
    this.addWallSpan(this.floor1Group, 2.0 - T / 2, 2.0 + T / 2, 2.4, 3.9, y0 + 2.25, H - 2.25, intWallMat, false);

    // 3. Wall separating Bedroom 1 & Bathroom 1 at z = 0 (X from +2.0 to +7.88)
    this.addWallSpan(this.floor1Group, 2.0, 7.88, -T / 2, T / 2, y0, H, intWallMat);

    // --- 1ST FLOOR FURNITURE (Low-Poly Wobbly Life Style!) ---
    this.buildLivingRoomFurniture();
    this.buildKitchenFurniture();
    this.buildBedroom1Furniture();
    this.buildBathroom1Furniture();
  }

  private buildLivingRoomFurniture(): void {
    const g = this.floor1Group;
    // Cozy pastel teal area rug
    this.addBox(g, -4.6, 0.01, 3.0, 4.2, 0.02, 3.2, this.mat(0x66c7c2, 0.95), false);
    this.addBox(g, -4.6, 0.015, 3.0, 3.7, 0.02, 2.7, this.mat(0x9be2de, 0.95), false);

    // Chunky coral L-shaped sectional sofa (facing the fireplace/TV)
    const sofaMat = this.mat(0xf07167, 0.85);
    const cushionMat = this.mat(0xffb5a7, 0.88);
    // Main sofa seat & backrest
    this.addBox(g, -3.0, 0.28, 4.4, 2.8, 0.56, 1.05, sofaMat);
    this.addBox(g, -3.0, 0.68, 4.82, 2.8, 0.52, 0.25, sofaMat);
    // Decorative pillows
    this.addBox(g, -3.9, 0.72, 4.55, 0.42, 0.36, 0.22, cushionMat, false);
    this.addBox(g, -2.1, 0.72, 4.55, 0.42, 0.36, 0.22, this.mat(0xfde047, 0.85), false);

    // Wooden coffee table
    const woodMat = this.mat(0xb87d4b, 0.72);
    this.addBox(g, -4.5, 0.44, 3.0, 1.4, 0.1, 0.85, woodMat);
    for (const [lx, lz] of [[-0.58, -0.32], [0.58, -0.32], [-0.58, 0.32], [0.58, 0.32]]) {
      this.addBox(g, -4.5 + lx, 0.2, 3.0 + lz, 0.1, 0.4, 0.1, woodMat, false);
    }

    // Brick Fireplace on left wall (x = -7.5, z = 3.0)
    const brickMat = this.mat(0xc9644a, 0.88);
    const mantelMat = this.mat(0x8b5a3c, 0.75);
    this.addBox(g, -7.48, 0.95, 3.0, 0.75, 1.9, 1.85, brickMat);
    this.addBox(g, -7.42, 1.96, 3.0, 0.9, 0.14, 2.1, mantelMat, false);
    // Glowing cozy fire inside!
    const fireMat = new THREE.MeshBasicMaterial({ color: 0xff9f1c });
    this.addBox(g, -7.12, 0.45, 3.0, 0.16, 0.55, 0.85, this.mat(0x23252d, 0.9), false);
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.46, 5), fireMat);
    flame.position.set(-7.08, 0.44, 3.0);
    g.add(flame);

    // TV Stand & Chunky TV on the dividing wall (z = 0.48, x = -5.8)
    this.addBox(g, -5.8, 0.32, 0.5, 1.7, 0.64, 0.55, this.mat(0x5b4636, 0.75));
    this.addBox(g, -5.8, 1.05, 0.48, 1.45, 0.84, 0.14, this.mat(0x222836, 0.4), false);
    this.addBox(g, -5.8, 1.05, 0.56, 1.32, 0.72, 0.02, new THREE.MeshBasicMaterial({ color: 0x56cfe1 }), false);
  }

  private buildKitchenFurniture(): void {
    const g = this.floor1Group;
    const cabinetMat = this.mat(0xf8f9fa, 0.68);
    const counterTopMat = this.mat(0x94a3b8, 0.5);
    const woodMat = this.mat(0xc68b59, 0.74);

    // Back Kitchen Counter along z = -5.4 (from x = -5.6 to x = -1.6)
    this.addBox(g, -3.6, 0.45, -5.42, 4.0, 0.9, 0.85, cabinetMat);
    this.addBox(g, -3.6, 0.93, -5.42, 4.08, 0.08, 0.92, counterTopMat, false);
    // Stove burners
    const darkMat = this.mat(0x334155, 0.5);
    this.addBox(g, -4.4, 0.98, -5.42, 0.78, 0.03, 0.62, darkMat, false);
    // Cute pastel mint Fridge at x = -6.1, z = -5.35
    const fridgeMat = this.mat(0x72efdd, 0.45);
    this.addBox(g, -6.1, 1.05, -5.35, 0.92, 2.1, 0.92, fridgeMat);
    this.addBox(g, -5.75, 1.25, -4.87, 0.06, 0.45, 0.06, this.mat(0xe2e8f0, 0.3), false);

    // Kitchen Island in center (-4.2, -2.7)
    this.addBox(g, -4.2, 0.45, -2.7, 2.1, 0.9, 1.05, this.mat(0x6495ed, 0.72));
    this.addBox(g, -4.2, 0.93, -2.7, 2.24, 0.08, 1.18, woodMat, false);

    // Dining Table & 4 chunky chairs at (0.0, -4.1)
    this.addBox(g, -0.2, 0.76, -4.1, 2.1, 0.1, 1.25, woodMat);
    this.addBox(g, -0.2, 0.38, -4.1, 1.6, 0.72, 0.75, woodMat, true); // Central pedestal collider so ball rolls cleanly around table
    const chairMat = this.mat(0xf4a261, 0.78);
    for (const [cx, cz] of [[-0.7, -4.95], [0.3, -4.95], [-0.7, -3.25], [0.3, -3.25]]) {
      this.addBox(g, cx, 0.24, cz, 0.44, 0.48, 0.44, chairMat);
      this.addBox(g, cx, 0.64, cz + (cz < -4.1 ? -0.18 : 0.18), 0.44, 0.46, 0.08, chairMat, false);
    }
  }

  private buildBedroom1Furniture(): void {
    const g = this.floor1Group;
    const frameMat = this.mat(0x9c6644, 0.75);
    const quiltMat = this.mat(0x8ecae6, 0.88);
    const pillowMat = this.mat(0xffffff, 0.9);

    // Guest / Playroom Bed against right wall (x = 6.5, z = -3.8)
    this.addBox(g, 6.55, 0.32, -3.8, 2.2, 0.64, 1.5, frameMat);
    this.addBox(g, 6.45, 0.68, -3.8, 2.0, 0.14, 1.4, quiltMat, false);
    this.addBox(g, 7.25, 0.8, -3.8, 0.38, 0.18, 0.95, pillowMat, false);
    this.addBox(g, 7.62, 0.75, -3.8, 0.14, 1.2, 1.55, frameMat, false); // Headboard

    // Nightstand + cheerful lamp
    this.addBox(g, 7.3, 0.32, -2.5, 0.62, 0.64, 0.62, frameMat);
    this.addBox(g, 7.3, 0.85, -2.5, 0.35, 0.32, 0.35, this.mat(0xfde047, 0.6), false);

    // Colorful toy blocks & beanbag!
    this.addBox(g, 4.2, 0.22, -4.8, 0.44, 0.44, 0.44, this.mat(0xef476f, 0.75));
    this.addBox(g, 4.75, 0.22, -4.65, 0.44, 0.44, 0.44, this.mat(0xffd166, 0.75));
    this.addBox(g, 4.48, 0.66, -4.72, 0.42, 0.42, 0.42, this.mat(0x06d6a0, 0.75), false);
  }

  private buildBathroom1Furniture(): void {
    const g = this.floor1Group;
    const porcelainMat = this.mat(0xffffff, 0.35);
    const vanityMat = this.mat(0x7ea8be, 0.72);
    const matColor = this.mat(0xffb4a2, 0.95);

    // Bathtub along back-right wall (x = 6.75, z = 1.1)
    this.addBox(g, 6.7, 0.34, 1.1, 2.0, 0.68, 0.95, porcelainMat);
    this.addBox(g, 6.7, 0.56, 1.1, 1.72, 0.28, 0.68, this.mat(0x90e0ef, 0.3), false); // Water!

    // Vanity sink along front wall (x = 5.4, z = 5.3)
    this.addBox(g, 5.4, 0.44, 5.3, 1.5, 0.88, 0.68, vanityMat);
    this.addBox(g, 5.4, 0.91, 5.3, 1.56, 0.08, 0.74, porcelainMat, false);
    this.addBox(g, 5.4, 1.65, 5.82, 1.1, 0.85, 0.06, this.mat(0xbde0fe, 0.15), false); // Mirror

    // Toilet at (x = 7.3, z = 3.5)
    this.addBox(g, 7.35, 0.25, 3.5, 0.68, 0.5, 0.52, porcelainMat);
    this.addBox(g, 7.62, 0.65, 3.5, 0.26, 0.52, 0.5, porcelainMat, false);

    // Fluffy bath mat
    this.addBox(g, 5.4, 0.015, 4.3, 1.0, 0.03, 0.65, matColor, false);
  }

  private buildStaircaseAndHideout(): void {
    const g = this.floor1Group;
    const stairWood = this.mat(0xc98d58, 0.75);
    const runnerMat = this.mat(0xff6b8b, 0.85); // Bright playful runner carpet up the stairs!
    const railMat = this.mat(0xfaf8f2, 0.68);

    // Main Staircase runs along X in [-1.45, +0.25], Z from +3.6 (y=0.0) to -2.0 (y=3.2)
    const steps = 16;
    const zStart = 3.6;
    const zEnd = -2.0;
    const stepDepth = (zStart - zEnd) / steps;
    const stepHeight = HouseWorld.FLOOR2_Y / steps;

    for (let i = 0; i < steps; i++) {
      const sy = (i + 0.5) * stepHeight;
      const sz = zStart - (i + 0.5) * stepDepth;
      // Visual stair tread (no box collider per step — we use a super-smooth RampZone!)
      this.addBox(g, -0.6, sy, sz, 1.65, stepHeight, stepDepth + 0.04, stairWood, false);
      this.addBox(g, -0.6, sy + stepHeight * 0.51, sz, 0.95, 0.02, stepDepth + 0.02, runnerMat, false);
    }

    // Smooth walkable RampZone for the hamster ball to roll up/down effortlessly!
    this.ramps.push({
      minX: -1.45,
      maxX: 0.25,
      minZ: -2.05,
      maxZ: 3.65,
      axis: 'z',
      startCoord: 3.6,
      endCoord: -2.0,
      startY: 0.0,
      endY: HouseWorld.FLOOR2_Y,
    });

    // Side guard walls along the stairs (so you stay safely on the staircase while rolling up!)
    // Left stair side wall (x = -1.52): closed above under-stairs hideout, open entry at bottom
    this.addWallSpan(g, -1.62, -1.44, -2.0, 3.6, 0.0, 0.45, railMat, false); // visual trim
    // Sloped handrail posts
    for (let i = 0; i <= 4; i++) {
      const t = i / 4;
      const pz = THREE.MathUtils.lerp(3.5, -1.9, t);
      const py = THREE.MathUtils.lerp(0.0, HouseWorld.FLOOR2_Y, t);
      this.addBox(g, -1.48, py + 0.5, pz, 0.09, 1.0, 0.09, railMat, false);
      this.addBox(g, 0.28, py + 0.5, pz, 0.09, 1.0, 0.09, railMat, false);
    }

    // --- SECRET #3: UNDER-STAIRS COZY HAMSTER HIDEOUT! ---
    // Located under the high end of the stairs: X in [-1.4, +0.2], Z in [-2.0, +0.4], y = 0.0
    const hideoutRug = this.mat(0xffd166, 0.9);
    const pillowMat1 = this.mat(0xff8fab, 0.9);
    const pillowMat2 = this.mat(0x80ed99, 0.9);

    this.addBox(this.tunnelsGroup, -0.6, 0.015, -0.9, 1.45, 0.03, 2.0, hideoutRug, false);
    // Cute tiny hamster pillows inside the hideout!
    this.addBox(this.tunnelsGroup, -1.0, 0.14, -1.55, 0.45, 0.24, 0.45, pillowMat1, false);
    this.addBox(this.tunnelsGroup, -0.2, 0.14, -1.6, 0.48, 0.24, 0.42, pillowMat2, false);
    // Warm glowing fairy light orbs lining the under-stairs ceiling!
    const fairyMat = new THREE.MeshBasicMaterial({ color: 0xffe066 });
    for (let i = 0; i < 4; i++) {
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 6), fairyMat);
      orb.position.set(-0.6 + (i % 2 === 0 ? -0.45 : 0.45), 1.35 + i * 0.2, -0.3 - i * 0.45);
      this.tunnelsGroup.add(orb);
      this.fairyLights.push(orb);
    }

    // Register Secret #3
    this.secrets.push({
      id: 'under-stairs-hideout',
      name: 'Under-Stairs Pillow Fort',
      description: 'A secret cozy fairy-light hideout tucked under the stairs!',
      minX: -1.45,
      maxX: 0.25,
      minY: 0.0,
      maxY: 1.5,
      minZ: -2.0,
      maxZ: 0.2,
      discovered: false,
    });
  }

  private buildSecondFloor(): void {
    const y2 = HouseWorld.FLOOR2_Y;
    const H = 3.15;
    const T = 0.22;

    // 2nd Floor Walkable Slabs (leaving stairwell hole open at X: [-1.5, +0.3], Z: [-2.0, +3.6]
    // AND leaving the CritterTrail Tube floor cutout open at X: [-7.68, -6.56], Z: [0.4, 2.2] so you can roll BOTH up and down!)
    // 1a. Master Bedroom (Back-Left)
    this.floors.push({ minX: -8.0, maxX: -1.5, minZ: -6.0, maxZ: 0.4, y: y2 });
    // 1b. Daughter's Room — East of tube cutout
    this.floors.push({ minX: -6.56, maxX: -1.5, minZ: 0.4, maxZ: 6.0, y: y2 });
    // 1c. Daughter's Room — Front of tube entrance (z >= 2.2)
    this.floors.push({ minX: -8.0, maxX: -6.56, minZ: 2.2, maxZ: 6.0, y: y2 });
    // 1d. Daughter's Room — Narrow west strip along exterior wall
    this.floors.push({ minX: -8.0, maxX: -7.68, minZ: 0.4, maxZ: 2.2, y: y2 });
    // 2. Back Landing behind top of stairs
    this.floors.push({ minX: -1.5, maxX: 2.0, minZ: -6.0, maxZ: -2.0, y: y2 });
    // 3. East Hallway alongside stairs
    this.floors.push({ minX: 0.3, maxX: 2.0, minZ: -2.0, maxZ: 6.0, y: y2 });
    // 4. Front Bridge over foyer (connects hallway to Daughter's Bedroom!)
    this.floors.push({ minX: -1.5, maxX: 0.3, minZ: 3.6, maxZ: 6.0, y: y2 });
    // 5. Right Wing (Brother's Room + Bathroom 2)
    this.floors.push({ minX: 2.0, maxX: 8.0, minZ: -6.0, maxZ: 6.0, y: y2 });

    // Visual 2nd Floor Slabs
    const hallWood = this.mat(0xd6a674, 0.74);
    const masterCarpet = this.mat(0xe9d8a6, 0.9);
    const daughterCarpet = this.mat(0xffd6e0, 0.9);
    const brotherCarpet = this.mat(0xbfd7ff, 0.9);
    const bath2Tile = this.mat(0xcaf0f8, 0.55);

    // Master Bedroom floor (X: -8..-1.5, Z: -6..0.4)
    this.addBox(this.floor2Group, -4.75, y2 - 0.1, -2.8, 6.5, 0.2, 6.4, masterCarpet, false);
    // Daughter's Bedroom floor split cleanly around the CritterTrail Tube cutout (X: -7.68..-6.56, Z: 0.4..2.2)!
    this.addBox(this.floor2Group, -4.03, y2 - 0.1, 3.2, 5.06, 0.2, 5.6, daughterCarpet, false); // East of cutout
    this.addBox(this.floor2Group, -7.28, y2 - 0.1, 4.1, 1.44, 0.2, 3.8, daughterCarpet, false); // Front of tube
    this.addBox(this.floor2Group, -7.84, y2 - 0.1, 1.3, 0.32, 0.2, 1.8, daughterCarpet, false); // West wall strip
    // Cute colorful plastic curb / safety rim along the east side of the CritterTrail floor hatch!
    const hatchTrimMat = this.mat(0xff5fa2, 0.55);
    this.addBox(this.floor2Group, -6.54, y2 + 0.18, 1.3, 0.08, 0.36, 1.84, hatchTrimMat, true, 'tube-curb');
    this.addBox(this.floor2Group, -7.12, y2 + 0.02, 2.22, 1.18, 0.04, 0.1, this.mat(0xfde047, 0.5), false);
    // Hallway & Bridge slabs
    this.addBox(this.floor2Group, 0.25, y2 - 0.1, -4.0, 3.5, 0.2, 4.0, hallWood, false);
    this.addBox(this.floor2Group, 1.15, y2 - 0.1, 2.0, 1.7, 0.2, 8.0, hallWood, false);
    this.addBox(this.floor2Group, -0.6, y2 - 0.1, 4.8, 1.8, 0.2, 2.4, hallWood, false);
    // Brother's Bedroom floor (X: 2..8, Z: -6..0)
    this.addBox(this.floor2Group, 5.0, y2 - 0.1, -3.0, 6.0, 0.2, 6.0, brotherCarpet, false);
    // Bathroom 2 floor (X: 2..8, Z: 0..6)
    this.addBox(this.floor2Group, 5.0, y2 - 0.1, 3.0, 6.0, 0.2, 6.0, bath2Tile, false);

    // --- 2nd Floor Exterior Walls ---
    const extWallMat = this.mat(0xe8eef5, 0.78, true); // Soft light blue-gray 2nd story siding!
    const intWallMat = this.mat(0xfffaf2, 0.82, true);

    this.addWallSpan(this.floor2Group, -8.12, -7.88, -6.12, 6.12, y2, H, extWallMat);
    this.addWallSpan(this.floor2Group, 7.88, 8.12, -6.12, 6.12, y2, H, extWallMat);
    this.addWallSpan(this.floor2Group, -8.12, 8.12, -6.12, -5.88, y2, H, extWallMat);
    this.addWallSpan(this.floor2Group, -8.12, 8.12, 5.88, 6.12, y2, H, extWallMat);

    // --- 2nd Floor Interior Walls ---
    // 1. Left Wing Hall Wall at x = -1.6
    //    - Doorway to Master Bedroom (Bed 2) at Z in [-3.8, -2.3]
    //    - Doorway to Daughter's Bedroom (Bed 3) at Z in [+4.1, +5.5]
    this.addWallSpan(this.floor2Group, -1.6 - T / 2, -1.6 + T / 2, -5.88, -3.8, y2, H, intWallMat);
    this.addWallSpan(this.floor2Group, -1.6 - T / 2, -1.6 + T / 2, -2.3, 4.1, y2, H, intWallMat);
    this.addWallSpan(this.floor2Group, -1.6 - T / 2, -1.6 + T / 2, 5.5, 5.88, y2, H, intWallMat);
    // 2. Wall between Master Bedroom & Daughter's Bedroom at z = +0.4
    this.addWallSpan(this.floor2Group, -7.88, -1.6, 0.4 - T / 2, 0.4 + T / 2, y2, H, intWallMat);

    // 3. Right Wing Hall Wall at x = +2.0
    //    - Doorway to Brother's Bedroom (Bed 4) at Z in [-3.4, -1.9]
    //    - Doorway to Bathroom 2 at Z in [+2.1, +3.6]
    this.addWallSpan(this.floor2Group, 2.0 - T / 2, 2.0 + T / 2, -5.88, -3.4, y2, H, intWallMat);
    this.addWallSpan(this.floor2Group, 2.0 - T / 2, 2.0 + T / 2, -1.9, 2.1, y2, H, intWallMat);
    this.addWallSpan(this.floor2Group, 2.0 - T / 2, 2.0 + T / 2, 3.6, 5.88, y2, H, intWallMat);
    // 4. Wall between Brother's Bedroom & Bathroom 2 at z = 0
    this.addWallSpan(this.floor2Group, 2.0, 7.88, -T / 2, T / 2, y2, H, intWallMat);

    // Protective Stairwell Railings on 2nd floor (so you don't accidentally roll off!)
    const railMat = this.mat(0xfaf8f2, 0.65);
    // East edge of stairwell (x = +0.3, z from -2.0 to +3.6)
    this.addWallSpan(this.floor2Group, 0.25, 0.37, -2.0, 3.6, y2, 0.95, railMat);
    // Front edge of stairwell (z = +3.6, x from -1.5 to +0.3)
    this.addWallSpan(this.floor2Group, -1.5, 0.35, 3.55, 3.67, y2, 0.95, railMat);

    // --- 2ND FLOOR FURNITURE ---
    this.buildMasterBedroomFurniture(y2);
    this.buildDaughterBedroomFurniture(y2);
    this.buildBrotherBedroomFurniture(y2);
    this.buildBathroom2Furniture(y2);
  }

  private buildMasterBedroomFurniture(y2: number): void {
    const g = this.floor2Group;
    const wood = this.mat(0x7f5539, 0.75);
    const quilt = this.mat(0x457b9d, 0.88);
    const pillow = this.mat(0xf1faee, 0.9);

    // King Bed against back wall (x = -5.2, z = -4.6)
    this.addBox(g, -5.2, y2 + 0.35, -4.6, 2.4, 0.7, 2.2, wood);
    this.addBox(g, -5.2, y2 + 0.75, -4.5, 2.28, 0.16, 2.0, quilt, false);
    this.addBox(g, -5.8, y2 + 0.88, -5.3, 0.85, 0.2, 0.45, pillow, false);
    this.addBox(g, -4.6, y2 + 0.88, -5.3, 0.85, 0.2, 0.45, pillow, false);
    this.addBox(g, -5.2, y2 + 0.85, -5.75, 2.5, 1.35, 0.15, wood, false);

    // Two Nightstands
    this.addBox(g, -6.9, y2 + 0.34, -5.35, 0.62, 0.68, 0.58, wood);
    this.addBox(g, -3.5, y2 + 0.34, -5.35, 0.62, 0.68, 0.58, wood);
    // Dresser against z = -0.1 wall
    this.addBox(g, -5.2, y2 + 0.5, -0.25, 2.0, 1.0, 0.65, wood);
  }

  private buildDaughterBedroomFurniture(y2: number): void {
    const g = this.floor2Group;
    const whiteWood = this.mat(0xfff1f5, 0.7);
    const pinkQuilt = this.mat(0xff7aa2, 0.88);
    const purplePillow = this.mat(0xc77dff, 0.9);

    // Cozy pastel Bed (shifted slightly toward front wall for wide open space around the hamster cage!)
    this.addBox(g, -4.4, y2 + 0.32, 4.92, 2.1, 0.64, 1.45, whiteWood);
    this.addBox(g, -4.4, y2 + 0.68, 4.92, 1.98, 0.15, 1.35, pinkQuilt, false);
    this.addBox(g, -5.15, y2 + 0.8, 4.92, 0.42, 0.2, 0.95, purplePillow, false);

    // Art Desk (x = -3.8, z = 1.05)
    this.addBox(g, -3.8, y2 + 0.42, 1.05, 1.5, 0.84, 0.72, this.mat(0xffb5a7, 0.75));
    // Cute colorful Bookshelf (x = -2.2, z = 1.0)
    this.addBox(g, -2.2, y2 + 0.75, 1.0, 0.95, 1.5, 0.48, this.mat(0xfde047, 0.75));

    // WALKABLE HAMSTER HOME CAGE (Spawn Point! X: [-6.35, -4.65], Z: [2.15, 3.45], open gate on +X side!)
    const cageBase = this.mat(0x38bdf8, 0.55);
    const beddingMat = this.mat(0xfef08a, 0.95);
    const wireMat = this.mat(0xf8fafc, 0.45);
    const wheelMat = this.mat(0xff5fa2, 0.55);
    const waterMat = this.mat(0x38bdf8, 0.25);

    // Low walkable tray floor + soft yellow bedding (non-blocking so you roll right out!)
    this.addBox(g, -5.5, y2 + 0.012, 2.8, 1.72, 0.024, 1.32, cageBase, false);
    this.addBox(g, -5.5, y2 + 0.028, 2.8, 1.58, 0.015, 1.18, beddingMat, false);

    // 3 solid-rimmed cage walls (Back z=2.15, Left x=-6.35, Front z=3.45) with colliders
    this.addBox(g, -5.5, y2 + 0.45, 2.15, 1.72, 0.9, 0.07, cageBase, true, 'cage-wall'); // Back rim collider
    this.addBox(g, -6.35, y2 + 0.45, 2.8, 0.07, 0.9, 1.32, cageBase, true, 'cage-wall'); // Left rim collider
    this.addBox(g, -5.5, y2 + 0.45, 3.45, 1.72, 0.9, 0.07, cageBase, true, 'cage-wall'); // Front rim collider

    // Make the tall parts of the cage look like airy white wire bars (hide solid wall above low blue rim!)
    // Replace the 3 colliders' visual mesh height with a low blue tray rim + vertical wire bars!
    const last3 = g.children.slice(-3);
    for (const m of last3) {
      m.scale.y = 0.22;
      m.position.y = y2 + 0.1;
    }

    // Wire cage bars + top roof frame!
    for (let bx = -6.3; bx <= -4.7; bx += 0.2) {
      this.addBox(g, bx, y2 + 0.52, 2.15, 0.025, 0.85, 0.025, wireMat, false);
      this.addBox(g, bx, y2 + 0.52, 3.45, 0.025, 0.85, 0.025, wireMat, false);
    }
    for (let bz = 2.2; bz <= 3.4; bz += 0.2) {
      this.addBox(g, -6.35, y2 + 0.52, bz, 0.025, 0.85, 0.025, wireMat, false);
    }
    // Top roof border rails
    this.addBox(g, -5.5, y2 + 0.95, 2.15, 1.74, 0.05, 0.05, cageBase, false);
    this.addBox(g, -5.5, y2 + 0.95, 3.45, 1.74, 0.05, 0.05, cageBase, false);
    this.addBox(g, -6.35, y2 + 0.95, 2.8, 0.05, 0.05, 1.34, cageBase, false);
    this.addBox(g, -4.65, y2 + 0.95, 2.8, 0.05, 0.05, 1.34, cageBase, false);

    // Swung-open pink cage door on the +X exit so you know where to escape!
    const openGate = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.72, 0.65), wheelMat);
    openGate.position.set(-4.42, y2 + 0.45, 3.62);
    openGate.rotation.y = 0.75;
    g.add(openGate);

    // Giant Pink Exercise Wheel + Water Bottle + Seed Bowl tucked in back-left of cage!
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.05, 8, 18), wheelMat);
    wheel.position.set(-6.05, y2 + 0.36, 2.48);
    g.add(wheel);
    const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.28, 8), waterMat);
    bottle.position.set(-6.22, y2 + 0.52, 3.18);
    g.add(bottle);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.07, 10), this.mat(0xf97316, 0.6));
    bowl.position.set(-6.05, y2 + 0.06, 3.2);
    g.add(bowl);
  }

  private buildBrotherBedroomFurniture(y2: number): void {
    const g = this.floor2Group;
    const blueWood = this.mat(0x3b82f6, 0.75);
    const navyQuilt = this.mat(0x1d4ed8, 0.88);
    const orangeAccent = this.mat(0xf97316, 0.75);

    // Bunk Bed against back-right wall (x = 6.3, z = -4.5)
    this.addBox(g, 6.3, y2 + 0.32, -4.5, 2.2, 0.64, 1.25, blueWood);
    this.addBox(g, 6.3, y2 + 0.68, -4.5, 2.05, 0.14, 1.15, navyQuilt, false);
    // Upper bunk + posts
    this.addBox(g, 6.3, y2 + 1.55, -4.5, 2.2, 0.25, 1.25, blueWood, false);
    for (const [px, pz] of [[-1.02, -0.58], [1.02, -0.58], [-1.02, 0.58], [1.02, 0.58]]) {
      this.addBox(g, 6.3 + px, y2 + 1.05, -4.5 + pz, 0.12, 2.1, 0.12, blueWood, false);
    }

    // Toy Chest
    this.addBox(g, 4.2, y2 + 0.32, -5.2, 1.2, 0.64, 0.65, orangeAccent);

    // Fun Easter Egg: Starfighter X-Wing Poster on the wall! (z = -0.18, x = 5.2)
    this.addBox(g, 5.2, y2 + 1.65, -0.16, 1.35, 0.92, 0.05, this.mat(0x0f172a, 0.5), false);
    // Tiny orange X-Wing silhouette on the poster!
    this.addBox(g, 5.2, y2 + 1.65, -0.19, 0.72, 0.12, 0.02, orangeAccent, false);
    this.addBox(g, 5.2, y2 + 1.65, -0.19, 0.14, 0.52, 0.02, this.mat(0x38e8ff, 0.3), false);
  }

  private buildBathroom2Furniture(y2: number): void {
    const g = this.floor2Group;
    const porcelain = this.mat(0xffffff, 0.35);
    const tealVanity = this.mat(0x2ec4b6, 0.7);

    // Bathtub + Rubber Ducky! (x = 6.7, z = 1.15)
    this.addBox(g, 6.7, y2 + 0.34, 1.15, 2.0, 0.68, 0.95, porcelain);
    this.addBox(g, 6.7, y2 + 0.56, 1.15, 1.72, 0.28, 0.68, this.mat(0x48cae4, 0.3), false);
    // Rubber Ducky floating on the tub!
    const ducky = new THREE.Mesh(new THREE.DodecahedronGeometry(0.11, 0), this.mat(0xfde047, 0.5));
    ducky.position.set(6.45, y2 + 0.76, 1.15);
    g.add(ducky);

    // Double Vanity Sink (x = 5.3, z = 5.3)
    this.addBox(g, 5.3, y2 + 0.44, 5.3, 2.1, 0.88, 0.68, tealVanity);
    this.addBox(g, 5.3, y2 + 0.91, 5.3, 2.16, 0.08, 0.74, porcelain, false);

    // Toilet
    this.addBox(g, 7.35, y2 + 0.25, 3.6, 0.68, 0.5, 0.52, porcelain);
    this.addBox(g, 7.62, y2 + 0.65, 3.6, 0.26, 0.52, 0.5, porcelain, false);
  }

  private buildRoofAndExteriorDetails(): void {
    const yRoof = HouseWorld.CEILING2_Y;
    const shingleMat = this.mat(0x475569, 0.85);
    const gableMat = this.mat(0xe8eef5, 0.8);
    const brickMat = this.mat(0xc9644a, 0.88);
    const shutterMat = this.mat(0x3b82f6, 0.75);
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x93c5fd,
      roughness: 0.15,
      metalness: 0.2,
      transparent: true,
      opacity: 0.72,
    });

    // Ceiling / Attic floor cap
    this.addBox(this.roofGroup, 0, yRoof + 0.08, 0, 16.6, 0.18, 12.6, gableMat, false);

    // Classic Suburban Pitched Gable Roof (two sloped planes!)
    const slopeLen = 7.4;
    const roofAngle = 0.42;
    const frontSlope = new THREE.Mesh(new THREE.BoxGeometry(17.2, 0.28, slopeLen), shingleMat);
    frontSlope.position.set(0, yRoof + 1.58, 3.25);
    frontSlope.rotation.x = roofAngle;
    this.roofGroup.add(frontSlope);

    const backSlope = new THREE.Mesh(new THREE.BoxGeometry(17.2, 0.28, slopeLen), shingleMat);
    backSlope.position.set(0, yRoof + 1.58, -3.25);
    backSlope.rotation.x = -roofAngle;
    this.roofGroup.add(backSlope);

    // Triangular Gable Ends (left & right walls under the pitched roof)
    const gableShape = new THREE.Shape();
    gableShape.moveTo(-6.2, 0);
    gableShape.lineTo(6.2, 0);
    gableShape.lineTo(0, 2.9);
    gableShape.closePath();
    const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 0.28, bevelEnabled: false });
    gableGeo.rotateY(Math.PI / 2);

    const leftGable = new THREE.Mesh(gableGeo, gableMat);
    leftGable.position.set(-8.14, yRoof + 0.1, 0);
    const rightGable = new THREE.Mesh(gableGeo, gableMat);
    rightGable.position.set(7.86, yRoof + 0.1, 0);
    this.roofGroup.add(leftGable, rightGable);

    // Tall Brick Chimney on the left Living Room side
    this.addBox(this.roofGroup, -8.35, 4.9, 3.0, 0.9, 9.8, 1.3, brickMat, false);

    // Cheerful Suburban Windows with Blue Shutters on Front & Back!
    const windowCoords: Array<[number, number, number]> = [
      // Front 1st floor
      [-5.2, 1.55, 6.14],
      [5.2, 1.55, 6.14],
      // Front 2nd floor
      [-5.2, 4.75, 6.14],
      [0.0, 4.75, 6.14],
      [5.2, 4.75, 6.14],
      // Back 1st & 2nd floor
      [-5.2, 1.55, -6.14],
      [5.2, 1.55, -6.14],
      [-5.2, 4.75, -6.14],
      [5.2, 4.75, -6.14],
    ];
    for (const [wx, wy, wz] of windowCoords) {
      const parent = wy < 3.2 ? this.floor1Group : this.floor2Group;
      this.addBox(parent, wx, wy, wz, 1.5, 1.25, 0.08, glassMat, false);
      this.addBox(parent, wx - 0.96, wy, wz, 0.36, 1.3, 0.09, shutterMat, false);
      this.addBox(parent, wx + 0.96, wy, wz, 0.36, 1.3, 0.09, shutterMat, false);
    }
  }

  private buildSecretTunnels(): void {
    const g = this.tunnelsGroup;

    // =========================================================================
    // SECRET #1: COZY MOUSE-HOLE WALL TUNNEL (Living Room <-> Kitchen!)
    // Runs along x = -7.52, from z = +0.55 (Living Room) through z = 0 wall to z = -1.55 (Kitchen)
    // =========================================================================
    const archTrimMat = this.mat(0xd97706, 0.65);
    const glowMat = new THREE.MeshBasicMaterial({ color: 0xffdd57 });
    const tunnelFloorMat = this.mat(0xfde68a, 0.85);

    // Wooden arch frames at both ends
    for (const tz of [0.22, -0.22]) {
      const arch = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.06, 6, 12, Math.PI), archTrimMat);
      arch.position.set(-7.5, 0.38, tz);
      g.add(arch);
    }
    // Glowing golden floor runner through the mouse-hole!
    this.addBox(g, -7.5, 0.015, 0.0, 0.66, 0.03, 1.4, tunnelFloorMat, false);
    // Fairy lights marking the secret mouse-hole!
    for (const tz of [0.35, 0.0, -0.35]) {
      const light = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), glowMat);
      light.position.set(-7.5, 0.68, tz);
      g.add(light);
      this.fairyLights.push(light);
    }

    this.secrets.push({
      id: 'wall-mouse-hole',
      name: 'Secret Wall Mouse-Hole',
      description: 'A glowing fairy-lit shortcut straight through the wall from the Living Room to the Kitchen!',
      minX: -7.88,
      maxX: -7.1,
      minY: 0.0,
      maxY: 0.9,
      minZ: -0.6,
      maxZ: 0.6,
      discovered: false,
    });

    // =========================================================================
    // SECRET #2: RAINBOW CRITTERTRAIL EXPRESS HAMSTER TUBE!
    // Climbs along x = -7.12 from Kitchen (z = -3.6, y = 0.0) up to Daughter's Bedroom (z = +2.2, y = 3.2)!
    // =========================================================================
    const tubeRadius = 0.48;
    const zStart = -3.6;
    const zEnd = 2.2;
    const yStart = 0.0;
    const yEnd = HouseWorld.FLOOR2_Y;

    const pStart = new THREE.Vector3(-7.12, yStart + 0.36, zStart);
    const pEnd = new THREE.Vector3(-7.12, yEnd + 0.36, zEnd);
    const tubeVec = new THREE.Vector3().subVectors(pEnd, pStart);
    const tubeLen = tubeVec.length();
    const mid = new THREE.Vector3().addVectors(pStart, pEnd).multiplyScalar(0.5);

    // Translucent bright aqua plastic hamster tube!
    const tubeMat = new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.34,
      roughness: 0.2,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const tubeCyl = new THREE.Mesh(new THREE.CylinderGeometry(tubeRadius, tubeRadius, tubeLen, 14, 1, true), tubeMat);
    tubeCyl.position.copy(mid);
    tubeCyl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tubeVec.clone().normalize());
    g.add(tubeCyl);

    // Colorful CritterTrail Snap-Connector Rings spaced along the tube!
    const ringColors = [0xff5fa2, 0xfde047, 0x34d399, 0xa855f7, 0xff7a66];
    for (let i = 0; i <= 8; i++) {
      const t = i / 8;
      const pos = new THREE.Vector3().lerpVectors(pStart, pEnd, t);
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(tubeRadius + 0.02, 0.04, 6, 16),
        this.mat(ringColors[i % ringColors.length], 0.45),
      );
      ring.position.copy(pos);
      // Orient ring perpendicular to tube direction
      ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tubeVec.clone().normalize());
      g.add(ring);
    }

    // Smooth walkable RampZone inside the CritterTrail Express Tube!
    this.ramps.push({
      minX: -7.65,
      maxX: -6.58,
      minZ: zStart - 0.25,
      maxZ: zEnd + 0.25,
      axis: 'z',
      startCoord: zStart,
      endCoord: zEnd,
      startY: yStart,
      endY: yEnd,
    });

    // Register Secret #2
    this.secrets.push({
      id: 'critter-express-tube',
      name: 'Rainbow CritterTrail Express Tube',
      description: 'A translucent hamster tube connecting the 1st-floor Kitchen straight up to the 2nd-floor Bedroom!',
      minX: -7.7,
      maxX: -6.5,
      minY: 0.5,
      maxY: 3.1,
      minZ: -3.2,
      maxZ: 1.8,
      discovered: false,
    });
  }

  private buildCollectibleSeeds(): void {
    const seedSpots: Array<{ id: string; label: string; pos: [number, number, number] }> = [
      // 1st Floor
      { id: 'seed-living', label: 'Living Room Rug', pos: [-4.6, 0.35, 1.8] },
      { id: 'seed-foyer', label: 'Front Welcome Mat', pos: [0.9, 0.35, 4.7] },
      { id: 'seed-kitchen', label: 'Kitchen Island', pos: [-2.4, 0.35, -2.7] },
      { id: 'seed-bed1', label: 'Guest Playroom', pos: [4.5, 0.35, -2.6] },
      { id: 'seed-bath1', label: 'Downstairs Bath', pos: [4.6, 0.35, 2.5] },
      // Secret Tunnel Seeds!
      { id: 'seed-mousehole', label: 'Secret Mouse-Hole', pos: [-7.5, 0.35, 0.0] },
      { id: 'seed-tube', label: 'CritterTrail Tube', pos: [-7.12, 1.95, -0.7] },
      { id: 'seed-hideout', label: 'Under-Stairs Fort', pos: [-0.6, 0.35, -1.0] },
      // 2nd Floor
      { id: 'seed-master', label: 'Master Bedroom', pos: [-3.4, 3.55, -2.4] },
      { id: 'seed-daughter', label: 'Hamster Home Base', pos: [-5.1, 3.55, 2.8] },
      { id: 'seed-brother', label: "Brother's Room", pos: [4.4, 3.55, -2.5] },
      { id: 'seed-bath2', label: 'Upstairs Bath', pos: [4.6, 3.55, 2.4] },
    ];

    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xffd700,
      emissive: 0xff9f1c,
      emissiveIntensity: 0.45,
      roughness: 0.25,
      metalness: 0.5,
      flatShading: true,
    });
    const stripeMat = this.mat(0xfffbeb, 0.4);
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0xffe066,
      transparent: true,
      opacity: 0.35,
      side: THREE.DoubleSide,
    });

    seedSpots.forEach((spot, idx) => {
      const group = new THREE.Group();
      // Cute plump low-poly golden sunflower seed!
      const body = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), goldMat);
      body.scale.set(0.75, 1.35, 0.48);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.28, 0.16), stripeMat);
      const halo = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.26, 12), haloMat);
      halo.rotation.x = Math.PI / 2;
      halo.position.y = -0.18;

      group.add(body, stripe, halo);
      group.position.set(spot.pos[0], spot.pos[1], spot.pos[2]);
      this.seedsGroup.add(group);

      this.seeds.push({
        id: spot.id,
        label: spot.label,
        position: new THREE.Vector3(...spot.pos),
        mesh: group,
        collected: false,
        baseY: spot.pos[1],
        phase: idx * 0.7,
      });
    });
  }

  private defineRoomLabels(): void {
    this.roomLabels.push(
      { name: 'Hamster Home Cage', minX: -6.38, maxX: -4.62, minY: 3.1, maxY: 4.3, minZ: 2.12, maxZ: 3.48 },
      { name: 'Secret Mouse-Hole Tunnel', minX: -7.9, maxX: -7.05, minY: 0, maxY: 1.0, minZ: -0.7, maxZ: 0.7 },
      { name: 'CritterTrail Express Tube', minX: -7.7, maxX: -6.5, minY: 0.4, maxY: 3.1, minZ: -3.6, maxZ: 2.2 },
      { name: 'Under-Stairs Pillow Fort', minX: -1.5, maxX: 0.3, minY: 0, maxY: 1.5, minZ: -2.0, maxZ: 0.2 },
      { name: 'Living Room', minX: -8, maxX: -1.6, minY: 0, maxY: 3.1, minZ: 0, maxZ: 6 },
      { name: 'Kitchen & Dining', minX: -8, maxX: 2.0, minY: 0, maxY: 3.1, minZ: -6, maxZ: 0 },
      { name: 'Foyer & Stairs', minX: -1.6, maxX: 2.0, minY: 0, maxY: 3.1, minZ: 0, maxZ: 6 },
      { name: 'Bedroom 1 (Playroom)', minX: 2.0, maxX: 8, minY: 0, maxY: 3.1, minZ: -6, maxZ: 0 },
      { name: 'Downstairs Bathroom', minX: 2.0, maxX: 8, minY: 0, maxY: 3.1, minZ: 0, maxZ: 6 },
      { name: 'Master Bedroom', minX: -8, maxX: -1.6, minY: 3.1, maxY: 6.5, minZ: -6, maxZ: 0.4 },
      { name: "Hamster's Bedroom", minX: -8, maxX: -1.6, minY: 3.1, maxY: 6.5, minZ: 0.4, maxZ: 6 },
      { name: "Brother's Bedroom", minX: 2.0, maxX: 8, minY: 3.1, maxY: 6.5, minZ: -6, maxZ: 0 },
      { name: 'Upstairs Bathroom', minX: 2.0, maxX: 8, minY: 3.1, maxY: 6.5, minZ: 0, maxZ: 6 },
      { name: 'Upstairs Hallway', minX: -1.6, maxX: 2.0, minY: 3.1, maxY: 6.5, minZ: -6, maxZ: 6 },
      { name: 'Front Porch', minX: -5.2, maxX: 5.2, minY: -0.5, maxY: 3.5, minZ: 6.0, maxZ: 8.3 },
      { name: 'Outside Yard (Freedom!)', minX: -16, maxX: 16, minY: -0.5, maxY: 6.0, minZ: -14, maxZ: 16 },
    );
  }

  public isInsideHamsterCage(pos: THREE.Vector3): boolean {
    return (
      pos.x >= -6.38 &&
      pos.x <= -4.62 &&
      pos.y >= 3.1 &&
      pos.y <= 4.3 &&
      pos.z >= 2.12 &&
      pos.z <= 3.48
    );
  }

  /**
   * True when the hamster is safe from being chased: inside the Hamster Cage,
   * tucked inside one of the 3 secret tunnels/hideouts, or outside in the yard!
   */
  public isSafeFromPeople(pos: THREE.Vector3): boolean {
    if (this.isInsideHamsterCage(pos)) return true;
    // Outside the house (through the dog door!)
    if (pos.z > 6.05 || pos.z < -6.05 || pos.x < -8.05 || pos.x > 8.05) return true;
    // Hiding inside any secret tunnel or pillow fort!
    for (const sec of this.secrets) {
      if (
        pos.x >= sec.minX &&
        pos.x <= sec.maxX &&
        pos.y >= sec.minY &&
        pos.y <= sec.maxY &&
        pos.z >= sec.minZ &&
        pos.z <= sec.maxZ
      ) {
        return true;
      }
    }
    return false;
  }

  public getRoomNameAt(pos: THREE.Vector3): string {
    for (const r of this.roomLabels) {
      if (
        pos.x >= r.minX &&
        pos.x <= r.maxX &&
        pos.y >= r.minY &&
        pos.y <= r.maxY &&
        pos.z >= r.minZ &&
        pos.z <= r.maxZ
      ) {
        return r.name;
      }
    }
    return 'Suburban House';
  }

  public resetCollectibles(): void {
    for (const s of this.seeds) {
      s.collected = false;
      s.mesh.visible = true;
    }
    for (const sec of this.secrets) {
      sec.discovered = false;
    }
  }

  public update(elapsedSec: number, dt = 0.016, hamsterPos?: THREE.Vector3): PeopleUpdateResult {
    for (const seed of this.seeds) {
      if (seed.collected) continue;
      seed.mesh.rotation.y = elapsedSec * 2.1 + seed.phase;
      seed.mesh.position.y = seed.baseY + Math.sin(elapsedSec * 2.8 + seed.phase) * 0.07;
    }
    const pulse = 0.85 + Math.sin(elapsedSec * 4.2) * 0.2;
    for (const orb of this.fairyLights) {
      orb.scale.setScalar(pulse);
    }

    // Animate swinging Dog Door flap whenever the hamster ball rolls through (x=0.95, z=6.0)!
    if (this.dogDoorFlapPivot) {
      let targetAngle = 0;
      if (hamsterPos && hamsterPos.y < 1.2 && Math.abs(hamsterPos.x - 0.95) < 0.72) {
        const dz = hamsterPos.z - 6.0;
        if (Math.abs(dz) < 0.82) {
          // Swing away from the hamster ball!
          targetAngle = dz <= 0 ? -1.15 : 1.15;
        }
      }
      this.dogDoorAngle = THREE.MathUtils.lerp(this.dogDoorAngle, targetAngle, Math.min(1, dt * 11));
      this.dogDoorFlapPivot.rotation.x = this.dogDoorAngle;
    }

    const safe = hamsterPos ? this.isSafeFromPeople(hamsterPos) : true;
    return this.people.update(dt, hamsterPos, safe, this.colliders);
  }

  /**
   * Used by the 3D Studio Inspector to switch between Full House, 1st Floor Cutaway,
   * 2nd Floor Cutaway, and Secret Tunnels X-Ray View!
   */
  public setViewMode(mode: HouseViewMode): void {
    const xray = mode === 'xray';

    this.yardGroup.visible = mode === 'full' || mode === 'xray';
    this.floor1Group.visible = true;
    this.floor2Group.visible = mode !== 'floor1';
    this.roofGroup.visible = mode === 'full';
    this.tunnelsGroup.visible = true;
    this.seedsGroup.visible = true;

    for (const m of this.wallMaterials) {
      m.transparent = xray;
      m.opacity = xray ? 0.16 : 1.0;
      m.depthWrite = !xray;
      m.needsUpdate = true;
    }
  }
}

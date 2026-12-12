import * as THREE from 'three';
import { BUILDING_LIST, CLASSROOMS } from '../data/academyData';
import { BuildingId, ClassroomId } from '../types/academy';
import {
  createGrassTexture,
  createPlazaTexture,
  createRoadTexture,
  createSignTexture,
} from './textures';

export interface ColliderCircle {
  x: number;
  z: number;
  radius: number;
}

export interface BuildingPortal {
  id: BuildingId;
  name: string;
  subtitle: string;
  portalPos: THREE.Vector3;
  portalRadius: number;
  ringMesh: THREE.Mesh;
}

export interface AnimatedWorldActors {
  trainCars: THREE.Group[];
  steamPuffs: THREE.Mesh[];
  butterflies: THREE.Group[];
  fishList: THREE.Group[];
  turtles: THREE.Group[];
  pinwheels: THREE.Group[];
  floatingOrnaments: THREE.Object3D[];
  fountainDrops: THREE.Mesh[];
  portalRings: THREE.Mesh[];
  districtBeacon: THREE.Mesh;
}

export interface WorldBuildResult {
  colliders: ColliderCircle[];
  portals: BuildingPortal[];
  clickableMeshes: THREE.Object3D[];
  signRefreshers: (() => void)[];
  actors: AnimatedWorldActors;
}

export function buildAcademyWorld(
  scene: THREE.Scene,
  maxAnisotropy: number,
  studentClassroom: ClassroomId
): WorldBuildResult {
  const colliders: ColliderCircle[] = [];
  const portals: BuildingPortal[] = [];
  const clickableMeshes: THREE.Object3D[] = [];
  const signRefreshers: (() => void)[] = [];
  const floatingOrnaments: THREE.Object3D[] = [];
  const butterflies: THREE.Group[] = [];
  const fishList: THREE.Group[] = [];
  const turtles: THREE.Group[] = [];
  const pinwheels: THREE.Group[] = [];
  const fountainDrops: THREE.Mesh[] = [];
  const portalRings: THREE.Mesh[] = [];

  // 1. Ground & Horizon Perimeter Hills
  const grassTex = createGrassTexture(maxAnisotropy);
  const groundMat = new THREE.MeshStandardMaterial({
    map: grassTex,
    roughness: 0.92,
    metalness: 0.0,
  });
  const ground = new THREE.Mesh(new THREE.CircleGeometry(145, 64), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // Rolling horizon hills around perimeter (radius 95..125)
  const hillMat = new THREE.MeshStandardMaterial({
    color: 0x56b847,
    roughness: 0.9,
    metalness: 0.0,
  });
  for (let i = 0; i < 20; i++) {
    const angle = (i / 20) * Math.PI * 2;
    const dist = 102 + (i % 3) * 8;
    const hill = new THREE.Mesh(
      new THREE.SphereGeometry(18 + (i % 4) * 5, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5),
      hillMat
    );
    hill.position.set(Math.cos(angle) * dist, -1.5, Math.sin(angle) * dist);
    hill.scale.set(1.4, 0.55, 1.2);
    hill.receiveShadow = true;
    scene.add(hill);
  }

  // 2. Central Cobblestone Plaza & Radial Avenues
  const plazaTex = createPlazaTexture(maxAnisotropy);
  const plazaMat = new THREE.MeshStandardMaterial({
    map: plazaTex,
    roughness: 0.82,
    metalness: 0.04,
  });
  const plaza = new THREE.Mesh(new THREE.CylinderGeometry(18, 18.4, 0.14, 48), plazaMat);
  plaza.position.y = 0.07;
  plaza.receiveShadow = true;
  scene.add(plaza);

  const roadTex = createRoadTexture(maxAnisotropy);
  const roadMat = new THREE.MeshStandardMaterial({
    map: roadTex,
    roughness: 0.78,
    metalness: 0.06,
  });

  // 4 cardinal/diagonal streets connecting central plaza to buildings and neighborhoods
  const addRoad = (x: number, z: number, length: number, width: number, rotY: number) => {
    const road = new THREE.Mesh(new THREE.BoxGeometry(width, 0.08, length), roadMat);
    road.position.set(x, 0.04, z);
    road.rotation.y = rotY;
    road.receiveShadow = true;
    scene.add(road);
  };

  addRoad(0, 0, 92, 6.2, 0); // North-South Avenue
  addRoad(0, 0, 92, 6.2, Math.PI / 2); // East-West Avenue
  addRoad(0, 0, 102, 5.2, Math.PI / 4); // Diagonal NE-SW
  addRoad(0, 0, 102, 5.2, -Math.PI / 4); // Diagonal NW-SE

  // 3. Central Fountain (South-East side of central plaza at (0, 10))
  const fountainGroup = new THREE.Group();
  fountainGroup.position.set(0, 0, 11.5);
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.7, metalness: 0.08 });
  const waterMat = new THREE.MeshPhysicalMaterial({
    color: 0x38bdf8,
    roughness: 0.15,
    metalness: 0.1,
    transparent: true,
    opacity: 0.85,
  });
  const basin = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.5, 0.7, 24), stoneMat);
  basin.position.y = 0.35;
  basin.castShadow = true;
  basin.receiveShadow = true;
  const waterPool = new THREE.Mesh(new THREE.CylinderGeometry(2.85, 2.85, 0.52, 24), waterMat);
  waterPool.position.y = 0.38;
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.65, 2.2, 16), stoneMat);
  pillar.position.y = 1.1;
  const topBowl = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 0.5, 0.45, 20), stoneMat);
  topBowl.position.y = 2.1;
  fountainGroup.add(basin, waterPool, pillar, topBowl);

  const dropMat = new THREE.MeshStandardMaterial({ color: 0x7dd3fc, emissive: 0x0284c7, emissiveIntensity: 0.25, roughness: 0.2 });
  for (let i = 0; i < 8; i++) {
    const drop = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), dropMat);
    drop.userData.phase = (i / 8) * Math.PI * 2;
    drop.userData.angle = (i / 8) * Math.PI * 2;
    fountainGroup.add(drop);
    fountainDrops.push(drop);
  }
  scene.add(fountainGroup);
  colliders.push({ x: 0, z: 11.5, radius: 3.6 });

  // Helper to attach sign board and glowing portal ring in front of each building
  const registerBuilding = (
    id: BuildingId,
    name: string,
    subtitle: string,
    group: THREE.Group,
    bx: number,
    bz: number,
    colliderRadius: number,
    portalOffset: [number, number],
    signY: number,
    signColor: string,
    accentColor: string
  ) => {
    group.position.set(bx, 0, bz);
    scene.add(group);
    colliders.push({ x: bx, z: bz, radius: colliderRadius });

    // Overhead / front Arabic sign board
    const { texture: signTex, redraw } = createSignTexture(
      name,
      subtitle,
      signColor,
      accentColor,
      maxAnisotropy
    );
    signRefreshers.push(redraw);
    const signMat = new THREE.MeshStandardMaterial({
      map: signTex,
      roughness: 0.45,
      metalness: 0.1,
    });
    const signBoard = new THREE.Mesh(new THREE.BoxGeometry(6.2, 2.2, 0.28), signMat);
    signBoard.position.set(0, signY, colliderRadius * 0.55);
    signBoard.castShadow = true;
    group.add(signBoard);

    // Clickable invisible proxy covering building for easy 3D tap/click
    const hitProxy = new THREE.Mesh(
      new THREE.CylinderGeometry(colliderRadius + 1.5, colliderRadius + 1.5, signY + 3, 12),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitProxy.position.set(0, (signY + 3) / 2, 0);
    hitProxy.userData.buildingId = id;
    group.add(hitProxy);
    clickableMeshes.push(hitProxy);

    // Glowing ground portal ring in front of the building entrance
    const px = bx + portalOffset[0];
    const pz = bz + portalOffset[1];
    const ringGeo = new THREE.RingGeometry(1.75, 2.35, 32);
    const ringMat = new THREE.MeshBasicMaterial({
      color: accentColor,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.set(px, 0.16, pz);
    ringMesh.userData.buildingId = id;
    scene.add(ringMesh);
    portalRings.push(ringMesh);
    clickableMeshes.push(ringMesh);

    portals.push({
      id,
      name,
      subtitle,
      portalPos: new THREE.Vector3(px, 0, pz),
      portalRadius: 3.1,
      ringMesh,
    });
  };

  // =========================================================================
  // 4. THE 6 EDUCATIONAL BUILDINGS (Composite Multi-Part Models)
  // =========================================================================

  // 4.1 قلعة أكاديمية الأسطورة (Central Legend Castle at 0, -4)
  {
    const castle = new THREE.Group();
    const wallMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.72, metalness: 0.05 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.38, metalness: 0.35 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.45, metalness: 0.15 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.22, metalness: 0.78 });
    const gateMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.75 });

    const basePlinth = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.8, 10.5), stoneMat);
    basePlinth.position.y = 0.4;
    basePlinth.receiveShadow = true;
    castle.add(basePlinth);

    const keep = new THREE.Mesh(new THREE.BoxGeometry(8.2, 6.2, 7.2), wallMat);
    keep.position.y = 3.5;
    keep.castShadow = true;
    keep.receiveShadow = true;
    castle.add(keep);

    const centerTower = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.3, 4.5, 16), wallMat);
    centerTower.position.set(0, 8.6, 0);
    centerTower.castShadow = true;
    castle.add(centerTower);

    const centerCone = new THREE.Mesh(new THREE.ConeGeometry(2.55, 3.4, 16), roofMat);
    centerCone.position.set(0, 12.4, 0);
    centerCone.castShadow = true;
    castle.add(centerCone);

    // Corner turrets (4)
    const turretOffsets: [number, number][] = [
      [-4.2, -3.6],
      [4.2, -3.6],
      [-4.2, 3.6],
      [4.2, 3.6],
    ];
    for (const [tx, tz] of turretOffsets) {
      const turret = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.3, 7.6, 14), wallMat);
      turret.position.set(tx, 3.8, tz);
      turret.castShadow = true;
      const cone = new THREE.Mesh(new THREE.ConeGeometry(1.5, 2.6, 14), roofMat);
      cone.position.set(tx, 8.9, tz);
      cone.castShadow = true;
      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 10), goldMat);
      finial.position.set(tx, 10.3, tz);
      castle.add(turret, cone, finial);
    }

    // Grand Arched Gate
    const gateFrame = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.8, 0.8), trimMat);
    gateFrame.position.set(0, 2.3, 3.65);
    const gateDoor = new THREE.Mesh(new THREE.BoxGeometry(2.4, 3.2, 0.9), gateMat);
    gateDoor.position.set(0, 2.0, 3.7);
    castle.add(gateFrame, gateDoor);

    // Floating rotating golden legend star
    const starCrest = new THREE.Mesh(new THREE.OctahedronGeometry(0.95, 0), goldMat);
    starCrest.position.set(0, 15.1, 0);
    castle.add(starCrest);
    floatingOrnaments.push(starCrest);

    const info = BUILDING_LIST.find((b) => b.id === 'castle')!;
    registerBuilding('castle', info.name, info.subtitle, castle, 0, -4, 6.2, [0, 7.6], 7.4, '#1E293B', '#FACC15');
  }

  // 4.2 برج اللغات (Languages Tower at -26, -10)
  {
    const tower = new THREE.Group();
    const blueWall = new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.62, metalness: 0.08 });
    const creamMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.7, metalness: 0.04 });
    const accentGold = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.25, metalness: 0.65 });

    const tier1 = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 4.1, 4.2, 8), creamMat);
    tier1.position.y = 2.1;
    tier1.castShadow = true;
    const tier2 = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 3.2, 4.0, 8), blueWall);
    tier2.position.y = 6.2;
    tier2.castShadow = true;
    const tier3 = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.4, 3.2, 8), creamMat);
    tier3.position.y = 9.8;
    tier3.castShadow = true;
    const spire = new THREE.Mesh(new THREE.ConeGeometry(2.5, 3.0, 8), accentGold);
    spire.position.y = 12.9;
    spire.castShadow = true;
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.8, 2.6, 0.5), accentGold);
    door.position.set(0, 1.3, 3.85);
    tower.add(tier1, tier2, tier3, spire, door);

    // Floating ABC Cube Orbit
    const cube = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.4, 1.4), blueWall);
    cube.position.set(0, 15.6, 0);
    tower.add(cube);
    floatingOrnaments.push(cube);

    const info = BUILDING_LIST.find((b) => b.id === 'languages_tower')!;
    registerBuilding('languages_tower', info.name, info.subtitle, tower, -26, -10, 4.6, [0, 6.4], 6.4, '#1E3A8A', '#60A5FA');
  }

  // 4.3 بيت القراءة (Reading House - نور البيان at 26, -10)
  {
    const house = new THREE.Group();
    const warmWall = new THREE.MeshStandardMaterial({ color: 0xffedd5, roughness: 0.72 });
    const roofTile = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.55 });
    const bookCover = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.4 });
    const pageMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });

    const body = new THREE.Mesh(new THREE.BoxGeometry(7.2, 4.6, 6.0), warmWall);
    body.position.y = 2.3;
    body.castShadow = true;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(5.8, 3.2, 4), roofTile);
    roof.position.y = 6.2;
    roof.rotation.y = Math.PI / 4;
    roof.castShadow = true;
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.9, 2.8, 0.4), roofTile);
    door.position.set(0, 1.4, 3.05);

    // Giant open book ornament on top
    const bookGroup = new THREE.Group();
    bookGroup.position.set(0, 8.6, 0);
    const leftPage = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.25, 2.2), pageMat);
    leftPage.position.set(-0.85, 0.2, 0);
    leftPage.rotation.z = 0.28;
    const rightPage = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.25, 2.2), pageMat);
    rightPage.position.set(0.85, 0.2, 0);
    rightPage.rotation.z = -0.28;
    const spine = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.16, 2.4), bookCover);
    bookGroup.add(spine, leftPage, rightPage);
    floatingOrnaments.push(bookGroup);

    house.add(body, roof, door, bookGroup);
    const info = BUILDING_LIST.find((b) => b.id === 'reading_house')!;
    registerBuilding('reading_house', info.name, info.subtitle, house, 26, -10, 4.6, [0, 6.2], 5.4, '#7C2D12', '#FDBA74');
  }

  // 4.4 قبة النور (Dome of Light - القرآن الكريم at 0, -34)
  {
    const domeGroup = new THREE.Group();
    const marbleMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.65, metalness: 0.06 });
    const tealDomeMat = new THREE.MeshStandardMaterial({ color: 0x0d9488, roughness: 0.35, metalness: 0.25 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.2, metalness: 0.8 });

    const base = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 6.0, 0.8, 24), marbleMat);
    base.position.y = 0.4;
    base.receiveShadow = true;
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 4.6, 4.2, 20), marbleMat);
    drum.position.y = 2.9;
    drum.castShadow = true;
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(4.45, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.55),
      tealDomeMat
    );
    dome.position.y = 4.9;
    dome.castShadow = true;

    // Pillars around entrance
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 4.2, 12), marbleMat);
      col.position.set(Math.cos(a) * 5.0, 2.9, Math.sin(a) * 5.0);
      col.castShadow = true;
      domeGroup.add(col);
    }

    // Golden Crescent Finial
    const finialShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 1.5, 10), goldMat);
    finialShaft.position.y = 9.9;
    const crescent = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.12, 8, 18, Math.PI * 1.4), goldMat);
    crescent.position.y = 11.1;
    crescent.rotation.z = Math.PI * 0.8;
    floatingOrnaments.push(crescent);

    domeGroup.add(base, drum, dome, finialShaft, crescent);
    const info = BUILDING_LIST.find((b) => b.id === 'dome_of_light')!;
    registerBuilding('dome_of_light', info.name, info.subtitle, domeGroup, 0, -34, 5.8, [0, 7.4], 6.4, '#134E4A', '#5EEAD4');
  }

  // 4.5 مدينة الأرقام (Numbers City at -26, 18)
  {
    const mathGroup = new THREE.Group();
    const purpleMat = new THREE.MeshStandardMaterial({ color: 0x7c3aed, roughness: 0.45, metalness: 0.12 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.7 });
    const beadColors = [0xf43f5e, 0xf59e0b, 0x10b981, 0x3b82f6];

    const hall = new THREE.Mesh(new THREE.BoxGeometry(7.2, 4.4, 5.8), whiteMat);
    hall.position.y = 2.2;
    hall.castShadow = true;
    const roofBlock = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.9, 6.4), purpleMat);
    roofBlock.position.y = 4.8;
    roofBlock.castShadow = true;

    // Giant abacus arch on roof
    const leftPost = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 3.2, 10), purpleMat);
    leftPost.position.set(-2.2, 6.6, 0);
    const rightPost = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 3.2, 10), purpleMat);
    rightPost.position.set(2.2, 6.6, 0);
    const topBar = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 4.8, 10), purpleMat);
    topBar.rotation.z = Math.PI / 2;
    topBar.position.set(0, 7.9, 0);
    mathGroup.add(hall, roofBlock, leftPost, rightPost, topBar);

    beadColors.forEach((c, idx) => {
      const bead = new THREE.Mesh(
        new THREE.SphereGeometry(0.45, 14, 14),
        new THREE.MeshStandardMaterial({ color: c, roughness: 0.3, metalness: 0.2 })
      );
      bead.position.set(-1.35 + idx * 0.9, 7.9, 0);
      mathGroup.add(bead);
    });

    const floatingCube = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.85, 0),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.25, metalness: 0.65 })
    );
    floatingCube.position.set(0, 9.6, 0);
    mathGroup.add(floatingCube);
    floatingOrnaments.push(floatingCube);

    const info = BUILDING_LIST.find((b) => b.id === 'numbers_city')!;
    registerBuilding('numbers_city', info.name, info.subtitle, mathGroup, -26, 18, 4.6, [0, 6.2], 5.6, '#4C1D95', '#C4B5FD');
  }

  // 4.6 ساحة الأبطال (Heroes Arena at 26, 18)
  {
    const arena = new THREE.Group();
    const pinkMat = new THREE.MeshStandardMaterial({ color: 0xdb2777, roughness: 0.45, metalness: 0.15 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.2, metalness: 0.8 });
    const stageMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.65 });

    const stage = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 5.6, 0.9, 24), stageMat);
    stage.position.y = 0.45;
    stage.receiveShadow = true;

    const arch = new THREE.Mesh(new THREE.TorusGeometry(3.8, 0.45, 12, 28, Math.PI), pinkMat);
    arch.position.set(0, 1.0, -1.0);
    arch.castShadow = true;

    const podiumCenter = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.6, 1.8), goldMat);
    podiumCenter.position.set(0, 1.4, -0.5);
    const trophyCup = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.4, 1.3, 14), goldMat);
    trophyCup.position.set(0, 3.0, -0.5);
    floatingOrnaments.push(trophyCup);

    arena.add(stage, arch, podiumCenter, trophyCup);
    const info = BUILDING_LIST.find((b) => b.id === 'heroes_arena')!;
    registerBuilding('heroes_arena', info.name, info.subtitle, arena, 26, 18, 4.8, [0, 6.2], 5.8, '#831843', '#F9A8D4');
  }

  // =========================================================================
  // 5. THE 4 DISTINCT NEIGHBORHOODS
  // =========================================================================

  // Beacon ring highlighting the child's own classroom neighborhood
  const beaconPos = CLASSROOMS[studentClassroom].spawnPos;
  const districtBeacon = new THREE.Mesh(
    new THREE.RingGeometry(10.5, 12.0, 48),
    new THREE.MeshBasicMaterial({
      color: CLASSROOMS[studentClassroom].primaryColor,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.45,
    })
  );
  districtBeacon.rotation.x = -Math.PI / 2;
  districtBeacon.position.set(beaconPos[0] * 1.65, 0.14, beaconPos[1] * 1.65);
  scene.add(districtBeacon);

  // 5.1 حي العسل (NE: ~38, -38) — Yellow/Gold Beehives, Honey River, Giant Flowers & Butterflies
  {
    const honeyMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.25, metalness: 0.2 });
    const combMat = new THREE.MeshStandardMaterial({ color: 0xfde047, roughness: 0.55 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.8 });

    // Flowing Honey River strip
    const river = new THREE.Mesh(new THREE.PlaneGeometry(18, 6.5), honeyMat);
    river.rotation.x = -Math.PI / 2;
    river.rotation.z = Math.PI / 5;
    river.position.set(38, 0.06, -34);
    scene.add(river);

    // Wooden bridge over honey river
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.45, 7.6), woodMat);
    bridge.position.set(38, 0.38, -34);
    bridge.rotation.y = Math.PI / 5;
    bridge.castShadow = true;
    scene.add(bridge);

    // 3 Hexagonal Beehive Cottages
    const hiveLocations: [number, number, number][] = [
      [34, -44, 1.1],
      [44, -42, 0.9],
      [44, -27, 1.0],
    ];
    hiveLocations.forEach(([hx, hz, sc]) => {
      const hive = new THREE.Group();
      for (let tier = 0; tier < 3; tier++) {
        const ring = new THREE.Mesh(
          new THREE.CylinderGeometry((2.4 - tier * 0.45) * sc, (2.6 - tier * 0.45) * sc, 1.1 * sc, 6),
          tier % 2 === 0 ? combMat : honeyMat
        );
        ring.position.y = (0.55 + tier * 1.0) * sc;
        ring.castShadow = true;
        hive.add(ring);
      }
      const cap = new THREE.Mesh(new THREE.ConeGeometry(1.7 * sc, 1.4 * sc, 6), honeyMat);
      cap.position.y = 3.8 * sc;
      hive.add(cap);
      hive.position.set(hx, 0, hz);
      scene.add(hive);
      colliders.push({ x: hx, z: hz, radius: 2.7 * sc });
    });

    // Giant Flowers & Butterflies
    const petalColors = [0xf43f5e, 0xfb923c, 0xfacc15, 0xec4899];
    for (let i = 0; i < 6; i++) {
      const fx = 30 + (i % 3) * 7;
      const fz = -28 - Math.floor(i / 3) * 14;
      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.12, 0.14, 1.8, 8),
        new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.8 })
      );
      stem.position.set(fx, 0.9, fz);
      const blossom = new THREE.Mesh(
        new THREE.CylinderGeometry(0.95, 0.3, 0.35, 7),
        new THREE.MeshStandardMaterial({ color: petalColors[i % petalColors.length], roughness: 0.5 })
      );
      blossom.position.set(fx, 1.85, fz);
      scene.add(stem, blossom);

      // Fluttering Butterfly
      const bfly = new THREE.Group();
      const wingMat = new THREE.MeshStandardMaterial({ color: 0xfde047, roughness: 0.4, side: THREE.DoubleSide });
      const wL = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.45), wingMat);
      wL.position.x = -0.3;
      const wR = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.45), wingMat);
      wR.position.x = 0.3;
      bfly.add(wL, wR);
      bfly.position.set(fx, 3.2 + (i % 2) * 0.6, fz);
      bfly.userData.basePos = bfly.position.clone();
      bfly.userData.phase = i * 1.1;
      scene.add(bfly);
      butterflies.push(bfly);
    }
  }

  // 5.2 حي المحيط (NW: ~-38, -38) — Turquoise Lagoon, Sea-Shell Houses, Coral, Fish, Turtles & Submarine
  {
    const lagoonMat = new THREE.MeshPhysicalMaterial({
      color: 0x06b6d4,
      roughness: 0.15,
      metalness: 0.1,
      transparent: true,
      opacity: 0.85,
    });
    const lagoon = new THREE.Mesh(new THREE.CircleGeometry(11.5, 32), lagoonMat);
    lagoon.rotation.x = -Math.PI / 2;
    lagoon.position.set(-38, 0.06, -38);
    scene.add(lagoon);

    // Docked Submarine (غواصة)
    const subGroup = new THREE.Group();
    const subYellow = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.32, metalness: 0.35 });
    const subTeal = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.4, metalness: 0.3 });
    const hull = new THREE.Mesh(new THREE.CapsuleGeometry(1.3, 3.4, 8, 16), subYellow);
    hull.rotation.z = Math.PI / 2;
    hull.castShadow = true;
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.65, 1.3, 12), subTeal);
    tower.position.set(0, 1.25, 0);
    const periscope = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.1, 8), subTeal);
    periscope.position.set(0.2, 2.2, 0);
    const windowDisc = new THREE.Mesh(new THREE.SphereGeometry(0.38, 12, 12), subTeal);
    windowDisc.position.set(-1.1, 0.1, 1.12);
    subGroup.add(hull, tower, periscope, windowDisc);
    subGroup.position.set(-37, 0.9, -37);
    subGroup.rotation.y = Math.PI / 6;
    scene.add(subGroup);
    floatingOrnaments.push(subGroup);

    // Sea-Shell Houses & Coral Spires
    const shellPositions: [number, number][] = [
      [-48, -32],
      [-31, -48],
    ];
    shellPositions.forEach(([sx, sz]) => {
      const shell = new THREE.Group();
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(2.6, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.52),
        new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.45, metalness: 0.15 })
      );
      dome.castShadow = true;
      const archDoor = new THREE.Mesh(
        new THREE.BoxGeometry(1.4, 1.8, 0.5),
        new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.6 })
      );
      archDoor.position.set(0, 0.9, 2.3);
      shell.add(dome, archDoor);
      shell.position.set(sx, 0, sz);
      scene.add(shell);
      colliders.push({ x: sx, z: sz, radius: 2.8 });
    });

    // Coral & Swimming Fish / Sea Turtle
    const coralColors = [0xf472b6, 0xfb7185, 0x2dd4bf, 0xa78bfa];
    for (let i = 0; i < 6; i++) {
      const angle = (i / 6) * Math.PI * 2;
      const coral = new THREE.Mesh(
        new THREE.ConeGeometry(0.65, 2.2 + (i % 2) * 0.8, 7),
        new THREE.MeshStandardMaterial({ color: coralColors[i % coralColors.length], roughness: 0.65 })
      );
      coral.position.set(-38 + Math.cos(angle) * 10.5, 1.1, -38 + Math.sin(angle) * 10.5);
      scene.add(coral);
    }

    // Fish & Sea Turtles circling lagoon
    for (let i = 0; i < 4; i++) {
      const fish = new THREE.Group();
      const fBody = new THREE.Mesh(
        new THREE.SphereGeometry(0.45, 10, 10),
        new THREE.MeshStandardMaterial({ color: i % 2 === 0 ? 0xf97316 : 0x38bdf8, roughness: 0.35 })
      );
      fBody.scale.set(1.5, 0.9, 0.7);
      const tail = new THREE.Mesh(
        new THREE.ConeGeometry(0.32, 0.55, 6),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 })
      );
      tail.rotation.z = -Math.PI / 2;
      tail.position.x = -0.75;
      fish.add(fBody, tail);
      fish.userData.orbitRadius = 6 + (i % 2) * 2.5;
      fish.userData.phase = (i / 4) * Math.PI * 2;
      fish.position.set(-38, 0.55, -38);
      scene.add(fish);
      fishList.push(fish);
    }

    const turtle = new THREE.Group();
    const shell = new THREE.Mesh(
      new THREE.SphereGeometry(0.75, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
      new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.65 })
    );
    const tHead = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 10, 10),
      new THREE.MeshStandardMaterial({ color: 0x6ee7b7, roughness: 0.7 })
    );
    tHead.position.set(0.85, 0.2, 0);
    turtle.add(shell, tHead);
    turtle.userData.phase = 0;
    turtle.position.set(-38, 0.2, -38);
    scene.add(turtle);
    turtles.push(turtle);
  }

  // 5.3 مملكة المرح (SW: ~-38, 38) — Purple/Pink/Gold Castle, Carousel Pinwheels & Playground
  {
    const purpleMat = new THREE.MeshStandardMaterial({ color: 0x9333ea, roughness: 0.45 });
    const pinkMat = new THREE.MeshStandardMaterial({ color: 0xec4899, roughness: 0.45 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.25, metalness: 0.7 });

    const funPavilion = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 4.8, 0.6, 18), pinkMat);
    base.position.y = 0.3;
    const canopy = new THREE.Mesh(new THREE.ConeGeometry(4.6, 2.8, 12), purpleMat);
    canopy.position.y = 5.0;
    canopy.castShadow = true;
    const centerPole = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.5, 4.4, 12), goldMat);
    centerPole.position.y = 2.4;
    funPavilion.add(base, canopy, centerPole);

    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 3.6, 8), goldMat);
      pole.position.set(Math.cos(a) * 3.1, 2.1, Math.sin(a) * 3.1);
      const seat = new THREE.Mesh(new THREE.SphereGeometry(0.45, 10, 10), i % 2 === 0 ? pinkMat : goldMat);
      seat.position.set(Math.cos(a) * 3.1, 1.3, Math.sin(a) * 3.1);
      funPavilion.add(pole, seat);
    }
    funPavilion.position.set(-38, 0, 38);
    scene.add(funPavilion);
    pinwheels.push(funPavilion);
    colliders.push({ x: -38, z: 38, radius: 4.9 });

    // Colorful Play Arches
    for (let i = 0; i < 3; i++) {
      const arch = new THREE.Mesh(
        new THREE.TorusGeometry(2.0, 0.28, 10, 20, Math.PI),
        i === 0 ? pinkMat : i === 1 ? purpleMat : goldMat
      );
      arch.position.set(-46 + i * 3.5, 0, 29);
      arch.rotation.y = Math.PI / 4;
      scene.add(arch);
    }
  }

  // 5.4 حي القطار + السكة الحديدية + القطار المتحرك (SE: ~38, 38 + Full Loop Track)
  const trainCars: THREE.Group[] = [];
  const steamPuffs: THREE.Mesh[] = [];

  {
    const orangeMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.42, metalness: 0.15 });
    const blueMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.45, metalness: 0.15 });
    const railMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.25, metalness: 0.85 });
    const sleeperMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85 });

    // Train Station Pavilion at (38, 38)
    const station = new THREE.Group();
    const platform = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.65, 5.2), stoneMat);
    platform.position.y = 0.32;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(5.6, 3.4, 3.4), orangeMat);
    cabin.position.set(0, 2.2, -0.5);
    cabin.castShadow = true;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.5, 5.4), blueMat);
    roof.position.set(0, 4.1, 0);
    roof.castShadow = true;
    station.add(platform, cabin, roof);
    station.position.set(36, 0, 36);
    station.rotation.y = -Math.PI / 4;
    scene.add(station);
    colliders.push({ x: 36, z: 36, radius: 4.5 });

    // Full Circular Railway Track around the inner city (radius = 46)
    const trackRadius = 46;
    const innerRail = new THREE.Mesh(new THREE.TorusGeometry(trackRadius - 0.65, 0.09, 8, 128), railMat);
    innerRail.rotation.x = Math.PI / 2;
    innerRail.position.y = 0.18;
    const outerRail = new THREE.Mesh(new THREE.TorusGeometry(trackRadius + 0.65, 0.09, 8, 128), railMat);
    outerRail.rotation.x = Math.PI / 2;
    outerRail.position.y = 0.18;
    scene.add(innerRail, outerRail);

    // Instanced wooden sleepers along track
    const sleeperCount = 140;
    const sleeperGeo = new THREE.BoxGeometry(2.1, 0.1, 0.32);
    const sleeperInst = new THREE.InstancedMesh(sleeperGeo, sleeperMat, sleeperCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < sleeperCount; i++) {
      const a = (i / sleeperCount) * Math.PI * 2;
      dummy.position.set(Math.cos(a) * trackRadius, 0.08, Math.sin(a) * trackRadius);
      dummy.rotation.set(0, -a, 0);
      dummy.updateMatrix();
      sleeperInst.setMatrixAt(i, dummy.matrix);
    }
    sleeperInst.instanceMatrix.needsUpdate = true;
    sleeperInst.computeBoundingSphere();
    scene.add(sleeperInst);

    // Animated 3D Train (Locomotive + 2 Passenger Carriages)
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.6 });
    const windowMat = new THREE.MeshStandardMaterial({ color: 0xe0f2fe, roughness: 0.2, metalness: 0.1 });

    // Locomotive
    const loco = new THREE.Group();
    const boiler = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 3.2, 14), orangeMat);
    boiler.rotation.x = Math.PI / 2;
    boiler.position.set(0, 1.35, 0.3);
    boiler.castShadow = true;
    const cab = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.4, 1.9), blueMat);
    cab.position.set(0, 1.65, -1.5);
    cab.castShadow = true;
    const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.2, 1.1, 10), wheelMat);
    chimney.position.set(0, 2.5, 1.3);
    const frontLight = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 10, 10),
      new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 0.8 })
    );
    frontLight.position.set(0, 1.35, 1.95);
    loco.add(boiler, cab, chimney, frontLight);
    for (const wz of [-1.4, 0, 1.2]) {
      for (const wx of [-0.95, 0.95]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.2, 12), wheelMat);
        w.rotation.z = Math.PI / 2;
        w.position.set(wx, 0.42, wz);
        loco.add(w);
      }
    }
    scene.add(loco);
    trainCars.push(loco);

    // 2 Passenger Carriages
    for (let c = 0; c < 2; c++) {
      const car = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(2.0, 2.0, 3.6),
        c === 0 ? blueMat : orangeMat
      );
      body.position.y = 1.45;
      body.castShadow = true;
      const roof = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.25, 3.8), stoneMat);
      roof.position.y = 2.55;
      const win = new THREE.Mesh(new THREE.BoxGeometry(2.06, 0.75, 2.6), windowMat);
      win.position.y = 1.65;
      car.add(body, roof, win);
      for (const wz of [-1.1, 1.1]) {
        for (const wx of [-0.95, 0.95]) {
          const w = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.2, 12), wheelMat);
          w.rotation.z = Math.PI / 2;
          w.position.set(wx, 0.38, wz);
          car.add(w);
        }
      }
      scene.add(car);
      trainCars.push(car);
    }

    // Steam Puffs attached above chimney
    const steamMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.9,
      transparent: true,
      opacity: 0.75,
    });
    for (let s = 0; s < 5; s++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 10), steamMat);
      puff.userData.offset = s / 5;
      loco.add(puff);
      steamPuffs.push(puff);
    }
  }

  // 6. Instanced Trees & Street Lamps
  {
    const treeCount = 72;
    const trunkGeo = new THREE.CylinderGeometry(0.28, 0.4, 2.2, 8);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.88 });
    const crownGeo = new THREE.ConeGeometry(1.8, 3.6, 9);
    const crownMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.78 });

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
    const crowns = new THREE.InstancedMesh(crownGeo, crownMat, treeCount);
    trunks.castShadow = true;
    crowns.castShadow = true;

    const dummy = new THREE.Object3D();
    const tint = new THREE.Color();
    for (let i = 0; i < treeCount; i++) {
      const ring = i < 48 ? 64 + (i % 3) * 6 : 20 + (i % 4) * 5;
      const angle = (i / (i < 48 ? 48 : 24)) * Math.PI * 2 + (i % 2) * 0.14;
      const tx = Math.cos(angle) * ring;
      const tz = Math.sin(angle) * ring;
      const scale = 0.85 + ((i * 17) % 30) / 100;

      dummy.position.set(tx, 1.1 * scale, tz);
      dummy.scale.setScalar(scale);
      dummy.rotation.y = i * 0.7;
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);

      dummy.position.set(tx, 3.4 * scale, tz);
      dummy.updateMatrix();
      crowns.setMatrixAt(i, dummy.matrix);

      tint.setHSL(0.34 + ((i % 5) - 2) * 0.015, 0.65, 0.45 + (i % 3) * 0.04);
      crowns.setColorAt(i, tint);
    }
    trunks.instanceMatrix.needsUpdate = true;
    crowns.instanceMatrix.needsUpdate = true;
    if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
    trunks.computeBoundingSphere();
    crowns.computeBoundingSphere();
    scene.add(trunks, crowns);
  }

  return {
    colliders,
    portals,
    clickableMeshes,
    signRefreshers,
    actors: {
      trainCars,
      steamPuffs,
      butterflies,
      fishList,
      turtles,
      pinwheels,
      floatingOrnaments,
      fountainDrops,
      portalRings,
      districtBeacon,
    },
  };
}

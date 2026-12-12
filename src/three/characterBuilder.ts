import * as THREE from 'three';
import { AvatarConfig } from '../types/academy';
import { createContactShadowTexture } from './textures';

export interface CharacterRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  headGroup: THREE.Group;
  outfitMeshes: THREE.Mesh[];
  hairMeshes: THREE.Mesh[];
  headwearMeshes: THREE.Mesh[];
  backpackMesh: THREE.Mesh;
  boyCapGroup: THREE.Group;
  girlAccessoryGroup: THREE.Group;
  skirtMesh: THREE.Mesh;
  updateAppearance: (config: AvatarConfig) => void;
  animate: (dt: number, elapsed: number, isMoving: boolean, isCelebrating: boolean) => void;
}

export function createCharacterRig(initialConfig: AvatarConfig): CharacterRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  // Soft contact shadow grounded at y = 0.02
  const shadowGeo = new THREE.PlaneGeometry(1.5, 1.5);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: createContactShadowTexture(),
    transparent: true,
    depthWrite: false,
    opacity: 0.75,
  });
  const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.02;
  root.add(shadowPlane);

  // Materials
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xf4c7a1,
    roughness: 0.75,
    metalness: 0.02,
  });
  const outfitMat = new THREE.MeshStandardMaterial({
    color: initialConfig.outfitColor,
    roughness: 0.68,
    metalness: 0.05,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.78,
    metalness: 0.04,
  });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.45,
    metalness: 0.1,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: initialConfig.hairColor,
    roughness: 0.85,
    metalness: 0.02,
  });
  const headwearMat = new THREE.MeshStandardMaterial({
    color: initialConfig.headwearColor,
    roughness: 0.55,
    metalness: 0.08,
  });
  const backpackMat = new THREE.MeshStandardMaterial({
    color: initialConfig.backpackColor,
    roughness: 0.6,
    metalness: 0.1,
  });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.25,
    metalness: 0.1,
  });
  const cheekMat = new THREE.MeshStandardMaterial({
    color: 0xfb7185,
    roughness: 0.7,
    metalness: 0,
  });

  const outfitMeshes: THREE.Mesh[] = [];
  const hairMeshes: THREE.Mesh[] = [];
  const headwearMeshes: THREE.Mesh[] = [];

  // Legs (hip pivot at y = 0.72)
  const buildLeg = (xOffset: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(xOffset, 0.72, 0);

    const legGeo = new THREE.CylinderGeometry(0.14, 0.12, 0.58, 12);
    const leg = new THREE.Mesh(legGeo, pantsMat);
    leg.position.y = -0.32;
    leg.castShadow = true;
    pivot.add(leg);

    const shoeGeo = new THREE.BoxGeometry(0.26, 0.18, 0.4);
    const shoe = new THREE.Mesh(shoeGeo, shoeMat);
    shoe.position.set(0, -0.63, 0.06);
    shoe.castShadow = true;
    pivot.add(shoe);

    bodyGroup.add(pivot);
    return pivot;
  };

  const leftLegPivot = buildLeg(-0.2);
  const rightLegPivot = buildLeg(0.2);

  // Torso (y = 0.74 to 1.48)
  const torsoGeo = new THREE.CylinderGeometry(0.34, 0.38, 0.78, 16);
  const torsoMesh = new THREE.Mesh(torsoGeo, outfitMat);
  torsoMesh.position.y = 1.12;
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  bodyGroup.add(torsoMesh);
  outfitMeshes.push(torsoMesh);

  // Collar detail
  const collarGeo = new THREE.TorusGeometry(0.24, 0.05, 8, 18);
  const collar = new THREE.Mesh(collarGeo, shoeMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 1.5;
  bodyGroup.add(collar);

  // Girl flared tunic / skirt layer
  const skirtGeo = new THREE.CylinderGeometry(0.36, 0.52, 0.44, 18);
  const skirtMesh = new THREE.Mesh(skirtGeo, outfitMat);
  skirtMesh.position.y = 0.85;
  skirtMesh.castShadow = true;
  bodyGroup.add(skirtMesh);
  outfitMeshes.push(skirtMesh);

  // Backpack on back (-Z is forward, so +Z is back)
  const backpackGroup = new THREE.Group();
  backpackGroup.position.set(0, 1.14, 0.34);
  const packGeo = new THREE.BoxGeometry(0.5, 0.58, 0.26);
  const backpackMesh = new THREE.Mesh(packGeo, backpackMat);
  backpackMesh.castShadow = true;
  backpackGroup.add(backpackMesh);

  const pocketGeo = new THREE.BoxGeometry(0.36, 0.24, 0.08);
  const pocket = new THREE.Mesh(pocketGeo, shoeMat);
  pocket.position.set(0, -0.1, 0.15);
  backpackGroup.add(pocket);
  bodyGroup.add(backpackGroup);

  // Arms (shoulder pivot at y = 1.42)
  const buildArm = (xOffset: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(xOffset, 1.42, 0);

    const sleeveGeo = new THREE.CylinderGeometry(0.12, 0.1, 0.48, 12);
    const sleeve = new THREE.Mesh(sleeveGeo, outfitMat);
    sleeve.position.y = -0.24;
    sleeve.castShadow = true;
    pivot.add(sleeve);
    outfitMeshes.push(sleeve);

    const handGeo = new THREE.SphereGeometry(0.11, 12, 12);
    const hand = new THREE.Mesh(handGeo, skinMat);
    hand.position.y = -0.52;
    hand.castShadow = true;
    pivot.add(hand);

    bodyGroup.add(pivot);
    return pivot;
  };

  const leftArmPivot = buildArm(-0.46);
  const rightArmPivot = buildArm(0.46);

  // Head Group (pivot at y = 1.62)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.88, 0);
  bodyGroup.add(headGroup);

  const headGeo = new THREE.SphereGeometry(0.38, 22, 20);
  const headMesh = new THREE.Mesh(headGeo, skinMat);
  headMesh.castShadow = true;
  headGroup.add(headMesh);

  // Eyes (facing -Z forward)
  const eyeGeo = new THREE.SphereGeometry(0.052, 10, 10);
  const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
  leftEye.position.set(-0.13, 0.04, -0.34);
  const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
  rightEye.position.set(0.13, 0.04, -0.34);
  headGroup.add(leftEye, rightEye);

  // Rosy cheeks
  const cheekGeo = new THREE.SphereGeometry(0.05, 8, 8);
  const leftCheek = new THREE.Mesh(cheekGeo, cheekMat);
  leftCheek.position.set(-0.22, -0.06, -0.31);
  leftCheek.scale.set(1, 0.65, 0.5);
  const rightCheek = new THREE.Mesh(cheekGeo, cheekMat);
  rightCheek.position.set(0.22, -0.06, -0.31);
  rightCheek.scale.set(1, 0.65, 0.5);
  headGroup.add(leftCheek, rightCheek);

  // Smile arc
  const smileGeo = new THREE.TorusGeometry(0.09, 0.018, 6, 14, Math.PI);
  const smile = new THREE.Mesh(smileGeo, eyeMat);
  smile.position.set(0, -0.09, -0.355);
  smile.rotation.z = Math.PI;
  headGroup.add(smile);

  // Base hair cap
  const hairCapGeo = new THREE.SphereGeometry(0.405, 18, 16, 0, Math.PI * 2, 0, Math.PI * 0.62);
  const hairCap = new THREE.Mesh(hairCapGeo, hairMat);
  hairCap.rotation.x = 0.25;
  hairCap.position.y = 0.02;
  headGroup.add(hairCap);
  hairMeshes.push(hairCap);

  // Boy Cap Group
  const boyCapGroup = new THREE.Group();
  const capDomeGeo = new THREE.SphereGeometry(0.41, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.52);
  const capDome = new THREE.Mesh(capDomeGeo, headwearMat);
  capDome.position.y = 0.08;
  boyCapGroup.add(capDome);
  headwearMeshes.push(capDome);

  const visorGeo = new THREE.CylinderGeometry(0.38, 0.42, 0.05, 14, 1, false, -Math.PI * 0.4, Math.PI * 0.8);
  const visor = new THREE.Mesh(visorGeo, headwearMat);
  visor.position.set(0, 0.1, -0.22);
  visor.rotation.y = Math.PI;
  boyCapGroup.add(visor);
  headwearMeshes.push(visor);
  headGroup.add(boyCapGroup);

  // Girl Hijab / Bow & Pigtails Group
  const girlAccessoryGroup = new THREE.Group();
  const bowLeftGeo = new THREE.ConeGeometry(0.14, 0.22, 8);
  const bowLeft = new THREE.Mesh(bowLeftGeo, headwearMat);
  bowLeft.position.set(-0.14, 0.4, 0.02);
  bowLeft.rotation.z = -Math.PI / 2.4;
  const bowRight = new THREE.Mesh(bowLeftGeo, headwearMat);
  bowRight.position.set(0.14, 0.4, 0.02);
  bowRight.rotation.z = Math.PI / 2.4;
  const ribbonKnot = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 10), headwearMat);
  ribbonKnot.position.set(0, 0.4, 0.02);
  girlAccessoryGroup.add(bowLeft, bowRight, ribbonKnot);
  headwearMeshes.push(bowLeft, bowRight, ribbonKnot);

  const pigtailGeo = new THREE.SphereGeometry(0.16, 12, 12);
  const leftTail = new THREE.Mesh(pigtailGeo, hairMat);
  leftTail.position.set(-0.36, -0.05, 0.14);
  leftTail.scale.set(0.9, 1.35, 0.9);
  const rightTail = new THREE.Mesh(pigtailGeo, hairMat);
  rightTail.position.set(0.36, -0.05, 0.14);
  rightTail.scale.set(0.9, 1.35, 0.9);
  girlAccessoryGroup.add(leftTail, rightTail);
  hairMeshes.push(leftTail, rightTail);
  headGroup.add(girlAccessoryGroup);

  const updateAppearance = (config: AvatarConfig) => {
    outfitMat.color.set(config.outfitColor);
    hairMat.color.set(config.hairColor);
    headwearMat.color.set(config.headwearColor);
    backpackMat.color.set(config.backpackColor);

    const isGirl = config.gender === 'girl';
    skirtMesh.visible = isGirl;
    girlAccessoryGroup.visible = isGirl;
    boyCapGroup.visible = !isGirl;
  };

  updateAppearance(initialConfig);

  let walkPhase = 0;

  const animate = (
    dt: number,
    elapsed: number,
    isMoving: boolean,
    isCelebrating: boolean
  ) => {
    if (isCelebrating) {
      const jump = Math.abs(Math.sin(elapsed * 8.5)) * 0.65;
      bodyGroup.position.y = jump;
      bodyGroup.rotation.y += dt * 7.5;
      leftArmPivot.rotation.x = -Math.PI * 0.78 + Math.sin(elapsed * 12) * 0.25;
      rightArmPivot.rotation.x = -Math.PI * 0.78 - Math.sin(elapsed * 12) * 0.25;
      leftLegPivot.rotation.x = Math.sin(elapsed * 10) * 0.35;
      rightLegPivot.rotation.x = -Math.sin(elapsed * 10) * 0.35;
      return;
    }

    // Reset celebration spin smoothly
    bodyGroup.rotation.y = THREE.MathUtils.damp(bodyGroup.rotation.y, 0, 10, dt);

    if (isMoving) {
      walkPhase += dt * 11.5;
      const swing = Math.sin(walkPhase) * 0.68;
      leftLegPivot.rotation.x = swing;
      rightLegPivot.rotation.x = -swing;
      leftArmPivot.rotation.x = -swing * 0.85;
      rightArmPivot.rotation.x = swing * 0.85;
      bodyGroup.position.y = Math.abs(Math.sin(walkPhase)) * 0.12;
      headGroup.rotation.z = Math.sin(walkPhase * 0.5) * 0.05;
    } else {
      leftLegPivot.rotation.x = THREE.MathUtils.damp(leftLegPivot.rotation.x, 0, 10, dt);
      rightLegPivot.rotation.x = THREE.MathUtils.damp(rightLegPivot.rotation.x, 0, 10, dt);
      leftArmPivot.rotation.x = THREE.MathUtils.damp(leftArmPivot.rotation.x, 0, 10, dt);
      rightArmPivot.rotation.x = THREE.MathUtils.damp(rightArmPivot.rotation.x, 0, 10, dt);
      bodyGroup.position.y = Math.sin(elapsed * 2.6) * 0.035;
      headGroup.rotation.z = Math.sin(elapsed * 1.4) * 0.03;
    }
  };

  return {
    root,
    bodyGroup,
    leftLegPivot,
    rightLegPivot,
    leftArmPivot,
    rightArmPivot,
    headGroup,
    outfitMeshes,
    hairMeshes,
    headwearMeshes,
    backpackMesh,
    boyCapGroup,
    girlAccessoryGroup,
    skirtMesh,
    updateAppearance,
    animate,
  };
}

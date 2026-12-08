import * as THREE from "three";
import type { HeroId } from "./heroes.ts";

export interface CastMember {
  id: HeroId;
  root: THREE.Group;
  /** A channel that changes while the idle plays, so the rig cannot be a frozen prop. */
  motion: () => number;
}

export interface HunterCast {
  root: THREE.Group;
  members: Record<HeroId, CastMember>;
  animate: (time: number, selected: HeroId, aspect: number) => void;
  heroOf: (object: THREE.Object3D) => HeroId | null;
}

const globe = new THREE.SphereGeometry(1, 28, 20);
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

function mat(
  color: number,
  roughness = 0.62,
  emissive = color,
  emissiveIntensity = 0.04,
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.02, emissive, emissiveIntensity });
}

function orb(
  parent: THREE.Object3D,
  material: THREE.Material,
  position: readonly [number, number, number],
  scale: readonly [number, number, number],
): THREE.Mesh {
  const mesh = new THREE.Mesh(globe, material);
  mesh.position.set(position[0], position[1], position[2]);
  mesh.scale.set(scale[0], scale[1], scale[2]);
  parent.add(mesh);
  return mesh;
}

function lathe(parent: THREE.Object3D, material: THREE.Material, points: readonly (readonly [number, number])[]): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.LatheGeometry(points.map(([radius, y]) => new THREE.Vector2(radius, y)), 28),
    material,
  );
  parent.add(mesh);
  return mesh;
}

interface Bone {
  pivot: THREE.Group;
  tip: THREE.Group;
}

/** A tapered limb whose origin is the joint and whose tip is `length` units along local -Y. */
function hang(
  parent: THREE.Object3D,
  material: THREE.Material,
  length: number,
  radiusTop: number,
  radiusBottom: number,
): Bone {
  const pivot = new THREE.Group();
  parent.add(pivot);
  const limb = new THREE.Mesh(new THREE.CylinderGeometry(radiusBottom, radiusTop, length, 16, 1), material);
  limb.position.y = -length / 2;
  pivot.add(limb);
  const cap = new THREE.Mesh(globe, material);
  cap.scale.setScalar(radiusTop);
  pivot.add(cap);
  const tip = new THREE.Group();
  tip.position.y = -length;
  pivot.add(tip);
  return { pivot, tip };
}

function blink(time: number, offset: number): number {
  const phase = (time + offset) % 4.2;
  if (phase < 0.07) return phase / 0.07;
  if (phase < 0.15) return 1 - (phase - 0.07) / 0.08;
  return 0;
}

interface Face {
  lids: THREE.Mesh[];
  mouth: THREE.Mesh;
  restMouth: number;
}

function face(
  head: THREE.Group,
  skin: THREE.Material,
  hair: THREE.Material,
  iris: number,
  spread: number,
  forward: number,
  browTilt: number,
  size = 1,
): Face {
  const lids: THREE.Mesh[] = [];
  const white = mat(0xf7fbff, 0.22, 0xffffff, 0.08);
  const irisMat = mat(iris, 0.28, iris, 0.35);
  const pupil = new THREE.MeshBasicMaterial({ color: 0x12151c });
  const glint = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const s = size;
  for (const sign of [-1, 1]) {
    const x = sign * spread;
    orb(head, white, [x, 0.02 * s, forward], [0.052 * s, 0.04 * s, 0.028 * s]);
    orb(head, irisMat, [x, 0.018 * s, forward + 0.02 * s], [0.028 * s, 0.028 * s, 0.012 * s]);
    orb(head, pupil, [x, 0.016 * s, forward + 0.03 * s], [0.013 * s, 0.014 * s, 0.008 * s]);
    orb(head, glint, [x + sign * 0.012 * s, 0.032 * s, forward + 0.034 * s], [0.007 * s, 0.007 * s, 0.006 * s]);
    const lid = orb(head, skin, [x, 0.045 * s, forward + 0.012 * s], [0.056 * s, 0.012 * s, 0.02 * s]);
    lids.push(lid);
    const brow = orb(head, hair, [x, 0.078 * s, forward - 0.01 * s], [0.055 * s, 0.012 * s, 0.016 * s]);
    brow.rotation.z = sign * browTilt;
  }
  orb(head, skin, [0, -0.02 * s, forward + 0.035 * s], [0.022 * s, 0.032 * s, 0.03 * s]);
  const mouthMat = mat(0x8d4a52, 0.5, 0x5c3038, 0.06);
  const mouth = orb(head, mouthMat, [0, -0.07 * s, forward + 0.02 * s], [0.038 * s, 0.01 * s, 0.014 * s]);
  orb(head, skin, [-spread * 1.7, 0, forward * 0.35], [0.028 * s, 0.04 * s, 0.018 * s]);
  orb(head, skin, [spread * 1.7, 0, forward * 0.35], [0.028 * s, 0.04 * s, 0.018 * s]);
  return { lids, mouth, restMouth: 0.01 * s };
}

function swayHair(strands: THREE.Object3D[], time: number, amount: number): void {
  for (let i = 0; i < strands.length; i++) {
    const strand = strands[i];
    if (!strand) continue;
    strand.rotation.z = Math.sin(time * 2.1 + i * 0.7) * amount;
    strand.rotation.x = Math.cos(time * 1.7 + i * 0.5) * amount * 0.65;
  }
}

function homeFor(id: HeroId, narrow: boolean): { x: number; scale: number } {
  if (narrow) {
    if (id === "soren") return { x: -0.78, scale: 0.58 };
    if (id === "calder") return { x: 0.02, scale: 0.58 };
    return { x: 0.82, scale: 0.36 };
  }
  if (id === "soren") return { x: -1.72, scale: 1 };
  if (id === "calder") return { x: 0.22, scale: 1 };
  return { x: 1.95, scale: 0.86 };
}

function ring(parent: THREE.Object3D, color: number): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.TorusGeometry(0.46, 0.018, 8, 40),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35 }),
  );
  mesh.rotation.x = Math.PI / 2;
  mesh.position.y = 0.025;
  parent.add(mesh);
  return mesh;
}

function shadow(parent: THREE.Object3D, radius: number): void {
  const mesh = new THREE.Mesh(
    new THREE.CircleGeometry(radius, 24),
    new THREE.MeshBasicMaterial({ color: 0x152033, transparent: true, opacity: 0.32, depthWrite: false }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.02;
  parent.add(mesh);
}

interface SorenRig extends CastMember {
  tick: (time: number, selected: boolean, narrow: boolean) => void;
}

function buildSoren(): SorenRig {
  const root = new THREE.Group();
  root.name = "Soren";
  root.userData.hero = "soren";
  const skin = mat(0xf6c7a8, 0.55, 0xf0b898, 0.06);
  const hairMat = mat(0xf4f8fc, 0.4, 0xd5e4f2, 0.28);
  const hoodie = mat(0x2c649e, 0.78, 0x1d4e86, 0.12);
  const hoodieDeep = mat(0x1b4a78, 0.8, 0x163e68, 0.08);
  const pants = mat(0x6d4a32, 0.8, 0x4e3424, 0.05);
  const boot = mat(0x2a2428, 0.7, 0x1a1618, 0.04);
  const wood = mat(0x6d4630, 0.72, 0x3a241c, 0.05);
  const mark = ring(root, 0x9fd4ff);
  shadow(root, 0.42);

  const hips = new THREE.Group();
  hips.position.y = 0.86;
  root.add(hips);
  lathe(hips, hoodie, [
    [0.17, 0], [0.22, 0.14], [0.26, 0.3], [0.34, 0.48], [0.28, 0.58], [0.12, 0.66],
  ]);
  orb(hips, hoodieDeep, [0, 0.3, 0.2], [0.12, 0.08, 0.04]);
  const hem = lathe(hips, hoodieDeep, [[0.175, -0.02], [0.19, 0.04], [0.16, 0.08]]);
  hem.position.y = 0.02;

  const chest = new THREE.Group();
  chest.position.y = 0.34;
  hips.add(chest);

  const neck = hang(chest, skin, 0.1, 0.055, 0.048);
  neck.pivot.rotation.x = Math.PI;
  const head = new THREE.Group();
  head.position.y = 0.28;
  chest.add(head);
  orb(head, skin, [0, 0, 0], [0.16, 0.18, 0.15]);
  orb(head, skin, [0, -0.07, 0.05], [0.11, 0.07, 0.1]);
  const drawn = face(head, skin, hairMat, 0x2a78d6, 0.058, 0.155, -0.5, 1.35);
  orb(head, hairMat, [0, 0.17, -0.04], [0.16, 0.07, 0.12]);
  orb(head, hairMat, [0.01, 0.145, 0.08], [0.12, 0.03, 0.02]);
  orb(chest, hoodie, [-0.32, 0.2, 0], [0.1, 0.09, 0.09]);
  orb(chest, hoodie, [0.32, 0.2, 0], [0.1, 0.09, 0.09]);
  const hood = orb(chest, hoodieDeep, [0, 0.16, -0.14], [0.2, 0.14, 0.13]);
  hood.scale.z = 0.16;

  const strands: THREE.Object3D[] = [];
  const strandMat = hairMat;
  for (let i = 0; i < 9; i++) {
    const side = i < 4 ? -1 : 1;
    const along = (i % 4) / 3;
    const origin = v(side * (0.04 + along * 0.1), 0.1 - along * 0.02, 0.02 - along * 0.12);
    const strand = new THREE.Group();
    strand.position.copy(origin);
    head.add(strand);
    const tip = v(side * 0.07, -0.22 - along * 0.08, 0.04);
    const curve = new THREE.CatmullRomCurve3([v(0, 0, 0), tip.clone().multiplyScalar(0.45), tip]);
    strand.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 5, 0.02, 5, false), strandMat));
    strands.push(strand);
  }

  const armR = hang(chest, hoodie, 0.3, 0.075, 0.062);
  armR.pivot.position.set(-0.28, 0.16, 0);
  const foreR = hang(armR.tip, hoodie, 0.26, 0.058, 0.046);
  const handR = new THREE.Group();
  armR.tip.add(foreR.pivot);
  foreR.tip.add(handR);
  orb(handR, skin, [0, -0.04, 0], [0.045, 0.05, 0.04]);
  orb(foreR.pivot, hoodieDeep, [0, -0.02, 0], [0.05, 0.02, 0.05]);

  const armL = hang(chest, hoodie, 0.28, 0.072, 0.058);
  armL.pivot.position.set(0.28, 0.16, 0);
  const foreL = hang(armL.tip, hoodie, 0.25, 0.055, 0.044);
  armL.tip.add(foreL.pivot);
  orb(foreL.tip, skin, [0, -0.045, 0.02], [0.042, 0.048, 0.038]);

  const legR = hang(hips, pants, 0.42, 0.09, 0.07);
  legR.pivot.position.set(-0.1, 0.02, 0);
  const shinR = hang(legR.tip, pants, 0.4, 0.068, 0.05);
  legR.tip.add(shinR.pivot);
  orb(shinR.tip, boot, [0, -0.04, 0.04], [0.055, 0.04, 0.09]);

  const legL = hang(hips, pants, 0.42, 0.09, 0.07);
  legL.pivot.position.set(0.1, 0.02, 0);
  const shinL = hang(legL.tip, pants, 0.4, 0.068, 0.05);
  legL.tip.add(shinL.pivot);
  orb(shinL.tip, boot, [0, -0.04, 0.04], [0.055, 0.04, 0.09]);

  const crook = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
      v(0, 0, 0), v(0.02, 0.55, 0.02), v(0.03, 1.15, 0), v(0.12, 1.48, -0.02),
      v(-0.02, 1.68, 0.03), v(-0.18, 1.5, 0.02),
    ]), 28, 0.026, 8, false),
    wood,
  );
  root.add(crook);
  const knot = orb(crook, wood, [0.02, 0.72, 0.03], [0.04, 0.035, 0.035]);
  knot.position.set(0.02, 0.72, 0.03);

  const handWorld = new THREE.Vector3();
  let strandSwing = 0;

  return {
    id: "soren",
    root,
    motion: () => strandSwing,
    tick(time, selected, narrow) {
      const home = homeFor("soren", narrow);
      const step = selected ? 0.38 : 0;
      root.position.set(home.x, Math.sin(time * 1.35) * 0.012, step);
      root.scale.setScalar(home.scale);
      const weight = Math.sin(time * 1.25);
      hips.rotation.z = weight * 0.035;
      hips.rotation.y = 0.2;
      chest.rotation.x = Math.sin(time * 1.5) * 0.02;
      chest.scale.y = 1 + Math.sin(time * 1.5) * 0.015;
      head.rotation.y = -0.05 + Math.sin(time * 0.7) * 0.05;
      head.rotation.z = -weight * 0.04;
      armR.pivot.rotation.set(0.85, 0.15, 0.72);
      foreR.pivot.rotation.x = 0.35 + Math.sin(time * 1.4) * 0.04;
      armL.pivot.rotation.set(0.15, 0, -1.25 + Math.sin(time * 1.1) * 0.05);
      foreL.pivot.rotation.x = 0.4;
      legR.pivot.rotation.x = -0.08 + weight * 0.04;
      legL.pivot.rotation.x = 0.12 - weight * 0.04;
      swayHair(strands, time, 0.08);
      strandSwing = strands[0]?.rotation.z ?? 0;
      const shut = blink(time, 0.4);
      for (const lid of drawn.lids) lid.scale.y = 0.014 + shut * 0.055;
      root.updateWorldMatrix(true, true);
      handR.getWorldPosition(handWorld);
      root.worldToLocal(handWorld);
      crook.position.copy(handWorld);
      crook.rotation.set(0.08, Math.sin(time * 0.9) * 0.05, 0.12);
      const ringMat = mark.material as THREE.MeshBasicMaterial;
      ringMat.opacity = selected ? 0.95 : 0.28;
      mark.scale.setScalar(selected ? 1.12 + Math.sin(time * 3) * 0.04 : 0.92);
    },
  };
}

interface CalderRig extends CastMember {
  tick: (time: number, selected: boolean, narrow: boolean) => void;
}

function buildCalder(): CalderRig {
  const root = new THREE.Group();
  root.name = "Calder";
  root.userData.hero = "calder";
  const skin = mat(0xe2a45c, 0.55, 0xe2a45c, 0.08);
  const hairMat = mat(0xf0c14a, 0.42, 0xffb03a, 0.35);
  const robe = mat(0xc47a3a, 0.74, 0xa85a28, 0.1);
  const robeDeep = mat(0x8d4e22, 0.78, 0x6d3a18, 0.06);
  const wood = mat(0x6a4128, 0.7, 0x3a2418, 0.04);
  const dustMat = new THREE.MeshStandardMaterial({
    color: 0xffd36a,
    emissive: 0xff8a1a,
    emissiveIntensity: 0.9,
    roughness: 0.32,
    side: THREE.DoubleSide,
  });
  const mark = ring(root, 0xffd56a);
  shadow(root, 0.5);

  const body = new THREE.Group();
  body.position.y = 0.15;
  root.add(body);
  lathe(body, robe, [
    [0.34, 0.02], [0.3, 0.16], [0.24, 0.4], [0.26, 0.62], [0.2, 0.8], [0.1, 0.94],
  ]);
  const hem = lathe(body, robeDeep, [[0.36, 0], [0.38, 0.08], [0.28, 0.14]]);
  const tabs: THREE.Object3D[] = [];
  for (let i = 0; i < 8; i++) {
    const tab = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.22, 0.015), robeDeep);
    const angle = (i / 8) * Math.PI * 2;
    tab.position.set(Math.cos(angle) * 0.32, 0.08, Math.sin(angle) * 0.32);
    tab.lookAt(0, 0.02, 0);
    body.add(tab);
    tabs.push(tab);
  }

  const chest = new THREE.Group();
  chest.position.y = 0.72;
  body.add(chest);
  const head = new THREE.Group();
  head.position.y = 0.28;
  chest.add(head);
  orb(head, skin, [0, 0, 0], [0.22, 0.2, 0.19]);
  const drawn = face(head, skin, hairMat, 0xd6f06a, 0.075, 0.185, 0.7, 1.15);
  orb(head, hairMat, [0, 0.12, -0.02], [0.22, 0.12, 0.19]);
  const spikes: THREE.Object3D[] = [];
  for (let i = 0; i < 11; i++) {
    const spike = new THREE.Group();
    const yaw = (i / 11) * Math.PI * 2;
    const lift = 0.35 + (i % 3) * 0.18;
    spike.position.set(Math.sin(yaw) * 0.08, 0.08, Math.cos(yaw) * 0.06);
    spike.rotation.set(Math.sin(yaw) * 0.45, 0, Math.cos(yaw) * -0.7 + (i % 2 ? 0.2 : -0.1));
    spike.rotation.x = -lift;
    head.add(spike);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.38, 7), hairMat);
    cone.position.y = 0.18;
    spike.add(cone);
    spikes.push(spike);
  }

  const armR = hang(chest, robe, 0.22, 0.08, 0.065);
  armR.pivot.position.set(-0.22, 0.02, 0.04);
  const foreR = hang(armR.tip, robe, 0.2, 0.06, 0.05);
  armR.tip.add(foreR.pivot);
  const handR = new THREE.Group();
  foreR.tip.add(handR);
  orb(handR, skin, [0, -0.04, 0], [0.05, 0.045, 0.045]);

  const armL = hang(chest, robe, 0.22, 0.08, 0.065);
  armL.pivot.position.set(0.2, 0.02, 0.06);
  const foreL = hang(armL.tip, robe, 0.18, 0.06, 0.048);
  armL.tip.add(foreL.pivot);
  orb(foreL.tip, skin, [0, -0.04, 0], [0.048, 0.042, 0.042]);

  const wand = new THREE.Group();
  root.add(wand);
  wand.add(new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, 0.28, 8), wood));
  const orbLight = new THREE.Mesh(
    new THREE.SphereGeometry(0.07, 16, 12),
    new THREE.MeshStandardMaterial({
      color: 0xffe08a, emissive: 0xff9a2a, emissiveIntensity: 0.9, roughness: 0.28,
    }),
  );
  orbLight.position.y = 0.2;
  wand.add(orbLight);

  const spinner = new THREE.Group();
  spinner.position.y = 0.85;
  root.add(spinner);
  for (let i = 0; i < 3; i++) {
    const ribbon = new THREE.Mesh(new THREE.TorusGeometry(0.42 + i * 0.08, 0.02, 8, 28, Math.PI * 1.25), dustMat);
    ribbon.rotation.set(0.4 + i * 0.55, i * 0.9, i * 0.35);
    ribbon.scale.y = 0.42;
    spinner.add(ribbon);
  }
  const grains = new THREE.Group();
  spinner.add(grains);
  for (let i = 0; i < 14; i++) {
    const grain = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 5), dustMat);
    const angle = (i / 14) * Math.PI * 2;
    grain.position.set(Math.cos(angle) * (0.28 + (i % 3) * 0.08), Math.sin(angle * 2) * 0.08, Math.sin(angle) * 0.32);
    grains.add(grain);
  }

  const handWorld = new THREE.Vector3();
  let spin = 0;
  const orbMat = orbLight.material as THREE.MeshStandardMaterial;

  return {
    id: "calder",
    root,
    motion: () => spin,
    tick(time, selected, narrow) {
      const home = homeFor("calder", narrow);
      root.position.set(home.x, 0.08 + Math.sin(time * 2.2) * 0.06, selected ? 0.46 : 0.08);
      root.scale.setScalar(home.scale);
      body.rotation.y = Math.sin(time * 0.8) * 0.18;
      body.rotation.z = Math.sin(time * 1.6) * 0.03;
      chest.scale.y = 1 + Math.sin(time * 2.4) * 0.02;
      head.rotation.z = Math.sin(time * 2) * 0.05;
      head.rotation.x = -0.08;
      armR.pivot.rotation.set(1.15, 0.2, 0.7);
      foreR.pivot.rotation.x = 0.85;
      armL.pivot.rotation.set(0.9, -0.3, -0.85);
      foreL.pivot.rotation.x = 0.7;
      for (let i = 0; i < spikes.length; i++) {
        const spike = spikes[i];
        if (!spike) continue;
        spike.scale.y = 1 + Math.sin(time * 3.2 + i) * 0.08;
      }
      for (let i = 0; i < tabs.length; i++) {
        const tab = tabs[i];
        if (!tab) continue;
        tab.rotation.x = Math.sin(time * 2.5 + i) * 0.25;
      }
      const shut = blink(time, 1.2);
      for (const lid of drawn.lids) lid.scale.y = 0.014 + shut * 0.05;
      drawn.mouth.scale.y = drawn.restMouth + 0.012 + Math.sin(time * 3) * 0.004;
      spinner.rotation.y = time * 1.7;
      spinner.rotation.z = Math.sin(time * 1.3) * 0.35;
      grains.rotation.y = -time * 2.4;
      spin = spinner.rotation.y;
      hem.rotation.y = Math.sin(time * 1.4) * 0.08;
      root.updateWorldMatrix(true, true);
      handR.getWorldPosition(handWorld);
      root.worldToLocal(handWorld);
      wand.position.copy(handWorld);
      wand.rotation.set(0.9, 0.4, 0.6 + Math.sin(time * 2) * 0.08);
      orbMat.emissiveIntensity = 0.85 + Math.sin(time * 6) * 0.25;
      const ringMat = mark.material as THREE.MeshBasicMaterial;
      ringMat.opacity = selected ? 0.95 : 0.28;
      mark.scale.setScalar(selected ? 1.16 : 0.9);
    },
  };
}

interface SteedParts {
  root: THREE.Group;
  neck: THREE.Group;
  tail: THREE.Group;
  legs: THREE.Group[];
  flash: THREE.LineBasicMaterial;
}

function buildSteed(parent: THREE.Object3D, side: number): SteedParts {
  const root = new THREE.Group();
  root.position.set(side * 0.98, 0, 0.05);
  root.rotation.y = side * Math.PI / 2;
  parent.add(root);
  const hide = mat(0x1a1d27, 0.66, 0x12141c, 0.08);
  const mane = mat(0x0c0e14, 0.7, 0x10131c, 0.05);
  const smoke = new THREE.MeshStandardMaterial({
    color: 0x242838,
    emissive: 0x33406a,
    emissiveIntensity: 0.35,
    transparent: true,
    opacity: 0.12,
    depthWrite: false,
    roughness: 0.4,
  });
  const body = new THREE.Group();
  body.position.y = 0.46;
  root.add(body);
  orb(body, hide, [0, 0.06, 0], [0.13, 0.12, 0.42]);
  orb(body, hide, [0, 0.04, 0.32], [0.12, 0.11, 0.14]);
  orb(body, hide, [0, 0.07, -0.3], [0.14, 0.12, 0.14]);
  orb(body, smoke, [0, 0.02, -0.05], [0.2, 0.16, 0.5]);

  const neck = new THREE.Group();
  neck.position.set(0, 0.12, 0.38);
  neck.rotation.x = -1.05;
  body.add(neck);
  const neckMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 0.34, 12), hide);
  neckMesh.position.y = 0.16;
  neck.add(neckMesh);
  const skull = new THREE.Group();
  skull.position.y = 0.34;
  neck.add(skull);
  orb(skull, hide, [0, 0.02, 0.02], [0.08, 0.07, 0.1]);
  orb(skull, hide, [0, -0.01, 0.14], [0.045, 0.04, 0.12]);
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff6a1a });
  orb(skull, eyeMat, [-0.09, 0.04, 0.05], [0.028, 0.02, 0.02]);
  orb(skull, eyeMat, [0.09, 0.04, 0.05], [0.028, 0.02, 0.02]);
  const earL = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.09, 5), hide);
  earL.position.set(-0.04, 0.1, 0);
  earL.rotation.z = 0.3;
  skull.add(earL);
  const earR = earL.clone();
  earR.position.x = 0.04;
  earR.rotation.z = -0.3;
  skull.add(earR);
  for (let i = 0; i < 5; i++) {
    const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.1, 4), mane);
    tuft.position.set(0, 0.22 - i * 0.06, -0.06);
    tuft.rotation.x = 1.2;
    neck.add(tuft);
  }

  const legs: THREE.Group[] = [];
  const sockets: readonly (readonly [number, number])[] = [[-0.1, 0.18], [0.1, 0.18], [-0.1, -0.2], [0.1, -0.2]];
  for (const [x, z] of sockets) {
    const hip = new THREE.Group();
    hip.position.set(x, -0.02, z);
    body.add(hip);
    const upper = hang(hip, hide, 0.2, 0.05, 0.04);
    const lower = hang(upper.tip, hide, 0.2, 0.038, 0.03);
    upper.tip.add(lower.pivot);
    orb(lower.tip, mane, [0, -0.03, 0.02], [0.03, 0.025, 0.045]);
    legs.push(upper.pivot, lower.pivot);
  }

  const tail = new THREE.Group();
  tail.position.set(0, 0.1, -0.36);
  body.add(tail);
  tail.add(new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
      v(0, 0, 0), v(0, 0.05, -0.12), v(0.02, -0.12, -0.16),
    ]), 6, 0.02, 5, false),
    mane,
  ));

  const bolt = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([v(0, 0.9, 0.2), v(0.1, 0.7, 0.35), v(-0.05, 0.45, 0.5)]),
    new THREE.LineBasicMaterial({ color: 0xd7e6ff, transparent: true, opacity: 0 }),
  );
  root.add(bolt);

  return { root, neck, tail, legs, flash: bolt.material as THREE.LineBasicMaterial };
}

interface VesperRig extends CastMember {
  tick: (time: number, selected: boolean, narrow: boolean) => void;
}

function buildVesper(): VesperRig {
  const root = new THREE.Group();
  root.name = "Vesper";
  root.userData.hero = "vesper";
  const skin = mat(0xb7c5d6, 0.48, 0x8ea0b8, 0.08);
  const hairMat = mat(0x14161c, 0.55, 0x101218, 0.06);
  const coat = mat(0x14161e, 0.78, 0x10131c, 0.06);
  const coatDeep = mat(0x0c0d12, 0.84, 0x08090d, 0.04);
  const mark = ring(root, 0xc4b5fd);
  shadow(root, 0.34);

  const robe = lathe(root, coat, [
    [0.26, 0.02], [0.24, 0.4], [0.16, 1.2], [0.15, 1.72], [0.08, 2.05],
  ]);
  lathe(root, coatDeep, [[0.05, 0.4], [0.07, 1.2], [0.05, 1.85]]);

  const chest = new THREE.Group();
  chest.position.y = 1.92;
  root.add(chest);
  const head = new THREE.Group();
  head.position.y = 0.22;
  chest.add(head);
  orb(head, skin, [0, 0.02, 0], [0.11, 0.15, 0.105]);
  orb(head, skin, [0, -0.07, 0.03], [0.07, 0.06, 0.07]);
  const drawn = face(head, skin, hairMat, 0xe7eef8, 0.04, 0.1, -0.2, 0.82);
  const spikes: THREE.Object3D[] = [];
  for (let i = 0; i < 7; i++) {
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.22 + (i % 3) * 0.05, 5), hairMat);
    spike.position.set((i - 3) * 0.025, 0.16, -0.01 + (i % 2) * 0.02);
    spike.rotation.z = (i - 3) * 0.18;
    spike.rotation.x = -0.4;
    head.add(spike);
    spikes.push(spike);
  }

  const armR = hang(chest, coat, 0.46, 0.055, 0.04);
  armR.pivot.position.set(-0.16, -0.08, 0);
  const foreR = hang(armR.tip, coat, 0.42, 0.038, 0.03);
  armR.tip.add(foreR.pivot);
  const handR = new THREE.Group();
  foreR.tip.add(handR);
  addHand(handR, skin);

  const armL = hang(chest, coat, 0.46, 0.055, 0.04);
  armL.pivot.position.set(0.16, -0.08, 0);
  const foreL = hang(armL.tip, coat, 0.42, 0.038, 0.03);
  armL.tip.add(foreL.pivot);
  addHand(foreL.tip, skin);

  const dusk = buildSteed(root, -1);
  const gloam = buildSteed(root, 1);
  const steeds = [dusk, gloam];

  let gait = 0;

  return {
    id: "vesper",
    root,
    motion: () => gait,
    tick(time, selected, narrow) {
      const home = homeFor("vesper", narrow);
      root.position.set(home.x, 0, selected ? 0.28 : 0);
      root.scale.setScalar(home.scale);
      const breath = Math.sin(time * 1.15);
      robe.scale.x = 1 + breath * 0.012;
      robe.scale.z = 1 + breath * 0.012;
      chest.position.y = 1.92 + breath * 0.015;
      head.rotation.y = Math.sin(time * 0.45) * 0.12;
      head.rotation.z = Math.sin(time * 0.8) * 0.03;
      armR.pivot.rotation.set(0.15, 0, 0.55 + Math.sin(time * 0.9) * 0.04);
      foreR.pivot.rotation.x = 0.25;
      armL.pivot.rotation.set(0.18, 0, -0.5 + Math.sin(time * 0.9 + 1) * 0.04);
      foreL.pivot.rotation.x = 0.22;
      const shut = blink(time, 2.1);
      for (const lid of drawn.lids) lid.scale.y = 0.01 + shut * 0.028;
      for (let s = 0; s < steeds.length; s++) {
        const steed = steeds[s];
        if (!steed) continue;
        const pace = time * 5.4 + s;
        steed.root.position.y = Math.abs(Math.sin(pace)) * 0.035;
        steed.neck.rotation.x = -0.85 + Math.sin(time * 1.6 + s) * 0.12;
        steed.tail.rotation.x = Math.sin(time * 2.2 + s) * 0.35;
        steed.tail.rotation.y = Math.cos(time * 1.8 + s) * 0.2;
        for (let i = 0; i < 4; i++) {
          const upper = steed.legs[i * 2];
          const lower = steed.legs[i * 2 + 1];
          if (!upper || !lower) continue;
          const swing = Math.sin(pace + (i % 2 === 0 ? 0 : Math.PI));
          upper.rotation.x = swing * 0.55;
          lower.rotation.x = Math.max(0, -swing) * 0.85;
        }
        const flashOn = Math.sin(time * 9 + s * 2) > 0.72;
        steed.flash.opacity = flashOn ? 0.85 : 0;
        gait = steed.legs[0]?.rotation.x ?? 0;
      }
      for (let i = 0; i < spikes.length; i++) {
        const spike = spikes[i];
        if (!spike) continue;
        spike.rotation.z = (i - 3) * 0.18 + Math.sin(time * 1.8 + i) * 0.06;
      }
      const ringMat = mark.material as THREE.MeshBasicMaterial;
      ringMat.opacity = selected ? 0.95 : 0.28;
      mark.scale.setScalar(selected ? 1.2 : 0.92);
    },
  };
}

function addHand(parent: THREE.Object3D, skin: THREE.Material): void {
  orb(parent, skin, [0, -0.03, 0.01], [0.032, 0.028, 0.02]);
  for (let i = 0; i < 4; i++) {
    const finger = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.008, 0.09, 5), skin);
    finger.position.set((i - 1.5) * 0.014, -0.08, 0.015);
    finger.rotation.x = 0.15;
    parent.add(finger);
  }
}

export function buildHunterCast(): HunterCast {
  const root = new THREE.Group();
  root.name = "Hunter dais";
  const snow = mat(0xd7e8fa, 0.62, 0x9ec0de, 0.08);
  const ice = mat(0xb7ccea, 0.4, 0x7fa4d0, 0.12);
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(4.65, 4.9, 0.2, 48), ice);
  disc.position.y = -0.1;
  root.add(disc);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(4.45, 4.5, 0.06, 48), snow);
  cap.position.y = 0.02;
  root.add(cap);

  const key = new THREE.PointLight(0xfff4e2, 6, 16, 2);
  key.position.set(0.4, 3.4, 2.6);
  root.add(key);
  const rim = new THREE.PointLight(0x9fd0ff, 4.5, 14, 2);
  rim.position.set(-1.2, 2.6, -2.4);
  root.add(rim);

  const soren = buildSoren();
  const calder = buildCalder();
  const vesper = buildVesper();
  root.add(soren.root, calder.root, vesper.root);
  const members = { soren, calder, vesper };

  return {
    root,
    members,
    animate(time, selected, aspect) {
      const narrow = aspect < 0.92;
      disc.scale.set(narrow ? 0.48 : 1, 1, narrow ? 0.62 : 1);
      cap.scale.set(narrow ? 0.48 : 1, 1, narrow ? 0.62 : 1);
      soren.tick(time, selected === "soren", narrow);
      calder.tick(time, selected === "calder", narrow);
      vesper.tick(time, selected === "vesper", narrow);
    },
    heroOf(object) {
      let current: THREE.Object3D | null = object;
      while (current) {
        const id = current.userData.hero;
        if (id === "soren" || id === "calder" || id === "vesper") return id;
        current = current.parent;
      }
      return null;
    },
  };
}

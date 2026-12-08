import * as THREE from "three";
import type { CastMember } from "./cast.ts";

const globe = new THREE.SphereGeometry(1, 24, 18);
const point = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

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
    new THREE.LatheGeometry(points.map(([radius, y]) => new THREE.Vector2(radius, y)), 24),
    material,
  );
  parent.add(mesh);
  return mesh;
}

interface Limb {
  pivot: THREE.Group;
  tip: THREE.Group;
}

function hang(
  parent: THREE.Object3D,
  material: THREE.Material,
  length: number,
  radiusTop: number,
  radiusBottom: number,
): Limb {
  const pivot = new THREE.Group();
  parent.add(pivot);
  const limb = new THREE.Mesh(new THREE.CylinderGeometry(radiusBottom, radiusTop, length, 14, 1), material);
  limb.position.y = -length / 2;
  pivot.add(limb);
  const joint = new THREE.Mesh(globe, material);
  joint.scale.set(radiusTop, radiusTop * 0.85, radiusTop);
  pivot.add(joint);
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
}

/** Eyes, nose, lips, and ears on a skull whose origin is the cranium center and whose face is +Z. */
function humanFace(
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
  const white = mat(0xf7fbff, 0.22, 0xffffff, 0.12);
  const irisMat = mat(iris, 0.28, iris, 0.4);
  const pupil = new THREE.MeshBasicMaterial({ color: 0x14110f });
  const glint = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const lip = mat(0xb56a68, 0.5, 0x7a4044, 0.04);
  const nostril = mat(0x8a5048, 0.7, 0x5a3030, 0.02);
  const s = size;
  for (const sign of [-1, 1]) {
    const x = sign * spread;
    orb(head, white, [x, 0.01 * s, forward], [0.026 * s, 0.016 * s, 0.012 * s]);
    orb(head, irisMat, [x, 0.009 * s, forward + 0.01 * s], [0.012 * s, 0.012 * s, 0.006 * s]);
    orb(head, pupil, [x, 0.008 * s, forward + 0.014 * s], [0.005 * s, 0.005 * s, 0.003 * s]);
    orb(head, glint, [x + sign * 0.007 * s, 0.018 * s, forward + 0.02 * s], [0.005 * s, 0.005 * s, 0.003 * s]);
    const lid = orb(head, skin, [x, 0.032 * s, forward + 0.006 * s], [0.036 * s, 0.008 * s, 0.012 * s]);
    lids.push(lid);
    const brow = orb(head, hair, [x, 0.05 * s, forward + 0.004 * s], [0.038 * s, 0.008 * s, 0.012 * s]);
    brow.rotation.z = sign * browTilt;
    const ear = orb(head, skin, [sign * 0.108, -0.008, 0], [0.018, 0.034, 0.016]);
    ear.rotation.y = sign * 0.35;
  }
  orb(head, skin, [0, -0.008 * s, forward + 0.034 * s], [0.016 * s, 0.032 * s, 0.022 * s]);
  orb(head, skin, [0, -0.028 * s, forward + 0.022 * s], [0.02 * s, 0.012 * s, 0.014 * s]);
  orb(head, lip, [0, -0.058 * s, forward + 0.014 * s], [0.024 * s, 0.006 * s, 0.008 * s]);
  orb(head, lip, [0, -0.07 * s, forward + 0.01 * s], [0.022 * s, 0.006 * s, 0.008 * s]);
  orb(head, nostril, [-0.008 * s, -0.028 * s, forward + 0.046 * s], [0.004 * s, 0.003 * s, 0.003 * s]);
  orb(head, nostril, [0.008 * s, -0.028 * s, forward + 0.046 * s], [0.004 * s, 0.003 * s, 0.003 * s]);
  return { lids };
}

function hand(parent: THREE.Object3D, skin: THREE.Material, side: number): THREE.Group {
  const group = new THREE.Group();
  parent.add(group);
  orb(group, skin, [0, -0.02, 0.012], [0.028, 0.02, 0.014]);
  for (let i = 0; i < 4; i++) {
    const finger = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.0065, 0.055, 6), skin);
    finger.position.set((i - 1.5) * 0.012, -0.055, 0.016);
    finger.rotation.x = 0.25;
    group.add(finger);
  }
  const thumb = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.007, 0.04, 6), skin);
  thumb.position.set(side * 0.02, -0.03, 0.018);
  thumb.rotation.z = side * 0.9;
  group.add(thumb);
  return group;
}

function homeFor(id: "soren" | "calder", narrow: boolean): { x: number; scale: number } {
  if (narrow) return id === "soren" ? { x: -1.05, scale: 0.5 } : { x: -0.35, scale: 0.5 };
  return id === "soren" ? { x: -2.2, scale: 0.92 } : { x: -0.75, scale: 0.92 };
}

function ring(parent: THREE.Object3D, color: number): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.TorusGeometry(0.42, 0.016, 8, 36),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35 }),
  );
  mesh.rotation.x = Math.PI / 2;
  mesh.position.y = 0.02;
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

interface HumanRig extends CastMember {
  tick: (time: number, selected: boolean, narrow: boolean) => void;
}

export function buildSoren(): HumanRig {
  const root = new THREE.Group();
  root.name = "Soren";
  root.userData.hero = "soren";
  const skin = mat(0xf0c2a4, 0.62, 0xc89078, 0.03);
  const hairMat = mat(0xe7eef6, 0.48, 0xd5e0ee, 0.12);
  const hoodie = mat(0x2a629c, 0.78, 0x1c4c82, 0.08);
  const hoodieDeep = mat(0x1a4574, 0.82, 0x143860, 0.05);
  const pants = mat(0x6a4a34, 0.82, 0x4a3224, 0.04);
  const boot = mat(0x2a2428, 0.72, 0x161214, 0.03);
  const wood = mat(0x6b4630, 0.74, 0x3a2418, 0.04);
  const mark = ring(root, 0x9fd4ff);
  shadow(root, 0.38);

  const hips = new THREE.Group();
  hips.position.y = 0.96;
  root.add(hips);
  const chest = new THREE.Group();
  hips.add(chest);
  const torso = lathe(chest, hoodie, [
    [0.125, -0.06],
    [0.1, 0.02],
    [0.112, 0.12],
    [0.14, 0.22],
    [0.155, 0.32],
    [0.128, 0.4],
    [0.05, 0.46],
  ]);
  torso.scale.z = 0.78;
  orb(chest, hoodieDeep, [0, 0.24, 0.12], [0.07, 0.045, 0.02]);
  orb(chest, hoodie, [-0.17, 0.34, 0], [0.055, 0.05, 0.05]);
  orb(chest, hoodie, [0.17, 0.34, 0], [0.055, 0.05, 0.05]);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.048, 0.1, 12), skin);
  neck.position.y = 0.46;
  chest.add(neck);
  const head = new THREE.Group();
  head.position.y = 0.6;
  chest.add(head);
  orb(head, skin, [0, 0, 0], [0.1, 0.118, 0.104]);
  orb(head, skin, [0, -0.075, 0.02], [0.078, 0.05, 0.072]);
  orb(head, skin, [0, -0.11, 0.04], [0.028, 0.018, 0.02]);
  const drawn = humanFace(head, skin, hairMat, 0x3a6ea5, 0.034, 0.1, -0.22, 1.05);
  orb(head, hairMat, [0, 0.06, -0.015], [0.112, 0.06, 0.1]);
  orb(head, hairMat, [0.01, 0.078, 0.055], [0.1, 0.022, 0.028]);
  orb(chest, hoodieDeep, [0, 0.48, -0.12], [0.13, 0.1, 0.07]);

  const strands: THREE.Object3D[] = [];
  for (const sign of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const lock = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.16, 0.012), hairMat);
      lock.position.set(sign * (0.078 + i * 0.012), 0.04 - i * 0.03, 0.02 - i * 0.015);
      lock.geometry.translate(0, -0.08, 0);
      head.add(lock);
      strands.push(lock);
    }
  }

  const armR = hang(chest, hoodie, 0.28, 0.046, 0.036);
  armR.pivot.position.set(-0.18, 0.32, 0);
  const foreR = hang(armR.tip, hoodie, 0.25, 0.034, 0.026);
  armR.tip.add(foreR.pivot);
  const handR = hand(foreR.tip, skin, -1);
  const armL = hang(chest, hoodie, 0.28, 0.046, 0.036);
  armL.pivot.position.set(0.18, 0.32, 0);
  const foreL = hang(armL.tip, hoodie, 0.25, 0.034, 0.026);
  armL.tip.add(foreL.pivot);
  hand(foreL.tip, skin, 1);

  const legR = hang(hips, pants, 0.44, 0.072, 0.05);
  legR.pivot.position.set(-0.08, 0, 0);
  const shinR = hang(legR.tip, pants, 0.4, 0.046, 0.034);
  legR.tip.add(shinR.pivot);
  orb(shinR.tip, boot, [0, -0.02, 0.04], [0.048, 0.032, 0.09]);
  const legL = hang(hips, pants, 0.44, 0.072, 0.05);
  legL.pivot.position.set(0.08, 0, 0);
  const shinL = hang(legL.tip, pants, 0.4, 0.046, 0.034);
  legL.tip.add(shinL.pivot);
  orb(shinL.tip, boot, [0, -0.02, 0.04], [0.048, 0.032, 0.09]);

  const crook = new THREE.Mesh(
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        point(0, 0, 0),
        point(0.02, 0.48, 0.01),
        point(0.03, 0.95, 0),
        point(0.12, 1.28, -0.01),
        point(0, 1.46, 0.02),
        point(-0.16, 1.32, 0.01),
      ]),
      24,
      0.018,
      7,
      false,
    ),
    wood,
  );
  root.add(crook);

  const handWorld = new THREE.Vector3();
  let strandSwing = 0;

  return {
    id: "soren",
    root,
    motion: () => strandSwing,
    tick(time, selected, narrow) {
      const home = homeFor("soren", narrow);
      root.position.set(home.x, Math.sin(time * 1.35) * 0.01, selected ? 0.34 : 0);
      root.scale.setScalar(home.scale);
      const weight = Math.sin(time * 1.25);
      hips.rotation.y = 0.12;
      hips.rotation.z = weight * 0.03;
      chest.rotation.x = Math.sin(time * 1.6) * 0.02;
      chest.scale.y = 1 + Math.sin(time * 1.6) * 0.012;
      head.rotation.y = -0.04 + Math.sin(time * 0.7) * 0.05;
      head.rotation.z = -weight * 0.03;
      armR.pivot.rotation.set(0.45, 0.15, -0.35);
      foreR.pivot.rotation.x = 0.85 + Math.sin(time * 1.4) * 0.04;
      armL.pivot.rotation.set(0.18, -0.05, 0.22);
      foreL.pivot.rotation.x = 0.22;
      legR.pivot.rotation.x = -0.05 + weight * 0.03;
      shinR.pivot.rotation.x = 0.08;
      legL.pivot.rotation.x = 0.06 - weight * 0.03;
      shinL.pivot.rotation.x = 0.06;
      for (let i = 0; i < strands.length; i++) {
        const lock = strands[i];
        if (!lock) continue;
        lock.rotation.z = Math.sin(time * 2.1 + i * 0.7) * 0.08;
        lock.rotation.x = Math.cos(time * 1.7 + i) * 0.05;
      }
      strandSwing = strands[0]?.rotation.z ?? 0;
      const shut = blink(time, 0.4);
      for (const lid of drawn.lids) lid.scale.y = 0.01 + shut * 0.045;
      root.updateWorldMatrix(true, true);
      handR.getWorldPosition(handWorld);
      root.worldToLocal(handWorld);
      crook.position.copy(handWorld);
      crook.rotation.set(0.15, 0.1, 0.35 + Math.sin(time * 0.9) * 0.04);
      const ringMat = mark.material as THREE.MeshBasicMaterial;
      ringMat.opacity = selected ? 0.95 : 0.28;
      mark.scale.setScalar(selected ? 1.12 : 0.92);
    },
  };
}

export function buildCalder(): HumanRig {
  const root = new THREE.Group();
  root.name = "Calder";
  root.userData.hero = "calder";
  const skin = mat(0xd7a06c, 0.62, 0xb07848, 0.03);
  const hairMat = mat(0xc9962e, 0.48, 0xe0a040, 0.1);
  const tunic = mat(0xc47a3a, 0.76, 0xa85e28, 0.06);
  const tunicDeep = mat(0x8d4e22, 0.8, 0x6a3818, 0.04);
  const pants = mat(0x6d5340, 0.82, 0x4a3828, 0.04);
  const boot = mat(0x3a2a22, 0.74, 0x241810, 0.03);
  const wood = mat(0x6a4128, 0.72, 0x3a2418, 0.04);
  const dustMat = new THREE.MeshStandardMaterial({
    color: 0xf0c14a,
    emissive: 0xc47a20,
    emissiveIntensity: 0.35,
    roughness: 0.4,
    side: THREE.DoubleSide,
  });
  const mark = ring(root, 0xffd56a);
  shadow(root, 0.36);

  const hips = new THREE.Group();
  hips.position.y = 0.84;
  root.add(hips);
  const chest = new THREE.Group();
  hips.add(chest);
  const tunicBody = lathe(chest, tunic, [
    [0.15, -0.08],
    [0.118, 0.02],
    [0.13, 0.12],
    [0.155, 0.22],
    [0.168, 0.32],
    [0.136, 0.4],
    [0.052, 0.46],
  ]);
  tunicBody.scale.z = 0.8;
  lathe(chest, tunicDeep, [
    [0.155, -0.1],
    [0.16, -0.02],
    [0.12, 0.04],
  ]);
  orb(chest, tunic, [-0.18, 0.33, 0], [0.06, 0.052, 0.052]);
  orb(chest, tunic, [0.18, 0.33, 0], [0.06, 0.052, 0.052]);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.05, 0.09, 12), skin);
  neck.position.y = 0.45;
  chest.add(neck);
  const head = new THREE.Group();
  head.position.y = 0.58;
  chest.add(head);
  orb(head, skin, [0, 0, 0], [0.102, 0.116, 0.106]);
  orb(head, skin, [0, -0.072, 0.018], [0.08, 0.048, 0.074]);
  orb(head, skin, [0, -0.108, 0.038], [0.03, 0.018, 0.02]);
  const drawn = humanFace(head, skin, hairMat, 0x5c3a22, 0.034, 0.102, -0.4, 1.05);
  const spikes: THREE.Object3D[] = [];
  for (let i = 0; i < 7; i++) {
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.11 + (i % 3) * 0.03, 5), hairMat);
    spike.position.set((i - 3) * 0.022, 0.12, -0.01);
    spike.rotation.z = (i - 3) * 0.22;
    spike.rotation.x = -0.15;
    head.add(spike);
    spikes.push(spike);
  }

  const armR = hang(chest, tunic, 0.26, 0.05, 0.04);
  armR.pivot.position.set(-0.19, 0.3, 0);
  const foreR = hang(armR.tip, skin, 0.24, 0.034, 0.026);
  armR.tip.add(foreR.pivot);
  const handR = hand(foreR.tip, skin, -1);
  const armL = hang(chest, tunic, 0.26, 0.05, 0.04);
  armL.pivot.position.set(0.19, 0.3, 0);
  const foreL = hang(armL.tip, skin, 0.24, 0.034, 0.026);
  armL.tip.add(foreL.pivot);
  hand(foreL.tip, skin, 1);

  const legR = hang(hips, pants, 0.38, 0.078, 0.054);
  legR.pivot.position.set(-0.09, 0, 0);
  const shinR = hang(legR.tip, pants, 0.34, 0.05, 0.036);
  legR.tip.add(shinR.pivot);
  orb(shinR.tip, boot, [0, -0.015, 0.035], [0.05, 0.03, 0.08]);
  const legL = hang(hips, pants, 0.38, 0.078, 0.054);
  legL.pivot.position.set(0.09, 0, 0);
  const shinL = hang(legL.tip, pants, 0.34, 0.05, 0.036);
  legL.tip.add(shinL.pivot);
  orb(shinL.tip, boot, [0, -0.015, 0.035], [0.05, 0.03, 0.08]);

  const ribbons: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const ribbon = new THREE.Mesh(new THREE.TorusGeometry(0.26 + i * 0.05, 0.008, 6, 28), dustMat);
    ribbon.position.y = 0.02 + i * 0.07;
    ribbon.rotation.x = Math.PI / 2 + i * 0.25;
    hips.add(ribbon);
    ribbons.push(ribbon);
  }

  const wand = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.42, 8), wood);
  root.add(wand);
  const gem = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.035, 0),
    new THREE.MeshStandardMaterial({ color: 0xffe08a, emissive: 0xff9a2a, emissiveIntensity: 0.6, roughness: 0.3 }),
  );
  wand.add(gem);
  gem.position.y = 0.24;

  const handWorld = new THREE.Vector3();
  let spin = 0;

  return {
    id: "calder",
    root,
    motion: () => spin,
    tick(time, selected, narrow) {
      const home = homeFor("calder", narrow);
      root.position.set(home.x, Math.sin(time * 1.5) * 0.01, selected ? 0.34 : 0);
      root.scale.setScalar(home.scale * 0.94);
      const weight = Math.sin(time * 1.4);
      hips.rotation.y = -0.1;
      hips.rotation.z = weight * 0.035;
      chest.rotation.x = Math.sin(time * 1.8) * 0.025;
      chest.scale.y = 1 + Math.sin(time * 2.2) * 0.015;
      head.rotation.y = 0.04 + Math.sin(time * 0.8) * 0.05;
      head.rotation.z = Math.sin(time * 1.6) * 0.03;
      armR.pivot.rotation.set(0.55, 0.2, -0.4);
      foreR.pivot.rotation.x = 0.7;
      armL.pivot.rotation.set(0.7, -0.2, 0.55);
      foreL.pivot.rotation.x = 0.45;
      legR.pivot.rotation.x = 0.04;
      shinR.pivot.rotation.x = 0.08;
      legL.pivot.rotation.x = -0.02 + weight * 0.03;
      shinL.pivot.rotation.x = 0.1;
      for (let i = 0; i < spikes.length; i++) {
        const spike = spikes[i];
        if (!spike) continue;
        spike.rotation.z = (i - 3) * 0.22 + Math.sin(time * 2.4 + i) * 0.06;
      }
      for (let i = 0; i < ribbons.length; i++) {
        const ribbon = ribbons[i];
        if (!ribbon) continue;
        ribbon.rotation.z = time * (0.6 + i * 0.25);
        ribbon.rotation.y = Math.sin(time * 1.3 + i) * 0.2;
      }
      spin = ribbons[0]?.rotation.z ?? 0;
      const shut = blink(time, 1.1);
      for (const lid of drawn.lids) lid.scale.y = 0.01 + shut * 0.04;
      root.updateWorldMatrix(true, true);
      handR.getWorldPosition(handWorld);
      root.worldToLocal(handWorld);
      wand.position.copy(handWorld);
      wand.rotation.set(0.5, 0.3, -0.4);
      const ringMat = mark.material as THREE.MeshBasicMaterial;
      ringMat.opacity = selected ? 0.95 : 0.28;
      mark.scale.setScalar(selected ? 1.12 : 0.92);
    },
  };
}

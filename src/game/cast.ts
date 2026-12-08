import * as THREE from "three";
import type { HeroId } from "./heroes.ts";
import { buildFortniteHunter, type FortniteRig } from "./fortnite-rig.ts";
import { buildCalder, buildSoren } from "./humans.ts";

export interface CastMember {
  id: HeroId;
  root: THREE.Group;
  /** A channel that changes while the idle plays, so the rig cannot be a frozen prop. */
  motion: () => number;
  tick: (time: number, selected: boolean, narrow: boolean) => void;
}

export interface HunterCast {
  root: THREE.Group;
  members: Record<HeroId, CastMember>;
  hunter: FortniteRig;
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

function homeFor(id: HeroId, narrow: boolean): { x: number; scale: number } {
  if (narrow) {
    if (id === "soren") return { x: -1.05, scale: 0.5 };
    if (id === "calder") return { x: -0.35, scale: 0.5 };
    if (id === "hunter") return { x: 0.35, scale: 0.5 };
    return { x: 1.05, scale: 0.32 };
  }
  if (id === "soren") return { x: -2.2, scale: 0.92 };
  if (id === "calder") return { x: -0.75, scale: 0.92 };
  if (id === "hunter") return { x: 0.75, scale: 0.92 };
  return { x: 2.2, scale: 0.74 };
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
  const hunter = buildFortniteHunter();
  root.add(soren.root, calder.root, vesper.root, hunter.root);
  const members = { soren, calder, vesper, hunter };

  return {
    root,
    members,
    hunter,
    animate(time, selected, aspect) {
      const narrow = aspect < 0.92;
      disc.scale.set(narrow ? 0.48 : 1, 1, narrow ? 0.62 : 1);
      cap.scale.set(narrow ? 0.48 : 1, 1, narrow ? 0.62 : 1);
      soren.tick(time, selected === "soren", narrow);
      calder.tick(time, selected === "calder", narrow);
      vesper.tick(time, selected === "vesper", narrow);
      hunter.tick(time, selected === "hunter", narrow);
    },
    heroOf(object) {
      let current: THREE.Object3D | null = object;
      while (current) {
        const id = current.userData.hero;
        if (id === "soren" || id === "calder" || id === "vesper" || id === "hunter") return id;
        current = current.parent;
      }
      return null;
    },
  };
}

import * as THREE from "three";
import { paintEmblem } from "./fortnite-rig.ts";

export interface ViewArm {
  root: THREE.Group;
  muzzle: THREE.Object3D;
  animate: (time: number, swayX: number, swayY: number, recoil: number) => void;
}

export interface HunterArm extends ViewArm {
  applyTheme(cloth: number, accent: number, icon: string): void;
}

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

function cloth(color: number, emissive: number): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.78, emissive, emissiveIntensity: 0.12 });
}

/** Ochre sleeve and a short wand. Dust orbits the glowing tip. */
export function buildSandArm(): ViewArm {
  const root = new THREE.Group();
  root.name = "Sand weaver viewmodel";
  const sleeveMat = cloth(0xc47a3a, 0x8a4e1c);
  const skin = new THREE.MeshStandardMaterial({ color: 0xe2a45c, roughness: 0.55 });
  const wood = new THREE.MeshStandardMaterial({ color: 0x6a4128, roughness: 0.72 });
  const gold = new THREE.MeshStandardMaterial({
    color: 0xffe08a, emissive: 0xff9a2a, emissiveIntensity: 0.85, roughness: 0.28, metalness: 0.12,
  });
  root.add(new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
      v(0.52, -0.6, -0.2), v(0.4, -0.48, -0.46), v(0.3, -0.36, -0.74),
    ]), 18, 0.078, 12, false),
    sleeveMat,
  ));
  const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.012, 6, 14), sleeveMat);
  cuff.position.set(0.29, -0.35, -0.76);
  cuff.rotation.x = 1.1;
  root.add(cuff);
  const hand = new THREE.Mesh(new THREE.SphereGeometry(0.064, 16, 12), skin);
  hand.position.set(0.27, -0.32, -0.82);
  root.add(hand);
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, 0.26, 8), wood);
  grip.position.set(0.23, -0.24, -0.96);
  grip.rotation.x = 1.15;
  root.add(grip);
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0.2, -0.15, -1.14);
  root.add(muzzle);
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.055, 16, 12), gold);
  muzzle.add(orb);
  const dust = new THREE.Group();
  muzzle.add(dust);
  const mote = new THREE.MeshBasicMaterial({
    color: 0xffe7a8, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false,
  });
  for (let i = 0; i < 8; i++) {
    const grain = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 5), mote);
    const angle = (i / 8) * Math.PI * 2;
    grain.position.set(Math.cos(angle) * 0.09, Math.sin(angle) * 0.045, Math.sin(angle * 2) * 0.03);
    dust.add(grain);
  }
  const ribbon = new THREE.Mesh(
    new THREE.TorusGeometry(0.09, 0.006, 6, 18, Math.PI * 1.4),
    mote,
  );
  dust.add(ribbon);
  return {
    root,
    muzzle,
    animate(time, swayX, swayY, recoil) {
      root.rotation.set(swayX * 0.35 + recoil * 0.12, swayY * 0.2, -swayY * 0.45);
      dust.rotation.z = time * 4.2;
      dust.rotation.y = time * 1.8;
      gold.emissiveIntensity = 0.75 + Math.sin(time * 6) * 0.18 + recoil * 1.7;
      grip.rotation.x = 1.15 + recoil * 0.45;
    },
  };
}

/** Long black sleeve, a pale hand, and a night shard that flickers when it fires. */
export function buildNightArm(): ViewArm {
  const root = new THREE.Group();
  root.name = "Night warden viewmodel";
  const sleeveMat = cloth(0x161820, 0x10121a);
  const skin = new THREE.MeshStandardMaterial({ color: 0xb7c5d6, roughness: 0.5, emissive: 0x8ea0b8, emissiveIntensity: 0.06 });
  const shardMat = new THREE.MeshStandardMaterial({
    color: 0x2a2148, emissive: 0xb388ff, emissiveIntensity: 0.7, roughness: 0.22, metalness: 0.18,
  });
  root.add(new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
      v(0.5, -0.66, -0.16), v(0.4, -0.52, -0.42), v(0.32, -0.4, -0.68), v(0.27, -0.34, -0.84),
    ]), 20, 0.062, 12, false),
    sleeveMat,
  ));
  const hand = new THREE.Group();
  hand.position.set(0.25, -0.31, -0.9);
  root.add(hand);
  hand.add(new THREE.Mesh(new THREE.SphereGeometry(0.048, 14, 10), skin));
  for (let i = 0; i < 3; i++) {
    const finger = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.009, 0.07, 5), skin);
    finger.position.set((i - 1) * 0.016, -0.01, -0.04);
    finger.rotation.x = 1.15;
    hand.add(finger);
  }
  const staff = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.016, 0.34, 7),
    new THREE.MeshStandardMaterial({ color: 0x1a1424, roughness: 0.45, metalness: 0.2 }),
  );
  staff.position.set(0.22, -0.22, -1.02);
  staff.rotation.x = 1.05;
  root.add(staff);
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0.19, -0.12, -1.18);
  root.add(muzzle);
  const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 0), shardMat);
  shard.scale.set(0.7, 1.35, 0.7);
  muzzle.add(shard);
  return {
    root,
    muzzle,
    animate(time, swayX, swayY, recoil) {
      root.rotation.set(swayX * 0.3 + recoil * 0.1, swayY * 0.18, -swayY * 0.4);
      shard.rotation.y = time * 1.6;
      shardMat.emissiveIntensity = 0.55 + Math.sin(time * 7) * 0.2 + recoil * 2;
      staff.rotation.x = 1.05 + recoil * 0.4;
    },
  };
}

/** A sleeved arm and a short rifle whose glow follows the outfit on the dais. */
export function buildHunterArm(): HunterArm {
  const root = new THREE.Group();
  root.name = "Fortnite hunter viewmodel";
  const sleeveMat = cloth(0x1d4e89, 0x163a66);
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0x4aa3ff,
    emissive: 0x4aa3ff,
    emissiveIntensity: 0.7,
    roughness: 0.28,
    metalness: 0.12,
  });
  const emblemMat = new THREE.MeshBasicMaterial({ color: 0x4aa3ff });
  root.add(new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
      v(0.52, -0.6, -0.2), v(0.4, -0.48, -0.46), v(0.3, -0.36, -0.74),
    ]), 18, 0.07, 12, false),
    sleeveMat,
  ));
  const badge = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 0.06), emblemMat);
  badge.position.set(0.34, -0.4, -0.62);
  root.add(badge);
  const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.42), accentMat);
  barrel.position.set(0.22, -0.22, -1.02);
  root.add(barrel);
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0.2, -0.16, -1.16);
  root.add(muzzle);
  const glow = new THREE.Mesh(new THREE.SphereGeometry(0.04, 12, 10), accentMat);
  muzzle.add(glow);
  return {
    root,
    muzzle,
    animate(time, swayX, swayY, recoil) {
      root.rotation.set(swayX * 0.32 + recoil * 0.12, swayY * 0.18, -swayY * 0.4);
      glow.rotation.y = time * 2;
      accentMat.emissiveIntensity = 0.55 + Math.sin(time * 6) * 0.16 + recoil * 1.6;
      barrel.rotation.x = recoil * 0.2;
    },
    applyTheme(clothColor, accent, icon) {
      sleeveMat.color.setHex(clothColor);
      sleeveMat.emissive.setHex(clothColor);
      accentMat.color.setHex(accent);
      accentMat.emissive.setHex(accent);
      paintEmblem(emblemMat, icon, accent);
    },
  };
}

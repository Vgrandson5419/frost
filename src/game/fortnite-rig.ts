import * as THREE from "three";
import type { HunterTheme } from "../api/fortniteCosmetics.ts";
import type { CastMember } from "./cast.ts";

const globe = new THREE.SphereGeometry(1, 18, 14);
const generations = new WeakMap<THREE.Material, number>();

export interface FortniteRig extends CastMember {
  applyTheme(theme: HunterTheme): void;
}

function homeFor(narrow: boolean): { x: number; scale: number } {
  return narrow ? { x: 0.35, scale: 0.5 } : { x: 0.75, scale: 0.92 };
}

function mat(color: number, roughness = 0.62): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness: 0.04,
    emissive: color,
    emissiveIntensity: 0.06,
  });
}

export function paintEmblem(material: THREE.MeshBasicMaterial, icon: string, accent: number): void {
  const mine = (generations.get(material) ?? 0) + 1;
  generations.set(material, mine);
  const previous = material.map;
  if (!icon) {
    material.map = null;
    material.color.setHex(accent);
    material.needsUpdate = true;
    previous?.dispose();
    return;
  }
  const loader = new THREE.TextureLoader();
  loader.setCrossOrigin("anonymous");
  loader.load(
    icon,
    (texture) => {
      if (generations.get(material) !== mine) {
        texture.dispose();
        return;
      }
      texture.colorSpace = THREE.SRGBColorSpace;
      material.map = texture;
      material.color.setHex(0xffffff);
      material.needsUpdate = true;
      previous?.dispose();
    },
    undefined,
    () => {
      if (generations.get(material) !== mine) return;
      material.map = null;
      material.color.setHex(accent);
      material.needsUpdate = true;
    },
  );
}

export function buildFortniteHunter(): FortniteRig {
  const root = new THREE.Group();
  root.name = "Fortnite hunter";
  root.userData.hero = "hunter";
  const clothMat = mat(0x1d4e89, 0.72);
  const accentMat = mat(0x4aa3ff, 0.45);
  const skin = mat(0xd7b094, 0.58);
  const dark = mat(0x1a1c24, 0.8);
  const emblemMat = new THREE.MeshBasicMaterial({ color: 0x4aa3ff });
  const mark = new THREE.Mesh(
    new THREE.TorusGeometry(0.42, 0.016, 8, 36),
    new THREE.MeshBasicMaterial({ color: 0x4aa3ff, transparent: true, opacity: 0.35 }),
  );
  mark.rotation.x = Math.PI / 2;
  mark.position.y = 0.02;
  root.add(mark);
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.36, 24),
    new THREE.MeshBasicMaterial({ color: 0x152033, transparent: true, opacity: 0.32, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  root.add(shadow);

  const hips = new THREE.Group();
  hips.position.y = 0.92;
  root.add(hips);
  const pelvis = new THREE.Mesh(globe, clothMat);
  pelvis.scale.set(0.16, 0.1, 0.11);
  hips.add(pelvis);
  const chest = new THREE.Group();
  chest.position.y = 0.28;
  hips.add(chest);
  const torso = new THREE.Mesh(globe, clothMat);
  torso.scale.set(0.2, 0.24, 0.12);
  chest.add(torso);
  const emblem = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.16), emblemMat);
  emblem.position.set(0, 0.04, 0.12);
  chest.add(emblem);
  const cape = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.55), accentMat);
  cape.position.set(0, -0.02, -0.12);
  chest.add(cape);

  const head = new THREE.Group();
  head.position.y = 0.36;
  chest.add(head);
  const skull = new THREE.Mesh(globe, skin);
  skull.scale.set(0.11, 0.13, 0.11);
  head.add(skull);
  const hair = new THREE.Mesh(globe, accentMat);
  hair.scale.set(0.12, 0.08, 0.12);
  hair.position.y = 0.08;
  head.add(hair);
  const eye = new THREE.MeshBasicMaterial({ color: 0x1a1c24 });
  for (const sign of [-1, 1]) {
    const dot = new THREE.Mesh(globe, eye);
    dot.scale.set(0.016, 0.018, 0.01);
    dot.position.set(sign * 0.038, 0.02, 0.12);
    head.add(dot);
  }

  const armR = limb(chest, clothMat, -0.22);
  const armL = limb(chest, clothMat, 0.22);
  const legR = limb(hips, dark, -0.08);
  const legL = limb(hips, dark, 0.08);
  legR.pivot.scale.set(1, 1.15, 1);
  legL.pivot.scale.set(1, 1.15, 1);

  let capeSwing = 0;

  return {
    id: "hunter",
    root,
    motion: () => capeSwing,
    tick(time, selected, narrow) {
      const home = homeFor(narrow);
      root.position.set(home.x, Math.sin(time * 1.4) * 0.01, selected ? 0.34 : 0);
      root.scale.setScalar(home.scale);
      const sway = Math.sin(time * 1.3);
      chest.rotation.x = Math.sin(time * 1.6) * 0.03;
      head.rotation.y = Math.sin(time * 0.7) * 0.08;
      armR.pivot.rotation.set(0.4 + sway * 0.04, 0.1, -0.35);
      armL.pivot.rotation.set(0.25, -0.05, 0.3);
      legR.pivot.rotation.x = sway * 0.04;
      legL.pivot.rotation.x = -sway * 0.04;
      cape.rotation.x = 0.12 + Math.sin(time * 2.2) * 0.08;
      capeSwing = cape.rotation.x;
      const ringMat = mark.material as THREE.MeshBasicMaterial;
      ringMat.opacity = selected ? 0.95 : 0.28;
      mark.scale.setScalar(selected ? 1.12 : 0.92);
    },
    applyTheme(theme) {
      clothMat.color.setHex(theme.cloth);
      clothMat.emissive.setHex(theme.cloth);
      accentMat.color.setHex(theme.accent);
      accentMat.emissive.setHex(theme.accent);
      emblemMat.color.setHex(theme.accent);
      (mark.material as THREE.MeshBasicMaterial).color.setHex(theme.accent);
      paintEmblem(emblemMat, theme.icon, theme.accent);
    },
  };
}

function limb(parent: THREE.Object3D, material: THREE.Material, x: number): { pivot: THREE.Group } {
  const pivot = new THREE.Group();
  pivot.position.set(x, 0.02, 0);
  parent.add(pivot);
  const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.28, 4, 8), material);
  mesh.position.y = -0.2;
  pivot.add(mesh);
  return { pivot };
}

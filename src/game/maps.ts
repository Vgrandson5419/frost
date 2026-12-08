import * as THREE from "three";

export interface ArenaLook {
  fog: number;
  background: number;
  nightSky: boolean;
  density: number;
  sky: number;
  ground: number;
  hemi: number;
  moon: number;
  fill: number;
  fillColor: number;
}

const TITLE: ArenaLook = {
  fog: 0x879bd9,
  background: 0x10182c,
  nightSky: true,
  density: 0.0046,
  sky: 0xd4eaff,
  ground: 0x745aab,
  hemi: 1.52,
  moon: 1.8,
  fill: 1.85,
  fillColor: 0xffdfbd,
};

const LOOKS: ArenaLook[] = [
  {
    fog: 0x101a2c,
    background: 0x070d16,
    nightSky: true,
    density: 0.0065,
    sky: 0x9bb7d8,
    ground: 0x1c2830,
    hemi: 1.05,
    moon: 2.15,
    fill: 0.65,
    fillColor: 0xc5d8ee,
  },
  {
    fog: 0x16141f,
    background: 0x0a0812,
    nightSky: true,
    density: 0.007,
    sky: 0x6a6490,
    ground: 0x2a2018,
    hemi: 0.8,
    moon: 1.05,
    fill: 1.45,
    fillColor: 0xffd0a0,
  },
  {
    fog: 0x4e7a40,
    background: 0x16331c,
    nightSky: false,
    density: 0.011,
    sky: 0xd5e7a4,
    ground: 0x3d6a32,
    hemi: 1.35,
    moon: 0.22,
    fill: 0.95,
    fillColor: 0xfff0c0,
  },
];

export function arenaIndex(level: number): number {
  return (Math.max(1, Math.floor(level)) - 1) % LOOKS.length;
}

export function arenaName(level: number): string {
  return ["the night lake", "the sleeping town", "the green undercroft"][arenaIndex(level)] ?? "the night lake";
}

function std(color: number, roughness = 0.86, emissive = 0x000000, emissiveIntensity = 0): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, emissive, emissiveIntensity });
}

function disc(
  parent: THREE.Object3D,
  color: number,
  radius: number,
  y: number,
  emissive = 0x000000,
  intensity = 0,
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(radius, 56), std(color, 0.92, emissive, intensity));
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = y;
  parent.add(mesh);
  return mesh;
}

function instances(
  parent: THREE.Object3D,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  place: (object: THREE.Object3D, index: number) => void,
  count: number,
): void {
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  const object = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    object.position.set(0, 0, 0);
    object.rotation.set(0, 0, 0);
    object.scale.set(1, 1, 1);
    place(object, i);
    object.updateMatrix();
    mesh.setMatrixAt(i, object.matrix);
  }
  parent.add(mesh);
}

function buildForest(): THREE.Group {
  const root = new THREE.Group();
  root.name = "Night lake";
  disc(root, 0x142018, 86, 0);
  const bank = disc(root, 0x1a3324, 28, 0.02);
  const lake = disc(root, 0x0c3058, 20, 0.06, 0x123868, 0.45);
  const glint = disc(root, 0xc5d8f0, 4.2, 0.08, 0xd0e4ff, 0.35);
  bank.position.z = -16;
  lake.position.z = -16;
  glint.position.set(2, 0.08, -22);

  const spots: { x: number; z: number; s: number }[] = [];
  for (let i = 0; i < 48; i++) {
    const angle = i * 2.399 + (i % 5) * 0.2;
    const ring = 30 + (i % 7) * 6.5;
    const x = Math.cos(angle) * ring;
    const z = Math.sin(angle) * ring - 10;
    if (x * x + (z + 16) * (z + 16) < 26 * 26) continue;
    spots.push({ x, z, s: 1.1 + (i % 4) * 0.45 });
  }
  const bark = std(0x2a2118, 0.92);
  const needle = std(0x14281c, 0.88);
  instances(root, new THREE.CylinderGeometry(0.22, 0.32, 1, 6), bark, (object, i) => {
    const spot = spots[i];
    if (!spot) return;
    object.position.set(spot.x, spot.s * 1.1, spot.z);
    object.scale.set(spot.s, spot.s * 2.4, spot.s);
  }, spots.length);
  instances(root, new THREE.ConeGeometry(1, 2.2, 7), needle, (object, i) => {
    const spot = spots[i];
    if (!spot) return;
    object.position.set(spot.x, spot.s * 3.3, spot.z);
    object.scale.set(spot.s * 1.8, spot.s * 2.6, spot.s * 1.8);
  }, spots.length);

  const rocks = [
    [-18, 0.4, -4, 1.4], [16, 0.35, 2, 1.1], [-8, 0.3, 8, 0.8], [22, 0.5, -28, 1.6],
  ] as const;
  instances(root, new THREE.DodecahedronGeometry(1, 0), std(0x3a4550, 0.8), (object, i) => {
    const rock = rocks[i];
    if (!rock) return;
    object.position.set(rock[0], rock[1], rock[2]);
    object.scale.setScalar(rock[3]);
    object.rotation.y = i;
  }, rocks.length);
  return root;
}

function buildTown(): THREE.Group {
  const root = new THREE.Group();
  root.name = "Night town";
  disc(root, 0x2a2724, 86, 0);
  disc(root, 0x3a342c, 18, 0.03);
  const houses: { x: number; z: number; w: number; h: number; d: number }[] = [];
  for (let gx = -3; gx <= 3; gx++) {
    for (let gz = -3; gz <= 2; gz++) {
      if (Math.abs(gx) < 2 && gz > -2 && gz < 2) continue;
      houses.push({
        x: gx * 16,
        z: gz * 15 - 8,
        w: 6.5 + (Math.abs(gx + gz) % 3),
        h: 4.2 + (Math.abs(gx * 2 + gz) % 4) * 1.3,
        d: 6 + (Math.abs(gz) % 2),
      });
    }
  }
  const wall = std(0x2c313c, 0.78);
  const roof = std(0x1a1420, 0.7);
  const windowMat = std(0xffe2b0, 0.4, 0xffb45a, 0.85);
  instances(root, new THREE.BoxGeometry(1, 1, 1), wall, (object, i) => {
    const house = houses[i];
    if (!house) return;
    object.position.set(house.x, house.h / 2, house.z);
    object.scale.set(house.w, house.h, house.d);
  }, houses.length);
  instances(root, new THREE.BoxGeometry(1, 1, 1), roof, (object, i) => {
    const house = houses[i];
    if (!house) return;
    object.position.set(house.x, house.h + 0.35, house.z);
    object.scale.set(house.w + 0.6, 0.7, house.d + 0.6);
  }, houses.length);
  instances(root, new THREE.BoxGeometry(0.7, 1.1, 0.12), windowMat, (object, i) => {
    const house = houses[Math.floor(i / 2)];
    if (!house) return;
    const side = i % 2 === 0 ? -1 : 1;
    object.position.set(house.x + side * house.w * 0.22, house.h * 0.55, house.z + house.d / 2 + 0.08);
  }, houses.length * 2);

  const lamps = [[-12, -4], [12, -4], [-12, -22], [12, -22]] as const;
  const pole = std(0x1a1c22, 0.6);
  const glow = std(0xffe6b0, 0.3, 0xffc56a, 1);
  for (const [x, z] of lamps) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 4.2, 6), pole);
    post.position.set(x, 2.1, z);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), glow);
    bulb.position.set(x, 4.3, z);
    const light = new THREE.PointLight(0xffc56a, 8, 18, 2);
    light.position.set(x, 4.4, z);
    root.add(post, bulb, light);
  }
  return root;
}

function buildWarren(): THREE.Group {
  const root = new THREE.Group();
  root.name = "Green undercroft";
  const ceiling = new THREE.Mesh(
    new THREE.SphereGeometry(92, 28, 16, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x2c6a34, side: THREE.BackSide }),
  );
  ceiling.position.y = -6;
  root.add(ceiling);
  disc(root, 0x3d8a3a, 86, 0);
  disc(root, 0x67a84a, 8, 0.04);
  const path = new THREE.Mesh(new THREE.BoxGeometry(6, 0.08, 52), std(0xc8b48a, 0.9, 0xffe8b0, 0.08));
  path.position.set(0, 0.05, -18);
  root.add(path);

  const moss = std(0x5d8a52, 0.82, 0x1a3a18, 0.05);
  const stone = std(0x6d7a68, 0.72, 0x243028, 0.04);
  for (const side of [-1, 1]) {
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.8, 9, 8), stone);
    pillar.position.set(side * 18, 4.5, -6);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.8, 3.4), moss);
    cap.position.set(side * 18, 9.1, -6);
    root.add(pillar, cap);
  }

  const archGeo = new THREE.TorusGeometry(3.4, 0.55, 8, 18, Math.PI);
  for (let i = 0; i < 7; i++) {
    const arch = new THREE.Mesh(archGeo, i % 2 === 0 ? moss : stone);
    arch.position.set((i - 3) * 8.2, 3.4, -42);
    arch.rotation.y = Math.PI;
    root.add(arch);
  }

  const eggGeo = new THREE.SphereGeometry(1.7, 18, 14);
  eggGeo.scale(1, 1.25, 1);
  const eggs = [[-14, -2], [14, -2], [-22, -24], [22, -24]] as const;
  for (const [x, z] of eggs) {
    const egg = new THREE.Mesh(eggGeo, moss);
    egg.position.set(x, 1.7, z);
    const eye = std(0x1a2418, 0.5);
    for (const side of [-1, 1]) {
      const slit = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), eye);
      slit.scale.set(1.5, 0.4, 0.35);
      slit.position.set(x + side * 0.42, 2.05, z + 1.85);
      root.add(slit);
    }
    const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.1, 0.1), eye);
    mouth.position.set(x, 1.25, z + 1.9);
    root.add(egg, mouth);
  }

  const colors = [0x7ec8ff, 0xf2a0c8, 0xfff4c8, 0xffffff];
  colors.forEach((color, c) => {
    instances(root, new THREE.SphereGeometry(0.18, 6, 5), std(color, 0.5, color, 0.2), (object, i) => {
      const angle = i * 2.2 + c;
      const cluster = c < 2 ? -1 : 1;
      object.position.set(cluster * (8 + (i % 4) * 1.3) + Math.cos(angle) * 1.4, 0.2, -12 - c * 3 + Math.sin(angle));
      object.scale.setScalar(0.7 + (i % 3) * 0.25);
    }, 18);
  });

  const shaftMat = new THREE.MeshBasicMaterial({
    color: 0xfff6d0,
    transparent: true,
    opacity: 0.09,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  for (const [x, z] of [[-6, -20], [4, -30], [0, -8]] as const) {
    const shaft = new THREE.Mesh(new THREE.ConeGeometry(2.4, 22, 8, 1, true), shaftMat);
    shaft.position.set(x, 14, z);
    root.add(shaft);
  }
  return root;
}

export function buildArenas(): {
  root: THREE.Group;
  apply: (level: number, playing: boolean) => ArenaLook;
} {
  const root = new THREE.Group();
  const maps = [buildForest(), buildTown(), buildWarren()];
  root.add(...maps);
  return {
    root,
    apply(level, playing) {
      const index = playing ? arenaIndex(level) : -1;
      maps.forEach((map, i) => {
        map.visible = i === index;
      });
      return playing ? LOOKS[index] ?? LOOKS[0] : TITLE;
    },
  };
}

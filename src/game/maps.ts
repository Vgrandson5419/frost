// Visual arenas only. Flight bounds and hit tests stay in game.ts and never read these meshes.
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

function hash(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

interface Stage {
  root: THREE.Group;
  far: THREE.Group;
  ground: THREE.Group;
  contact: THREE.Group;
  props: THREE.Group;
  air: THREE.Group;
}

function stage(name: string): Stage {
  const root = new THREE.Group();
  root.name = name;
  const far = new THREE.Group();
  const ground = new THREE.Group();
  const contact = new THREE.Group();
  const props = new THREE.Group();
  const air = new THREE.Group();
  far.name = "far";
  ground.name = "ground";
  contact.name = "contact";
  props.name = "props";
  air.name = "air";
  root.add(far, ground, contact, props, air);
  return { root, far, ground, contact, props, air };
}

type RGB = [number, number, number];

const painted = new Map<string, THREE.CanvasTexture>();

function paint(key: string, size: number, draw: (ctx: CanvasRenderingContext2D, size: number) => void): THREE.CanvasTexture {
  const cached = painted.get(key);
  if (cached) return cached;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not paint a map texture");
  draw(ctx, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  painted.set(key, texture);
  return texture;
}

function clamp01(t: number): number {
  return t < 0 ? 0 : t > 1 ? 1 : t;
}

function smooth(t: number): number {
  const u = clamp01(t);
  return u * u * (3 - 2 * u);
}

function byte(n: number): number {
  return n < 0 ? 0 : n > 255 ? 255 : n;
}

function mix(a: RGB, b: RGB, t: number): RGB {
  const u = clamp01(t);
  return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
}

function shade(color: RGB, amount: number): RGB {
  return [color[0] + amount, color[1] + amount, color[2] + amount];
}

function noise(x: number, z: number): number {
  const x0 = Math.floor(x);
  const z0 = Math.floor(z);
  const fx = x - x0;
  const fz = z - z0;
  const sx = fx * fx * (3 - 2 * fx);
  const sz = fz * fz * (3 - 2 * fz);
  const sample = (ix: number, iz: number) => hash(ix * 17 + iz * 47);
  const n00 = sample(x0, z0);
  const n10 = sample(x0 + 1, z0);
  const n01 = sample(x0, z0 + 1);
  const n11 = sample(x0 + 1, z0 + 1);
  return n00 * (1 - sx) * (1 - sz) + n10 * sx * (1 - sz) + n01 * (1 - sx) * sz + n11 * sx * sz;
}

function field(x: number, z: number): number {
  return noise(x, z) * 0.62 + noise(x * 2.15 + 3.1, z * 2.15) * 0.28 + noise(x * 4.4 + 8, z * 4.4) * 0.1;
}

function wrapped(x: number, z: number, period: number): number {
  const x0 = Math.floor(x);
  const z0 = Math.floor(z);
  const fx = x - x0;
  const fz = z - z0;
  const sx = fx * fx * (3 - 2 * fx);
  const sz = fz * fz * (3 - 2 * fz);
  const wrap = (n: number) => ((n % period) + period) % period;
  const sample = (ix: number, iz: number) => hash(wrap(ix) * 19 + wrap(iz) * 53);
  const n00 = sample(x0, z0);
  const n10 = sample(x0 + 1, z0);
  const n01 = sample(x0, z0 + 1);
  const n11 = sample(x0 + 1, z0 + 1);
  return n00 * (1 - sx) * (1 - sz) + n10 * sx * (1 - sz) + n01 * (1 - sx) * sz + n11 * sx * sz;
}

function write(ctx: CanvasRenderingContext2D, size: number, colorAt: (x: number, z: number) => RGB, span: number): void {
  const image = ctx.createImageData(size, size);
  const pix = image.data;
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const u = (px + 0.5) / size;
      const v = (py + 0.5) / size;
      const x = (u - 0.5) * span;
      const z = -(v - 0.5) * span;
      const color = colorAt(x, z);
      const i = (py * size + px) * 4;
      pix[i] = byte(color[0]);
      pix[i + 1] = byte(color[1]);
      pix[i + 2] = byte(color[2]);
      pix[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
}

function chart(key: string, radius: number, colorAt: (x: number, z: number) => RGB): THREE.CanvasTexture {
  return paint(key, 512, (ctx, size) => write(ctx, size, colorAt, radius * 2));
}

function shadowMap(): THREE.CanvasTexture {
  return paint("contact-shadow", 256, (ctx, size) => {
    const fade = ctx.createRadialGradient(size / 2, size / 2, size * 0.08, size / 2, size / 2, size * 0.5);
    fade.addColorStop(0, "rgba(0,0,0,0.55)");
    fade.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, size, size);
  });
}

function lay(
  parent: THREE.Object3D,
  key: string,
  radius: number,
  y: number,
  colorAt: (x: number, z: number) => RGB,
  roughness: number,
  emissive = 0,
  intensity = 0,
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(radius, 72), lit(chart(key, radius, colorAt), roughness, emissive, intensity));
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = y;
  parent.add(mesh);
  return mesh;
}

function lit(map: THREE.Texture, roughness = 0.88, emissive = 0x000000, intensity = 0): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    map,
    roughness,
    metalness: roughness < 0.55 ? 0.42 : 0.06,
    emissive,
    emissiveIntensity: intensity,
  });
}

function contact(parent: THREE.Object3D, spots: readonly (readonly [number, number, number])[]): void {
  const material = new THREE.MeshBasicMaterial({
    map: shadowMap(),
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), material, spots.length);
  const object = new THREE.Object3D();
  spots.forEach(([x, z, scale], i) => {
    object.position.set(x, 0.14, z);
    object.rotation.x = -Math.PI / 2;
    object.scale.set(scale, scale, 1);
    object.updateMatrix();
    mesh.setMatrixAt(i, object.matrix);
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.renderOrder = 3;
  parent.add(mesh);
}

function scatter(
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
  mesh.instanceMatrix.needsUpdate = true;
  parent.add(mesh);
}

function buildForest(): Stage {
  const land = stage("Night lake");
  const soil: RGB = [20, 34, 26];
  const grass: RGB = [36, 74, 46];
  const lane: RGB = [86, 128, 84];
  lay(land.ground, "forest-floor", 86, 0, (x, z) => {
    const lakeD = Math.hypot(x, z + 16);
    const bank = smooth((36 - lakeD) / 14);
    let color = mix(soil, grass, bank);
    const laneT = smooth((11 - Math.abs(x)) / 2.4) * smooth((36 - Math.abs(z - 4)) / 6);
    color = mix(color, lane, laneT * smooth((lakeD - 21) / 2.2));
    return shade(color, (field(x * 0.09, z * 0.09) - 0.45) * 46);
  }, 0.92);
  const deep: RGB = [8, 34, 74];
  const shall: RGB = [28, 82, 132];
  lay(land.ground, "forest-water", 20, 0.07, (x, z) => {
    const n = field(x * 0.18, z * 0.18);
    const edge = smooth((Math.hypot(x, z) - 13) / 6);
    return shade(mix(deep, shall, n * 0.65 + edge * 0.45), (n - 0.5) * 12);
  }, 0.38, 0x123868, 0.35).position.z = -16;
  const rim = new THREE.Mesh(
    new THREE.RingGeometry(19.2, 21.2, 48),
    new THREE.MeshStandardMaterial({ color: 0x8fb0c8, roughness: 0.55, emissive: 0xc5d8f0, emissiveIntensity: 0.15 }),
  );
  rim.rotation.x = -Math.PI / 2;
  rim.position.set(0, 0.09, -16);
  land.ground.add(rim);
  const glint = new THREE.Mesh(
    new THREE.CircleGeometry(4.2, 24),
    new THREE.MeshBasicMaterial({ color: 0xd7e6f8, transparent: true, opacity: 0.55, depthWrite: false }),
  );
  glint.rotation.x = -Math.PI / 2;
  glint.position.set(2, 0.1, -22);
  land.ground.add(glint);

  const spots: { x: number; z: number; s: number }[] = [];
  for (let i = 0; i < 42; i++) {
    const angle = i * 2.399 + hash(i) * 0.4;
    const ring = 32 + hash(i + 4) * 28;
    const x = Math.cos(angle) * ring;
    const z = Math.sin(angle) * ring - 8;
    if (x * x + (z + 16) * (z + 16) < 26 * 26) continue;
    spots.push({ x, z, s: 1.05 + hash(i + 8) * 0.9 });
  }
  const bark = new THREE.MeshStandardMaterial({ color: 0x3a2a1c, roughness: 0.9 });
  const needle = new THREE.MeshStandardMaterial({ color: 0x1a3324, roughness: 0.82 });
  const tip = new THREE.MeshStandardMaterial({ color: 0x2f5a3c, roughness: 0.7, emissive: 0x102818, emissiveIntensity: 0.2 });
  scatter(land.props, new THREE.CylinderGeometry(0.22, 0.34, 1, 6), bark, (object, i) => {
    const spot = spots[i];
    if (!spot) return;
    object.position.set(spot.x, spot.s * 1.05, spot.z);
    object.scale.set(spot.s, spot.s * 2.2, spot.s);
  }, spots.length);
  scatter(land.props, new THREE.ConeGeometry(1, 2.1, 7), needle, (object, i) => {
    const spot = spots[i];
    if (!spot) return;
    object.position.set(spot.x, spot.s * 2.9, spot.z);
    object.scale.set(spot.s * 1.7, spot.s * 2.2, spot.s * 1.7);
  }, spots.length);
  scatter(land.props, new THREE.ConeGeometry(0.62, 1.3, 6), tip, (object, i) => {
    const spot = spots[i];
    if (!spot) return;
    object.position.set(spot.x, spot.s * 4.5, spot.z);
    object.scale.set(spot.s * 1.2, spot.s * 1.5, spot.s * 1.2);
  }, spots.length);
  contact(land.contact, spots.map((spot) => [spot.x, spot.z, spot.s * 3.4] as const));

  const farMat = new THREE.MeshBasicMaterial({ color: 0x07110c });
  scatter(land.far, new THREE.ConeGeometry(1, 3.2, 5), farMat, (object, i) => {
    const angle = (i / 28) * Math.PI * 2;
    object.position.set(Math.cos(angle) * 78, 2.2, Math.sin(angle) * 78 - 10);
    object.scale.set(3.4 + hash(i + 20), 4 + hash(i + 21) * 2, 3.4);
  }, 28);

  const reeds = 16;
  scatter(land.props, new THREE.BoxGeometry(0.12, 0.9, 0.12), tip, (object, i) => {
    const angle = hash(i + 40) * Math.PI * 2;
    object.position.set(Math.cos(angle) * 21.5, 0.45, Math.sin(angle) * 21.5 - 16);
    object.rotation.z = (hash(i + 41) - 0.5) * 0.4;
  }, reeds);
  const rock = new THREE.MeshStandardMaterial({ color: 0x3a4550, roughness: 0.82 });
  const shore = [[16, 4], [-18, 2], [24, -30], [-26, -32]] as const;
  scatter(land.props, new THREE.DodecahedronGeometry(1, 0), rock, (object, i) => {
    const stone = shore[i];
    if (!stone) return;
    object.position.set(stone[0], 0.45, stone[1]);
    object.rotation.set(hash(i + 70), hash(i + 71) * 3, hash(i + 72));
    object.scale.set(1.1 + hash(i + 73), 0.55, 0.9 + hash(i + 74));
  }, shore.length);
  contact(land.contact, shore.map(([x, z]) => [x, z, 2.6] as const));
  return land;
}

function buildTown(): Stage {
  const land = stage("Night town");
  const cobble: RGB = [34, 30, 26];
  const stone: RGB = [156, 124, 84];
  lay(land.ground, "town-floor", 86, 0, (x, z) => {
    const cell = 2.4;
    const mx = ((x % cell) + cell) % cell;
    const mz = ((z % cell) + cell) % cell;
    const seam = Math.abs(mx - cell / 2) < 0.07 || Math.abs(mz - cell / 2) < 0.07;
    const plaza = smooth((15.5 - Math.hypot(x, z)) / 2.2);
    const road = smooth((4.2 - Math.abs(x)) / 0.7) * smooth((36 - Math.abs(z + 12)) / 3);
    const walk = Math.max(plaza, road);
    let color = shade(cobble, (field(x * 0.14, z * 0.14) - 0.45) * 28);
    if (seam && walk < 0.35) color = shade(color, -8);
    return mix(color, stone, walk);
  }, 0.78);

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
  const wall = new THREE.MeshStandardMaterial({ color: 0x4a4338, roughness: 0.78 });
  const trim = new THREE.MeshStandardMaterial({ color: 0x5c6578, roughness: 0.55, emissive: 0x1a2030, emissiveIntensity: 0.15 });
  const roof = new THREE.MeshStandardMaterial({ color: 0x1c1620, roughness: 0.7 });
  const windowMat = new THREE.MeshStandardMaterial({
    color: 0xffe2b0,
    roughness: 0.35,
    emissive: 0xffb45a,
    emissiveIntensity: 0.9,
  });
  scatter(land.props, new THREE.BoxGeometry(1, 1, 1), wall, (object, i) => {
    const house = houses[i];
    if (!house) return;
    object.position.set(house.x, house.h / 2, house.z);
    object.scale.set(house.w, house.h, house.d);
  }, houses.length);
  scatter(land.props, new THREE.BoxGeometry(1, 1, 1), trim, (object, i) => {
    const house = houses[i];
    if (!house) return;
    object.position.set(house.x, house.h - 0.18, house.z);
    object.scale.set(house.w + 0.2, 0.22, house.d + 0.2);
  }, houses.length);
  scatter(land.props, new THREE.ConeGeometry(0.72, 1, 4), roof, (object, i) => {
    const house = houses[i];
    if (!house) return;
    object.position.set(house.x, house.h + 0.85, house.z);
    object.rotation.y = Math.PI / 4;
    object.scale.set(house.w * 0.82, 1.7, house.d * 0.82);
  }, houses.length);
  scatter(land.props, new THREE.BoxGeometry(0.7, 1.1, 0.12), windowMat, (object, i) => {
    const house = houses[Math.floor(i / 2)];
    if (!house) return;
    const side = i % 2 === 0 ? -1 : 1;
    object.position.set(house.x + side * house.w * 0.22, house.h * 0.55, house.z + house.d / 2 + 0.08);
  }, houses.length * 2);
  contact(land.contact, houses.map((house) => [house.x, house.z, Math.max(house.w, house.d) * 1.35] as const));

  const farMat = new THREE.MeshBasicMaterial({ color: 0x100e16 });
  scatter(land.far, new THREE.BoxGeometry(1, 1, 1), farMat, (object, i) => {
    const angle = (i / 18) * Math.PI * 2;
    object.position.set(Math.cos(angle) * 74, 3, Math.sin(angle) * 74);
    object.scale.set(8, 5 + hash(i + 60) * 6, 6);
  }, 18);

  const lamps = [[-12, -4], [12, -4], [-12, -22], [12, -22]] as const;
  const pole = new THREE.MeshStandardMaterial({ color: 0x22242c, roughness: 0.55 });
  const glow = new THREE.MeshStandardMaterial({ color: 0xffe6b0, roughness: 0.3, emissive: 0xffc56a, emissiveIntensity: 1 });
  for (const [x, z] of lamps) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 4.2, 6), pole);
    post.position.set(x, 2.1, z);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), glow);
    bulb.position.set(x, 4.3, z);
    const light = new THREE.PointLight(0xffc56a, 8, 18, 2);
    light.position.set(x, 4.4, z);
    land.props.add(post, bulb);
    land.air.add(light);
  }
  contact(land.contact, lamps.map(([x, z]) => [x, z, 2.4] as const));
  return land;
}

function buildWarren(): Stage {
  const land = stage("Green undercroft");
  const canopy = paint("warren-canopy", 256, (ctx, size) => {
    write(ctx, size, (x, z) => shade([30, 78, 40], (wrapped(x * 4, z * 4, 8) - 0.45) * 28), 2);
  });
  canopy.repeat.set(4, 2);
  const ceiling = new THREE.Mesh(
    new THREE.SphereGeometry(92, 28, 16, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: canopy, side: THREE.BackSide }),
  );
  ceiling.position.y = -6;
  land.far.add(ceiling);
  const turf: RGB = [46, 124, 50];
  const moss: RGB = [86, 164, 68];
  const path: RGB = [232, 210, 158];
  const trim: RGB = [126, 96, 54];
  const cracks = [[0.3, -10], [-0.7, -22], [0.15, -34]] as const;
  lay(land.ground, "warren-floor", 86, 0, (x, z) => {
    let color = mix(turf, moss, smooth((16 - Math.hypot(x, z + 8)) / 6) * 0.8);
    color = shade(color, (field(x * 0.11, z * 0.11) - 0.45) * 42);
    const along = smooth((40 - Math.abs(z + 10)) / 3);
    const pathT = smooth((4.2 - Math.abs(x)) / 0.55) * along;
    const trimT = smooth((5.1 - Math.abs(x)) / 0.4) * along;
    color = mix(color, trim, trimT * (1 - pathT));
    color = mix(color, path, pathT);
    for (const [cx, cz] of cracks) {
      const d = Math.hypot((x - cx) * 0.4, z - cz);
      if (d < 1.1) color = shade(color, -48 * (1 - d / 1.1));
    }
    return color;
  }, 0.84, 0x1a3a18, 0.04);

  const block = new THREE.MeshStandardMaterial({ color: 0x7d8a72, roughness: 0.72, emissive: 0x243028, emissiveIntensity: 0.05 });
  const mossMat = new THREE.MeshStandardMaterial({ color: 0x5d8a52, roughness: 0.8, emissive: 0x1a3a18, emissiveIntensity: 0.08 });
  const capMat = new THREE.MeshStandardMaterial({ color: 0x8ea878, roughness: 0.55 });
  for (const side of [-1, 1]) {
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.8, 9, 8), block);
    pillar.position.set(side * 18, 4.5, -6);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.55, 3.6), capMat);
    cap.position.set(side * 18, 9.15, -6);
    const mossCap = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.28, 3.2), mossMat);
    mossCap.position.set(side * 18, 9.5, -6);
    land.props.add(pillar, cap, mossCap);
  }

  const archGeo = new THREE.TorusGeometry(3.4, 0.55, 8, 18, Math.PI);
  for (let i = 0; i < 7; i++) {
    const arch = new THREE.Mesh(archGeo, i % 2 === 0 ? mossMat : block);
    arch.position.set((i - 3) * 8.2, 3.4, -42);
    arch.rotation.y = Math.PI;
    land.props.add(arch);
  }

  const eggGeo = new THREE.SphereGeometry(1.7, 18, 14);
  eggGeo.scale(1, 1.25, 1);
  const eggs = [[-14, -2], [14, -2], [-22, -24], [22, -24]] as const;
  const ink = new THREE.MeshStandardMaterial({ color: 0x1a2418, roughness: 0.5 });
  for (const [x, z] of eggs) {
    const egg = new THREE.Mesh(eggGeo, mossMat);
    egg.position.set(x, 1.7, z);
    land.props.add(egg);
    for (const side of [-1, 1]) {
      const slit = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), ink);
      slit.scale.set(1.5, 0.4, 0.35);
      slit.position.set(x + side * 0.42, 2.05, z + 1.85);
      land.props.add(slit);
    }
    const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.1, 0.1), ink);
    mouth.position.set(x, 1.25, z + 1.9);
    land.props.add(mouth);
  }
  contact(
    land.contact,
    [
      [-18, -6, 6], [18, -6, 6],
      ...eggs.map(([x, z]) => [x, z, 4.2] as const),
    ],
  );

  const colors = [0x7ec8ff, 0xf2a0c8, 0xfff4c8, 0xffffff];
  colors.forEach((color, c) => {
    scatter(
      land.props,
      new THREE.SphereGeometry(0.18, 6, 5),
      new THREE.MeshStandardMaterial({ color, roughness: 0.45, emissive: color, emissiveIntensity: 0.18 }),
      (object, i) => {
        const angle = i * 2.2 + c;
        const cluster = c < 2 ? -1 : 1;
        object.position.set(cluster * (8 + (i % 4) * 1.3) + Math.cos(angle) * 1.4, 0.2, -12 - c * 3 + Math.sin(angle));
        object.scale.setScalar(0.7 + (i % 3) * 0.25);
      },
      18,
    );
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
    land.air.add(shaft);
  }
  return land;
}

export function buildArenas(): {
  root: THREE.Group;
  apply: (level: number, playing: boolean) => ArenaLook;
  drift: (x: number, z: number) => void;
  ground: () => THREE.Object3D | null;
} {
  const root = new THREE.Group();
  const maps = [buildForest(), buildTown(), buildWarren()];
  root.add(...maps.map((map) => map.root));
  let shown = 0;
  return {
    root,
    apply(level, playing) {
      const index = playing ? arenaIndex(level) : -1;
      shown = index;
      maps.forEach((map, i) => {
        map.root.visible = i === index;
      });
      return playing ? LOOKS[index] ?? LOOKS[0] : TITLE;
    },
    drift(x, z) {
      const map = maps[shown];
      if (!map) return;
      map.far.position.set(-x * 0.12, 0, -z * 0.12);
    },
    ground(): THREE.Object3D | null {
      return maps[shown]?.ground ?? null;
    },
  };
}

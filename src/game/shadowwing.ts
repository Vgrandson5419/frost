import * as THREE from "three";
import { clamp } from "./logic.ts";
import type { DemonKind } from "./types.ts";

type Point = [number, number, number];
type Surface = THREE.MeshStandardMaterial;
const v = (p: Point) => new THREE.Vector3(...p);

interface Wing {
  sign: number;
  surface: THREE.BufferGeometry;
  ribs: THREE.BufferGeometry;
}

export interface Shadowwing extends THREE.Group {
  userData: {
    body: THREE.Group;
    head: THREE.Group;
    wings: Wing[];
    tail: THREE.Group;
    feet: THREE.Group[];
    skins: Surface[];
    horn: Surface;
    vein: THREE.LineBasicMaterial;
    eyes: THREE.MeshBasicMaterial;
    ghost: boolean;
    brute: boolean;
    bar: THREE.Group;
    fill: THREE.Mesh;
  };
}

const HUES = [
  { skin: 0x2d305b, ghost: 0x554394, armor: 0x3f5098, crest: 0x807cc2, horn: 0x7971aa, wing: 0xffffff, vein: 0xa977b6, eye: 0xff8865 },
  { skin: 0x6a1c28, ghost: 0x8a3a55, armor: 0x9a3040, crest: 0xd47868, horn: 0xc09080, wing: 0xffb0a8, vein: 0xff9088, eye: 0xffe0c0 },
  { skin: 0x1e4630, ghost: 0x3a6858, armor: 0x2f7a48, crest: 0x9ad070, horn: 0x6aaa60, wing: 0xc8f0a8, vein: 0xb0e090, eye: 0xe8ffb0 },
  { skin: 0x5a3a14, ghost: 0x6a5040, armor: 0x8a6230, crest: 0xe0b060, horn: 0xc09050, wing: 0xffe0a8, vein: 0xffd090, eye: 0xfff0c0 },
  { skin: 0x143848, ghost: 0x305868, armor: 0x206878, crest: 0x70d0d8, horn: 0x5090a0, wing: 0xb8ffff, vein: 0xa0f0f0, eye: 0xd8ffff },
  { skin: 0x3a2060, ghost: 0x604080, armor: 0x5a30a0, crest: 0xc090e8, horn: 0x9070c0, wing: 0xe0c8ff, vein: 0xd0b0ff, eye: 0xf0d8ff },
];

export function demonHue(level: number): number {
  return (Math.max(1, Math.floor(level)) - 1) % HUES.length;
}

export function paintDemon(root: Shadowwing, level: number): void {
  const hue = HUES[demonHue(level)] ?? HUES[0];
  const u = root.userData;
  u.skins[0]?.color.setHex(u.ghost ? hue.ghost : hue.skin);
  u.skins[1]?.color.setHex(hue.armor);
  u.skins[2]?.color.setHex(hue.wing);
  u.skins[3]?.color.setHex(hue.crest);
  u.horn.color.setHex(hue.horn);
  u.vein.color.setHex(hue.vein);
  u.eyes.color.setHex(hue.eye);
}

export function makeShadowwing(kind: DemonKind): Shadowwing {
  const root = new THREE.Group() as Shadowwing;
  const body = new THREE.Group();
  root.add(body);
  const brute = kind === "brute" || kind === "boss";
  const ghost = kind === "wraith";
  const skin = new THREE.MeshStandardMaterial({ color: ghost ? 0x554394 : 0x2d305b, roughness: .62 });
  const armor = new THREE.MeshStandardMaterial({ color: brute ? 0x454577 : 0x3f5098, roughness: .47, metalness: .07 });
  const crest = new THREE.MeshStandardMaterial({ color: brute ? 0xb47c79 : 0x807cc2, roughness: .51 });
  const horn = new THREE.MeshStandardMaterial({ color: brute ? 0xb98d8d : 0x7971aa, roughness: .59 });
  const wingMat = new THREE.MeshStandardMaterial({
    side: THREE.DoubleSide, vertexColors: true, roughness: .82, emissive: 0x291238, emissiveIntensity: .23,
  });
  const vein = new THREE.LineBasicMaterial({ color: ghost ? 0xbf9ee5 : 0xa977b6, transparent: true, opacity: .52 });
  const eyes = new THREE.Color(ghost ? 0xefb3ff : brute ? 0xffb564 : 0xff8865);
  const light = new THREE.MeshBasicMaterial({ color: eyes, toneMapped: false });
  const hollow = new THREE.MeshBasicMaterial({ color: 0x1b1637 });
  const teeth = new THREE.MeshStandardMaterial({ color: 0xf3cbad, roughness: .62 });
  const orb = new THREE.SphereGeometry(1, 16, 12);
  const ellipsoid = (parent: THREE.Object3D, mat: THREE.Material, p: Point, size: Point) => {
    const m = new THREE.Mesh(orb, mat);
    m.position.set(...p);
    m.scale.set(...size);
    parent.add(m);
    return m;
  };
  const build = brute ? 1.16 : ghost ? .82 : .98;
  const trunk = sculpt(skin, [
    [-.62, .08, .10, -.10], [-.46, .22, .21, -.09], [-.24, .26, .23, -.05],
    [0, .39, .29, 0], [.23, .53, .265, -.03], [.36, .44, .23, -.02],
    [.5, .15, .16, .055], [.56, .09, .09, .08],
  ]);
  trunk.scale.x = build;
  body.add(trunk);
  const harness = sculpt(armor, [
    [-.39, .044, .014, .19], [-.28, .15, .041, .234], [-.06, .23, .080, .254],
    [.15, .37, .082, .235], [.34, .29, .056, .223], [.405, .092, .019, .19],
  ], .76);
  harness.scale.x = build;
  body.add(harness);
  const buckle = new THREE.Mesh(new THREE.OctahedronGeometry(brute ? .118 : .077), crest);
  buckle.scale.set(1, 1.35, .43);
  buckle.position.set(0, .08, .343);
  body.add(buckle);
  const head = new THREE.Group();
  head.position.set(0, .53, .15);
  body.add(head);
  head.add(sculpt(skin, [
    [-.236, .07, .08, .13], [-.195, .17, .12, .13], [-.116, .23, .18, .091],
    [-.04, .308, .202, .06], [.086, .32, .229, .035], [.196, .305, .228, .015],
    [.26, .236, .197, -.006], [.31, .095, .097, -.014], [.325, .009, .009, -.015],
  ], .91));
  ellipsoid(head, hollow, [0, -.135, .258], [.169, .054, .066]);
  ellipsoid(head, skin, [0, -.184, .213], [.16, .061, .104]);
  ellipsoid(head, armor, [0, -.028, .261], [.115, .072, .065]);
  const chin = new THREE.Mesh(new THREE.OctahedronGeometry(.052), crest);
  chin.scale.set(1, 1.28, .42);
  chin.position.set(0, .2, .244);
  head.add(chin);
  const feet: THREE.Group[] = [];
  for (const sign of [-1, 1]) {
    ellipsoid(head, hollow, [sign * .135, .067, .247], [.122, .089, .05]).rotation.z = sign * .32;
    ellipsoid(head, light, [sign * .133, .071, .279], [.094, .044, .024]).rotation.z = sign * .42;
    ellipsoid(head, hollow, [sign * .115, .069, .301], [.013, .028, .008]).rotation.z = sign * -.19;
    ellipsoid(head, teeth, [sign * .153, .091, .301], [.014, .011, .008]);
    head.add(tapered([[sign * .037, .087, .233], [sign * .12, .117, .229], [sign * .235, .179, .172], [sign * .28, .205, .145]], .069, armor, .27));
    head.add(tapered([[sign * .093, -.107, .3], [sign * .098, -.145, .317], [sign * .084, -.179, .311]], .026, teeth));
    head.add(tapered([[sign * .21, .195, .013], [sign * .333, .284, -.052], [sign * .415, .399, -.11], [sign * (ghost ? .49 : .355), .51, -.204]], .114, horn));
    head.add(tapered([[sign * .24, .087, .012], [sign * .355, .125, -.07], [sign * .433, .18, -.125]], .063, armor));

    const shoulderX = sign * (brute ? .46 : .38);
    const shoulder = ellipsoid(body, armor, [shoulderX, .205, .047], [brute ? .224 : .17, .177, .233]);
    shoulder.rotation.z = sign * .3;
    body.add(tapered([[shoulderX, .16, .02], [sign * .57, -.035, .045], [sign * .49, -.21, .215]], .125, skin, .62));
    ellipsoid(body, armor, [sign * .495, -.181, .205], [.103, .121, .121]);
    for (let claw = 0; claw < 2; claw++) {
      const x = sign * (.462 + claw * .071);
      body.add(tapered([[x, -.208, .246], [x, -.282, .306], [x - sign * .019, -.312, .313]], .027, teeth));
    }
    if (brute) {
      head.add(tapered([[sign * .12, .24, .047], [sign * .16, .36, .05], [sign * .15, .47, .09]], .047, horn));
      body.add(tapered([[sign * .43, .29, -.001], [sign * .59, .39, -.06], [sign * .68, .47, -.21]], .105, horn));
    }
    const foot = new THREE.Group();
    foot.position.set(sign * .23, -.41, -.07);
    body.add(foot);
    feet.push(foot);
    foot.add(tapered([[0, .03, 0], [sign * .08, -.2, -.15], [sign * .04, -.32, -.05]], .13, skin, .41));
    ellipsoid(foot, skin, [sign * .04, -.32, .03], [.105, .078, .106]);
    for (let toe = -1; toe <= 1; toe++) {
      foot.add(tapered([[toe * .06, -.322, .07], [toe * .074, -.346, .16], [toe * .078, -.403, .178]], .038, horn));
    }
  }
  if (kind === "boss") {
    head.add(tapered([[0, .23, .095], [0, .42, .08], [0, .575, -.027]], .099, crest));
    const ember = new THREE.Mesh(new THREE.OctahedronGeometry(.077), light);
    ember.position.set(0, .08, .399);
    ember.scale.set(.55, 1, .24);
    body.add(ember);
  }

  const wings = [-1, 1].map((sign) => createWing(body, sign, wingMat, vein, ghost));
  const tail = new THREE.Group();
  tail.position.set(0, -.43, -.14);
  tail.add(tapered([[0, 0, 0], [0, -.29, -.4], [.04, -.43, -.73], [.15, -.4, -1.03], [.21, -.31, -1.22]], .14, skin));
  body.add(tail);

  const bar = new THREE.Group();
  bar.position.y = 1.26;
  const back = new THREE.Mesh(new THREE.PlaneGeometry(1.2, .085), new THREE.MeshBasicMaterial({ color: 0x140e16, depthWrite: false }));
  const fill = new THREE.Mesh(new THREE.PlaneGeometry(1.2, .085), new THREE.MeshBasicMaterial({ color: 0xa2e9ff, depthWrite: false }));
  fill.position.z = .014;
  bar.add(back, fill);
  bar.visible = false;
  root.add(bar);
  root.scale.setScalar(kind === "boss" ? 2.45 : kind === "brute" ? 1.58 : 1.24);
  root.userData = { body, head, wings, tail, feet, skins: [skin, armor, wingMat, crest], horn, vein, eyes: light, ghost, brute, bar, fill };
  animateShadowwing(root, 0, 0);
  return root;
}

const segments = 28;
const rows = 4;
const leading = [[.24, .24, -.1], [.61, .57, -.14], [1.02, .73, -.19], [1.56, .65, -.35], [2.05, .37, -.55]];
const trailing = [[.24, .01, -.22], [.52, -.51, -.22], [.71, -.13, -.31], [1.03, -.43, -.41], [1.24, -.01, -.48], [1.57, -.25, -.56], [1.71, .10, -.58], [1.89, .04, -.58], [2.05, .37, -.55]];
const ribStops = [.25, .5, .75];

function createWing(body: THREE.Group, sign: number, material: Surface, vein: THREE.LineBasicMaterial, ghost: boolean): Wing {
  const surface = new THREE.BufferGeometry();
  const points = new Float32Array((segments + 1) * (rows + 1) * 3);
  const colors = new Float32Array(points.length);
  const cap = new THREE.Color(ghost ? 0x7b68c7 : 0x4d488d);
  const web = new THREE.Color(ghost ? 0x4c2b79 : 0x533059);
  const trim = new THREE.Color(ghost ? 0xc98bdb : 0xa9638e);
  const c = new THREE.Color();
  const indices: number[] = [];
  for (let i = 0; i <= segments; i++) {
    for (let j = 0; j <= rows; j++) {
      const k = i * (rows + 1) + j;
      c.copy(web).lerp(cap, (1 - j / rows) ** 2 * .78)
        .lerp(trim, (j / rows) ** 5 * (.27 + .16 * Math.sin(i / segments * Math.PI))).toArray(colors, k * 3);
      if (i < segments && j < rows) {
        const n = k + rows + 1;
        if (sign > 0) indices.push(k, k + 1, n, k + 1, n + 1, n);
        else indices.push(k, n, k + 1, k + 1, n, n + 1);
      }
    }
  }
  surface.setAttribute("position", new THREE.BufferAttribute(points, 3).setUsage(THREE.DynamicDrawUsage));
  surface.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  surface.setIndex(indices);
  const mesh = new THREE.Mesh(surface, material);
  mesh.frustumCulled = false;
  body.add(mesh);
  const ribs = new THREE.BufferGeometry();
  ribs.setAttribute("position", new THREE.BufferAttribute(new Float32Array((segments + ribStops.length * rows) * 6), 3).setUsage(THREE.DynamicDrawUsage));
  const lines = new THREE.LineSegments(ribs, vein);
  lines.frustumCulled = false;
  body.add(lines);
  return { sign, surface, ribs };
}

const a = new THREE.Vector3(), b = new THREE.Vector3();
function sample(out: THREE.Vector3, points: number[][], t: number): void {
  const i = Math.min(points.length - 2, Math.floor(t * (points.length - 1)));
  const f = t * (points.length - 1) - i;
  const p = points[i]!, q = points[i + 1]!;
  out.set(p[0]! + (q[0]! - p[0]!) * f, p[1]! + (q[1]! - p[1]!) * f, p[2]! + (q[2]! - p[2]!) * f);
}

function wingPoint(out: THREE.Vector3, sign: number, u: number, v: number, phase: number, glide: number): void {
  sample(a, leading, u);
  sample(b, trailing, u);
  out.lerpVectors(a, b, v);
  const stroke = Math.sin(phase - u * .95 - v * .31);
  const fold = .18 + stroke * (.52 - glide * .24);
  const x = out.x - .24;
  const y = out.y - .24;
  out.set(sign * (.24 + Math.cos(fold) * x - Math.sin(fold) * y),
    .24 + Math.sin(fold) * x + Math.cos(fold) * y,
    out.z - Math.sin(u * Math.PI) * Math.sin(v * Math.PI) * .17 + stroke * .23 * u);
}

const p = new THREE.Vector3();
function updateWing(wing: Wing, phase: number, glide: number): void {
  const pos = wing.surface.getAttribute("position");
  const ribs = wing.ribs.getAttribute("position");
  const write = (attr: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, i: number, u: number, v: number, bias = 0) => {
    wingPoint(p, wing.sign, u, v, phase, glide);
    attr.setXYZ(i, p.x, p.y, p.z + bias);
  };
  for (let i = 0; i <= segments; i++) {
    for (let j = 0; j <= rows; j++) write(pos, i * (rows + 1) + j, i / segments, j / rows);
  }
  for (let i = 0; i < segments; i++) {
    write(ribs, i * 2, i / segments, 0, .017);
    write(ribs, i * 2 + 1, (i + 1) / segments, 0, .017);
  }
  let k = segments * 2;
  for (const u of ribStops) {
    for (let j = 0; j < rows; j++) {
      write(ribs, k++, u, j / rows, .018);
      write(ribs, k++, u, (j + 1) / rows, .018);
    }
  }
  pos.needsUpdate = true;
  ribs.needsUpdate = true;
  wing.surface.computeVertexNormals();
}

export function animateShadowwing(root: Shadowwing, phase: number, time: number, bank = 0, glide = 0): void {
  const { body, wings, head, tail, feet } = root.userData;
  body.rotation.z = clamp(bank, -.5, .5);
  body.position.y = Math.sin(phase + .3) * .11;
  body.rotation.x = -.06 - glide * .19 + Math.cos(phase) * .046;
  head.rotation.x = -body.rotation.x * .7 + Math.sin(time * 2.2) * .05;
  tail.rotation.y = Math.sin(phase - 1.2) * .18 - bank * .6;
  tail.rotation.x = Math.cos(phase - .8) * .15;
  feet.forEach((foot, i) => { foot.rotation.x = Math.sin(phase - .7 + i * .26) * .15 - glide * .46; });
  for (const wing of wings) updateWing(wing, phase, glide);
}

// Cross-sections give the torso and scowling face a continuous shape, with
// enough cheek and shoulder definition to read at small screen sizes.
function sculpt(material: Surface, rings: [height: number, width: number, depth: number, centerZ: number][], form = 1): THREE.Mesh {
  const sides = 26;
  const positions: number[] = [];
  const indices: number[] = [];
  rings.forEach(([height, width, depth, centerZ], i) => {
    for (let j = 0; j < sides; j++) {
      const theta = j * Math.PI * 2 / sides;
      const x = Math.cos(theta), z = Math.sin(theta);
      positions.push(width * Math.sign(x) * Math.abs(x) ** form, height,
        centerZ + depth * Math.sign(z) * Math.abs(z) ** form);
      if (i < rings.length - 1) {
        const k = i * sides + j, next = i * sides + (j + 1) % sides;
        indices.push(k, k + sides, next, next, k + sides, next + sides);
      }
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, material);
}

function tapered(path: Point[], width: number, material: Surface, end = .025): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(path.map(v));
  const geo = new THREE.TubeGeometry(curve, 10, width, 7, false);
  const pos = geo.getAttribute("position");
  const center = new THREE.Vector3();
  const q = new THREE.Vector3();
  for (let i = 0; i <= 10; i++) {
    curve.getPointAt(i / 10, center);
    for (let j = 0; j <= 7; j++) {
      const k = i * 8 + j;
      q.fromBufferAttribute(pos, k).lerp(center, (1 - end) * (i / 10) ** .94);
      pos.setXYZ(k, q.x, q.y, q.z);
    }
  }
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, material);
}

export function disposeShadowwing(root: Shadowwing): void {
  const geometry = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh || object instanceof THREE.LineSegments)) return;
    geometry.add(object.geometry);
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) materials.add(material);
  });
  for (const g of geometry) g.dispose();
  for (const m of materials) m.dispose();
}

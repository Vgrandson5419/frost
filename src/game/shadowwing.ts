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
    bar: THREE.Group;
    fill: THREE.Mesh;
  };
}

export function makeShadowwing(kind: DemonKind): Shadowwing {
  const root = new THREE.Group() as Shadowwing;
  const body = new THREE.Group();
  root.add(body);
  const brute = kind === "brute" || kind === "boss";
  const ghost = kind === "wraith";
  const skin = new THREE.MeshStandardMaterial({ color: ghost ? 0x392952 : 0x252031, roughness: .68 });
  const armor = new THREE.MeshStandardMaterial({ color: brute ? 0x47405a : 0x334052, roughness: .54, metalness: .2 });
  const horn = new THREE.MeshStandardMaterial({ color: brute ? 0x877075 : 0x655a75, roughness: .6 });
  const wingMat = new THREE.MeshStandardMaterial({
    side: THREE.DoubleSide, vertexColors: true, roughness: .82, emissive: 0x291238, emissiveIntensity: .23,
  });
  const vein = new THREE.LineBasicMaterial({ color: ghost ? 0x998abb : 0x76617f, transparent: true, opacity: .8 });
  const eyes = new THREE.Color(ghost ? 0xdc8dff : brute ? 0xff793e : 0xff4a54);
  const light = new THREE.MeshBasicMaterial({ color: eyes, toneMapped: false });
  const hollow = new THREE.MeshStandardMaterial({ color: 0x14101c, roughness: .9 });
  const orb = new THREE.SphereGeometry(1, 16, 12);
  const ellipsoid = (parent: THREE.Object3D, mat: THREE.Material, p: Point, size: Point) => {
    const m = new THREE.Mesh(orb, mat);
    m.position.set(...p);
    m.scale.set(...size);
    parent.add(m);
    return m;
  };
  ellipsoid(body, skin, [0, -.05, 0], [brute ? .56 : .41, .59, .32]);
  ellipsoid(body, armor, [0, .13, .222], [.31, .37, .16]);
  ellipsoid(body, skin, [0, -.47, -.11], [.26, .29, .23]);
  const head = new THREE.Group();
  head.position.set(0, .53, .13);
  body.add(head);
  ellipsoid(head, skin, [0, .05, 0], [.28, .27, .23]);
  ellipsoid(head, armor, [0, .02, .16], [.205, .18, .132]);
  ellipsoid(head, hollow, [0, -.1, .242], [.126, .056, .031]);
  ellipsoid(head, skin, [0, -.158, .17], [.15, .076, .122]);
  const feet: THREE.Group[] = [];
  for (const sign of [-1, 1]) {
    ellipsoid(head, hollow, [sign * .12, .04, .25], [.096, .067, .055]);
    const eye = ellipsoid(head, light, [sign * .12, .047, .295], [.065, .027, .017]);
    eye.rotation.z = sign * .29;
    ellipsoid(head, horn, [sign * .083, -.095, .267], [.021, .04, .021]);
    head.add(tapered([[sign * .17, .18, .01], [sign * .27, .28, -.02], [sign * .33, .43, -.15], [sign * .29, .51, -.23]], .095, horn));
    if (brute) {
      head.add(tapered([[sign * .12, .24, .047], [sign * .16, .36, .05], [sign * .15, .47, .09]], .047, horn));
      ellipsoid(body, armor, [sign * .45, .23, .052], [.246, .22, .285]);
      body.add(tapered([[sign * .46, .22, 0], [sign * .57, .33, -.05], [sign * .62, .46, -.19]], .117, horn));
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
    head.add(tapered([[0, .24, .08], [0, .39, .03], [0, .55, -.06]], .075, horn));
    ellipsoid(body, light, [0, .16, .385], [.047, .1, .023]);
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
  root.userData = { body, head, wings, tail, feet, skins: [skin, armor, wingMat], bar, fill };
  animateShadowwing(root, 0, 0);
  return root;
}

const segments = 20;
const rows = 4;
const leading = [[.24, .24, -.1], [.64, .46, -.14], [1.01, .65, -.19], [1.52, .59, -.35], [1.96, .31, -.55]];
const trailing = [[.24, .01, -.22], [.54, -.39, -.22], [.69, -.13, -.31], [1.03, -.34, -.41], [1.22, -.035, -.48], [1.53, -.16, -.56], [1.67, .10, -.58], [1.84, .07, -.58], [1.96, .31, -.55]];
const ribStops = [.25, .5, .75];

function createWing(body: THREE.Group, sign: number, material: Surface, vein: THREE.LineBasicMaterial, ghost: boolean): Wing {
  const surface = new THREE.BufferGeometry();
  const points = new Float32Array((segments + 1) * (rows + 1) * 3);
  const colors = new Float32Array(points.length);
  const cap = new THREE.Color(ghost ? 0x685184 : 0x4c455f);
  const web = new THREE.Color(ghost ? 0x322449 : 0x271b37);
  const c = new THREE.Color();
  const indices: number[] = [];
  for (let i = 0; i <= segments; i++) {
    for (let j = 0; j <= rows; j++) {
      const k = i * (rows + 1) + j;
      c.copy(web).lerp(cap, (1 - j / rows) ** 2 * .7 + (j === rows ? .12 : 0)).toArray(colors, k * 3);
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

import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

type V = THREE.Vector3;
type Radii = readonly [number, number];
type Coat = (t: number, angle: number, out: THREE.Color) => void;
type Profile = (t: number, angle: number) => Radii;

const TAU = Math.PI * 2;
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const cameraSide = v(-.32, .44, 1);
const up = v(0, 1, 0);
const color = (hex: number) => new THREE.Color(hex);

function spline(points: V[]): THREE.CatmullRomCurve3 {
  return new THREE.CatmullRomCurve3(points);
}

function frame(curve: THREE.Curve<V>, t: number, facing: V) {
  const axis = curve.getTangent(t).normalize();
  const u = facing.clone().addScaledVector(axis, -facing.dot(axis)).normalize();
  return { center: curve.getPoint(t), axis, u, w: axis.clone().cross(u) };
}

function surface(curve: THREE.Curve<V>, facing: V, profile: Profile, t: number, a: number, lift = 0): V {
  const { center, u, w } = frame(curve, t, facing);
  const [rx, ry] = profile(t, a);
  return center.addScaledVector(u, (rx + lift) * Math.cos(a)).addScaledVector(w, (ry + lift) * Math.sin(a));
}

function swept(
  curve: THREE.Curve<V>, facing: V, profile: Profile, rows: number, sides: number, coat?: Coat,
  interval: Radii = [0, 1],
): THREE.BufferGeometry {
  const pos: number[] = [];
  const tint: number[] = [];
  const indices: number[] = [];
  const painted = new THREE.Color();
  const p = new THREE.Vector3();
  for (let i = 0; i <= rows; i++) {
    const t = THREE.MathUtils.lerp(interval[0], interval[1], i / rows);
    const { center, u, w } = frame(curve, t, facing);
    for (let j = 0; j < sides; j++) {
      const a = j * TAU / sides;
      const [rx, ry] = profile(t, a);
      p.copy(center).addScaledVector(u, rx * Math.cos(a)).addScaledVector(w, ry * Math.sin(a));
      pos.push(p.x, p.y, p.z);
      if (coat) {
        coat(t, a, painted);
        tint.push(painted.r, painted.g, painted.b);
      }
      if (i < rows) {
        const k = i * sides + j;
        const next = i * sides + (j + 1) % sides;
        indices.push(k, next, k + sides, next, next + sides, k + sides);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  if (coat) geo.setAttribute("color", new THREE.Float32BufferAttribute(tint, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function silhouette(t: number, keys: readonly Radii[]): number {
  for (let i = 1; i < keys.length; i++) {
    const [end, value] = keys[i];
    if (t <= end) {
      const [start, previous] = keys[i - 1];
      return THREE.MathUtils.lerp(previous, value, (t - start) / (end - start));
    }
  }
  return keys[keys.length - 1][1];
}

function tube(points: V[], radius: number, rows = Math.max(3, points.length * 2), sides = 6): THREE.TubeGeometry {
  return new THREE.TubeGeometry(spline(points), rows, radius, sides, false);
}

function dash(a: V, b: V, radius: number): THREE.BufferGeometry {
  return new THREE.TubeGeometry(new THREE.LineCurve3(a, b), 1, radius, 5, false);
}

function pleat(
  curve: THREE.Curve<V>, face: V, profile: Profile, t: number, lift: number, radius: number,
): THREE.TubeGeometry {
  const points = Array.from({ length: 24 }, (_, i) => surface(curve, face, profile, t, i * TAU / 24, lift));
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points, true), 24, radius, 5, true);
}

function material(
  hex: number, roughness: number, metalness = 0, emissive = hex, emissiveIntensity = .055,
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color: hex, roughness, metalness, emissive, emissiveIntensity, fog: false });
}

function mesh(parent: THREE.Object3D, geometry: THREE.BufferGeometry, mat: THREE.Material, name: string) {
  const object = new THREE.Mesh(geometry, mat);
  object.name = name;
  parent.add(object);
  return object;
}

function batch(parent: THREE.Object3D, pieces: THREE.BufferGeometry[], mat: THREE.Material, name: string) {
  // Strip unused UVs so the custom sweeps and stock Three geometries batch together.
  for (const piece of pieces) piece.deleteAttribute("uv");
  const combined = mergeGeometries(pieces);
  for (const piece of pieces) piece.dispose();
  if (!combined) throw new Error(`Could not batch frost rig: ${name}`);
  return mesh(parent, combined, mat, name);
}

function buildSleeve(parent: THREE.Group): V {
  const sleeve = spline([
    v(.433, -.64, -.32), v(.275, -.505, -.52), v(.245, -.443, -.666), v(.259, -.394, -.758),
  ]);
  const face = v(-.98, .83, .78);
  const bulk = [[0, .058], [.10, .122], [.31, .128], [.53, .116], [.69, .100], [.82, .084], [1, .069]] as const;
  const cloth: Profile = (t, a) => {
    const fold = Math.sin(t * 37 + Math.cos(a + .7) * 1.8) * .028
      + Math.cos(a * 3 - t * 5) * .048 + Math.sin(a * 6 + t * 5) * .018;
    const r = silhouette(t, bulk) * (1 + fold);
    return [r, r * .86];
  };
  const cuff: Profile = (t, a) => {
    const [rx, ry] = cloth(t, a);
    return [rx + .007, ry + .007];
  };
  const at = (t: number, a: number, lift = .002) => surface(sleeve, face, cloth, t, a, lift);
  const cuffAt = (t: number, a: number, lift = .002) => surface(sleeve, face, cuff, t, a, lift);
  const clothMat = material(0xffffff, .95, 0, 0x266dbd, .17);
  clothMat.vertexColors = true;
  const clothDark = color(0x14477b);
  const clothBlue = color(0x368bd0);
  const clothFrost = color(0x64b6e2);
  mesh(parent, swept(sleeve, face, cloth, 34, 30, (t, a, out) => {
    const panel = Math.cos(a - .31);
    const quilt = .51 + panel * .26 + Math.sin(t * 32 + Math.cos(a) * 1.7) * .065;
    const welts = Math.pow(Math.max(0, Math.cos(a * 4 + t * 2)), 8) * .078;
    out.copy(clothDark).lerp(clothBlue, quilt).lerp(clothFrost, Math.max(0, panel) * .24 + welts);
  }), clothMat, "Sculpted glacier-blue winter sleeve");

  const seamMat = material(0x1d5287, .92);
  const piping = [
    tube(Array.from({ length: 12 }, (_, i) => at(.12 + .72 * i / 11, -.57 + .13 * i / 11)), .0028, 24),
    tube(Array.from({ length: 12 }, (_, i) => at(.12 + .72 * i / 11, 1.04 + .14 * i / 11)), .0033, 24),
  ];
  batch(parent, piping, seamMat, "Raised tailored seams");

  mesh(parent, swept(sleeve, face, (t, a) => {
    const [rx, ry] = cuff(t, a);
    const rib = Math.cos(a * 20) * .0014;
    return [rx + rib, ry + rib];
  }, 6, 60, undefined, [.82, 1]), material(0x1c5487, .86, 0, 0x215d94, .17), "Elastic knit gauntlet cuff");
  batch(parent, [.83, .977].map(t => pleat(sleeve, face, cuff, t, .0005, .0036)),
    material(0x55a2bd, .72), "Bound cuff edges");
  const sleeveStitches: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 24; i++) {
    const a = i * TAU / 24;
    sleeveStitches.push(dash(cuffAt(.89, a), cuffAt(.939, a + .032), .00115));
  }
  for (let i = 0; i < 15; i++) {
    const t = .19 + i * .041;
    sleeveStitches.push(dash(at(t, -.50 + t * .16), at(t + .018, -.50 + t * .16), .00125));
    sleeveStitches.push(dash(at(t, .955 + t * .17), at(t + .018, .955 + t * .17), .00110));
  }
  batch(parent, sleeveStitches, material(0x86bdcf, .88), "Saddle stitches");

  // Map the embroidery onto the curved cloth so it never looks like a floating decal.
  const embroidery: THREE.BufferGeometry[] = [];
  const backing: THREE.BufferGeometry[] = [];
  const mark = (x: number, y: number, lift: number) => at(.653 + y * .105, -.04 + x * .45, lift);
  const sew = (x: number, y: number, xx: number, yy: number) => {
    const pieces = Math.max(1, Math.ceil(Math.hypot(xx - x, yy - y) / .205));
    for (let k = 0; k < pieces; k++) {
      const p = (k + .07) / pieces;
      const q = (k + .89) / pieces;
      embroidery.push(dash(
        mark(THREE.MathUtils.lerp(x, xx, p), THREE.MathUtils.lerp(y, yy, p), .0042),
        mark(THREE.MathUtils.lerp(x, xx, q), THREE.MathUtils.lerp(y, yy, q), .0042), .0017,
      ));
    }
    backing.push(tube([mark(x, y, .001), mark((x + xx) / 2, (y + yy) / 2, .001), mark(xx, yy, .001)],
      .0028, pieces + 1));
  };
  for (let i = 0; i < 6; i++) {
    const a = i * TAU / 6 + Math.PI / 2;
    const x = Math.cos(a), y = Math.sin(a);
    sew(x * .15, y * .15, x, y);
    sew(x * .65, y * .65, x * .82 + y * .21, y * .82 - x * .21);
    sew(x * .65, y * .65, x * .82 - y * .21, y * .82 + x * .21);
    sew(x * .15, y * .15, Math.cos(a + TAU / 6) * .15, Math.sin(a + TAU / 6) * .15);
  }
  batch(parent, backing, material(0x2d6c9b, .9), "Snowflake embroidery underlay");
  batch(parent, embroidery, material(0xc2eadc, .86, 0, 0x66c6e8, .26), "Embroidered snowflake");
  return sleeve.getPoint(1);
}

function buildGrip(parent: THREE.Group, wrist: V, shaft: THREE.Curve<V>) {
  const hold = frame(shaft, .43, cameraSide);
  const around = (s: number, angle: number, rad: number) => hold.center.clone()
    .addScaledVector(hold.axis, s)
    .addScaledVector(hold.u, Math.cos(angle) * rad)
    .addScaledVector(hold.w, Math.sin(angle) * rad);

  const glove = material(0x30374d, .82, 0, 0x243b59, .15);
  const gusset = material(0x1d2232, .94, 0, 0x283a4e, .13);
  const lining = material(0x666279, .79);
  const suede = material(0x84584d, .81, 0, 0x794139, .095);
  const thread = material(0xd0a489, .86);
  const padFace = hold.u.clone().lerp(hold.w, .22).normalize();
  const wristCurve = spline([
    wrist.clone().lerp(around(-.017, 1.01, .088), -.32),
    wrist,
    around(-.026, 1.27, .101),
    around(.009, .95, .111),
    around(.026, .69, .096),
  ]);
  const palmShape = [[0, .012], [.16, .052], [.31, .057], [.59, .068], [.76, .073], [.88, .056], [1, .009]] as const;
  const palmProfile: Profile = (t, a) => {
    const r = silhouette(t, palmShape) * (1 + .057 * Math.sin(a * 3 - t * 4));
    return [r * .62, r];
  };
  const palm = swept(wristCurve, padFace, palmProfile, 22, 18);

  const gloveShell: THREE.BufferGeometry[] = [palm];
  const welts: THREE.BufferGeometry[] = [];
  const pads: THREE.BufferGeometry[] = [];
  const seams: THREE.BufferGeometry[] = [];
  const fingerSize = [.021, .0215, .020, .017];
  for (let i = 0; i < 4; i++) {
    const s = .071 - i * .045;
    const r = fingerSize[i];
    const finger = spline([
      around(s - .012, 1.20, .078), around(s, .77, .086),
      around(s + .002, .30, .079), around(s - .002, -.29, .073),
      around(s - .008, -.86 + i * .11, .069), around(s - .015, -1.34 + i * .15, .058),
    ]);
    const fingerShape = [[0, .51], [.19, 1.04], [.37, 1], [.49, .85], [.65, .88], [.83, .79], [.96, .48], [1, .035]] as const;
    const profile: Profile = (t) => {
      const fade = silhouette(t, fingerShape) * r;
      return [fade, fade * .88];
    };
    gloveShell.push(swept(finger, hold.u, profile, 15, 11));
    const fit = (t: number, a: number, lift = .001) => surface(finger, hold.u, profile, t, a, lift);
    const patch = spline([fit(.24, -.1), fit(.365, -.05, .0028), fit(.51, .07)]);
    pads.push(swept(patch, hold.u, (t) => {
      const radius = Math.max(.001, Math.sin(t * Math.PI) ** .55 * r);
      return [radius * .25, radius * .76];
    }, 9, 10));
    for (const t of [.51, .60]) {
      welts.push(tube([fit(t, -.72), fit(t, 0), fit(t, .72)], .00135, 6, 5));
    }
    seams.push(dash(fit(.26, .63), fit(.33, .71), .00105), dash(fit(.36, .72), fit(.43, .73), .00105));
  }

  const thumb = spline([
    around(-.094, 1.13, .091),
    around(-.072, .81, .113),
    around(-.051, .19, .103),
    around(-.024, -.36, .088),
    around(-.014, -.78, .074),
  ]);
  const thumbShape = [[0, .018], [.22, .030], [.45, .029], [.63, .024], [.83, .018], [.93, .013], [1, .0008]] as const;
  const thumbProfile: Profile = (t) => {
    const r = silhouette(t, thumbShape);
    return [r * .8, r];
  };
  gloveShell.push(swept(thumb, hold.u, thumbProfile, 16, 13));
  batch(parent, gloveShell, glove, "Fitted glove with four curled fingers and opposed thumb");

  const palmAt = (t: number, a: number) => surface(wristCurve, padFace, palmProfile, t, a, .004);
  const patch = spline([palmAt(.34, .0), palmAt(.53, -.03), palmAt(.68, -.045), palmAt(.79, -.093)]);
  pads.push(swept(patch, padFace, (t) => {
    const bulge = Math.max(.0008, Math.sin(Math.PI * t) ** .58 * .041);
    return [bulge * .19, bulge];
  }, 14, 14));
  batch(parent, pads, suede, "Warm leather knuckle and backhand reinforcements");
  batch(parent, welts, gusset, "Flex creases across curled fingers");
  const thumbAt = (t: number, a: number) => surface(thumb, hold.u, thumbProfile, t, a, .0014);
  for (let i = 0; i < 6; i++) {
    const t = .27 + i * .087;
    seams.push(dash(thumbAt(t, .42), thumbAt(t + .037, .49), .0012));
    seams.push(dash(palmAt(t + .06, -.69), palmAt(t + .099, -.72), .00125));
  }
  batch(parent, seams, thread, "Glove topstitching");
  batch(parent, [.31, .37].map(t => pleat(wristCurve, padFace, palmProfile, t, .0004, .003)),
    lining, "Glove wrist closure");
}

function buildWood(parent: THREE.Group): V {
  const seat = v(.338, -.304, -1.322);
  const shaft = spline([
    v(.347, -.666, -.55), v(.255, -.483, -.664), v(.187, -.383, -.815),
    v(.225, -.348, -.994), v(.298, -.319, -1.151), seat,
  ]);
  const shaftShape = [[0, .028], [.075, .047], [.24, .047], [.43, .049], [.64, .054], [.80, .052], [.93, .063], [1, .072]] as const;
  const woodProfile: Profile = (t, a) => {
    const r = silhouette(t, shaftShape) * (1 + .048 * Math.cos(a * 5 - t * 5.2) + .043 * Math.sin(a * 3 + t * 13));
    return [r, r * .91];
  };
  const wood = material(0xffffff, .93, 0, 0x49271e, .19);
  wood.vertexColors = true;
  const heartwood = color(0x3c1f24);
  const sapwood = color(0x975032);
  const darkGrain = color(0x241823);
  mesh(parent, swept(shaft, cameraSide, woodProfile, 49, 34, (t, a, out) => {
    const knot = Math.exp(-(((t - .75) / .11) ** 2));
    const bend = a + t * 1.5 + .13 * Math.sin(t * 18 + a * 2) + knot * .34 * Math.sin(a - .6);
    const stripe = Math.cos(bend * 7) * .5 + Math.cos(bend * 12 + .47) * .24;
    const channel = Math.max(0, Math.cos(bend * 5 - .7)) ** 13;
    out.copy(heartwood).lerp(sapwood, .36 + .29 * stripe + Math.cos(a - .32) * .17).lerp(darkGrain, channel * .53);
  }), wood, "Bent carved dark walnut");

  // Broken, tapered grain cuts follow the same curved surface as the stick.
  const cut: THREE.BufferGeometry[] = [];
  const highlight: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 6; i++) {
    const start = .55 + (i % 3) * .054;
    const end = .92 + (i % 2) * .049 - (i % 4) * .015;
    const a0 = -1.20 + i * .46;
    const slice = (offset: number, lift: number) => spline(Array.from({ length: 10 }, (_, n) => {
      const t = THREE.MathUtils.lerp(start, end, n / 9);
      return surface(shaft, cameraSide, woodProfile, t, a0 + offset - t * 1.35 + .16 * Math.sin(t * 14 + i), lift);
    }));
    const facing = cameraSide.clone().applyAxisAngle(up, .97);
    cut.push(swept(slice(0, .0005), facing, (t) => {
      const r = .00045 + Math.sin(t * Math.PI) * .0016;
      return [r, r];
    }, 14, 6));
    highlight.push(swept(slice(.066, .0005), facing, (t) => {
      const r = .00031 + Math.sin(t * Math.PI) * .00072;
      return [r, r];
    }, 14, 5));
  }
  batch(parent, cut, material(0x35222a, .91), "Incised sweeping wood grain");
  batch(parent, highlight, material(0x8e573d, .91), "Warm grain edges");

  const wrap = (first: number, last: number, offset = 0) => {
    const steps = (last - first) * 16;
    return Array.from({ length: steps + 1 }, (_, n) => {
      const turn = first + n / 16;
      const t = .253 + turn * .0219 + offset;
      return surface(shaft, cameraSide, woodProfile, t, turn * TAU, .0027);
    });
  };
  mesh(parent, tube(wrap(0, 11), .0056, 166, 5), material(0x4d3138, .96), "Spiral leather grip wrap");
  batch(parent, [tube(wrap(0, 2, .0045), .00165, 31, 5), tube(wrap(9, 11, .0045), .00165, 31, 5)],
    material(0x86adab, .84), "Waxed blue grip binding");
  buildGrip(parent, buildSleeve(parent), shaft);
  return seat;
}

function buildSnowglass(parent: THREE.Group, seat: V) {
  const socket = new THREE.Group();
  socket.name = "Snowglass crown";
  socket.position.copy(seat);
  socket.quaternion.setFromUnitVectors(up, v(.015, .77, -.637).normalize());
  parent.add(socket);

  const bronze = material(0x926650, .39, .46, 0x8c4c32, .16);
  const brass = material(0xe3aa70, .29, .44, 0xc07b40, .19);
  const shadowMetal = material(0x3c3b4e, .57, .34, 0x43354a, .12);
  const turquoise = material(0x71dcff, .27, .17, 0x2299d7, .82);
  const rings: THREE.BufferGeometry[] = [];
  const accents: THREE.BufferGeometry[] = [];
  const claws: THREE.BufferGeometry[] = [];
  const braces: THREE.BufferGeometry[] = [];
  const inlay: THREE.BufferGeometry[] = [];

  const collarShape = [
    [0, .061], [.08, .069], [.20, .073], [.39, .067], [.54, .067], [.70, .080], [.88, .087], [1, .073],
  ] as const;
  const collar = new THREE.LineCurve3(v(0, -.076, 0), v(0, .104, 0));
  const collarProfile: Profile = (t, a) => {
    const r = silhouette(t, collarShape) * (1 + Math.cos(a * 8) * .041);
    return [r, r];
  };
  mesh(socket, swept(collar, v(1, 0, 0), collarProfile, 16, 32), shadowMetal, "Faceted ferrule");
  for (const t of [.15, .42, .71, .91]) {
    rings.push(pleat(collar, v(1, 0, 0), collarProfile, t, .0012, t < .3 ? .005 : .0046));
  }
  for (const t of [.23, .76]) {
    accents.push(pleat(collar, v(1, 0, 0), collarProfile, t, .0021, .00155));
  }

  const polar = (a: number, r: number, y: number) => v(Math.cos(a) * r, y, Math.sin(a) * r);
  for (let i = 0; i < 3; i++) {
    const a = .72 + i * TAU / 3;
    const hook = spline([
      polar(a - .25, .063, -.036), polar(a - .13, .084, .033), polar(a, .100, .103),
      polar(a + .12, .108, .153), polar(a + .23, .101, .191 + .022 * (i % 2)),
      polar(a + .29, .095, .218 + .022 * (i % 2)),
    ]);
    const clawShape = [[0, .007], [.17, .013], [.38, .021], [.59, .015], [.84, .010], [1, .00065]] as const;
    const face = polar(a + .12, 1, 0);
    const contour: Profile = (t) => {
      const r = silhouette(t, clawShape);
      return [r * .66, r];
    };
    claws.push(swept(hook, face, contour, 16, 7));
    braces.push(tube(Array.from({ length: 9 }, (_, j) => surface(hook, face, contour, .19 + j * .083, -.5, .001)),
      .0025, 16, 5));
    inlay.push(tube(Array.from({ length: 7 }, (_, j) => surface(hook, face, contour, .29 + j * .071, .35, .001)),
      .0022, 13, 5));
    accents.push(new THREE.SphereGeometry(.0085, 7, 5).translate(...polar(a - .09, .079, .008).toArray()));
  }
  batch(socket, [...rings, ...claws], bronze, "Hammered bronze rings and three crystal claws");
  batch(socket, [...accents, ...braces], brass, "Burnished crown edges and rivets");

  const base = [
    [.025, .038], [.107, .083], [.180, .108], [.254, .093],
  ] as const;
  const corners = 6;
  const twist = [.0, .055, -.026, .048, -.047, .026];
  const height = [.004, -.018, .011, -.009, .014, -.008];
  const ridges = base.map(([y, radius], band) => Array.from({ length: corners }, (_, i) => {
    const a = i * TAU / corners + .26 + twist[i] + band * .024;
    const p = polar(a, radius * (1 + twist[(i + 3) % corners] * 1.5), y + height[i] * (band < 1 ? .35 : 1));
    p.x += band * .003;
    return p;
  }));
  const heel = v(0, -.005, 0);
  const tip = v(.011, .409, -.012);
  const positions: number[] = [];
  const colors: number[] = [];
  const shades = [0x226498, 0x49b8dd, 0x5ed3f0, 0x236b9d, 0x4bd4eb, 0x16568c].map(color);
  const facets = [0xe3fcff, 0x6acddf, 0xb7f3ff, 0x76dce8, 0x3b93c1, 0x8eddf7].map(color);
  const glint = color(0xe4fdff);
  const triangle = (a: V, b: V, c: V, ca: THREE.Color, cb: THREE.Color, cc: THREE.Color) => {
    positions.push(...a.toArray(), ...b.toArray(), ...c.toArray());
    for (const tint of [ca, cb, cc]) colors.push(tint.r, tint.g, tint.b);
  };
  for (let i = 0; i < corners; i++) {
    const next = (i + 1) % corners;
    triangle(heel, ridges[0][i], ridges[0][next], shades[i], shades[i], facets[i]);
    for (let band = 0; band < ridges.length - 1; band++) {
      const a = ridges[band][i], b = ridges[band + 1][i];
      const c = ridges[band + 1][next], d = ridges[band][next];
      const dark = shades[(i + (band === 1 ? 0 : 1)) % corners];
      const pale = facets[(i + band) % corners];
      triangle(a, b, d, dark, pale, dark);
      triangle(b, c, d, pale, pale, shades[i]);
      if (band === 2 && i % 2 === 0) {
        inlay.push(dash(c.clone().lerp(d, .08), c.clone().lerp(d, .71), .0009));
      }
    }
    const edge = ridges[ridges.length - 1][i], nextEdge = ridges[ridges.length - 1][next];
    triangle(edge, tip, nextEdge, shades[i], facets[0], facets[i]);
    if (i === 1) {
      const normal = tip.clone().sub(edge).cross(nextEdge.clone().sub(edge)).normalize();
      const onFacet = (side: number, rise: number) => edge.clone().lerp(nextEdge, side)
        .lerp(tip, rise).addScaledVector(normal, .00065);
      const low = onFacet(.36, .12), high = onFacet(.62, .83);
      const left = onFacet(.42, .43), right = onFacet(.54, .41);
      triangle(low, left, right, shades[i], glint, facets[2]);
      triangle(left, high, right, glint, facets[0], facets[2]);
    }
  }
  const crystalGeo = new THREE.BufferGeometry();
  crystalGeo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  crystalGeo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  crystalGeo.computeVertexNormals();
  const crystal = material(0xffffff, .22, .14, 0x228cc5, .65);
  crystal.vertexColors = true;
  mesh(socket, crystalGeo, crystal, "Faceted cyan snowglass");
  batch(socket, inlay, turquoise, "Luminous claw channels and crystal edges");

  const muzzle = new THREE.Object3D();
  muzzle.name = "Muzzle at snowglass apex";
  muzzle.position.copy(tip);
  socket.add(muzzle);
  return { muzzle, crystal, turquoise };
}

/** Camera-local viewmodel. The caller owns pose/recoil; only the crystal charge moves here. */
export function buildFrostRig(): {
  root: THREE.Group;
  muzzle: THREE.Object3D;
  animate: (time: number, swayX: number, swayY: number, recoil: number) => void;
} {
  const root = new THREE.Group();
  root.name = "Glacier mage viewmodel";
  const { muzzle, crystal, turquoise } = buildSnowglass(root, buildWood(root));
  return {
    root,
    muzzle,
    animate(time, swayX, swayY, recoil) {
      const charge = THREE.MathUtils.clamp(recoil, 0, 1);
      const shimmer = Math.sin(time * 2.45 + swayX * 4 - swayY * 3);
      crystal.emissiveIntensity = .65 + shimmer * .10 + charge * 1.45;
      turquoise.emissiveIntensity = .82 + shimmer * .13 + charge * 1.75;
    },
  };
}

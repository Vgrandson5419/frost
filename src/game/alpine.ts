import * as THREE from "three";

const { clamp, lerp, smoothstep } = THREE.MathUtils;
const moon = new THREE.Vector3(-.19, .45, -1).normalize();
const safeHeight = 4.8;
const material = () => new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });

export function buildAlpineSky(scene: THREE.Scene): { time: { value: number }; dome: THREE.Mesh; vista: THREE.Group } {
  const time = { value: 0 };
  const dome = buildDome();
  const vista = new THREE.Group();
  vista.name = "Glacier vista";
  vista.add(buildTerrain(), buildIceShelves(), buildClouds(time));
  addDetails(vista);
  scene.add(dome, vista);
  return { time, dome, vista };
}

function buildDome(): THREE.Mesh {
  const dome = new THREE.Mesh(new THREE.SphereGeometry(290, 32, 20), new THREE.ShaderMaterial({
    uniforms: { uMoon: { value: moon } },
    side: THREE.BackSide,
    depthWrite: false,
    toneMapped: false,
    vertexShader: `
      varying vec3 vRay;
      void main() {
        vRay = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }
    `,
    fragmentShader: `
      varying vec3 vRay;
      uniform vec3 uMoon;
      float hash(vec2 p) {
        vec3 q = fract(vec3(p.xyx) * .1031);
        q += dot(q, q.yzx + 33.33);
        return fract((q.x + q.y) * q.z);
      }
      float mare(vec2 p, vec2 at, vec2 size) {
        return 1. - smoothstep(.62, 1.04, length((p - at) / size));
      }
      void main() {
        vec3 ray = normalize(vRay);
        float y = ray.y;
        float west = clamp(dot(ray, normalize(vec3(-.48, .05, -1.))) * .56 + .48, 0., 1.);
        float east = max(0., dot(ray, normalize(vec3(.58, .34, -.97))));
        vec3 afterglow = mix(vec3(.57, .70, .92), vec3(1., .66, .76), west * west);
        vec3 blue = mix(vec3(.26, .48, .80), vec3(.28, .76, .86), east * east * .87);
        vec3 color = mix(afterglow, blue, smoothstep(.055, .39, y));
        float dusk = (y-.14)*8.;
        color += vec3(.08, .015, .03) * west * exp(-dusk*dusk);
        color = mix(color, vec3(.16, .28, .66), smoothstep(.27, .73, y));
        color = mix(color, vec3(.10, .15, .41), smoothstep(.65, 1., y));
        color = mix(color, vec3(.53, .61, .85), smoothstep(0., .20, -y));

        vec2 grid = vec2(atan(ray.x, -ray.z) * 35., y * 49.);
        vec2 id = floor(grid);
        vec2 starAt = .23 + .54 * vec2(hash(id + 6.), hash(id + 37.));
        float chance = hash(id);
        float star = 1. - smoothstep(.023, .11, length(fract(grid) - starAt));
        color += vec3(.48, .57, .62) * star * smoothstep(.956, 1., chance) * smoothstep(.29, .72, y);

        vec3 mx = normalize(cross(uMoon, vec3(0,1,0)));
        vec3 my = cross(mx, uMoon);
        vec2 p = vec2(dot(ray, mx), dot(ray, my)) / .059;
        float facing = step(0., dot(ray, uMoon));
        float d = length(p);
        color += facing * vec3(.30, .30, .20) * (exp(-d*d*.27)*.62 + exp(-d*.52)*.20);
        if (d < 1.03 && facing > 0.) {
          vec2 ink = p + .065 * vec2(sin(p.y*14. + p.x*5.), sin(p.x*13. - p.y*7.));
          float seas = max(mare(ink, vec2(-.34,.26), vec2(.37,.23)),
                           mare(ink, vec2(-.08,.04), vec2(.25,.36)));
          seas = max(seas, .81 * mare(ink, vec2(.32,.43), vec2(.35,.25)));
          seas = max(seas, .64 * mare(ink, vec2(.43,-.29), vec2(.27,.19)));
          float light = clamp(.64 + .40 * dot(p, vec2(-.42,.51)), 0., 1.);
          vec3 pearl = mix(vec3(.78,.89,1.), vec3(1.,.992,.88), light);
          pearl = mix(pearl, vec3(.67,.78,.94), seas*.58);
          color = mix(color, pearl, 1. - smoothstep(.974, 1.015, d));
        }
        gl_FragColor = sRGBTransferEOTF(vec4(clamp(color, 0., 1.), 1.));
        #include <colorspace_fragment>
      }
    `,
  }));
  dome.frustumCulled = false;
  dome.renderOrder = -10;
  return dome;
}

function hash(x: number, y: number): number {
  const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return h - Math.floor(h);
}

function noise(x: number, z: number): number {
  const i = Math.floor(x), j = Math.floor(z);
  const a = smoothstep(x - i, 0, 1), b = smoothstep(z - j, 0, 1);
  return lerp(lerp(hash(i, j), hash(i + 1, j), a), lerp(hash(i, j + 1), hash(i + 1, j + 1), a), b);
}

// Low, broad shoulders ring the playable basin. The needle pair and the pass in
// front of the title camera get their own footprints, rather than a noisy ring.
const ridges = [
  [-46, -118, 75, 58, 52, -.34], [-66, -124, 54, 46, 60, -.38],
  [-26, -137, 54, 35, 54, .23], [-88, -79, 41, 52, 45, -.27],
  [24, -152, 52, 39, 43, .23], [53, -156, 58, 52, 52, .45],
  [86, -111, 58, 57, 57, .31], [112, -61, 43, 53, 58, .4],
  [113, 1, 62, 63, 54, .24], [125, 68, 61, 62, 68, -.28],
  [67, 117, 54, 64, 59, .54], [9, 139, 66, 65, 61, .52],
  [-55, 119, 49, 64, 78, -.30], [-106, 77, 67, 68, 64, .34],
  [-126, 16, 51, 60, 67, .43], [-122, -37, 61, 56, 61, -.52],
  [-123, -176, 75, 77, 62, .41], [-56, -196, 78, 64, 55, -.35],
  [95, -193, 81, 73, 69, -.27], [177, -74, 74, 73, 71, .58],
  [174, 89, 84, 85, 82, -.49], [44, 196, 82, 83, 75, .39],
  [-111, 172, 87, 73, 78, -.27], [-197, 15, 79, 73, 81, .25],
].map(([x, z, h, width, depth, angle]) => ({ x, z, h, width, depth, c: Math.cos(angle), s: Math.sin(angle) }));

function glacierCenter(z: number): number {
  return 7 + 11 * Math.sin((z + 70) * .051) + 4 * Math.sin((z + 8) * .09);
}

function glacierAcross(x: number, z: number): number {
  return (x - glacierCenter(z)) / (9.5 + 2.8 * Math.cos(z * .058));
}

function height(x: number, z: number): number {
  const r = Math.hypot(x, z);
  const folds = noise(x * .063 - 8, z * .055 + 4);
  const shoulder = noise(x * .026 + 11, z * .032 - 29);
  const banks = smoothstep(Math.abs(glacierAcross(x, z)), .7, 1.9);
  let base = -10.4 + (shoulder * 7.4 + folds * 4.4) * (.17 + .83 * banks);
  base += 2.7 * Math.exp(-((x + 23) ** 2 + (z + 29) ** 2) / 580);
  base += 2.2 * Math.exp(-((x - 34) ** 2 + (z + 3) ** 2) / 450);
  if (r <= 81) return Math.min(base, safeHeight);

  const warp = (noise(x * .073, z * .077) - .5) * 6;
  let summit = 0, foothills = 0;
  for (const p of ridges) {
    const dx = x - p.x, dz = z - p.z;
    if (Math.abs(dx) > 105 || Math.abs(dz) > 105) continue;
    const a = (dx * p.c + dz * p.s + warp) / p.width;
    const b = (dz * p.c - dx * p.s + warp * .48) / p.depth;
    const distance = Math.sqrt(a * a + b * b);
    if (distance > 1.15) continue;
    const direction = Math.atan2(a, b);
    const ribs = .11 * Math.sin(direction * 5 + p.s * 5) + .065 * Math.cos(direction * 9 + p.s);
    const mass = Math.max(0, 1 - distance * (1 + ribs * smoothstep(distance, .07, .42)));
    summit = Math.max(summit, mass ** 1.27 * p.h);
    foothills += mass * p.h * .13;
  }
  const rise = smoothstep(r, 81, 111);
  return base + rise * (summit + foothills + (folds - .55) * 6 * smoothstep(summit, 0, 29));
}

function buildTerrain(): THREE.Mesh {
  // Concentrate the grid around the flyable valley and spend fewer vertices on
  // summits. Color is baked from slope, elevation and wind exposure.
  const segments = 108;
  const geo = new THREE.PlaneGeometry(2, 2, segments, segments).rotateX(-Math.PI / 2);
  const pos = geo.getAttribute("position");
  const spread = (v: number) => v * (99 + 148 * v * v);
  for (let i = 0; i < pos.count; i++) {
    const x = spread(pos.getX(i)), z = spread(pos.getZ(i));
    pos.setXYZ(i, x, height(x, z), z);
  }
  geo.computeVertexNormals();
  const normals = geo.getAttribute("normal");
  const colors = new Float32Array(pos.count * 3);
  const iceCoords = new Float32Array(pos.count * 2);
  const snowShade = new THREE.Color(0x91b6ee), snowLight = new THREE.Color(0xffeff8);
  const blueRock = new THREE.Color(0x5577bc), lilacRock = new THREE.Color(0xb6a0cd);
  const iceDeep = new THREE.Color(0x518fd5), iceLight = new THREE.Color(0x95edf1);
  const frost = new THREE.Color(0xe4f6ff);
  const c = new THREE.Color(), rock = new THREE.Color(), ice = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const up = normals.getY(i);
    const light = clamp(.32 - normals.getX(i) * .59 + up * .38 + normals.getZ(i) * .18, 0, 1);
    const wind = noise((x + z * .59) * .103, z * .095);
    const exposed = smoothstep(y, -3, 29);
    const seams = noise((x - z * .22) * .111 + 17, z * .044);
    const snowline = 28 + (seams - .5) * 26 + (wind - .5) * 9;
    const cap = smoothstep(y + (up - .6) * 23, snowline - 3, snowline + 7);
    const cover = Math.max(smoothstep(up + wind * .13, .63, .98),
      cap * smoothstep(up + seams * .18, .24, .61));
    c.copy(snowShade).lerp(snowLight, clamp(light + wind * .19 - .10 + cap * .25, 0, 1));
    rock.copy(blueRock).lerp(lilacRock, light * (.51 + .49 * seams));
    c.lerp(rock, (1 - cover) * (.35 + exposed * .65));
    const signedChannel = glacierAcross(x, z);
    const channel = Math.abs(signedChannel);
    const iceMask = (1 - smoothstep(channel + (wind - .5) * .26, .67, 1.11)) *
      (1 - smoothstep(Math.hypot(x, z), 78, 112));
    const flow = .5 + .5 * Math.sin(channel * 17 + z * .23 + wind * 2.8);
    ice.copy(iceDeep).lerp(iceLight, clamp(.18 + wind * .56 + flow * .19, 0, 1));
    ice.lerp(frost, .42 * smoothstep(flow, .83, 1) * smoothstep(channel, .28, .89));
    c.lerp(ice, iceMask * .96);
    c.toArray(colors, i * 3);
    iceCoords[i * 2] = signedChannel;
    iceCoords[i * 2 + 1] = iceMask;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.setAttribute("iceCoords", new THREE.BufferAttribute(iceCoords, 2));
  const mat = material();
  // Fine, tapered frost veins can stay finer than the floor's triangle grid.
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = `attribute vec2 iceCoords;\nvarying vec3 vGlacier;\n${shader.vertexShader}`
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvGlacier = vec3(iceCoords, position.z);");
    shader.fragmentShader = `varying vec3 vGlacier;\n${shader.fragmentShader}`
      .replace("#include <color_fragment>", `
        #include <color_fragment>
        float u = vGlacier.x, z = vGlacier.z;
        float detailFade = 1. - smoothstep(.16, .64, fwidth(z) + 10.*fwidth(u));
        if (vGlacier.y > .01) {
          float bend = sin(z*.25 + u*2.7)*.81 + sin(z*.12 + u*11.)*.77;
          float brush = .5 + .5*cos(u*38. + bend);
          float lengthwise = smoothstep(.30,.88,.5 + .28*sin(z*.23 + u*28.) + .22*cos(z*.31 - u*35.));
          float veins = smoothstep(.8, .995, brush) * lengthwise;
          float thin = smoothstep(.94, 1., .5 + .5*sin(z*1.11 + u*6.4 + sin(u*14.)*.65));
          float crack = thin * smoothstep(.30,.82,.5 + .5*sin(u*16. - z*.15));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.77,.94,1.),
            vGlacier.y * detailFade * (veins*.24 + crack*.15));
        }
      `);
  };
  return new THREE.Mesh(geo, mat);
}

type Point = [number, number, number];

// Small authored forms share this flat vertex-color format. Explicit colors
// retain the painted highlights without additional lights or normal maps.
function geometryWriter() {
  const positions: number[] = [], colors: number[] = [];
  function tri(a: Point, b: Point, c: Point, ca: THREE.Color, cb = ca, cc = ca) {
    positions.push(...a, ...b, ...c);
    colors.push(ca.r, ca.g, ca.b, cb.r, cb.g, cb.b, cc.r, cc.g, cc.b);
  }
  function geometry(): THREE.BufferGeometry {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    return geo;
  }
  return { tri, geometry };
}

function buildIceShelves(): THREE.Mesh {
  // Points run around the basin (front-facing to the interior); each has its
  // own snow lip height. Uneven folds create turquoise planes and deep slots.
  const shelves = [
    [[-54,-67,7],[-48,-72,13],[-43,-75,18],[-38,-74,16],[-34,-79,20],[-28,-83,21],
      [-23,-83,18],[-18,-87,15],[-12,-91,12],[-7,-94,8],[-1,-98,3]],
    [[24,-96,4],[32,-90,12],[38,-85,16],[43,-83,17],[49,-85,23],[55,-79,22],
      [61,-77,20],[65,-70,18],[72,-66,15],[77,-62,5]],
    [[89,-19,8],[91,-10,17],[86,-5,18],[90,2,23],[89,10,19],[91,16,12],[88,25,2]],
    [[44,77,5],[38,83,12],[30,84,21],[25,88,20],[19,87,16],[10,91,14],[1,88,6]],
    [[-86,38,5],[-90,32,14],[-87,23,17],[-93,17,25],[-89,10,18],[-89,3,7]],
  ] satisfies Point[][];
  const { tri, geometry } = geometryWriter();
  const dark = new THREE.Color(0x4f63aa), sapphire = new THREE.Color(0x568bca);
  const turquoise = new THREE.Color(0x6adadd), pale = new THREE.Color(0xbaeff8);
  const cream = new THREE.Color(0xfff0fc), snowShadow = new THREE.Color(0xabccef);
  const mat = material();
  mat.side = THREE.DoubleSide;
  for (const shelf of shelves) {
    const profiles = shelf.map(([x, z, y], i) => {
      const r = Math.hypot(x, z), dx = x / r, dz = z / r;
      const bend = hash(x, z);
      const top = lerp(Math.min(y, 3.2), y, smoothstep(r, 84, 91));
      const foot = Math.min(height(x, z) - 2.7, top - 8);
      const point = (out: number, yy: number): Point => [x + dx * out, yy, z + dz * out];
      return [
        point(-3.2 - bend * 1.8, foot),
        point(-.95 + bend * 2.2, lerp(foot, top, .39 + bend * .13)),
        point((i % 3 - 1) * 1.35, top - 1.65 - bend * .85),
        point(-.8 + bend * 1.7, top),
        point(4.5 + bend * 2.4, top + .1 + bend * .8),
        point(13 + bend * 3, height(x + dx * 14, z + dz * 14) - 1.2),
      ];
    });
    for (let i = 0; i < profiles.length - 1; i++) {
      const a = profiles[i], b = profiles[i + 1];
      const glint = hash(i, a[0][0]);
      const shadow = i % 4 === 1;
      const middle = shadow ? sapphire.clone().lerp(dark, glint * .6) : sapphire.clone().lerp(turquoise, .52 + glint * .48);
      const edge = middle.clone().lerp(pale, .32);
      const base = dark.clone().lerp(sapphire, glint * .75);
      const snow = snowShadow.clone().lerp(cream, .51 + glint * .42);
      tri(a[0], b[0], a[1], base, base, middle);
      tri(a[1], b[0], b[1], middle, base, middle);
      tri(a[1], b[1], b[2], middle, middle, edge);
      tri(a[1], b[2], a[2], middle.clone().lerp(pale, .16), edge, edge);
      tri(a[2], b[2], b[3], edge, edge, snow);
      tri(a[2], b[3], a[3], edge, snow, cream);
      tri(a[3], b[3], a[4], cream, snow, snow);
      tri(a[4], b[3], b[4], snow, snow, cream);
      tri(a[4], b[4], a[5], snow, cream, snowShadow);
      tri(a[5], b[4], b[5], snowShadow, cream, snowShadow);
      if (!shadow) {
        const [x, , z] = a[1], r = Math.hypot(x, z);
        const onFace = (u: number, v: number): Point => [
          a[1][0] * (1 - u - v) + b[2][0] * u + a[2][0] * v - x / r * .05,
          a[1][1] * (1 - u - v) + b[2][1] * u + a[2][1] * v,
          a[1][2] * (1 - u - v) + b[2][2] * u + a[2][2] * v - z / r * .05,
        ];
        tri(onFace(.20,.03), onFace(.20,.77), onFace(.28,.65), middle, pale, edge);
      }
    }
  }
  return new THREE.Mesh(geometry(), mat);
}

function pineGeometry(): THREE.BufferGeometry {
  const { tri, geometry } = geometryWriter();
  const bark = new THREE.Color(0x545586), deep = new THREE.Color(0x265079);
  const needles = new THREE.Color(0x4d899d), snowShade = new THREE.Color(0x9ec5df);
  const snowLight = new THREE.Color(0xe9f9ff);
  const sides = 8;
  const ring = (radius: number, y: number, layer: number, wobble: number): Point[] =>
    Array.from({ length: sides }, (_, i) => {
      const a = (i + layer * .38) * Math.PI * 2 / sides;
      const r = radius * (.86 + hash(i, layer + .3) * .25);
      return [Math.cos(a) * r + .067 * y, y + (hash(i + 8, layer) - .5) * wobble, Math.sin(a) * r];
    });
  const trunk = [ring(.105, 0, 0, 0), ring(.062, .46, 0, 0)];
  for (let i = 0; i < sides; i++) {
    const n = (i + 1) % sides;
    tri(trunk[0][i], trunk[1][i], trunk[0][n], bark);
    tri(trunk[1][i], trunk[1][n], trunk[0][n], bark);
  }
  const layers = [[.12,.53,.44],[.30,.72,.36],[.48,.88,.273],[.65,1,.177]];
  layers.forEach(([low, high, width], k) => {
    const bands = [
      ring(width * .53, low + .033, k + 1, .035),
      ring(width, low + .052, k + 1, .082),
      ring(width * .81, low + (high - low) * .43, k + 1, .06),
      ring(width * .41, low + (high - low) * .76, k + 1, .04),
      ring(.016, high, k + 1, 0),
    ];
    for (let i = 0; i < sides; i++) {
      const n = (i + 1) % sides;
      const lit = .27 + .65 * smoothstep(i, 1, 7);
      const green = deep.clone().lerp(needles, lit);
      const snow = snowShade.clone().lerp(snowLight, lit);
      const margin = (i + k) % 4 === 2 ? green : green.clone().lerp(snow, .55);
      const palette = [deep, green, margin, snow, snowLight];
      for (let j = 0; j < bands.length - 1; j++) {
        tri(bands[j][i], bands[j + 1][i], bands[j][n], palette[j], palette[j + 1], palette[j]);
        tri(bands[j + 1][i], bands[j + 1][n], bands[j][n], palette[j + 1], palette[j + 1], palette[j]);
      }
    }
  });
  return geometry();
}

function crystalGeometry(): THREE.BufferGeometry {
  const { tri, geometry } = geometryWriter();
  const indigo = new THREE.Color(0x567fc7), teal = new THREE.Color(0x4bd5e2);
  const lavender = new THREE.Color(0xb9aafa), shine = new THREE.Color(0xe5faff);
  const tip: Point = [.11, 1, -.08];
  const corners: Point[] = [
    [-.18,.74,-.08],[-.068,.78,-.18],[.12,.70,-.14],
    [.19,.61,.038],[.04,.67,.155],[-.14,.72,.116],
  ];
  corners.forEach((a, i) => {
    const b = corners[(i + 1) % corners.length];
    const footA: Point = [a[0] * .61 - .04, 0, a[2] * .73];
    const footB: Point = [b[0] * .61 - .04, 0, b[2] * .73];
    const hue = i % 3 === 1 ? lavender : teal;
    const facet = indigo.clone().lerp(hue, .38 + (i % 3) * .25);
    const edge = hue.clone().lerp(shine, i === 4 ? .8 : .24);
    tri(footA, a, footB, indigo, edge, facet);
    tri(a, b, footB, edge, facet, facet);
    tri(a, tip, b, edge, shine, facet);
    if (i % 2 === 0) {
      // Narrow off-center reflections are part of the crystal face, so no
      // transparency, depth sorting, or blended layers are needed.
      const dx = b[2] - a[2], dz = a[0] - b[0];
      const glint = (w: number, y: number): Point => [
        footA[0] * (1 - w - y) + footB[0] * w + a[0] * y + dx * .012,
        a[1] * y,
        footA[2] * (1 - w - y) + footB[2] * w + a[2] * y + dz * .012,
      ];
      tri(glint(.16,.18), glint(.08,.92), glint(.21,.62), facet, shine, edge);
    }
  });
  return geometry();
}

// x, y, z, width, height, exterior depth, rotation, local lean.
type Placement = [number, number, number, number, number, number, number, number?];

function batch(scene: THREE.Object3D, geometry: THREE.BufferGeometry, placements: Placement[]): void {
  const mesh = new THREE.InstancedMesh(geometry, material(), placements.length);
  const pose = new THREE.Object3D();
  placements.forEach(([x, y, z, sx, sy, sz, yaw, lean = 0], i) => {
    pose.position.set(x, y, z);
    pose.rotation.set(0, yaw, lean);
    pose.scale.set(sx, sy, sz);
    pose.updateMatrix();
    mesh.setMatrixAt(i, pose.matrix);
  });
  mesh.computeBoundingSphere();
  scene.add(mesh);
}

function addDetails(scene: THREE.Object3D): void {
  const trees: Placement[] = [], crystals: Placement[] = [], drifts: Placement[] = [];
  const groves = [
    [-18,-11,11,8,19],[-21,-42,15,12,23],[22,-26,13,12,23],[34,-48,18,14,25],
    [-52,-45,15,15,21],[-61,-68,12,11,13],[58,-65,13,9,16],[54,2,14,17,19],
    [35,31,13,12,18],[-16,40,13,14,21],[-49,22,17,14,23],[-57,-4,12,9,13],
  ];
  groves.forEach(([gx, gz, rx, rz, count], g) => {
    for (let i = 0; i < count; i++) {
      const angle = i * 2.39996 + g * 1.24, distance = Math.sqrt((i + .4) / count);
      const x = gx + Math.cos(angle) * rx * distance + (hash(i, g) - .5) * 1.7;
      const z = gz + Math.sin(angle) * rz * distance + (hash(g + 3, i) - .5) * 1.7;
      if (Math.abs(glacierAcross(x, z)) < 1.19 || hash(i + 8, g + 9) < .09) continue;
      const y = height(x, z) - .18;
      const s = Math.min(3.2 + hash(i + 3, g) * 4.4, safeHeight - y);
      if (s < 1.8) continue;
      const w = s * (.60 + hash(i, g + 5) * .31);
      trees.push([x, y, z, w, s, w, angle, (hash(i, g + 11) - .5) * .1]);
    }
  });
  const seams = [[-7,-21,6,6], [19,-39,8,7], [-8,-57,8,8], [-15,-80,10,9],
    [30,-75,9,9], [32,13,7,6], [-8,26,6,7], [-34,48,7,7], [58,27,6,6], [-51,-24,8,6]];
  seams.forEach(([cx, cz, spread, count], g) => {
    for (let i = 0; i < count; i++) {
      const a = i * 2.39996 + g;
      const r = i === 0 ? 0 : (.18 + .82 * hash(i, g)) * spread;
      const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r * .61;
      const y = height(x, z) - .24;
      const s = Math.min(i === 0 ? 7.6 : 1.3 + hash(g, i + 71) * 4.7, safeHeight - y);
      if (s < 1) continue;
      crystals.push([x, y, z, s * .79, s, s * .82, a, (hash(g + 8, i) - .5) * .77]);
    }
  });
  const pillow = new THREE.IcosahedronGeometry(1, 1);
  const pos = pillow.getAttribute("position"), col: number[] = [];
  const rim = new THREE.Color(0xfaf2ff), shadow = new THREE.Color(0x94b8e4), temp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const t = smoothstep(pos.getY(i) - pos.getX(i) * .33, -.66, .88);
    temp.copy(shadow).lerp(rim, t);
    col.push(temp.r, temp.g, temp.b);
  }
  pillow.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  for (let i = 0; i < 88; i++) {
    const z = -78 + hash(i, 33) * 147;
    const x = glacierCenter(z) + (i % 2 ? 1 : -1) * (12 + hash(i, 32) * 44);
    const y = height(x, z) - .15;
    const s = .65 + hash(i, 35) * 2.35;
    if (y + s * .54 < safeHeight) drifts.push([x, y, z, s * 1.54, s * .54, s, i * 2.4]);
  }
  batch(scene, pineGeometry(), trees);
  batch(scene, crystalGeometry(), crystals);
  batch(scene, pillow, drifts);
}

function makeCloudAtlas(): THREE.DataTexture {
  const stamps = [
    [[-.69,-.21,.23,.17],[-.40,-.12,.36,.32],[-.08,.10,.38,.54],
      [.17,.02,.28,.40],[.42,-.13,.37,.31],[.71,-.25,.23,.17]],
    [[-.71,-.24,.23,.14],[-.44,-.16,.33,.23],[-.19,-.02,.32,.32],
      [.12,.10,.30,.45],[.36,-.03,.30,.33],[.64,-.21,.31,.19]],
    [[-.67,-.29,.30,.15],[-.34,-.16,.40,.19],[.03,-.08,.43,.27],
      [.42,-.18,.43,.24],[.75,-.30,.22,.12]],
  ];
  const w = 128, h = 64;
  const data = new Uint8Array(w * h * stamps.length * 4);
  stamps.forEach((stamp, i) => {
    for (let py = 0; py < h; py++) {
      for (let px = 0; px < w; px++) {
        const x = (px + .5) * 2 / w - 1, y = (py + .5) * 2 / h - 1;
        const granule = noise(x * 14. + i * 7., y * 8.) - .5;
        const dy = (noise(x * 6. + i, y * 5.) - .5) * .09;
        let body = 0, crest = 0;
        for (const [cx, cy, rx, ry] of stamp) {
          const xx = (x - cx) / rx, yy = (y - cy + dy) / ry;
          const d = Math.hypot(xx, yy) + granule * .07;
          body = Math.max(body, 1 - smoothstep(d, .74, 1.15));
          crest = Math.max(crest, (1 - smoothstep(d, .8, 1.08)) * smoothstep(yy - xx * .18, -.35, .9));
        }
        const tail = Math.max(0, 1 - Math.hypot(x, (y + .40 + x * .03) * 5.3)) * .40;
        const j = (py * w * stamps.length + i * w + px) * 4;
        data[j] = 255 * clamp(.17 + .52 * crest + .36 * smoothstep(y, -.44, .44) + granule * .065, 0, 1);
        data[j + 3] = 255 * Math.max(body, tail);
      }
    }
  });
  const texture = new THREE.DataTexture(data, w * stamps.length, h, THREE.RGBAFormat);
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

function buildClouds(time: { value: number }): THREE.InstancedMesh {
  // World-space cards: the lower bands pass in front of distant mountains and
  // drift at a different rate from the high clouds. All share one small atlas.
  const cards = [
    [-65,51,-135,74,29,0,.98,.89], [56,76,-146,91,36,1,.94,.87],
    [-115,86,-117,74,24,2,.73,.77], [8,37,-187,68,12,2,.97,.78],
    [119,41,-142,55,12,0,.74,.76], [-61,22,-127,58,8,2,.64,.65],
    [53,18,-106,83,8,2,.42,.55], [-30,13,-104,78,8,2,.42,.50],
    [-126,56,-23,76,15,1,.63,.82], [-148,63,76,68,16,0,.54,.79],
    [-65,43,142,85,17,2,.63,.76], [34,67,140,79,16,1,.60,.83],
    [133,54,93,81,18,0,.64,.77], [144,66,-12,71,16,2,.88,.78],
    [100,22,65,56,9,2,.49,.59], [-75,20,85,56,9,2,.55,.49],
  ];
  const geometry = new THREE.PlaneGeometry();
  const settings = new Float32Array(cards.length * 3);
  const mesh = new THREE.InstancedMesh(geometry, new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
    uniforms: { uTime: time, uAtlas: { value: makeCloudAtlas() } },
    vertexShader: `
      attribute vec3 cloudStyle;
      uniform float uTime;
      varying vec2 vUv;
      varying vec2 vStyle;
      void main() {
        vec4 at = instanceMatrix * vec4(position, 1.);
        float speed = mix(.62, .29, cloudStyle.y);
        at.x += sin(uTime*.075 + at.z*.025) * 7. * speed;
        at.z += cos(uTime*.055 + at.z*.025) * 4. * speed;
        vUv = vec2((cloudStyle.x + mix(.004, .996, uv.x)) / 3., uv.y);
        vStyle = cloudStyle.yz;
        gl_Position = projectionMatrix * modelViewMatrix * at;
      }
    `,
    fragmentShader: `
      uniform sampler2D uAtlas;
      varying vec2 vUv;
      varying vec2 vStyle;
      void main() {
        vec4 stamp = texture2D(uAtlas, vUv);
        vec3 low = mix(vec3(.52,.67,.86), vec3(.65,.53,.81), vStyle.x);
        vec3 high = mix(vec3(.79,.94,.98), vec3(1.,.81,.87), vStyle.x);
        vec3 rgb = mix(low, high, smoothstep(.14,.81,stamp.r));
        gl_FragColor = sRGBTransferEOTF(vec4(rgb, stamp.a * vStyle.y));
        #include <colorspace_fragment>
      }
    `,
  }), cards.length);
  const pose = new THREE.Object3D();
  cards.forEach(([x, y, z, width, height, stamp, warmth, opacity], i) => {
    pose.position.set(x, y, z);
    pose.rotation.y = Math.atan2(-x, -z);
    pose.scale.set(width, height, 1);
    pose.updateMatrix();
    mesh.setMatrixAt(i, pose.matrix);
    settings.set([stamp, warmth, opacity], i * 3);
  });
  geometry.setAttribute("cloudStyle", new THREE.InstancedBufferAttribute(settings, 3));
  mesh.computeBoundingSphere();
  if (mesh.boundingSphere) mesh.boundingSphere.radius += 5;
  return mesh;
}

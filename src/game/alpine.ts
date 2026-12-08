import * as THREE from "three";

const moon = new THREE.Vector3(-.25, .48, -1).normalize();

export function buildAlpineSky(scene: THREE.Scene): { time: { value: number }; dome: THREE.Mesh } {
  const time = { value: 0 };
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(290, 40, 24),
    new THREE.ShaderMaterial({
      uniforms: { uTime: time, uMoon: { value: moon } },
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
        uniform float uTime;
        uniform vec3 uMoon;
        float hash(vec2 p) {
          return fract(sin(dot(mod(p, 289.), vec2(127.1, 311.7))) * 43758.5453);
        }
        float noise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f*f*(3.-2.*f);
          return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
        }
        float curtain(vec2 p, float offset) {
          float phase = p.x * 2.8 + offset;
          float edge = .24 + .11*sin(phase) + .045*sin(phase*3.1-uTime*.19)
            + .024*sin(phase*5.4+uTime*.12);
          float rise = p.y-edge;
          float folds = .32 + .68*noise(vec2(p.x*53.+4.*p.y, offset));
          return smoothstep(-.018,.021,rise)*exp(-max(0.,rise)*15.)*folds;
        }
        void main() {
          vec3 ray = normalize(vRay);
          vec2 uv = vec2(atan(ray.x,-ray.z), ray.y);
          float horizon = exp(-abs(ray.y+.035)*5.);
          vec3 color = mix(vec3(.006,.009,.028), vec3(.058,.109,.174), horizon);
          color += vec3(.018,.012,.034)*noise(uv*4.+13.)*smoothstep(.0,.4,ray.y);
          vec2 grid = vec2(uv.x*145., uv.y*230.);
          vec2 id = floor(grid);
          float chance = hash(id);
          float star = 1.-smoothstep(.04,.19,length(fract(grid)-.25-.5*vec2(hash(id+1.),hash(id+7.))));
          color += vec3(.64,.8,1.)*star*smoothstep(.945,1.,chance)*smoothstep(-.02,.16,ray.y)*.65;

          float local = .25+.75*pow(max(0.,dot(normalize(vec2(ray.x-.00001,-ray.z)),normalize(vec2(.28,1.)))),2.);
          float a = curtain(uv,.0), b = curtain(uv+vec2(.15,-.11),2.1);
          color += local*(vec3(.018,.36,.25)*a+vec3(.105,.13,.34)*b*.48);
          color += local*vec3(.012,.06,.054)*exp(-abs(ray.y-.28)*6.);

          vec3 mx = normalize(cross(vec3(0,1,0),uMoon));
          vec3 my = cross(uMoon,mx);
          vec2 p = vec2(dot(ray,mx),dot(ray,my))/.09;
          float dist = length(p);
          float facing = smoothstep(.7,.9,dot(ray,uMoon));
          float halo = exp(-dist*1.6)+exp(-dist*dist*.73)*.21;
          color += vec3(.12,.22,.33)*halo*facing;
          if (dist < 1.03 && facing > .01) {
            float detail = noise(p*4.+5.)*.46 + noise(p*12.-3.)*.25 + noise(p*31.)*.13;
            float shaded = .34 + .72*max(0., dot(vec3(p,sqrt(max(0.,1.-dist*dist))),normalize(vec3(-.25,.36,.9))));
            vec3 surface = vec3(.61,.76,.9)*shaded*(.6+detail);
            color = mix(color, surface, (1.-smoothstep(.985,1.015,dist))*facing);
          }
          gl_FragColor = vec4(color,1.);
          #include <colorspace_fragment>
        }
      `,
    }),
  );
  dome.frustumCulled = false;
  dome.renderOrder = -10;
  scene.add(dome);
  scene.add(buildMountains());
  addCloudLayer(scene);
  return { time, dome };
}

function hash(x: number, y: number): number {
  const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return h - Math.floor(h);
}

function noise(x: number, z: number): number {
  const i = Math.floor(x), j = Math.floor(z);
  const fx = x - i, fz = z - j;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  return THREE.MathUtils.lerp(
    THREE.MathUtils.lerp(hash(i, j), hash(i + 1, j), u),
    THREE.MathUtils.lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v,
  );
}

function height(x: number, z: number): number {
  const radius = Math.hypot(x, z);
  const azimuth = Math.atan2(z, x);
  const broad = noise(x * .029 + 21, z * .029 - 4);
  const detail = noise(x * .09, z * .09) * .32 + noise(x * .23 - 5, z * .23) * .1;
  const spine = 107 + 9 * Math.sin(azimuth * 5 + .4) + 10 * Math.cos(azimuth * 3);
  const slope = Math.max(0, 1 - Math.abs(radius - spine) / 53);
  const ridge = slope ** 1.75 * (12 + 59 * broad ** 1.7 + detail * 26);
  const distant = Math.max(0, 1 - Math.abs(radius - 171) / 55) * (8 + 36 * broad);
  const limit = THREE.MathUtils.smoothstep(radius, 81, 103);
  return -13 + (broad + detail) * 12 + limit * (ridge + distant);
}

function buildMountains(): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(460, 460, 180, 180).rotateX(-Math.PI / 2);
  const pos = geo.getAttribute("position");
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    pos.setY(i, height(x, z));
  }
  geo.computeVertexNormals();
  const normal = geo.getAttribute("normal");
  const colors = new Float32Array(pos.count * 3);
  const snow = new THREE.Color(0x9bb7ce);
  const stone = new THREE.Color(0x1f314c);
  const valley = new THREE.Color(0x435f81);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const wind = noise(x * .14, z * .14);
    const cover = THREE.MathUtils.smoothstep(normal.getY(i) + wind * .28 + y * .005, .59, 1.02);
    c.copy(stone).lerp(snow, cover).lerp(valley, (1 - THREE.MathUtils.smoothstep(y, -10, 10)) * .39);
    c.multiplyScalar(.84 + wind * .24).toArray(colors, i * 3);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .97 }));
}

function makeMist(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext("2d")!;
  const pixels = ctx.createImageData(canvas.width, canvas.height);
  for (let y = 0; y < canvas.height; y++) {
    for (let x = 0; x < canvas.width; x++) {
      const u = x / canvas.width, v = y / canvas.height;
      const px = u * 2 - 1, py = v * 2 - 1;
      const edge = Math.max(0, 1 - px * px - py * py);
      const puff = noise(u * 7, v * 4) * .72 + noise(u * 20, v * 9) * .22;
      const i = (y * canvas.width + x) * 4;
      pixels.data[i] = 164 + v * 28;
      pixels.data[i + 1] = 184 + v * 27;
      pixels.data[i + 2] = 228 + v * 22;
      pixels.data[i + 3] = 255 * edge ** 1.7 * puff;
    }
  }
  ctx.putImageData(pixels, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function addCloudLayer(scene: THREE.Scene): void {
  const map = makeMist();
  const material = new THREE.SpriteMaterial({ map, opacity: .63, transparent: true, depthWrite: false });
  for (let i = 0; i < 38; i++) {
    const a = i * 2.39996;
    const r = 28 + hash(i, 2) * 126;
    const sprite = new THREE.Sprite(material);
    sprite.position.set(Math.sin(a) * r, -5 + hash(i, 6) * 9, Math.cos(a) * r);
    sprite.scale.set(35 + hash(i, 8) * 45, 5 + hash(i, 1) * 9, 1);
    scene.add(sprite);
  }
}

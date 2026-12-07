import * as THREE from "three";
import { clamp } from "./logic.ts";
import type { Demon, DemonKind, Floater, Mote, Pickup, Snowball, Spark, Mode } from "./types.ts";

export interface DrawState {
  mode: Mode;
  time: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  roll: number;
  speed: number;
  recoil: number;
  shake: number;
  fov: number;
  demons: Demon[];
  balls: Snowball[];
  motes: Mote[];
  pickups: Pickup[];
  sparks: Spark[];
  floaters: Floater[];
  novaR: number;
}

interface WingBone {
  bone: THREE.Object3D;
  sign: number;
  lag: number;
}

interface DemonNodes {
  wings: WingBone[];
  tail: THREE.Object3D[];
  chest: THREE.Object3D;
  chestBase: THREE.Vector3;
  head: THREE.Object3D;
  headRest: number;
  mats: THREE.MeshStandardMaterial[];
  fill: THREE.Mesh;
  bar: THREE.Group;
}

const HAND = new THREE.Vector3(0.32, -0.3, -0.58);
const TIP = new THREE.Vector3(0.02, -0.07, -1.38);
const UP = new THREE.Vector3(0, 1, 0);

export class SkyView {
  readonly forward = new THREE.Vector3(0, 0, -1);
  readonly right = new THREE.Vector3(1, 0, 0);
  readonly muzzle = new THREE.Vector3();

  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly rig = new THREE.Group();
  private readonly crystal: THREE.Object3D;
  private readonly crystalBase = new THREE.Quaternion();
  private readonly crystalSpin = new THREE.Quaternion();
  private readonly crystalLight: THREE.PointLight;
  private posed = false;
  private lastTime = 0;
  private lastYaw = 0;
  private lastPitch = 0;
  private swayX = 0;
  private swayY = 0;
  private readonly hair: { mesh: THREE.Object3D; rz: number; rx: number }[] = [];
  private readonly staffSegs: { mesh: THREE.Object3D; base: THREE.Vector3 }[] = [];
  private grip: THREE.Object3D | null = null;
  private readonly titleFoes: { mesh: THREE.Group; x: number; y: number; z: number }[] = [];
  private readonly demons = new Map<number, THREE.Group>();
  private readonly ballMesh: THREE.Mesh[] = [];
  private readonly ballGlow: THREE.Sprite[] = [];
  private readonly moteMesh: THREE.Mesh[] = [];
  private readonly pickupMesh: THREE.Mesh[] = [];
  private readonly floaters = new Map<number, THREE.Sprite>();
  private readonly nova: THREE.Mesh;
  private readonly flakes: THREE.Points;
  private readonly flakePos: Float32Array;
  private readonly sparkPos: Float32Array;
  private readonly sparkCol: Float32Array;
  private readonly sparkGeo: THREE.BufferGeometry;
  private readonly sparkColor = new THREE.Color();
  private readonly glowMap: THREE.Texture;
  private readonly heartGeo: THREE.BufferGeometry;
  private readonly hasteGeo: THREE.BufferGeometry;
  private readonly ballGeo: THREE.BufferGeometry;
  private readonly moteGeo: THREE.BufferGeometry;
  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setClearColor(0x10182c, 1);

    this.camera = new THREE.PerspectiveCamera(76, 1, 0.05, 420);
    this.camera.rotation.order = "YXZ";
    this.scene.fog = new THREE.FogExp2(0x121a30, 0.0085);
    this.scene.background = new THREE.Color(0x10182c);

    this.scene.add(new THREE.HemisphereLight(0xb7d4ff, 0x1a1022, 0.72));
    this.scene.add(new THREE.AmbientLight(0x24344d, 0.55));
    const moonLight = new THREE.DirectionalLight(0xd5e7ff, 1.35);
    moonLight.position.set(-28, 46, -36);
    this.scene.add(moonLight);
    const fill = new THREE.DirectionalLight(0xffe2c4, 0.42);
    fill.position.set(18, 12, 24);
    this.scene.add(fill);

    this.buildSky();
    this.glowMap = glowTexture();
    this.heartGeo = new THREE.OctahedronGeometry(0.42, 0);
    this.hasteGeo = new THREE.OctahedronGeometry(0.36, 1);
    this.ballGeo = new THREE.SphereGeometry(1, 14, 12);
    this.moteGeo = new THREE.SphereGeometry(1, 10, 8);

    this.camera.add(this.rig);
    this.scene.add(this.camera);
    this.crystal = this.buildBody();
    this.crystalLight = new THREE.PointLight(0xc5f0ff, 2.4, 8, 2);
    this.crystal.add(this.crystalLight);

    this.nova = new THREE.Mesh(
      new THREE.SphereGeometry(1, 24, 16),
      new THREE.MeshBasicMaterial({
        color: 0xd7f4ff,
        transparent: true,
        opacity: 0.16,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      }),
    );
    this.nova.visible = false;
    this.scene.add(this.nova);

    this.flakePos = new Float32Array(420 * 3);
    for (let i = 0; i < 420; i++) {
      this.flakePos[i * 3] = (Math.random() - 0.5) * 48;
      this.flakePos[i * 3 + 1] = (Math.random() - 0.5) * 28;
      this.flakePos[i * 3 + 2] = (Math.random() - 0.5) * 48;
    }
    const flakeGeo = new THREE.BufferGeometry();
    flakeGeo.setAttribute("position", new THREE.BufferAttribute(this.flakePos, 3));
    this.flakes = new THREE.Points(
      flakeGeo,
      new THREE.PointsMaterial({
        color: 0xf4fbff,
        size: 0.09,
        sizeAttenuation: true,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
        fog: false,
      }),
    );
    this.scene.add(this.flakes);

    this.sparkPos = new Float32Array(240 * 3);
    this.sparkCol = new Float32Array(240 * 3);
    this.sparkGeo = new THREE.BufferGeometry();
    this.sparkGeo.setAttribute("position", new THREE.BufferAttribute(this.sparkPos, 3));
    this.sparkGeo.setAttribute("color", new THREE.BufferAttribute(this.sparkCol, 3));
    this.sparkGeo.setDrawRange(0, 0);
    this.scene.add(
      new THREE.Points(
        this.sparkGeo,
        new THREE.PointsMaterial({
          size: 0.16,
          vertexColors: true,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          opacity: 0.95,
        }),
      ),
    );

    this.place(0, 16, 8, 0, -0.06, 0, 76, 0, 0, 0);
  }

  resize(cssW: number, cssH: number, dpr: number): void {
    this.renderer.setPixelRatio(Math.min(dpr, 2));
    this.renderer.setSize(cssW, cssH, false);
    this.camera.aspect = cssW / Math.max(1, cssH);
    this.camera.updateProjectionMatrix();
  }

  place(
    x: number,
    y: number,
    z: number,
    yaw: number,
    pitch: number,
    roll: number,
    fov: number,
    time: number,
    speed: number,
    recoil: number,
  ): void {
    const bob = Math.sin(time * 8.5) * Math.min(speed, 16) * 0.012;
    this.camera.position.set(x, y + bob, z);
    this.camera.rotation.set(pitch, yaw, roll);
    if (Math.abs(this.camera.fov - fov) > 0.2) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
    this.rig.position.set(recoil * 0.02, 0, recoil * 0.08);
    this.crystalSpin.setFromAxisAngle(UP, time * 0.35);
    this.crystal.quaternion.copy(this.crystalBase).multiply(this.crystalSpin);
    this.camera.updateMatrixWorld(true);
    this.camera.getWorldDirection(this.forward);
    this.right.set(1, 0, 0).applyQuaternion(this.camera.quaternion);
    this.crystal.getWorldPosition(this.muzzle);
  }

  draw(state: DrawState): void {
    const title = state.mode === "title";
    if (title) this.poseTitle(state.time);
    else {
      this.place(
        state.x,
        state.y,
        state.z,
        state.yaw,
        state.pitch,
        state.roll,
        state.fov,
        state.time,
        state.speed,
        state.recoil,
      );
      const mag = state.shake * state.shake * 0.16;
      this.camera.position.x += Math.sin(state.time * 78) * mag;
      this.camera.position.y += Math.cos(state.time * 63) * mag * 0.6;
    }
    this.settleMotion(
      state.time,
      title ? Math.sin(state.time * 0.18) * 0.22 : state.yaw,
      title ? -0.05 : state.pitch,
      title ? 1.2 : state.speed,
      title ? 0 : state.recoil,
    );

    for (const foe of this.titleFoes) {
      foe.mesh.visible = title;
      if (!title) continue;
      foe.mesh.position.set(foe.x, foe.y + Math.sin(state.time * 1.1 + foe.x) * 0.28 + wingLift(state.time, foe.x), foe.z);
      foe.mesh.lookAt(this.camera.position.x, foe.mesh.position.y, this.camera.position.z);
      animateCreature(foe.mesh, state.time, foe.x, 0, 0, 0);
    }

    if (!title) this.syncDemons(state.demons, state.time);
    else this.syncDemons([], state.time);
    this.syncBalls(title ? [] : state.balls, state.time);
    this.syncMotes(title ? [] : state.motes, state.time);
    this.syncPickups(title ? [] : state.pickups, state.time);
    this.syncFloaters(title ? [] : state.floaters);
    this.syncSparks(title ? [] : state.sparks);
    this.syncNova(title ? 0 : state.novaR, state.x, state.y, state.z);
    this.wrapFlakes(state.time);
    this.crystalLight.intensity = 1.8 + state.recoil * 3.5;
    this.renderer.render(this.scene, this.camera);
  }

  private poseTitle(time: number): void {
    const sway = Math.sin(time * 0.18) * 0.22;
    this.camera.position.set(Math.sin(sway) * 0.7, 16.35, 8.2);
    this.camera.rotation.set(-0.05 + Math.sin(time * 0.23) * 0.02, sway, Math.sin(time * 0.17) * 0.02);
    this.rig.position.set(0, Math.sin(time * 1.6) * 0.012, 0);
    this.crystalSpin.setFromAxisAngle(UP, time * 0.22);
    this.crystal.quaternion.copy(this.crystalBase).multiply(this.crystalSpin);
    this.camera.updateMatrixWorld(true);
  }

  private syncDemons(list: Demon[], time: number): void {
    const seen = new Set<number>();
    for (const d of list) {
      seen.add(d.id);
      let mesh = this.demons.get(d.id);
      if (!mesh) {
        mesh = buildDemon(d.kind);
        this.scene.add(mesh);
        this.demons.set(d.id, mesh);
      }
      mesh.position.set(d.x, d.y + wingLift(time, d.phase), d.z);
      const dx = this.camera.position.x - d.x;
      const dz = this.camera.position.z - d.z;
      const moving = d.vx * d.vx + d.vz * d.vz > 0.64;
      if (moving) mesh.lookAt(d.x + d.vx, d.y + d.vy * 0.35, d.z + d.vz);
      else if (dx * dx + dz * dz > 0.04) mesh.lookAt(this.camera.position.x, mesh.position.y, this.camera.position.z);
      _right.set(1, 0, 0).applyQuaternion(mesh.quaternion);
      const lateral = d.vx * _right.x + d.vy * _right.y + d.vz * _right.z;
      mesh.rotateZ(clamp(-lateral * 0.07, -0.55, 0.55));
      animateCreature(mesh, time, d.phase, d.vx, d.vy, d.vz);
      const nodes = mesh.userData as DemonNodes;
      const cold = d.frost > 0;
      const hit = d.hurt > 0;
      for (const mat of nodes.mats) {
        mat.emissive.setHex(cold ? 0x8fd4ff : hit ? 0xfff4e8 : 0x120814);
        mat.emissiveIntensity = cold ? 0.7 : hit ? 1 : 0.18;
      }
      const ratio = Math.max(0.04, d.hp / d.maxHp);
      nodes.fill.scale.x = ratio;
      nodes.fill.position.x = (ratio - 1) * 0.55;
      nodes.bar.visible = d.hp < d.maxHp;
      nodes.bar.lookAt(this.camera.position);
    }
    for (const [id, mesh] of this.demons) {
      if (seen.has(id)) continue;
      this.scene.remove(mesh);
      disposeMaterials(mesh);
      this.demons.delete(id);
    }
  }

  private syncBalls(list: Snowball[], time: number): void {
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      if (!b) continue;
      const mesh = this.take(this.ballMesh, i, () => {
        const m = new THREE.Mesh(
          this.ballGeo,
          new THREE.MeshStandardMaterial({
            color: 0xf7fbff,
            emissive: 0xd4f1ff,
            emissiveIntensity: 0.7,
            roughness: 0.25,
          }),
        );
        this.scene.add(m);
        return m;
      });
      const glow = this.take(this.ballGlow, i, () => {
        const s = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: this.glowMap,
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            opacity: 0.9,
            fog: false,
          }),
        );
        this.scene.add(s);
        return s;
      });
      mesh.visible = true;
      glow.visible = true;
      mesh.position.set(b.x, b.y, b.z);
      glow.position.set(b.x, b.y, b.z);
      const s = b.r * (1 + Math.sin(time * 7 + i) * 0.04);
      mesh.scale.set(s * 1.06, s * 0.9, s);
      mesh.rotation.x = time * 2.4 + i;
      mesh.rotation.z = time * 1.7;
      glow.scale.setScalar(s * 3.4);
    }
    this.hideFrom(this.ballMesh, list.length);
    this.hideFrom(this.ballGlow, list.length);
  }

  private syncMotes(list: Mote[], time: number): void {
    for (let i = 0; i < list.length; i++) {
      const mote = list[i];
      if (!mote) continue;
      const mesh = this.take(this.moteMesh, i, () => {
        const m = new THREE.Mesh(
          this.moteGeo,
          new THREE.MeshStandardMaterial({
            color: 0x2a0610,
            emissive: 0xff2c3a,
            emissiveIntensity: 1.4,
            roughness: 0.4,
          }),
        );
        this.scene.add(m);
        return m;
      });
      mesh.visible = true;
      mesh.position.set(mote.x, mote.y, mote.z);
      mesh.scale.setScalar(mote.r * (1 + Math.sin(time * 10 + i) * 0.12));
    }
    this.hideFrom(this.moteMesh, list.length);
  }

  private syncPickups(list: Pickup[], time: number): void {
    for (let i = 0; i < list.length; i++) {
      const item = list[i];
      if (!item) continue;
      const mesh = this.take(this.pickupMesh, i, () => {
        const m = new THREE.Mesh(
          this.heartGeo,
          new THREE.MeshStandardMaterial({
            color: 0xd8f6ff,
            emissive: 0x9adfff,
            emissiveIntensity: 0.8,
            roughness: 0.25,
          }),
        );
        this.scene.add(m);
        return m;
      });
      mesh.visible = true;
      mesh.geometry = item.kind === "heart" ? this.heartGeo : this.hasteGeo;
      const mat = mesh.material as THREE.MeshStandardMaterial;
      if (item.kind === "heart") {
        mat.color.setHex(0xd8f6ff);
        mat.emissive.setHex(0x8fd8ff);
      } else {
        mat.color.setHex(0xffe1a4);
        mat.emissive.setHex(0xffb84a);
      }
      mesh.position.set(item.x, item.y + Math.sin(time * 3 + item.id) * 0.15, item.z);
      mesh.rotation.y = time * 1.6;
      const pulse = 1 + Math.sin(time * 5 + item.id) * 0.08;
      mesh.scale.setScalar(pulse);
    }
    this.hideFrom(this.pickupMesh, list.length);
  }

  private syncFloaters(list: Floater[]): void {
    const seen = new Set<number>();
    for (const f of list) {
      seen.add(f.id);
      let sprite = this.floaters.get(f.id);
      if (!sprite) {
        sprite = textSprite(f.text, f.color);
        this.scene.add(sprite);
        this.floaters.set(f.id, sprite);
      }
      sprite.position.set(f.x, f.y, f.z);
      (sprite.material as THREE.SpriteMaterial).opacity = Math.max(0, f.life / f.max);
    }
    for (const [id, sprite] of this.floaters) {
      if (seen.has(id)) continue;
      this.scene.remove(sprite);
      const mat = sprite.material as THREE.SpriteMaterial;
      mat.map?.dispose();
      mat.dispose();
      this.floaters.delete(id);
    }
  }

  private syncSparks(list: Spark[]): void {
    const n = Math.min(list.length, 240);
    const pos = this.sparkGeo.getAttribute("position") as THREE.BufferAttribute;
    const col = this.sparkGeo.getAttribute("color") as THREE.BufferAttribute;
    for (let i = 0; i < n; i++) {
      const s = list[i];
      if (!s) continue;
      pos.setXYZ(i, s.x, s.y, s.z);
      this.sparkColor.setHex(s.color);
      const fade = Math.max(0, s.life / s.max);
      col.setXYZ(i, this.sparkColor.r * fade, this.sparkColor.g * fade, this.sparkColor.b * fade);
    }
    this.sparkGeo.setDrawRange(0, n);
    pos.needsUpdate = true;
    col.needsUpdate = true;
  }

  private syncNova(radius: number, x: number, y: number, z: number): void {
    this.nova.visible = radius > 0.2;
    if (radius > 0.2) {
      this.nova.position.set(x, y, z);
      this.nova.scale.setScalar(radius);
    }
  }

  private wrapFlakes(time: number): void {
    const cx = this.camera.position.x;
    const cy = this.camera.position.y;
    const cz = this.camera.position.z;
    const attr = this.flakes.geometry.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < 420; i++) {
      let x = this.flakePos[i * 3] ?? 0;
      let y = this.flakePos[i * 3 + 1] ?? 0;
      let z = this.flakePos[i * 3 + 2] ?? 0;
      y -= 0.016 * (0.4 + (i % 5) * 0.15);
      if (x - cx > 26) x -= 52;
      if (cx - x > 26) x += 52;
      if (z - cz > 26) z -= 52;
      if (cz - z > 26) z += 52;
      if (y < cy - 16) y += 32;
      this.flakePos[i * 3] = x + Math.sin(time * 0.4 + i) * 0.002;
      this.flakePos[i * 3 + 1] = y;
      this.flakePos[i * 3 + 2] = z;
      attr.setXYZ(i, x, y, z);
    }
    attr.needsUpdate = true;
  }

  private take<T extends THREE.Object3D>(list: T[], index: number, make: () => T): T {
    const found = list[index];
    if (found) return found;
    const made = make();
    list[index] = made;
    return made;
  }

  private settleMotion(time: number, yaw: number, pitch: number, speed: number, recoil: number): void {
    const dt = this.posed ? clamp(time - this.lastTime, 0, 0.05) : 0;
    let dyaw = yaw - this.lastYaw;
    if (dyaw > Math.PI) dyaw -= Math.PI * 2;
    if (dyaw < -Math.PI) dyaw += Math.PI * 2;
    const dpitch = pitch - this.lastPitch;
    const rate = dt > 0 ? 1 / dt : 0;
    const targetX = clamp(-dyaw * rate * 0.012, -0.09, 0.09);
    const targetY = clamp(dpitch * rate * 0.01, -0.06, 0.06);
    const follow = 1 - Math.exp(-7 * (dt || 0.016));
    this.swayY += (targetX - this.swayY) * follow;
    this.swayX += (targetY - this.swayX) * follow;
    this.lastYaw = yaw;
    this.lastPitch = pitch;
    this.lastTime = time;
    this.posed = true;

    const stride = Math.min(speed, 16);
    const bobX = Math.sin(time * 7.5) * stride * 0.0016;
    const bobY = Math.cos(time * 15) * stride * 0.0011 + Math.sin(time * 1.35) * 0.006;
    this.rig.position.x += this.swayY + bobX;
    this.rig.position.y += this.swayX + bobY;
    this.rig.rotation.set(this.swayX * 0.65, this.swayY * 0.35, -this.swayY * 1.1);
    if (this.grip) this.grip.rotation.x = recoil * 0.28;

    for (const strand of this.hair) {
      const breeze = Math.sin(time * 1.7 + strand.rz * 10) * 0.06;
      strand.mesh.rotation.z = strand.rz + this.swayY * 1.8 + breeze;
      strand.mesh.rotation.x = strand.rx - this.swayX * 1.1 + Math.sin(time * 2.2 + strand.rx) * 0.04;
    }
    const n = this.staffSegs.length;
    for (let i = 0; i < n; i++) {
      const seg = this.staffSegs[i];
      if (!seg) continue;
      const bow = Math.sin((i / Math.max(1, n - 1)) * Math.PI);
      seg.mesh.position.copy(seg.base);
      seg.mesh.position.x += bow * (this.swayY * 0.55 + Math.sin(time * 2.4) * 0.01);
      seg.mesh.position.y += bow * this.swayX * 0.35;
    }
  }

  private hideFrom(list: THREE.Object3D[], count: number): void {
    for (let i = count; i < list.length; i++) {
      const item = list[i];
      if (item) item.visible = false;
    }
  }

  private buildBody(): THREE.Object3D {
    const wood = new THREE.MeshStandardMaterial({
      map: woodTexture(),
      color: 0xffffff,
      roughness: 0.72,
      metalness: 0.04,
    });
    const woodDark = new THREE.MeshStandardMaterial({
      color: 0x5a341c,
      roughness: 0.8,
    });
    const hoodie = new THREE.MeshStandardMaterial({
      map: frostTexture(),
      color: 0xffffff,
      roughness: 0.86,
    });
    const skin = new THREE.MeshStandardMaterial({ color: 0xe2b39a, roughness: 0.55 });
    const hair = new THREE.MeshStandardMaterial({ color: 0xf7fbff, roughness: 0.45 });
    const crystalMat = new THREE.MeshStandardMaterial({
      color: 0xe7fbff,
      emissive: 0x7ecfff,
      emissiveIntensity: 0.65,
      roughness: 0.12,
      metalness: 0.05,
    });

    const steps = 8;
    const bow = new THREE.Vector3(0.055, 0.04, 0.015);
    let firstQuat = new THREE.Quaternion();
    let tipQuat = new THREE.Quaternion();
    for (let i = 0; i < steps; i++) {
      const t0 = i / steps;
      const t1 = (i + 1) / steps;
      const a = staffPoint(t0, bow);
      const b = staffPoint(t1, bow);
      const radius = 0.05 - t0 * 0.02;
      const seg = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.82, radius, 1, 8), i % 2 === 0 ? wood : woodDark);
      pointAlong(seg, a, b);
      this.rig.add(seg);
      this.staffSegs.push({ mesh: seg, base: seg.position.clone() });
      if (i === 0) firstQuat = seg.quaternion.clone();
      if (i === steps - 1) tipQuat = seg.quaternion.clone();
    }

    const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.05, 0.11, 10), woodDark);
    wrap.position.copy(staffPoint(0.14, bow));
    wrap.quaternion.copy(firstQuat);
    this.rig.add(wrap);

    const crystal = new THREE.Group();
    crystal.position.copy(TIP);
    crystal.quaternion.copy(tipQuat);
    this.crystalBase.copy(crystal.quaternion);
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 0), crystalMat);
    crystal.add(core);
    const shardGeo = new THREE.ConeGeometry(0.032, 0.2, 5);
    for (let i = 0; i < 5; i++) {
      const shard = new THREE.Mesh(shardGeo, crystalMat);
      const a = (i / 5) * Math.PI * 2;
      shard.position.set(Math.cos(a) * 0.03, 0.04, Math.sin(a) * 0.03);
      shard.rotation.y = a;
      shard.rotation.z = 0.85;
      crystal.add(shard);
    }
    this.rig.add(crystal);

    const hand = new THREE.Group();
    hand.position.copy(HAND);
    const palm = new THREE.Mesh(new THREE.SphereGeometry(0.055, 14, 12), skin);
    palm.scale.set(1.35, 0.7, 1.15);
    palm.position.set(0, -0.01, 0.02);
    hand.add(palm);
    const curl = new THREE.Group();
    hand.add(curl);
    this.grip = curl;
    const fingerGeo = new THREE.CapsuleGeometry(0.012, 0.04, 4, 6);
    for (let f = 0; f < 4; f++) {
      const finger = new THREE.Group();
      finger.position.set((f - 1.5) * 0.03, 0.02, -0.01);
      finger.rotation.x = 1.45;
      const part = new THREE.Mesh(fingerGeo, skin);
      part.position.y = 0.028;
      const mid = new THREE.Mesh(fingerGeo, skin);
      mid.position.y = 0.02;
      mid.rotation.x = 0.7;
      const nail = new THREE.Mesh(new THREE.SphereGeometry(0.013, 8, 6), skin);
      nail.position.set(0, 0.045, 0.01);
      nail.scale.set(0.85, 0.7, 1);
      mid.add(nail);
      part.add(mid);
      finger.add(part);
      curl.add(finger);
    }
    const thumb = new THREE.Mesh(fingerGeo, skin);
    thumb.position.set(-0.055, 0.0, 0.02);
    thumb.rotation.set(0.5, 0.4, 1.15);
    curl.add(thumb);
    this.rig.add(hand);

    const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.42, 6, 10), hoodie);
    pointAlong(sleeve, new THREE.Vector3(0.5, -0.48, -0.32), HAND.clone().add(new THREE.Vector3(0.02, -0.01, 0.02)));
    this.rig.add(sleeve);
    const cuff = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 10), hoodie);
    cuff.scale.set(1.15, 0.7, 1.15);
    cuff.position.copy(HAND).add(new THREE.Vector3(0.04, -0.02, 0.05));
    this.rig.add(cuff);

    for (let i = 0; i < 7; i++) {
      const spike = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.08, 3, 5), hair);
      const x = (i - 3) * 0.048;
      spike.position.set(x, 0.66, -0.78);
      spike.rotation.z = -x * 1.1 + (i % 2 === 0 ? 0.18 : -0.12);
      spike.rotation.x = -0.7 - (i % 3) * 0.12;
      this.camera.add(spike);
      this.hair.push({ mesh: spike, rz: spike.rotation.z, rx: spike.rotation.x });
    }
    return crystal;
  }

  private buildSky(): void {
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(210, 28, 18),
      new THREE.MeshBasicMaterial({ map: skyTexture(), side: THREE.BackSide, depthWrite: false, fog: false }),
    );
    this.scene.add(sky);

    this.scene.add(starField(520, 168, 1.5, 0xd7e6ff));
    this.scene.add(starField(70, 166, 2.8, 0xffffff));

    const moon = new THREE.Mesh(
      new THREE.SphereGeometry(7.5, 24, 16),
      new THREE.MeshBasicMaterial({ color: 0xf6f4ea, fog: false }),
    );
    moon.position.set(-22, 34, -48);
    this.scene.add(moon);
    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTexture(),
        color: 0xd5e8ff,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        fog: false,
      }),
    );
    halo.position.copy(moon.position);
    halo.scale.set(34, 34, 1);
    this.scene.add(halo);

    const auroraMat = new THREE.MeshBasicMaterial({
      color: 0x67e7c8,
      transparent: true,
      opacity: 0.1,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    });
    for (let i = 0; i < 3; i++) {
      const band = new THREE.Mesh(new THREE.PlaneGeometry(70, 22, 8, 1), auroraMat);
      band.position.set(-36 + i * 36, 48, -70);
      band.rotation.z = -0.15 + i * 0.15;
      this.scene.add(band);
    }

    const cloudMat = new THREE.MeshLambertMaterial({
      color: 0xd5e6f4,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    });
    const puff = new THREE.SphereGeometry(1, 8, 6);
    for (let i = 0; i < 22; i++) {
      const cloud = new THREE.Group();
      const bits = 3 + (i % 3);
      for (let b = 0; b < bits; b++) {
        const s = new THREE.Mesh(puff, cloudMat);
        s.scale.setScalar(2.2 + ((i + b) % 4) * 1.1);
        s.position.set((b - 1) * 2.4, ((b % 2) - 0.5) * 0.6, (b % 3) * 0.4);
        cloud.add(s);
      }
      const a = (i / 22) * Math.PI * 2;
      const rad = 18 + (i % 5) * 12;
      cloud.position.set(Math.cos(a) * rad, 12 + (i % 6) * 3.2, Math.sin(a) * rad);
      this.scene.add(cloud);
    }

    const ruin = new THREE.MeshStandardMaterial({ color: 0x1a2232, roughness: 1, metalness: 0 });
    const pad = new THREE.Mesh(new THREE.CircleGeometry(28, 48), ruin);
    pad.rotation.x = -Math.PI / 2;
    pad.position.y = 1;
    this.scene.add(pad);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(22, 24.5, 40),
      new THREE.MeshStandardMaterial({ color: 0x31445f, roughness: 0.9, side: THREE.DoubleSide }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 1.05;
    this.scene.add(ring);

    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.4, 3 + (i % 3), 1.4), ruin);
      pillar.position.set(Math.cos(a) * 20, 2, Math.sin(a) * 20);
      this.scene.add(pillar);
    }
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + 0.2;
      const h = 7 + (i % 4) * 5;
      const peak = new THREE.Mesh(new THREE.ConeGeometry(6 + (i % 3) * 2, h, 5), ruin);
      peak.position.set(Math.cos(a) * 118, h * 0.28, Math.sin(a) * 118);
      this.scene.add(peak);
    }

    const spots: [number, number, number, DemonKind][] = [
      [3.2, 15.55, 0.2, "imp"],
      [5.4, 15.1, -4.2, "brute"],
      [1.1, 17.6, -7.5, "wraith"],
    ];
    for (const [x, y, z, kind] of spots) {
      const mesh = buildDemon(kind);
      mesh.position.set(x, y, z);
      this.scene.add(mesh);
      this.titleFoes.push({ mesh, x, y, z });
    }
  }
}

function staffPoint(t: number, bow: THREE.Vector3): THREE.Vector3 {
  const mid = new THREE.Vector3().addVectors(HAND, TIP).multiplyScalar(0.5).add(bow);
  const u = 1 - t;
  return new THREE.Vector3().addScaledVector(HAND, u * u).addScaledVector(mid, 2 * u * t).addScaledVector(TIP, t * t);
}

function pointAlong(mesh: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3): void {
  const dir = new THREE.Vector3().subVectors(to, from);
  const len = Math.max(0.001, dir.length());
  mesh.position.copy(from).add(to).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(UP, dir.multiplyScalar(1 / len));
  mesh.scale.set(1, len, 1);
}

const _right = new THREE.Vector3();

function wingLift(time: number, phase: number): number {
  const s = Math.sin(time * 5.2 + phase);
  const wave = s >= 0 ? s ** 0.62 : -(Math.abs(s) ** 1.35);
  return wave * 0.2;
}

function animateCreature(mesh: THREE.Group, time: number, phase: number, vx: number, vy: number, vz: number): void {
  const nodes = mesh.userData as DemonNodes;
  if (!nodes.wings) return;
  const beat = time * 5.2 + phase;
  const lift = wingLift(time, phase) / 0.2;
  for (const wing of nodes.wings) {
    const delayed = Math.sin(beat - wing.lag);
    const shaped = delayed >= 0 ? delayed ** 0.62 : -(Math.abs(delayed) ** 1.35);
    wing.bone.rotation.z = wing.sign * (0.5 + shaped * (0.72 + wing.lag * 0.28));
    wing.bone.rotation.x = shaped * 0.08 * wing.sign;
  }
  nodes.chest.scale.set(
    nodes.chestBase.x * (1 + lift * 0.05),
    nodes.chestBase.y * (1 - lift * 0.07),
    nodes.chestBase.z * (1 + lift * 0.04),
  );
  nodes.head.rotation.x = Math.sin(time * 1.4 + phase) * 0.05 + lift * 0.06;
  nodes.head.position.y = nodes.headRest + Math.sin(time * 1.8 + phase) * 0.015;
  const drag = Math.hypot(vx, vy, vz);
  nodes.tail.forEach((seg, i) => {
    const follow = Math.sin(beat - i * 0.55) * 0.22;
    seg.rotation.y = follow + vx * 0.02;
    seg.rotation.x = Math.sin(time * 2.1 + phase - i * 0.7) * 0.14 - drag * 0.01;
  });
}

function buildDemon(kind: DemonKind): THREE.Group {
  const g = new THREE.Group();
  const scale = kind === "boss" ? 2.55 : kind === "brute" ? 1.55 : kind === "wraith" ? 1.22 : 1.28;
  const bodyMat = new THREE.MeshStandardMaterial({
    color: kind === "wraith" ? 0x221433 : 0x120e16,
    roughness: 0.58,
    metalness: 0.16,
    emissive: 0x120814,
    emissiveIntensity: 0.18,
    transparent: kind === "wraith",
    opacity: kind === "wraith" ? 0.8 : 1,
  });
  const wingMat = new THREE.MeshStandardMaterial({
    color: 0x07060c,
    roughness: 0.9,
    side: THREE.DoubleSide,
    emissive: 0x120814,
    emissiveIntensity: 0.12,
  });
  const eyeHex = kind === "wraith" ? 0xd06bff : kind === "boss" ? 0xff5a22 : kind === "brute" ? 0xff6a2a : 0xff2438;
  const eyeMat = new THREE.MeshStandardMaterial({
    color: eyeHex,
    emissive: eyeHex,
    emissiveIntensity: 2.4,
    roughness: 0.3,
  });

  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.62, 22, 16), bodyMat);
  torso.scale.set(0.9, 1.18, 0.72);
  g.add(torso);
  const shoulderGeo = new THREE.SphereGeometry(0.22, 12, 10);
  const leftShoulder = new THREE.Mesh(shoulderGeo, bodyMat);
  const rightShoulder = new THREE.Mesh(shoulderGeo, bodyMat);
  leftShoulder.position.set(-0.48, 0.28, 0);
  rightShoulder.position.set(0.48, 0.28, 0);
  g.add(leftShoulder, rightShoulder);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.36, 18, 14), bodyMat);
  head.position.y = 0.78;
  head.scale.set(1, 1.05, 0.92);
  g.add(head);
  const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), bodyMat);
  jaw.position.set(0, 0.58, -0.16);
  jaw.scale.set(1.1, 0.7, 0.85);
  g.add(jaw);

  const eyeGeo = new THREE.SphereGeometry(kind === "boss" ? 0.09 : 0.075, 10, 8);
  const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
  const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
  leftEye.position.set(-0.13, 0.82, -0.28);
  rightEye.position.set(0.13, 0.82, -0.28);
  const pupilMat = new THREE.MeshStandardMaterial({ color: 0x140206, roughness: 0.4 });
  const pupilGeo = new THREE.SphereGeometry(0.03, 8, 6);
  const leftPupil = new THREE.Mesh(pupilGeo, pupilMat);
  const rightPupil = new THREE.Mesh(pupilGeo, pupilMat);
  leftPupil.position.z = -0.06;
  rightPupil.position.z = -0.06;
  leftEye.add(leftPupil);
  rightEye.add(rightPupil);
  g.add(leftEye, rightEye);

  const hornGeo = new THREE.ConeGeometry(0.07, kind === "boss" ? 0.55 : 0.28, 5);
  const hornMat = new THREE.MeshStandardMaterial({ color: 0x1a1420, roughness: 0.7 });
  const horns = kind === "boss" ? 5 : 2;
  for (let i = 0; i < horns; i++) {
    const horn = new THREE.Mesh(hornGeo, hornMat);
    const a = (i / horns) * Math.PI - Math.PI / 2;
    horn.position.set(Math.sin(a) * 0.16, 1.02, Math.cos(a) * 0.05);
    horn.rotation.z = -a * 0.35;
    g.add(horn);
  }

  const leftWing = buildWing(-1, 0.32, wingMat, [0.52, 0.4, 0.3]);
  const rightWing = buildWing(1, 0.32, wingMat, [0.52, 0.4, 0.3]);
  g.add(leftWing.root, rightWing.root);
  const wingBones = [...leftWing.bones, ...rightWing.bones];

  const bar = new THREE.Group();
  bar.position.y = 1.45;
  const back = new THREE.Mesh(
    new THREE.PlaneGeometry(1.2, 0.1),
    new THREE.MeshBasicMaterial({ color: 0x140e16, depthWrite: false }),
  );
  const fill = new THREE.Mesh(
    new THREE.PlaneGeometry(1.2, 0.1),
    new THREE.MeshBasicMaterial({ color: 0xc6ecff, depthWrite: false }),
  );
  fill.position.z = 0.01;
  bar.add(back, fill);
  bar.visible = false;
  g.add(bar);

  const tail: THREE.Object3D[] = [];
  let tailParent: THREE.Object3D = g;
  for (let i = 0; i < 4; i++) {
    const seg = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), bodyMat);
    seg.scale.set(0.7 - i * 0.12, 0.55 - i * 0.08, 1);
    seg.position.set(0, i === 0 ? -0.42 : -0.02, i === 0 ? 0.28 : 0.22);
    tailParent.add(seg);
    tail.push(seg);
    tailParent = seg;
  }

  g.scale.setScalar(scale);
  g.userData = {
    wings: wingBones,
    tail,
    chest: torso,
    chestBase: torso.scale.clone(),
    head,
    headRest: head.position.y,
    mats: [bodyMat, wingMat],
    fill,
    bar,
  } satisfies DemonNodes;
  return g;
}

function buildWing(
  sign: number,
  y: number,
  mat: THREE.Material,
  lengths: number[],
): { root: THREE.Group; bones: WingBone[] } {
  const root = new THREE.Group();
  root.position.set(0.2 * sign, y, 0.02);
  let parent: THREE.Object3D = root;
  const bones: WingBone[] = [];
  const memGeo = new THREE.SphereGeometry(0.26, 10, 8);
  lengths.forEach((len, i) => {
    const bone = new THREE.Group();
    if (i > 0) bone.position.x = (lengths[i - 1] ?? len) * sign;
    const mem = new THREE.Mesh(memGeo, mat);
    mem.scale.set(len * 2.35, 0.07, 1.15 - i * 0.16);
    mem.position.x = len * 0.48 * sign;
    mem.rotation.x = 0.65;
    bone.add(mem);
    parent.add(bone);
    bones.push({ bone, sign, lag: i * 0.48 });
    parent = bone;
  });
  return { root, bones };
}

function disposeMaterials(root: THREE.Object3D): void {
  const seen = new Set<THREE.Material>();
  root.traverse((obj: THREE.Object3D) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of mats) {
      if (seen.has(mat)) continue;
      seen.add(mat);
      mat.dispose();
    }
  });
}

function textSprite(text: string, color: string): THREE.Sprite {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 72;
  const g = canvas.getContext("2d");
  if (g) {
    g.clearRect(0, 0, 256, 72);
    g.font = "700 40px sans-serif";
    g.fillStyle = color;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(text, 128, 36);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, fog: false }),
  );
  sprite.scale.set(2.3, 0.64, 1);
  return sprite;
}

function skyTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 8;
  canvas.height = 256;
  const g = canvas.getContext("2d");
  if (g) {
    const grad = g.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, "#070814");
    grad.addColorStop(0.42, "#121a33");
    grad.addColorStop(0.7, "#243356");
    grad.addColorStop(1, "#3a2744");
    g.fillStyle = grad;
    g.fillRect(0, 0, 8, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function woodTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 256;
  const g = canvas.getContext("2d");
  if (g) {
    g.fillStyle = "#a86b3d";
    g.fillRect(0, 0, 64, 256);
    for (let i = 0; i < 28; i++) {
      g.strokeStyle = i % 2 === 0 ? "#e0a56a" : "#5c341c";
      g.globalAlpha = 0.55;
      g.lineWidth = 1 + (i % 3);
      g.beginPath();
      const x = (i * 7) % 64;
      g.moveTo(x, 0);
      g.bezierCurveTo(x + 8, 80, x - 10, 160, x + 4, 256);
      g.stroke();
    }
    g.globalAlpha = 1;
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function frostTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const g = canvas.getContext("2d");
  if (g) {
    g.fillStyle = "#3c527f";
    g.fillRect(0, 0, 128, 128);
    g.strokeStyle = "rgba(236, 248, 255, 0.55)";
    g.lineWidth = 1.4;
    for (let i = 0; i < 16; i++) {
      const x = (i * 23) % 120 + 4;
      const y = (i * 17) % 110 + 6;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + 10, y + 14);
      g.moveTo(x + 5, y + 6);
      g.lineTo(x - 4, y + 12);
      g.moveTo(x + 5, y + 6);
      g.lineTo(x + 12, y + 8);
      g.stroke();
    }
    g.fillStyle = "rgba(244, 251, 255, 0.28)";
    g.fillRect(8, 18, 36, 22);
    g.fillRect(70, 60, 40, 18);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function glowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const g = canvas.getContext("2d");
  if (g) {
    const grad = g.createRadialGradient(32, 32, 2, 32, 32, 32);
    grad.addColorStop(0, "rgba(255,255,255,0.95)");
    grad.addColorStop(0.35, "rgba(214,242,255,0.45)");
    grad.addColorStop(1, "rgba(214,242,255,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function starField(count: number, radius: number, size: number, color: number): THREE.Points {
  const pos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const v = new THREE.Vector3().randomDirection().multiplyScalar(radius);
    pos[i * 3] = v.x;
    pos[i * 3 + 1] = Math.abs(v.y) * 0.65 + 8;
    pos[i * 3 + 2] = v.z;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  return new THREE.Points(
    geo,
    new THREE.PointsMaterial({
      color,
      size,
      sizeAttenuation: false,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      fog: false,
    }),
  );
}

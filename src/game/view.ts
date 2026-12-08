import * as THREE from "three";
import { clamp } from "./logic.ts";
import { buildAlpineSky } from "./alpine.ts";
import { animateShadowwing, disposeShadowwing, makeShadowwing } from "./shadowwing.ts";
import type { Shadowwing } from "./shadowwing.ts";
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

const HAND = new THREE.Vector3(0.32, -0.3, -0.58);
const TIP = new THREE.Vector3(0.22, -0.19, -1.38);
const UP = new THREE.Vector3(0, 1, 0);
const heading = new THREE.Vector3();
const target = new THREE.Vector3();

export class SkyView {
  readonly forward = new THREE.Vector3(0, 0, -1);
  readonly right = new THREE.Vector3(1, 0, 0);
  readonly muzzle = new THREE.Vector3();
  readonly shotDirection = new THREE.Vector3();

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
  private grip: THREE.Object3D | null = null;
  private readonly alpine: ReturnType<typeof buildAlpineSky>;
  private readonly titleFoes: { mesh: Shadowwing; x: number; y: number; z: number }[] = [];
  private readonly demons = new Map<number, Shadowwing>();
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
  private readonly iceShards: THREE.InstancedMesh;
  private readonly shardPose = new THREE.Object3D();
  private readonly sparkColor = new THREE.Color();
  private readonly glowMap: THREE.Texture;
  private readonly heartGeo: THREE.BufferGeometry;
  private readonly hasteGeo: THREE.BufferGeometry;
  private readonly ballGeo: THREE.BufferGeometry;
  private readonly moteGeo: THREE.BufferGeometry;
  private width = 0;
  private height = 0;
  private ratio = 0;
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

    this.camera = new THREE.PerspectiveCamera(76, 1, 0.05, 500);
    this.camera.rotation.order = "YXZ";
    this.scene.fog = new THREE.FogExp2(0x384f72, 0.0058);
    this.scene.background = new THREE.Color(0x10182c);

    this.scene.add(new THREE.HemisphereLight(0xc5ddff, 0x3c2147, 1.1));
    const moonLight = new THREE.DirectionalLight(0xc9dfff, 2.0);
    moonLight.position.set(-10, 23, -38);
    this.scene.add(moonLight);
    const fill = new THREE.DirectionalLight(0xffd5dd, 0.68);
    fill.position.set(18, 12, 24);
    this.scene.add(fill);

    this.alpine = buildAlpineSky(this.scene);
    this.buildTitleFoes();
    this.glowMap = glowTexture();
    this.iceShards = new THREE.InstancedMesh(
      new THREE.OctahedronGeometry(1),
      new THREE.MeshStandardMaterial({ color: 0xb9e8ff, emissive: 0x4ca3f5, emissiveIntensity: .46, roughness: .27 }),
      120,
    );
    this.iceShards.count = 0;
    this.iceShards.frustumCulled = false;
    this.iceShards.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.scene.add(this.iceShards);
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
    flakeGeo.setAttribute("position", new THREE.BufferAttribute(this.flakePos.slice(), 3).setUsage(THREE.DynamicDrawUsage));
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
        map: this.glowMap,
      }),
    );
    this.flakes.frustumCulled = false;
    this.scene.add(this.flakes);

    this.sparkPos = new Float32Array(240 * 3);
    this.sparkCol = new Float32Array(240 * 3);
    this.sparkGeo = new THREE.BufferGeometry();
    this.sparkGeo.setAttribute("position", new THREE.BufferAttribute(this.sparkPos, 3));
    this.sparkGeo.setAttribute("color", new THREE.BufferAttribute(this.sparkCol, 3));
    this.sparkGeo.setDrawRange(0, 0);
    this.scene.add(
      Object.assign(new THREE.Points(
        this.sparkGeo,
        new THREE.PointsMaterial({
          size: 0.16,
          vertexColors: true,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          opacity: 0.95,
          map: this.glowMap,
        }),
      ), { frustumCulled: false }),
    );

    this.place(0, 16, 8, 0, -0.06, 0, 76, 0, 0, 0);
  }

  resize(cssW: number, cssH: number, dpr: number): void {
    const ratio = Math.min(dpr, cssW < 700 ? 1.45 : 1.65);
    if (cssW === this.width && cssH === this.height && ratio === this.ratio) return;
    this.width = cssW;
    this.height = cssH;
    if (ratio !== this.ratio) this.renderer.setPixelRatio(ratio);
    this.ratio = ratio;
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
    this.settleMotion(time, yaw, pitch, speed, recoil);
    this.settleMotion(time, yaw, pitch, speed, recoil);
    this.crystalSpin.setFromAxisAngle(UP, time * 0.35);
    this.crystal.quaternion.copy(this.crystalBase).multiply(this.crystalSpin);
    this.camera.updateMatrixWorld(true);
    this.camera.getWorldDirection(this.forward);
    this.right.set(1, 0, 0).applyQuaternion(this.camera.quaternion);
    this.crystal.getWorldPosition(this.muzzle);
    this.shotDirection.copy(this.camera.position).addScaledVector(this.forward, 24).sub(this.muzzle).normalize();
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
    this.alpine.time.value = state.time;
    this.alpine.dome.position.copy(this.camera.position);

    for (const foe of this.titleFoes) {
      foe.mesh.visible = title;
      if (!title) continue;
      foe.mesh.position.set(foe.x + Math.sin(state.time * .7 + foe.x) * .55, foe.y + Math.sin(state.time * 1.1 + foe.x) * 0.36, foe.z);
      foe.mesh.lookAt(this.camera.position.x, foe.mesh.position.y, this.camera.position.z);
      animateShadowwing(foe.mesh, state.time * 5 + foe.x, state.time, Math.sin(state.time * .7 + foe.x) * .14);
    }

    if (!title) this.syncDemons(state.demons, state.time);
    else this.syncDemons([], state.time);
    this.syncBalls(title ? [] : state.balls, state.time);
    this.syncMotes(title ? [] : state.motes, state.time);
    this.syncPickups(title ? [] : state.pickups, state.time);
    this.syncFloaters(title ? [] : state.floaters);
    this.syncSparks(title ? [] : state.sparks, state.time);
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
    this.settleMotion(time, sway, -.05, 1.2, 0);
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
        mesh = makeShadowwing(d.kind);
        this.scene.add(mesh);
        this.demons.set(d.id, mesh);
      }
      mesh.position.set(d.x, d.y, d.z);
      const dx = this.camera.position.x - d.x;
      const dz = this.camera.position.z - d.z;
      const speed = Math.hypot(d.vx, d.vy, d.vz);
      heading.set(dx, (this.camera.position.y - d.y) * .29, dz).normalize();
      const lateral = d.vx * heading.z - d.vz * heading.x;
      target.set(d.vx, d.vy * .35, d.vz).normalize();
      heading.lerp(target, d.mode === "dash" ? .75 : .30);
      if (heading.lengthSq() > .001) mesh.lookAt(heading.add(mesh.position));
      const wingHz = d.kind === "boss" ? 4.1 : d.kind === "wraith" ? 6.7 : 5.4;
      animateShadowwing(mesh, d.t * wingHz + d.phase, time, -lateral * .075, clamp(speed / 22, 0, 1));
      const nodes = mesh.userData;
      const cold = d.frost > 0;
      const hit = d.hurt > 0;
      for (const mat of nodes.skins) {
        mat.emissive.setHex(cold ? 0x8fd4ff : hit ? 0xecf8ff : 0x291238);
        mat.emissiveIntensity = cold ? 0.56 : hit ? .82 : 0.18;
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
      disposeShadowwing(mesh);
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
            emissiveIntensity: 0.36,
            roughness: 0.61,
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
            opacity: 0.68,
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
      const s = b.r * 0.62 * (1 + Math.sin(time * 7 + i) * 0.04);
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

  private syncSparks(list: Spark[], time: number): void {
    const n = Math.min(list.length, 240);
    const pos = this.sparkGeo.getAttribute("position") as THREE.BufferAttribute;
    const col = this.sparkGeo.getAttribute("color") as THREE.BufferAttribute;
    let points = 0, shards = 0;
    for (let i = 0; i < n; i++) {
      const s = list[i];
      if (!s) continue;
      const fade = Math.max(0, s.life / s.max);
      if (s.shard && shards < 120) {
        const pose = this.shardPose;
        const size = (.07 + (i % 5) * .027) * Math.sqrt(fade);
        pose.position.set(s.x, s.y, s.z);
        pose.scale.set(size * .58, size * 1.65, size * .72);
        pose.rotation.set(time * (5 + i % 4) + i, -time * 4 + i * 2.3, time * 3);
        pose.updateMatrix();
        this.iceShards.setMatrixAt(shards++, pose.matrix);
      } else {
        pos.setXYZ(points, s.x, s.y, s.z);
        this.sparkColor.setHex(s.color);
        col.setXYZ(points++, this.sparkColor.r * fade, this.sparkColor.g * fade, this.sparkColor.b * fade);
      }
    }
    this.iceShards.count = shards;
    if (shards > 0) this.iceShards.instanceMatrix.needsUpdate = true;
    this.sparkGeo.setDrawRange(0, points);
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
      x -= Math.floor((x - cx + 26) / 52) * 52;
      z -= Math.floor((z - cz + 26) / 52) * 52;
      y -= Math.floor((y - cy + 16) / 32) * 32;
      this.flakePos[i * 3] = x;
      this.flakePos[i * 3 + 1] = y;
      this.flakePos[i * 3 + 2] = z;
      attr.setXYZ(i, x + Math.sin(time * 0.8 + i) * .14, y, z);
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
    const follow = 1 - Math.exp(-7 * dt);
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

    const shaft = new THREE.CatmullRomCurve3([
      HAND.clone().add(new THREE.Vector3(.08, -.07, .23)), HAND.clone(),
      new THREE.Vector3(.31, -.255, -.77), new THREE.Vector3(.26, -.28, -1.02),
      new THREE.Vector3(.21, -.238, -1.21), TIP.clone(),
    ]);
    this.rig.add(new THREE.Mesh(staffGeometry(shaft, .046, .54), wood));
    const knot = new THREE.CatmullRomCurve3([
      shaft.getPointAt(.72), new THREE.Vector3(.204, -.215, -1.13), new THREE.Vector3(.148, -.169, -1.20),
    ]);
    this.rig.add(new THREE.Mesh(staffGeometry(knot, .022, .14), wood));
    const axis = new THREE.Vector3(0, 0, 1);
    const bandGeo = new THREE.TorusGeometry(.044, .0037, 6, 14);
    for (let i = 0; i < 5; i++) {
      const t = .30 + i * .011;
      const band = new THREE.Mesh(bandGeo, woodDark);
      band.position.copy(shaft.getPointAt(t));
      band.quaternion.setFromUnitVectors(axis, shaft.getTangentAt(t));
      this.rig.add(band);
    }

    const crystal = new THREE.Group();
    crystal.position.copy(TIP);
    crystal.quaternion.setFromUnitVectors(UP, shaft.getTangentAt(1));
    this.crystalBase.copy(crystal.quaternion);
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.054, 0), crystalMat);
    crystal.add(core);
    const shardGeo = new THREE.CylinderGeometry(.017, .026, .116, 5);
    for (let i = 0; i < 5; i++) {
      const shard = new THREE.Mesh(shardGeo, crystalMat);
      const a = (i / 5) * Math.PI * 2;
      shard.position.set(Math.cos(a) * 0.037, 0.018 + i * .008, Math.sin(a) * 0.037);
      shard.rotation.y = a;
      shard.rotateZ(.43 + i * .09);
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

    for (let i = 0; i < 4; i++) {
      const lock = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, .07, .05), new THREE.Vector3(.027, -.015, -.015),
        new THREE.Vector3(.083 + i * .006, -.038, -.044),
      ]);
      const spike = new THREE.Mesh(staffGeometry(lock, .022, .04), hair);
      spike.position.set(-.31 + i * .024, .67 + i * .012, -.82);
      spike.rotation.z = -.26 - i * .18;
      spike.rotation.x = -.3 + i * .13;
      this.camera.add(spike);
      this.hair.push({ mesh: spike, rz: spike.rotation.z, rx: spike.rotation.x });
    }
    return crystal;
  }

  private buildTitleFoes(): void {
    const spots: [number, number, number, DemonKind][] = [
      [4.1, 17.75, -.15, "brute"],
      [8.8, 20.25, -10.2, "imp"],
      [1.1, 19.65, -12.5, "wraith"],
    ];
    for (const [x, y, z, kind] of spots) {
      const mesh = makeShadowwing(kind);
      mesh.position.set(x, y, z);
      this.scene.add(mesh);
      this.titleFoes.push({ mesh, x, y, z });
    }
  }
}

function staffGeometry(curve: THREE.CatmullRomCurve3, radius: number, end: number): THREE.TubeGeometry {
  const segments = 32, sides = 10;
  const tube = new THREE.TubeGeometry(curve, segments, radius, sides);
  const pos = tube.getAttribute("position");
  const uv = tube.getAttribute("uv");
  const center = new THREE.Vector3();
  const point = new THREE.Vector3();
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    curve.getPointAt(t, center);
    for (let j = 0; j <= sides; j++) {
      const k = i * (sides + 1) + j;
      const ripple = Math.sin(t * 48 + Math.cos(j / sides * Math.PI * 2) * 1.2) * .045;
      point.fromBufferAttribute(pos, k).lerp(center, (1 - end) * t + ripple);
      pos.setXYZ(k, point.x, point.y, point.z);
      uv.setXY(k, j / sides, t);
    }
  }
  tube.computeVertexNormals();
  return tube;
}

function pointAlong(mesh: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3): void {
  const dir = new THREE.Vector3().subVectors(to, from);
  const len = Math.max(0.001, dir.length());
  mesh.position.copy(from).add(to).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(UP, dir.multiplyScalar(1 / len));
  mesh.scale.set(1, len, 1);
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

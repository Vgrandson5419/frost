import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import type { HunterTheme } from "../api/fortniteCosmetics.ts";
import { buildHunterArm, buildNightArm, buildSandArm, type HunterArm, type ViewArm } from "./arms.ts";
import { buildAlpineSky } from "./alpine.ts";
import { buildHunterCast, type HunterCast } from "./cast.ts";
import { buildFrostRig } from "./frost-rig.ts";
import { HEROES, HERO_IDS, type HeroId } from "./heroes.ts";
import { buildArenas } from "./maps.ts";
import { clamp } from "./logic.ts";
import { animateShadowwing, disposeShadowwing, makeShadowwing, paintDemon } from "./shadowwing.ts";
import type { Shadowwing } from "./shadowwing.ts";
import type { CameraMode, Demon, DemonKind, Floater, Locomotion, Mote, Pickup, Snowball, Spark, Mode } from "./types.ts";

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
  hero: HeroId;
  level: number;
  camera: CameraMode;
  locomotion: Locomotion;
  story: boolean;
}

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
  private readonly hunterArm: HunterArm = buildHunterArm();
  private readonly arms: Record<HeroId, ViewArm> = {
    soren: buildFrostRig(),
    calder: buildSandArm(),
    vesper: buildNightArm(),
    hunter: this.hunterArm,
  };
  private readonly cast: HunterCast = buildHunterCast();
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointer = new THREE.Vector2();
  private hero: HeroId = "soren";
  private readonly crystalLight: THREE.PointLight;
  private posed = false;
  private lastTime = 0;
  private lastYaw = 0;
  private lastPitch = 0;
  private swayX = 0;
  private swayY = 0;
  private readonly alpine: ReturnType<typeof buildAlpineSky>;
  private readonly arenas = buildArenas();
  private readonly hemi: THREE.HemisphereLight;
  private readonly moon: THREE.DirectionalLight;
  private readonly fill: THREE.DirectionalLight;
  private readonly fog: THREE.FogExp2;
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
  private viewMode: CameraMode = "first";
  private locomotion: Locomotion = "ground";
  private camReady = false;
  private readonly camGoal = new THREE.Vector3();
  private readonly camPos = new THREE.Vector3();
  private readonly camEye = new THREE.Vector3();
  private readonly camDir = new THREE.Vector3();
  private readonly footFrom = new THREE.Vector3();
  private readonly down = new THREE.Vector3(0, -1, 0);
  private readonly footRay = new THREE.Raycaster();
  private readonly thruster: THREE.Mesh;
  private readonly composer: EffectComposer;
  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.19;
    this.renderer.setClearColor(0x10182c, 1);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.camera = new THREE.PerspectiveCamera(76, 1, 0.05, 500);
    this.camera.rotation.order = "YXZ";
    this.fog = new THREE.FogExp2(0x879bd9, 0.0046);
    this.scene.fog = this.fog;
    this.scene.background = new THREE.Color(0x10182c);

    this.hemi = new THREE.HemisphereLight(0xd4eaff, 0x745aab, 1.52);
    this.scene.add(this.hemi);
    this.moon = new THREE.DirectionalLight(0xa6e7ff, 1.8);
    this.moon.position.set(-10, 23, -38);
    this.moon.castShadow = true;
    this.moon.shadow.mapSize.set(1024, 1024);
    this.moon.shadow.camera.near = 1;
    this.moon.shadow.camera.far = 80;
    this.moon.shadow.camera.left = -42;
    this.moon.shadow.camera.right = 42;
    this.moon.shadow.camera.top = 42;
    this.moon.shadow.camera.bottom = -42;
    this.moon.shadow.bias = -0.0004;
    this.scene.add(this.moon);
    this.scene.add(this.moon.target);
    this.fill = new THREE.DirectionalLight(0xffdfbd, 1.85);
    this.fill.position.set(-20, 12, 22);
    this.scene.add(this.fill);

    this.alpine = buildAlpineSky(this.scene);
    this.scene.add(this.arenas.root);
    this.arenas.root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.receiveShadow = true;
      const group = mesh.parent?.name;
      mesh.castShadow = group === "props" || mesh.parent?.parent?.name === "props";
      const material = mesh.material;
      if (material instanceof THREE.MeshStandardMaterial && material.metalness === 0) {
        material.metalness = material.roughness < 0.55 ? 0.35 : 0.05;
      }
    });
    this.cast.root.position.set(0, 12.15, -6);
    this.scene.add(this.cast.root);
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
    for (const id of HERO_IDS) {
      const arm = this.arms[id];
      arm.root.visible = id === "soren";
      this.rig.add(arm.root);
    }
    this.crystalLight = new THREE.PointLight(0xc5f0ff, 2.4, 8, 2);
    this.arms.soren.muzzle.add(this.crystalLight);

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

    this.thruster = new THREE.Mesh(
      new THREE.ConeGeometry(0.28, 1.05, 8),
      new THREE.MeshBasicMaterial({ color: 0x9ef6ff, transparent: true, opacity: 0.55, depthWrite: false }),
    );
    this.thruster.visible = false;
    this.scene.add(this.thruster);
    this.cast.root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh) mesh.castShadow = true;
    });
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.composer.addPass(new UnrealBloomPass(new THREE.Vector2(512, 512), 0.16, 0.28, 0.9));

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
    this.composer.setSize(cssW, cssH);
    this.camera.aspect = cssW / Math.max(1, cssH);
    this.camera.updateProjectionMatrix();
  }

  setPlayView(camera: CameraMode, locomotion: Locomotion): void {
    if (camera !== this.viewMode) this.camReady = false;
    this.viewMode = camera;
    this.locomotion = locomotion;
  }

  prepareArena(level: number): void {
    this.applyWorld(level, false);
  }

  groundY(x: number, z: number): number {
    const ground = this.arenas.ground();
    if (!ground) return 0;
    ground.updateWorldMatrix(true, true);
    this.footFrom.set(x, 48, z);
    this.footRay.set(this.footFrom, this.down);
    this.footRay.far = 64;
    const hit = this.footRay.intersectObject(ground, true)[0];
    return hit?.point.y ?? 0;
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
    const dt = this.posed ? clamp(time - this.lastTime, 0, 0.05) : 0;
    if (dt === 0) this.camera.fov = fov;
    else this.camera.fov += (fov - this.camera.fov) * (1 - Math.exp(-7 * dt));
    this.camera.updateProjectionMatrix();
    if (this.viewMode === "third") {
      this.camEye.set(x, y, z);
      const lift = this.locomotion === "fly" ? 1.7 : 1.35;
      this.camGoal.set(x + Math.sin(yaw) * 4.4, y + lift, z + Math.cos(yaw) * 4.4);
      this.camDir.copy(this.camGoal).sub(this.camEye);
      const dist = this.camDir.length() || 1;
      this.camDir.multiplyScalar(1 / dist);
      this.footRay.set(this.camEye, this.camDir);
      this.footRay.far = dist;
      const blocked = this.footRay.intersectObject(this.arenas.root, true)[0];
      let aim = this.camGoal;
      if (blocked && blocked.distance > 0.45 && blocked.distance < dist - 0.2) {
        aim = this.camEye.clone().addScaledVector(this.camDir, blocked.distance - 0.3);
      }
      if (!this.camReady) {
        this.camPos.copy(aim);
        this.camReady = true;
      } else {
        this.camPos.lerp(aim, 1 - Math.exp(-8 * Math.max(dt, 0.016)));
      }
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(x, y + 0.12, z);
    } else {
      const bob = Math.sin(time * 8.5) * Math.min(speed, 16) * 0.012;
      this.camera.position.set(x, y + bob, z);
      this.camera.rotation.set(pitch, yaw, roll);
      this.camReady = false;
    }
    this.rig.position.set(recoil * 0.02, 0, recoil * 0.08);
    this.settleMotion(time, yaw, pitch, speed, recoil);
    this.camera.updateMatrixWorld(true);
    this.camera.getWorldDirection(this.forward);
    this.right.set(1, 0, 0).applyQuaternion(this.camera.quaternion);
    if (this.viewMode === "third") {
      this.muzzle.set(x, y - 0.2, z).addScaledVector(this.forward, 1.15);
      this.shotDirection.copy(this.forward);
    } else {
      this.arms[this.hero].muzzle.getWorldPosition(this.muzzle);
      this.shotDirection.copy(this.camera.position).addScaledVector(this.forward, 24).sub(this.muzzle).normalize();
    }
  }

  draw(state: DrawState): void {
    const title = state.mode === "title";
    this.useHero(state.hero);
    this.setPlayView(state.camera, state.locomotion);
    this.applyWorld(state.level, title);
    if (!title) this.arenas.drift(state.x, state.z);
    this.cast.root.visible = title && !state.story;
    this.rig.visible = !title && state.camera === "first";
    if (title) {
      this.poseHunter(state, true);
      this.poseTitle(state.time, state.hero);
      this.cast.animate(state.time, state.hero, this.camera.aspect);
    } else {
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
      this.poseHunter(state, false);
    }
    this.thruster.visible = !title && state.locomotion === "fly";
    if (this.thruster.visible) {
      this.thruster.position.set(state.x, state.y - 1.35, state.z);
      this.thruster.lookAt(state.x, state.y - 3, state.z);
      this.thruster.scale.setScalar(0.8 + Math.sin(state.time * 18) * 0.18);
    }
    this.moon.target.position.set(state.x, 0, state.z);
    this.moon.position.set(state.x - 16, 26, state.z + 10);
    this.alpine.time.value = state.time;
    this.alpine.dome.position.copy(this.camera.position);

    for (const foe of this.titleFoes) {
      foe.mesh.visible = title;
      if (!title) continue;
      foe.mesh.position.set(foe.x + Math.sin(state.time * .7 + foe.x) * .55, foe.y + Math.sin(state.time * 1.1 + foe.x) * 0.36, foe.z);
      foe.mesh.lookAt(this.camera.position.x, foe.mesh.position.y, this.camera.position.z);
      animateShadowwing(foe.mesh, state.time * 5 + foe.x, state.time, Math.sin(state.time * .7 + foe.x) * .14);
    }

    if (!title) this.syncDemons(state.demons, state.time, state.level);
    else this.syncDemons([], state.time, state.level);
    this.syncBalls(title ? [] : state.balls, state.time);
    this.syncMotes(title ? [] : state.motes, state.time);
    this.syncPickups(title ? [] : state.pickups, state.time);
    this.syncFloaters(title ? [] : state.floaters);
    this.syncSparks(title ? [] : state.sparks, state.time);
    this.syncNova(title ? 0 : state.novaR, state.x, state.y, state.z);
    this.wrapFlakes(state.time);
    this.crystalLight.intensity = 1.8 + state.recoil * 3.5;
    this.composer.render();
  }

  private poseHunter(state: DrawState, title: boolean): void {
    const third = !title && state.camera === "third";
    for (const id of HERO_IDS) {
      const member = this.cast.members[id];
      const live = third && id === state.hero;
      if (!live && member.root.parent !== this.cast.root) this.cast.root.add(member.root);
      if (live) {
        if (member.root.parent !== this.scene) this.scene.add(member.root);
        member.root.visible = true;
        member.tick(state.time, true, false);
        member.root.position.set(state.x, state.y - 1.62, state.z);
        member.root.rotation.set(0, state.yaw, 0);
        member.root.scale.setScalar(1);
      } else if (title) {
        member.root.visible = true;
      } else {
        member.root.visible = false;
      }
    }
  }

  pickHero(clientX: number, clientY: number): HeroId | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1 || !this.cast.root.visible) return null;
    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObject(this.cast.root, true);
    for (const hit of hits) {
      const id = this.cast.heroOf(hit.object);
      if (id) return id;
    }
    return null;
  }

  applyHunterTheme(theme: HunterTheme): void {
    this.cast.hunter.applyTheme(theme);
    this.hunterArm.applyTheme(theme.cloth, theme.accent, theme.icon);
    if (this.hero !== "hunter") return;
    this.crystalLight.color.setHex(theme.accent);
    const nova = this.nova.material as THREE.MeshBasicMaterial;
    nova.color.setHex(theme.accent);
  }

  private useHero(id: HeroId): void {
    const hero = HEROES[id];
    if (this.hero !== id) {
      this.arms[this.hero].root.visible = false;
      this.hero = id;
      this.arms[id].root.visible = true;
      this.arms[id].muzzle.add(this.crystalLight);
    }
    this.crystalLight.color.setHex(hero.glow);
    const nova = this.nova.material as THREE.MeshBasicMaterial;
    nova.color.setHex(hero.nova);
  }

  private poseTitle(time: number, hero: HeroId): void {
    const narrow = this.camera.aspect < 0.92;
    const dist = narrow ? 4.35 : 6.7;
    const ang = Math.sin(time * 0.22) * (narrow ? 0.03 : 0.09);
    const origin = this.cast.root.position;
    const nextFov = narrow ? 64 : 42;
    if (Math.abs(this.camera.fov - nextFov) > 0.2) {
      this.camera.fov = nextFov;
      this.camera.updateProjectionMatrix();
    }
    this.camera.position.set(
      origin.x + Math.sin(ang) * 0.4,
      origin.y + (narrow ? 0.85 : 0.7),
      origin.z + dist,
    );
    const homes = narrow
      ? { soren: -1.05, calder: -0.35, hunter: 0.35, vesper: 1.05 }
      : { soren: -2.2, calder: -0.75, hunter: 0.75, vesper: 2.2 };
    const lookY = hero === "calder" ? 1.32 : hero === "hunter" ? 1.48 : hero === "soren" ? 1.55 : 1.45;
    this.camera.lookAt(origin.x + homes[hero] * 0.08, origin.y + lookY, origin.z);
    this.camera.updateMatrixWorld(true);
  }

  private applyWorld(level: number, title: boolean): void {
    const look = this.arenas.apply(level, !title);
    this.alpine.vista.visible = title;
    this.alpine.dome.visible = title || look.nightSky;
    this.flakes.visible = title || look.nightSky;
    this.fog.color.setHex(look.fog);
    this.fog.density = look.density;
    (this.scene.background as THREE.Color).setHex(look.background);
    this.renderer.setClearColor(look.background, 1);
    this.hemi.color.setHex(look.sky);
    this.hemi.groundColor.setHex(look.ground);
    this.hemi.intensity = look.hemi;
    this.moon.intensity = look.moon;
    this.fill.color.setHex(look.fillColor);
    this.fill.intensity = look.fill;
  }

  private syncDemons(list: Demon[], time: number, level: number): void {
    const seen = new Set<number>();
    for (const d of list) {
      seen.add(d.id);
      let mesh = this.demons.get(d.id);
      if (!mesh) {
        mesh = makeShadowwing(d.kind);
        paintDemon(mesh, level);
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
      const hero = HEROES[this.hero];
      const ballMat = mesh.material as THREE.MeshStandardMaterial;
      ballMat.color.setHex(hero.ball);
      ballMat.emissive.setHex(hero.ballEmit);
      (glow.material as THREE.SpriteMaterial).color.setHex(hero.glow);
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
    this.arms[this.hero].animate(time, this.swayX, this.swayY, recoil);
  }

  private hideFrom(list: THREE.Object3D[], count: number): void {
    for (let i = count; i < list.length; i++) {
      const item = list[i];
      if (item) item.visible = false;
    }
  }

  private buildTitleFoes(): void {
    const spots: [number, number, number, DemonKind][] = [
      [7.2, 18.4, -16, "brute"],
      [11.4, 20.6, -20, "imp"],
      [-3.4, 19.4, -18, "wraith"],
    ];
    for (const [x, y, z, kind] of spots) {
      const mesh = makeShadowwing(kind);
      mesh.position.set(x, y, z);
      this.scene.add(mesh);
      this.titleFoes.push({ mesh, x, y, z });
    }
  }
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

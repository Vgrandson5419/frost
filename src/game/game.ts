import type { HunterTheme } from "../api/fortniteCosmetics.ts";
import type { AudioBus } from "./audio.ts";
import { HEROES, loadHero, saveHero, type HeroId } from "./heroes.ts";
import { arenaName } from "./maps.ts";
import type { Input } from "./input.ts";
import {
  BOSS_WAVE,
  DASH_COOLDOWN,
  EYE,
  SUPER_KILLS,
  clamp,
  damp,
  demonHp,
  demonScore,
  dropFor,
  flatWish,
  nightSpeed,
  planWave,
  readInt,
  stepLocomotion,
  wrapAngle,
} from "./logic.ts";
import type {
  Announce,
  CameraMode,
  Demon,
  DemonKind,
  Floater,
  Locomotion,
  Metrics,
  Mode,
  Mote,
  Nova,
  Pickup,
  Player,
  Snowball,
  Spark,
} from "./types.ts";
import { SkyView } from "./view.ts";

const SCORE_KEY = "iceman-best-score";
const NIGHT_KEY = "iceman-best-night";
const WAVE_KEY = "iceman-best-wave";
const CAMERA_KEY = "iceman-camera";

const ARENA = 72;
const ACCEL = 52;
const MAX_SPEED = 17;
const DASH_SPEED = 46;

export class SkyHunt {
  mode: Mode = "title";
  hero: HeroId = loadHero();
  cameraMode: CameraMode = loadCamera();
  private story = false;
  score = 0;
  night = 1;
  wave = 1;
  shattered = 0;
  combo = 0;
  bestScore = 0;
  bestNight = 0;
  bestWave = 0;
  announce: Announce | null = null;

  private readonly audio: AudioBus;
  private readonly view: SkyView;
  private pausedFrom: Mode = "play";
  private player: Player = makePlayer();
  private demons: Demon[] = [];
  private balls: Snowball[] = [];
  private motes: Mote[] = [];
  private pickups: Pickup[] = [];
  private sparks: Spark[] = [];
  private floaters: Floater[] = [];
  private novas: Nova[] = [];
  private queue: DemonKind[] = [];
  private t = 0;
  private spawnCd = 0;
  private spawned = 0;
  private breakT = 0;
  private pendingVictory = 0;
  private shake = 0;
  private novaFlash = 0;
  private hitFlash = 0;
  private tutorial = 0;
  private comboT = 0;
  private recoil = 0;
  private roll = 0;
  private speed = 0;
  private novaR = 0;
  private towardPower = 0;
  private nextId = 1;
  private nextFloat = 1;
  private nextPickup = 1;

  constructor(canvas: HTMLCanvasElement, audio: AudioBus) {
    this.audio = audio;
    this.view = new SkyView(canvas);
    this.bestScore = readInt(SCORE_KEY);
    this.bestNight = readInt(NIGHT_KEY);
    this.bestWave = readInt(WAVE_KEY);
  }

  get frost(): number {
    return this.player.frost;
  }

  get powerKills(): number {
    return this.towardPower;
  }

  get dashCd(): number {
    return this.player.dashCd;
  }

  get hp(): number {
    return this.player.hp;
  }

  get maxHp(): number {
    return this.player.maxHp;
  }

  get host(): number {
    return this.queue.length + this.demons.length;
  }

  get haste(): number {
    return this.player.haste;
  }

  get hurt(): number {
    return this.player.hurt;
  }

  get flash(): number {
    return this.novaFlash;
  }

  get hitFeedback(): number {
    return this.hitFlash;
  }

  get lesson(): number {
    return this.tutorial;
  }

  get locomotion(): Locomotion {
    return this.player.locomotion;
  }

  get altitude(): number {
    return Math.max(0, this.player.y - EYE);
  }

  get pace(): number {
    return this.speed;
  }

  setStory(open: boolean): void {
    this.story = open;
  }

  setCamera(mode: CameraMode): void {
    this.cameraMode = mode;
    try {
      localStorage.setItem(CAMERA_KEY, mode);
    } catch {
      /* storage can be blocked */
    }
  }

  setHero(id: HeroId): void {
    this.hero = id;
    saveHero(id);
  }

  applyHunterTheme(theme: HunterTheme): void {
    const hero = HEROES.hunter;
    hero.name = theme.name;
    hero.role = theme.rarity.displayValue;
    hero.blurb = theme.description;
    hero.ball = theme.cloth;
    hero.ballEmit = theme.accent;
    hero.glow = theme.accent;
    hero.nova = theme.accent;
    hero.burst = theme.cloth;
    hero.trail = theme.accent;
    hero.ink = theme.ink;
    this.view.applyHunterTheme(theme);
  }

  pickHero(clientX: number, clientY: number): HeroId | null {
    if (this.mode !== "title") return null;
    return this.view.pickHero(clientX, clientY);
  }

  resize(cssW: number, cssH: number, dpr: number): void {
    this.view.resize(cssW, cssH, dpr);
  }

  start(night: number): void {
    this.night = Math.max(1, Math.floor(night));
    this.wave = 1;
    this.score = 0;
    this.shattered = 0;
    this.combo = 0;
    this.comboT = 0;
    this.mode = "play";
    this.player = makePlayer();
    this.view.prepareArena(this.night);
    this.player.y = this.view.groundY(this.player.x, this.player.z) + EYE;
    this.player.invuln = 2.2;
    this.demons = [];
    this.balls = [];
    this.motes = [];
    this.pickups = [];
    this.sparks = [];
    this.floaters = [];
    this.novas = [];
    this.queue = [];
    this.pendingVictory = 0;
    this.breakT = 0;
    this.shake = 0;
    this.novaFlash = 0;
    this.hitFlash = 0;
    this.recoil = 0;
    this.roll = 0;
    this.speed = 0;
    this.novaR = 0;
    this.spawned = 0;
    this.towardPower = 0;
    this.tutorial = this.night === 1 ? 8 : 0;
    this.announce = null;
    this.beginWave();
    this.audio.startWind();
  }

  pause(): void {
    if (this.mode === "play" || this.mode === "break") {
      this.pausedFrom = this.mode;
      this.mode = "pause";
    }
  }

  resume(): void {
    if (this.mode === "pause") this.mode = this.pausedFrom;
  }

  toTitle(): void {
    this.mode = "title";
    this.player.downed = false;
    this.demons = [];
    this.balls = [];
    this.motes = [];
    this.novas = [];
    this.announce = null;
  }

  update(dt: number, input: Input, m: Metrics): void {
    if (!Number.isFinite(dt) || dt <= 0) return;
    dt = Math.min(dt, 0.033);
    this.t += dt;
    if (this.announce) {
      this.announce.life -= dt;
      if (this.announce.life <= 0) this.announce = null;
    }
    this.shake = Math.max(0, this.shake - dt * 1.6);
    this.novaFlash = Math.max(0, this.novaFlash - dt);
    this.hitFlash = Math.max(0, this.hitFlash - dt);
    this.recoil = Math.max(0, this.recoil - dt * 6);
    this.tutorial = Math.max(0, this.tutorial - dt);

    if (this.mode === "title" || this.mode === "pause" || this.mode === "over" || this.mode === "victory") {
      input.consumeDash();
      input.consumeNova();
      input.consumeFlight();
      input.consumeLook();
      if (this.mode !== "pause") {
        this.stepSparks(dt);
        this.stepFloaters(dt);
      }
      return;
    }

    const p = this.player;
    p.dashCd = Math.max(0, p.dashCd - dt);
    p.fireCd = Math.max(0, p.fireCd - dt);
    p.invuln = Math.max(0, p.invuln - dt);
    p.hurt = Math.max(0, p.hurt - dt);
    p.haste = Math.max(0, p.haste - dt);
    if (this.comboT > 0) {
      this.comboT -= dt;
      if (this.comboT <= 0) this.combo = 0;
    }

    const wish = this.readWish(input);
    this.applyLook(input, m, dt);
    if (input.consumeFlight()) {
      const next = stepLocomotion(p.locomotion, true, false);
      p.locomotion = next;
      p.takeoff = next === "fly" ? 0.45 : 0;
      if (next === "fly") p.vy = Math.max(p.vy, 5);
      this.audio.lift();
    }
    this.view.setPlayView(this.cameraMode, p.locomotion);
    this.view.place(p.x, p.y, p.z, p.yaw, p.pitch, this.roll, this.fov(), this.t, this.speed, this.recoil);

    if (input.consumeDash()) this.tryDash(wish.forward, wish.strafe);
    if (input.consumeNova()) this.tryNova();
    this.integrate(dt, wish.forward, wish.strafe, wish.climb);
    this.keepInside();
    this.view.setPlayView(this.cameraMode, p.locomotion);
    this.view.place(p.x, p.y, p.z, p.yaw, p.pitch, this.roll, this.fov(), this.t, this.speed, this.recoil);
    if (wish.fire) this.shoot();

    this.stepBalls(dt);
    this.stepMotes(dt);
    this.stepDemons(dt);
    this.stepPickups(dt);
    this.stepNovas(dt);
    this.separate();
    this.collide();
    this.stepSparks(dt);
    this.stepFloaters(dt);
    this.stepSpawns(dt);
    this.stepWave(dt);
    this.novaR = 0;
    for (const n of this.novas) this.novaR = Math.max(this.novaR, n.r);
  }

  render(): void {
    const p = this.player;
    this.view.draw({
      mode: this.mode,
      time: this.t,
      x: p.x,
      y: p.y,
      z: p.z,
      yaw: p.yaw,
      pitch: p.pitch,
      roll: this.roll,
      speed: this.speed,
      recoil: this.recoil,
      shake: this.shake,
      fov: this.fov(),
      demons: this.demons,
      balls: this.balls,
      motes: this.motes,
      pickups: this.pickups,
      sparks: this.sparks,
      floaters: this.floaters,
      novaR: this.novaR,
      hero: this.hero,
      level: this.night,
      camera: this.cameraMode,
      locomotion: this.player.locomotion,
      story: this.story,
    });
  }

  private fov(): number {
    const flying = this.player.locomotion === "fly";
    const base = this.player.dashT > 0 ? 88 : flying ? 84 : 72;
    return base + Math.min(this.speed, 16) * 0.18;
  }

  private applyLook(input: Input, m: Metrics, dt: number): void {
    const look = input.consumeLook();
    const p = this.player;
    if (input.locked) {
      p.yaw -= look.x * 0.00215;
      p.pitch -= look.y * 0.00205;
    } else if (input.aimDown) {
      p.yaw -= look.x * 0.0062;
      p.pitch -= look.y * 0.0056;
    } else if (input.mouseValid && !input.touchUsed && m.cssW > 0 && m.cssH > 0) {
      const ox = input.mouseX / m.cssW - 0.5;
      const oy = input.mouseY / m.cssH - 0.5;
      if (Math.abs(ox) > 0.045) p.yaw -= ox * 3.15 * dt;
      if (Math.abs(oy) > 0.045) p.pitch -= oy * 2.35 * dt;
    }
    p.yaw = wrapAngle(p.yaw);
    p.pitch = clamp(p.pitch, -1.05, 1.05);
  }

  private readWish(input: Input): { forward: number; strafe: number; fire: boolean; climb: number } {
    let forward = 0;
    let strafe = 0;
    if (input.keys.has("KeyA") || input.keys.has("ArrowLeft")) strafe -= 1;
    if (input.keys.has("KeyD") || input.keys.has("ArrowRight")) strafe += 1;
    if (input.keys.has("KeyW") || input.keys.has("ArrowUp")) forward += 1;
    if (input.keys.has("KeyS") || input.keys.has("ArrowDown")) forward -= 1;
    const stick = input.stickVector();
    if (stick) {
      strafe = stick.x;
      forward = -stick.y;
    }
    const len = Math.hypot(forward, strafe);
    if (len > 1) {
      forward /= len;
      strafe /= len;
    }
    let climb = 0;
    if (this.player.locomotion === "fly") {
      if (input.keys.has("Space")) climb += 1;
      if (input.keys.has("ShiftLeft") || input.keys.has("ShiftRight")) climb -= 1;
    }
    return {
      forward,
      strafe,
      fire: input.mouseDown || input.aimDown,
      climb,
    };
  }

  private integrate(dt: number, forwardIn: number, strafe: number, climb: number): void {
    const p = this.player;
    this.roll = damp(this.roll, clamp(-strafe * 0.24, -0.28, 0.28), 6, dt);
    if (p.downed) return;
    p.takeoff = Math.max(0, p.takeoff - dt);
    const flat = flatWish(p.yaw, forwardIn, strafe);
    if (p.dashT > 0) {
      p.dashT -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      this.speed = Math.hypot(p.vx, p.vy, p.vz);
      if (Math.random() < dt * 40) this.burst(p.x, p.y, p.z, 2, HEROES[this.hero].trail, 3);
      this.meetGround(false);
      return;
    }
    if (p.locomotion === "ground") {
      p.vx += flat.x * 64 * dt;
      p.vz += flat.z * 64 * dt;
      p.vy -= 32 * dt;
      const drag = Math.exp(-8 * dt);
      p.vx *= drag;
      p.vz *= drag;
      const sp = Math.hypot(p.vx, p.vz);
      const cap = 11;
      if (sp > cap) {
        p.vx *= cap / sp;
        p.vz *= cap / sp;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      this.speed = Math.min(sp, cap);
      this.meetGround(true);
      return;
    }
    p.vx += flat.x * ACCEL * dt;
    p.vz += flat.z * ACCEL * dt;
    p.vy += climb * 38 * dt;
    const drag = Math.exp(-2.3 * dt);
    p.vx *= drag;
    p.vy *= drag;
    p.vz *= drag;
    const sp = Math.hypot(p.vx, p.vy, p.vz);
    if (sp > MAX_SPEED) {
      const k = MAX_SPEED / sp;
      p.vx *= k;
      p.vy *= k;
      p.vz *= k;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;
    this.speed = Math.min(sp, MAX_SPEED);
    this.meetGround(false);
  }

  private meetGround(stick: boolean): void {
    const p = this.player;
    const ground = this.view.groundY(p.x, p.z);
    const feet = p.y - EYE;
    const landed = p.takeoff <= 0 && feet <= ground + 0.28 && p.vy <= 1.2;
    if (stick || landed) {
      if (feet <= ground + 0.08 || stick) {
        p.y = ground + EYE;
        if (p.vy < 0) p.vy = 0;
      }
      p.locomotion = stepLocomotion(p.locomotion, false, landed && !stick ? true : stick && feet <= ground + 0.35);
      if (p.locomotion === "ground") {
        p.y = ground + EYE;
        p.vy = 0;
      }
    }
  }

  private tryDash(forwardIn: number, strafe: number): void {
    const p = this.player;
    if (p.downed || p.dashCd > 0 || p.dashT > 0) return;
    let flat = flatWish(p.yaw, forwardIn, strafe);
    let dx = flat.x;
    let dz = flat.z;
    let len = Math.hypot(dx, dz);
    if (len < 0.2) {
      flat = flatWish(p.yaw, 1, 0);
      dx = flat.x;
      dz = flat.z;
      len = 1;
    }
    p.vx = (dx / len) * DASH_SPEED;
    p.vy = p.locomotion === "fly" ? p.vy : 0;
    p.vz = (dz / len) * DASH_SPEED;
    p.dashT = 0.24;
    p.dashCd = DASH_COOLDOWN;
    this.burst(p.x, p.y, p.z, 14, HEROES[this.hero].burst, 6);
    this.audio.dash();
  }

  private tryNova(): void {
    const p = this.player;
    if (p.downed) return;
    if (p.frost < 1) {
      this.audio.deny();
      return;
    }
    p.frost = 0;
    this.towardPower = 0;
    this.novas.push({ x: p.x, y: p.y, z: p.z, r: 0.6, max: 16, life: 0.55, hit: new Set() });
    this.floatAt(p.x, p.y + 0.4, p.z, "superpower", HEROES[this.hero].ink);
    this.audio.nova();
    this.novaFlash = 0.28;
    this.shake = Math.min(1, this.shake + 0.45);
  }

  private shoot(): void {
    const p = this.player;
    if (p.fireCd > 0 || p.downed) return;
    p.fireCd = p.haste > 0 ? 0.07 : 0.13;
    const mx = this.view.muzzle.x;
    const my = this.view.muzzle.y;
    const mz = this.view.muzzle.z;
    let dx = this.view.shotDirection.x + (Math.random() - 0.5) * 0.018;
    let dy = this.view.shotDirection.y + (Math.random() - 0.5) * 0.018;
    let dz = this.view.shotDirection.z + (Math.random() - 0.5) * 0.018;
    const len = Math.hypot(dx, dy, dz) || 1;
    dx /= len;
    dy /= len;
    dz /= len;
    const speed = 48;
    this.balls.push({
      x: mx,
      y: my,
      z: mz,
      px: mx,
      py: my,
      pz: mz,
      vx: dx * speed + p.vx * 0.2,
      vy: dy * speed + p.vy * 0.2,
      vz: dz * speed + p.vz * 0.2,
      r: 0.46,
      life: 1.65,
    });
    this.recoil = 1;
    this.audio.shoot();
    this.burst(mx, my, mz, 5, HEROES[this.hero].burst, 2.2);
  }

  private keepInside(): void {
    const p = this.player;
    const flat = Math.hypot(p.x, p.z);
    if (flat > ARENA) {
      const k = (flat - ARENA) * 3.2;
      p.vx -= (p.x / flat) * k;
      p.vz -= (p.z / flat) * k;
    }
    if (p.locomotion === "fly" && p.y > 36) p.vy -= (p.y - 36) * 4;
    const cap = ARENA + 8;
    const again = Math.hypot(p.x, p.z);
    if (again > cap) {
      p.x *= cap / again;
      p.z *= cap / again;
    }
    p.y = clamp(p.y, p.locomotion === "fly" ? 1.5 : 0.4, p.locomotion === "fly" ? 40 : 8);
  }

  private stepBalls(dt: number): void {
    for (const b of this.balls) {
      b.px = b.x;
      b.py = b.y;
      b.pz = b.z;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.z += b.vz * dt;
      b.life -= dt;
      if (Math.random() < 0.8) this.burst(b.x, b.y, b.z, 1, HEROES[this.hero].trail, 0.6);
    }
    this.balls = this.balls.filter((b) => b.life > 0);
  }

  private stepMotes(dt: number): void {
    const p = this.player;
    for (const mote of this.motes) {
      const dx = p.x - mote.x;
      const dy = p.y - mote.y;
      const dz = p.z - mote.z;
      const dist = Math.hypot(dx, dy, dz) || 1;
      const k = 1 - Math.exp(-1.6 * dt);
      mote.vx += (dx / dist * 13 - mote.vx) * k;
      mote.vy += (dy / dist * 13 - mote.vy) * k;
      mote.vz += (dz / dist * 13 - mote.vz) * k;
      mote.x += mote.vx * dt;
      mote.y += mote.vy * dt;
      mote.z += mote.vz * dt;
      mote.life -= dt;
    }
    this.motes = this.motes.filter((mote) => mote.life > 0);
  }

  private stepDemons(dt: number): void {
    for (const d of this.demons) {
      if (d.dead) continue;
      d.t += dt;
      d.hurt = Math.max(0, d.hurt - dt);
      if (d.frost > 0) {
        d.frost -= dt;
        const drag = Math.exp(-7 * dt);
        d.vx *= drag;
        d.vy *= drag;
        d.vz *= drag;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.z += d.vz * dt;
        continue;
      }
      this.think(d, dt);
    }
  }

  private think(d: Demon, dt: number): void {
    const p = this.player;
    const dx = p.x - d.x;
    const dy = p.y - d.y;
    const dz = p.z - d.z;
    const dist = Math.hypot(dx, dy, dz) || 1;
    const scale = nightSpeed(this.night) * (this.wave === 1 ? 0.68 : this.wave === 2 ? 0.86 : 1);
    const sideX = -dz / dist;
    const sideZ = dx / dist;

    if (d.kind === "imp") {
      const wob = Math.sin(d.t * 2.1 + d.phase) * 3.2;
      this.steer(
        d,
        p.x + sideX * wob,
        p.y + Math.sin(d.t * 1.4 + d.phase) * 1.6,
        p.z + sideZ * wob,
        6.4 * scale,
        dt,
      );
      return;
    }

    if (d.kind === "wraith") {
      d.attackT -= dt;
      if (d.mode === "dash") {
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.z += d.vz * dt;
        if (d.attackT <= 0) {
          d.mode = "seek";
          d.attackT = 1.35;
        }
        return;
      }
      this.steer(d, p.x + sideX * 6, p.y + 1.2, p.z + sideZ * 6, 7.2 * scale, dt);
      if (d.attackT <= 0 && dist < 28) {
        d.mode = "dash";
        d.attackT = 0.32;
        d.vx = (dx / dist) * 24;
        d.vy = (dy / dist) * 24;
        d.vz = (dz / dist) * 24;
      }
      return;
    }

    if (d.kind === "brute") {
      d.attackT -= dt;
      if (d.mode === "dash") {
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.z += d.vz * dt;
        if (d.attackT <= 0) {
          d.mode = "seek";
          d.attackT = 1.6;
        }
        return;
      }
      this.steer(d, p.x, p.y, p.z, 5.4 * scale, dt);
      if (d.attackT <= 0 && dist < 16) {
        d.mode = "dash";
        d.attackT = 0.38;
        d.vx = (dx / dist) * 20;
        d.vy = (dy / dist) * 8;
        d.vz = (dz / dist) * 20;
      }
      return;
    }

    d.attackT -= dt;
    if (d.mode === "dash") {
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.z += d.vz * dt;
      if (d.attackT <= 0) {
        d.mode = "seek";
        d.attackT = 1.3;
      }
      return;
    }
    this.steer(d, p.x, p.y + 0.4, p.z, 4.4 * scale, dt);
    if (d.attackT > 0) return;
    const step = d.step % 4;
    if (step === 0 || step === 1) this.volley(d);
    else if (step === 2) {
      d.mode = "dash";
      d.vx = (dx / dist) * 18;
      d.vy = (dy / dist) * 6;
      d.vz = (dz / dist) * 18;
      d.attackT = 0.42;
      d.step += 1;
      return;
    } else this.summon(d);
    d.step += 1;
    d.attackT = 1.55;
  }

  private steer(d: Demon, tx: number, ty: number, tz: number, speed: number, dt: number): void {
    const dx = tx - d.x;
    const dy = ty - d.y;
    const dz = tz - d.z;
    const dist = Math.hypot(dx, dy, dz) || 1;
    const k = 1 - Math.exp(-3.1 * dt);
    d.vx += ((dx / dist) * speed - d.vx) * k;
    d.vy += ((dy / dist) * speed - d.vy) * k;
    d.vz += ((dz / dist) * speed - d.vz) * k;
    d.x += d.vx * dt;
    d.y += d.vy * dt;
    d.z += d.vz * dt;
    d.y = clamp(d.y, 8, 34);
  }

  private volley(d: Demon): void {
    const p = this.player;
    const dx = p.x - d.x;
    const dy = p.y - d.y;
    const dz = p.z - d.z;
    const dist = Math.hypot(dx, dy, dz) || 1;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      this.motes.push({
        x: d.x,
        y: d.y + 0.4,
        z: d.z,
        vx: (dx / dist) * 10 + Math.cos(a) * 2.4,
        vy: (dy / dist) * 10 + Math.sin(a) * 1.2,
        vz: (dz / dist) * 10 + Math.sin(a) * 2.4,
        r: 0.42,
        life: 4,
      });
    }
    this.audio.volley();
  }

  private summon(d: Demon): void {
    if (this.demons.length >= 7) return;
    for (let i = 0; i < 2; i++) {
      this.spawnDemon("imp", {
        x: d.x + (i === 0 ? -2.2 : 2.2),
        y: d.y,
        z: d.z + 1.5,
      });
    }
  }

  private stepPickups(dt: number): void {
    const p = this.player;
    for (const item of this.pickups) {
      const dx = p.x - item.x;
      const dy = p.y - item.y;
      const dz = p.z - item.z;
      const dist = Math.hypot(dx, dy, dz) || 1;
      if (dist < 7) {
        item.vx += (dx / dist) * 18 * dt;
        item.vy += (dy / dist) * 18 * dt;
        item.vz += (dz / dist) * 18 * dt;
      }
      item.x += item.vx * dt;
      item.y += item.vy * dt;
      item.z += item.vz * dt;
      item.vx *= Math.exp(-1.2 * dt);
      item.vy *= Math.exp(-1.2 * dt);
      item.vz *= Math.exp(-1.2 * dt);
      item.life -= dt;
    }
    this.pickups = this.pickups.filter((item) => item.life > 0);
  }

  private stepNovas(dt: number): void {
    for (const n of this.novas) {
      n.life -= dt;
      n.r = Math.min(n.max, n.r + dt * 34);
      for (const d of this.demons) {
        if (d.dead || n.hit.has(d.id)) continue;
        const dx = d.x - n.x;
        const dy = d.y - n.y;
        const dz = d.z - n.z;
        if (dx * dx + dy * dy + dz * dz <= (n.r + d.r) * (n.r + d.r)) {
          n.hit.add(d.id);
          this.hurtDemon(d, d.kind === "boss" ? d.hp : 2, true);
        }
      }
      this.motes = this.motes.filter((mote) => {
        const dx = mote.x - n.x;
        const dy = mote.y - n.y;
        const dz = mote.z - n.z;
        return dx * dx + dy * dy + dz * dz > n.r * n.r;
      });
    }
    this.novas = this.novas.filter((n) => n.life > 0);
  }

  private separate(): void {
    const list = this.demons;
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (!a || a.dead) continue;
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        if (!b || b.dead) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dz = b.z - a.z;
        const min = a.r + b.r;
        const dist = Math.hypot(dx, dy, dz) || 0.001;
        if (dist >= min) continue;
        const push = (min - dist) * 0.5;
        const nx = dx / dist;
        const ny = dy / dist;
        const nz = dz / dist;
        a.x -= nx * push;
        a.y -= ny * push;
        a.z -= nz * push;
        b.x += nx * push;
        b.y += ny * push;
        b.z += nz * push;
      }
    }
  }

  private collide(): void {
    const p = this.player;
    for (const b of this.balls) {
      let spent = false;
      for (const d of this.demons) {
        if (d.dead) continue;
        if (hitsSegment(b.px, b.py, b.pz, b.x, b.y, b.z, d.x, d.y, d.z, d.r * 0.82 + b.r)) {
          this.hurtDemon(d, 1, false);
          spent = true;
          break;
        }
      }
      if (spent) {
        b.life = 0;
        continue;
      }
      for (const mote of this.motes) {
        if (hitsSegment(b.px, b.py, b.pz, b.x, b.y, b.z, mote.x, mote.y, mote.z, mote.r + b.r)) {
          mote.life = 0;
          b.life = 0;
          this.score += 15;
          this.burst(mote.x, mote.y, mote.z, 6, 0xffd0d4, 2);
          break;
        }
      }
    }
    this.balls = this.balls.filter((b) => b.life > 0);
    this.motes = this.motes.filter((mote) => mote.life > 0);

    for (const d of this.demons) {
      if (!d.dead) this.touchPlayer(d.x, d.y, d.z, d.r * 0.78);
    }
    for (const mote of this.motes) {
      const dx = p.x - mote.x;
      const dy = p.y - mote.y;
      const dz = p.z - mote.z;
      if (dx * dx + dy * dy + dz * dz < (0.9 + mote.r) * (0.9 + mote.r)) {
        mote.life = 0;
        this.touchPlayer(mote.x, mote.y, mote.z, mote.r);
      }
    }
    for (const item of this.pickups) {
      const dx = p.x - item.x;
      const dy = p.y - item.y;
      const dz = p.z - item.z;
      if (dx * dx + dy * dy + dz * dz < 2.2 * 2.2) {
        item.life = 0;
        this.takePickup(item);
      }
    }
    this.pickups = this.pickups.filter((item) => item.life > 0);
    this.demons = this.demons.filter((d) => !d.dead);
  }

  private hurtDemon(d: Demon, dmg: number, nova: boolean): void {
    if (d.dead) return;
    if (d.kind === "boss" && !nova) {
      if (d.hurt <= 0) {
        d.hurt = 0.28;
        this.audio.deny();
        this.floatAt(d.x, d.y + d.r, d.z, "warded", "#d7c4ff");
        this.burst(d.x, d.y, d.z, 4, 0xc4b5fd, 1.5);
      }
      return;
    }
    if (!nova) this.hitFlash = .18;
    d.hp -= dmg;
    d.hurt = 0.14;
    if (nova) d.frost = Math.max(d.frost, 1.35);
    const dx = d.x - this.player.x;
    const dy = d.y - this.player.y;
    const dz = d.z - this.player.z;
    const len = Math.hypot(dx, dy, dz) || 1;
    const kick = nova ? 8 : 3.2;
    d.vx += (dx / len) * kick;
    d.vy += (dy / len) * kick;
    d.vz += (dz / len) * kick;
    if (d.hp <= 0) this.killDemon(d);
    else {
      this.audio.chip();
      this.burst(d.x, d.y, d.z, 6, HEROES[this.hero].burst, 2);
    }
  }

  private killDemon(d: Demon): void {
    if (d.dead) return;
    d.dead = true;
    d.hp = 0;
    if (this.comboT > 0) this.combo += 1;
    else this.combo = 1;
    this.comboT = 2.35;
    const gained = demonScore(d.kind) * this.combo;
    this.score += gained;
    this.shattered += 1;
    this.noteKill(d.kind);
    this.floatAt(d.x, d.y + d.r + 0.4, d.z, `+${gained}`, "#f4fbff");
    this.burst(d.x, d.y, d.z, d.kind === "boss" ? 36 : 16, HEROES[this.hero].burst, d.kind === "boss" ? 7 : 3.5, true);
    this.burst(d.x, d.y, d.z, 8, 0x1a1020, 2);
    this.shake = Math.min(1, this.shake + (d.kind === "boss" ? 0.95 : 0.28));
    this.audio.shatter(this.combo);
    if (d.kind === "boss") {
      this.announce = { title: "The crown breaks", sub: "Finish whatever still flies.", life: 1.7 };
      this.dropAt(d.x - 1.6, d.y, d.z, "heart");
      this.dropAt(d.x + 1.6, d.y, d.z, "haste");
      return;
    }
    const drop = dropFor(d.kind, Math.random());
    if (drop) this.dropAt(d.x, d.y, d.z, drop);
  }

  private noteKill(kind: DemonKind): void {
    if (kind === "boss" || this.player.frost >= 1) return;
    this.towardPower += 1;
    if (this.towardPower >= SUPER_KILLS) {
      this.player.frost = 1;
      this.announce = {
        title: "Superpower",
        sub: "Ten demons down. The burst is the only thing that breaks the warden.",
        life: 2.2,
      };
    }
  }

  private dropAt(x: number, y: number, z: number, kind: "heart" | "haste"): void {
    this.pickups.push({
      id: this.nextPickup++,
      kind,
      x,
      y,
      z,
      vx: (Math.random() - 0.5) * 2,
      vy: 1.2,
      vz: (Math.random() - 0.5) * 2,
      life: 11,
    });
  }

  private takePickup(item: Pickup): void {
    if (item.kind === "heart") {
      if (this.player.hp < this.player.maxHp) {
        this.player.hp += 1;
        this.floatAt(this.player.x, this.player.y + 0.4, this.player.z, "mended", "#d7f4ff");
      } else {
        this.score += 200;
        this.floatAt(this.player.x, this.player.y + 0.4, this.player.z, "+200", "#d7f4ff");
      }
    } else {
      this.player.haste = 5;
      this.floatAt(this.player.x, this.player.y + 0.4, this.player.z, "swift snow", "#ffe1a8");
    }
    this.audio.pickup();
  }

  private touchPlayer(x: number, y: number, z: number, r: number): void {
    const p = this.player;
    if (p.downed || p.invuln > 0 || p.dashT > 0) return;
    const dx = p.x - x;
    const dy = p.y - y;
    const dz = p.z - z;
    const reach = 0.85 + r;
    if (dx * dx + dy * dy + dz * dz > reach * reach) return;
    p.hp -= 1;
    p.invuln = 1.25;
    p.hurt = 0.45;
    this.shake = Math.min(1, this.shake + 0.7);
    this.combo = 0;
    this.comboT = 0;
    const len = Math.hypot(dx, dy, dz) || 1;
    p.vx = (dx / len) * 14;
    p.vy = (dy / len) * 6;
    p.vz = (dz / len) * 14;
    this.audio.hurt();
    if (p.hp <= 0) this.down();
  }

  private down(): void {
    const p = this.player;
    p.downed = true;
    p.hp = 0;
    this.mode = "over";
    this.shake = 1;
    this.announce = null;
    this.burst(p.x, p.y, p.z, 28, 0xd7f4ff, 5);
    this.audio.fall();
    this.saveBest();
  }

  private beginWave(): void {
    this.queue = planWave(this.wave, this.night);
    this.spawned = 0;
    this.spawnCd = 0.4;
    this.announce = waveCopy(this.wave, this.night, HEROES[this.hero].name);
    if (this.wave === BOSS_WAVE) this.audio.boss();
  }

  private clearWave(): void {
    this.audio.wave();
    if (this.player.hp < this.player.maxHp) {
      this.player.hp += 1;
      this.floatAt(this.player.x, this.player.y + 0.5, this.player.z, "mended", HEROES[this.hero].ink);
    }
    this.burst(this.player.x, this.player.y, this.player.z, 18, 0xe7f7ff, 4);
    if (this.wave >= BOSS_WAVE) {
      this.pendingVictory = 1.4;
      this.announce = { title: "Level cleared", sub: "The warden is shattered.", life: 1.8 };
      this.shake = Math.min(1, this.shake + 0.45);
      return;
    }
    this.mode = "break";
    this.breakT = 1.75;
    this.announce = { title: "The sky stills", sub: "A breath. Then they return.", life: 1.6 };
  }

  private stepWave(dt: number): void {
    if (this.pendingVictory > 0) {
      this.pendingVictory -= dt;
      if (this.pendingVictory <= 0) {
        this.mode = "victory";
        this.saveBest();
      }
      return;
    }
    if (this.mode === "break") {
      this.breakT -= dt;
      if (this.breakT <= 0) {
        this.wave += 1;
        this.mode = "play";
        this.beginWave();
      }
      return;
    }
    if (this.mode !== "play") return;
    this.reinforceBoss();
    if (this.queue.length === 0 && this.demons.length === 0 && this.spawned > 0) this.clearWave();
  }

  private reinforceBoss(): void {
    if (this.wave < BOSS_WAVE || this.player.frost >= 1) return;
    if (!this.demons.some((d) => d.kind === "boss" && !d.dead)) return;
    const escorts =
      this.demons.filter((d) => !d.dead && d.kind !== "boss").length +
      this.queue.filter((kind) => kind !== "boss").length;
    const need = SUPER_KILLS - this.towardPower;
    for (let i = escorts; i < need; i++) this.queue.push("imp");
  }

  private stepSpawns(dt: number): void {
    if (this.mode !== "play" || this.pendingVictory > 0 || this.queue.length === 0) return;
    this.spawnCd -= dt;
    if (this.spawnCd > 0) return;
    const next = this.queue[0];
    if (!next) return;
    if (next !== "boss" && this.demons.length >= 6) return;
    this.queue.shift();
    this.spawned += 1;
    this.spawnDemon(next);
    this.spawnCd = next === "boss" ? 0.9 : this.wave === 1 ? 0.95 : 0.5;
  }

  private spawnDemon(kind: DemonKind, at?: { x: number; y: number; z: number }): void {
    const p = this.player;
    const hp = demonHp(kind, this.night);
    const r = worldRadius(kind);
    let x = 0;
    let y = 16;
    let z = 0;
    if (at) {
      x = at.x;
      y = at.y;
      z = at.z;
    } else {
      const spread = (this.wave === 1 ? 0.5 : 0.95) * (Math.random() - 0.5);
      const yaw = p.yaw + spread;
      const pitch = clamp((Math.random() - 0.5) * (this.wave === 1 ? 0.28 : 0.5), -0.4, 0.4);
      const dist = (kind === "boss" ? 28 : this.wave === 1 ? 14 : 20) + Math.random() * 8;
      const cp = Math.cos(pitch);
      x = p.x - Math.sin(yaw) * cp * dist;
      y = clamp(p.y + Math.sin(pitch) * dist * 0.45, 10, 30);
      z = p.z - Math.cos(yaw) * cp * dist;
      const flat = Math.hypot(x, z) || 1;
      if (flat > 60) {
        x *= 60 / flat;
        z *= 60 / flat;
      }
    }
    this.demons.push({
      id: this.nextId++,
      kind,
      x,
      y,
      z,
      vx: 0,
      vy: 0,
      vz: 0,
      hp,
      maxHp: hp,
      r,
      hurt: 0,
      frost: 0,
      t: 0,
      phase: Math.random() * Math.PI * 2,
      mode: "seek",
      attackT: kind === "boss" ? 1.6 : 1.2,
      step: 0,
      dead: false,
    });
    this.burst(x, y, z, kind === "boss" ? 20 : 8, 0x140e18, 2);
    if (kind === "boss") this.shake = Math.min(1, this.shake + 0.55);
  }

  private stepSparks(dt: number): void {
    for (const s of this.sparks) {
      s.life -= dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      s.vx *= Math.exp(-1.5 * dt);
      s.vy *= Math.exp(-1.5 * dt);
      s.vz *= Math.exp(-1.5 * dt);
    }
    this.sparks = this.sparks.filter((s) => s.life > 0);
    if (this.sparks.length > 240) this.sparks.splice(0, this.sparks.length - 240);
  }

  private stepFloaters(dt: number): void {
    for (const f of this.floaters) {
      f.life -= dt;
      f.y += 1.1 * dt;
    }
    this.floaters = this.floaters.filter((f) => f.life > 0);
  }

  private burst(x: number, y: number, z: number, count: number, color: number, speed: number, shard = false): void {
    for (let i = 0; i < count; i++) {
      const v = randomDir();
      const sp = speed * (0.4 + Math.random());
      this.sparks.push({
        x,
        y,
        z,
        vx: v.x * sp,
        vy: v.y * sp,
        vz: v.z * sp,
        life: 0.28 + Math.random() * 0.35,
        max: 0.63,
        color,
        shard,
      });
    }
  }

  private floatAt(x: number, y: number, z: number, text: string, color: string): void {
    this.floaters.push({ id: this.nextFloat++, x, y, z, text, life: 0.9, max: 0.9, color });
    if (this.floaters.length > 16) this.floaters.shift();
  }

  private saveBest(): void {
    if (this.score > this.bestScore) this.bestScore = this.score;
    const further =
      this.night > this.bestNight || (this.night === this.bestNight && this.wave > this.bestWave);
    if (further) {
      this.bestNight = this.night;
      this.bestWave = this.wave;
    }
    try {
      localStorage.setItem(SCORE_KEY, String(this.bestScore));
      localStorage.setItem(NIGHT_KEY, String(this.bestNight));
      localStorage.setItem(WAVE_KEY, String(this.bestWave));
    } catch {
      /* storage can be blocked */
    }
  }
}

function makePlayer(): Player {
  return {
    x: 0,
    y: EYE,
    z: 8,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: 0,
    pitch: -0.08,
    hp: 5,
    maxHp: 5,
    invuln: 0,
    hurt: 0,
    frost: 0,
    fireCd: 0,
    dashT: 0,
    dashCd: 0,
    haste: 0,
    downed: false,
    locomotion: "ground",
    takeoff: 0,
  };
}

function loadCamera(): CameraMode {
  try {
    const saved = localStorage.getItem(CAMERA_KEY);
    if (saved === "third") return "third";
  } catch {
    /* storage can be blocked */
  }
  return "first";
}

function worldRadius(kind: DemonKind): number {
  switch (kind) {
    case "imp":
      return 1.15;
    case "brute":
      return 1.7;
    case "wraith":
      return 1.25;
    case "boss":
      return 3.05;
  }
}

function waveCopy(wave: number, level: number, name: string): Announce {
  if (wave >= BOSS_WAVE) {
    return {
      title: level <= 1 ? "Ashmaw" : `Ashmaw · level ${level}`,
      sub: "Snow glances off. Only a superpower breaks him.",
      life: 2.6,
    };
  }
  switch (wave) {
    case 1:
      return { title: `${name} lifts off`, sub: `Level ${level}, ${arenaName(level)}. Five rounds, then the warden.`, life: 2.4 };
    case 2:
      return { title: "Round 2", sub: "A brute walks with them.", life: 2 };
    case 3:
      return { title: "Round 3", sub: "Wraiths slip the moonlight.", life: 2 };
    case 4:
      return { title: "Round 4", sub: "The host comes thicker.", life: 2 };
    default:
      return { title: "Round 5", sub: "Last hunt before the warden.", life: 2 };
  }
}

function hitsSegment(
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number,
  cx: number,
  cy: number,
  cz: number,
  r: number,
): boolean {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const dz = z1 - z0;
  const fx = x0 - cx;
  const fy = y0 - cy;
  const fz = z0 - cz;
  const a = dx * dx + dy * dy + dz * dz;
  let t = 0;
  if (a > 1e-8) t = clamp(-(fx * dx + fy * dy + fz * dz) / a, 0, 1);
  const qx = fx + dx * t;
  const qy = fy + dy * t;
  const qz = fz + dz * t;
  return qx * qx + qy * qy + qz * qz <= r * r;
}

function randomDir(): { x: number; y: number; z: number } {
  const z = Math.random() * 2 - 1;
  const a = Math.random() * Math.PI * 2;
  const ring = Math.sqrt(Math.max(0, 1 - z * z));
  return { x: Math.cos(a) * ring, y: z, z: Math.sin(a) * ring };
}

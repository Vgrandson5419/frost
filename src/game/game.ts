import type { AudioBus } from "./audio.ts";
import type { Input, StickCss } from "./input.ts";
import {
  drawDemon,
  drawFlakes,
  drawFloaters,
  drawHero,
  drawHud,
  drawMote,
  drawNova,
  drawParticles,
  drawPickup,
  drawPortrait,
  drawReticle,
  drawSky,
  drawSnowball,
  drawTitleFoes,
  drawVignette,
} from "./art.ts";
import {
  DASH_COOLDOWN,
  clamp,
  damp,
  demonHp,
  demonRadius,
  demonScore,
  dropFor,
  nightSpeed,
  planWave,
  readInt,
  segmentHit,
  staffEnds,
  wrapAngle,
} from "./logic.ts";
import type {
  Announce,
  Demon,
  DemonKind,
  Flake,
  Floater,
  Metrics,
  Mode,
  Mote,
  Nova,
  Particle,
  Pickup,
  Player,
  Snowball,
} from "./types.ts";

interface AimPoint {
  x: number;
  y: number;
}

interface Intent {
  ax: number;
  ay: number;
  aim: AimPoint | null;
  pointerAim: boolean;
  fire: boolean;
  dash: boolean;
  nova: boolean;
  stick: StickCss | null;
}

const SCORE_KEY = "iceman-best-score";
const NIGHT_KEY = "iceman-best-night";
const WAVE_KEY = "iceman-best-wave";

export class SkyHunt {
  mode: Mode = "title";
  score = 0;
  night = 1;
  wave = 1;
  shattered = 0;
  combo = 0;
  bestScore = 0;
  bestNight = 0;
  bestWave = 0;
  announce: Announce | null = null;

  private audio: AudioBus;
  private pausedFrom: Mode = "play";
  private player: Player = makePlayer();
  private demons: Demon[] = [];
  private balls: Snowball[] = [];
  private motes: Mote[] = [];
  private pickups: Pickup[] = [];
  private particles: Particle[] = [];
  private floaters: Floater[] = [];
  private novas: Nova[] = [];
  private flakes: Flake[] = [];
  private queue: DemonKind[] = [];
  private cam = { x: 0, y: 0 };
  private t = 0;
  private spawnCd = 0;
  private spawned = 0;
  private breakT = 0;
  private pendingVictory = 0;
  private shake = 0;
  private novaFlash = 0;
  private hitStop = 0;
  private tutorial = 0;
  private comboT = 0;
  private nextId = 1;
  private windX = 0;
  private windY = 0;
  private pointerAim = false;
  private aimWorld: AimPoint | null = null;
  private stick: StickCss | null = null;

  constructor(audio: AudioBus) {
    this.audio = audio;
    this.bestScore = readInt(SCORE_KEY);
    this.bestNight = readInt(NIGHT_KEY);
    this.bestWave = readInt(WAVE_KEY);
    for (let i = 0; i < 120; i++) {
      this.flakes.push({
        u: Math.random(),
        v: Math.random(),
        z: Math.random(),
        sp: 0.04 + Math.random() * 0.12,
        drift: (Math.random() - 0.5) * 0.02,
      });
    }
  }

  get frost(): number {
    return this.player.frost;
  }

  get dashCd(): number {
    return this.player.dashCd;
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
    this.player.invuln = 2.2;
    this.demons = [];
    this.balls = [];
    this.motes = [];
    this.pickups = [];
    this.particles = [];
    this.floaters = [];
    this.novas = [];
    this.queue = [];
    this.cam.x = 0;
    this.cam.y = 0;
    this.pendingVictory = 0;
    this.breakT = 0;
    this.shake = 0;
    this.novaFlash = 0;
    this.hitStop = 0;
    this.spawned = 0;
    this.tutorial = this.night === 1 ? 7 : 0;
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
    this.stick = null;
  }

  update(dt: number, input: Input, m: Metrics): void {
    if (!Number.isFinite(dt) || dt <= 0) return;
    dt = Math.min(dt, 0.033);
    this.t += dt;
    if (this.announce) {
      this.announce.life -= dt;
      if (this.announce.life <= 0) this.announce = null;
    }
    this.shake = Math.max(0, this.shake - dt * 1.7);
    this.novaFlash = Math.max(0, this.novaFlash - dt);
    this.tutorial = Math.max(0, this.tutorial - dt);

    if (this.mode === "title") {
      input.consumeDash();
      input.consumeNova();
      this.cam.x = Math.sin(this.t * 0.12) * 50;
      this.cam.y = Math.cos(this.t * 0.1) * 24;
      this.driftFlakes(dt);
      this.stick = null;
      return;
    }

    if (this.mode === "pause" || this.mode === "over" || this.mode === "victory") {
      input.consumeDash();
      input.consumeNova();
      this.stick = null;
      if (this.mode !== "pause") {
        this.driftFlakes(dt);
        this.stepParticles(dt);
        this.stepFloaters(dt);
      }
      return;
    }

    if (this.hitStop > 0) {
      this.hitStop -= dt;
      this.stepParticles(dt * 0.25);
      return;
    }

    const p = this.player;
    p.dashCd = Math.max(0, p.dashCd - dt);
    p.fireCd = Math.max(0, p.fireCd - dt);
    p.invuln = Math.max(0, p.invuln - dt);
    p.hurt = Math.max(0, p.hurt - dt);
    p.flash = Math.max(0, p.flash - dt);
    p.haste = Math.max(0, p.haste - dt);
    if (this.comboT > 0) {
      this.comboT -= dt;
      if (this.comboT <= 0) this.combo = 0;
    }

    const intent = this.readIntent(input, m);
    this.stick = intent.stick;
    this.pointerAim = intent.pointerAim;
    this.aimWorld = intent.aim;
    this.stepPlayer(dt, intent);
    if (intent.dash) this.tryDash(intent);
    if (intent.nova) this.tryNova();
    this.stepShooting(intent.fire);
    this.stepBalls(dt);
    this.stepDemons(dt);
    this.stepMotes(dt);
    this.stepPickups(dt);
    this.stepNovas(dt);
    this.stepParticles(dt);
    this.stepFloaters(dt);
    this.collide();
    this.stepSpawns(dt, m);
    this.stepWave(dt);
    this.followCam(dt);
    const speed = Math.hypot(p.vx, p.vy);
    this.windX = p.vx;
    this.windY = p.vy;
    this.driftFlakes(dt, speed);
  }

  render(ctx: CanvasRenderingContext2D, m: Metrics): void {
    const { dpr, scale, viewW, viewH, cssW, cssH } = m;
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
    ctx.imageSmoothingEnabled = true;
    drawSky(ctx, viewW, viewH, this.cam.x, this.cam.y, this.t);

    if (this.mode === "title") {
      drawTitleFoes(ctx, viewW, viewH, this.t);
      const narrow = cssW < 800;
      drawPortrait(
        ctx,
        narrow ? viewW * 0.5 : viewW * 0.74,
        narrow ? viewH * 0.3 : viewH * 0.58,
        this.t,
      );
      drawFlakes(ctx, this.flakes, viewW, viewH, 12, 30);
      drawVignette(ctx, viewW, viewH, 0, false, 0, this.t);
      return;
    }

    const shake = this.shakeOffset();
    ctx.save();
    ctx.translate(shake.x, shake.y);
    ctx.translate(viewW / 2 - this.cam.x, viewH / 2 - this.cam.y);

    for (const item of this.pickups) drawPickup(ctx, item, this.t);
    for (const mote of this.motes) drawMote(ctx, mote);
    for (const demon of this.demons) drawDemon(ctx, demon);
    for (const ring of this.novas) drawNova(ctx, ring);
    for (const ball of this.balls) drawSnowball(ctx, ball);
    drawParticles(ctx, this.particles);
    for (const ghost of this.player.ghosts) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, ghost.life) * 1.6;
      drawHero(
        ctx,
        {
          ...this.player,
          x: ghost.x,
          y: ghost.y,
          aim: ghost.aim,
          face: ghost.face,
          ghosts: [],
          invuln: 0,
          hurt: 0,
          flash: 0,
          downed: false,
        },
        this.t,
      );
      ctx.restore();
    }
    drawHero(ctx, this.player, this.t);

    if (!this.player.downed && (this.mode === "play" || this.mode === "break")) {
      const tip = staffEnds(
        this.player.x,
        this.player.y,
        this.player.aim,
        this.player.lean,
        this.player.face,
        this.t,
      );
      let rx = tip.tx;
      let ry = tip.ty;
      if (this.pointerAim && this.aimWorld) {
        rx = this.aimWorld.x;
        ry = this.aimWorld.y;
      } else {
        rx = this.player.x + Math.cos(this.player.aim) * 120;
        ry = this.player.y + Math.sin(this.player.aim) * 120;
      }
      const dist = Math.hypot(rx - this.player.x, ry - this.player.y);
      if (dist > 36) drawReticle(ctx, rx, ry, this.t);
    }

    drawFloaters(ctx, this.floaters);
    ctx.restore();

    drawFlakes(ctx, this.flakes, viewW, viewH, this.windX, this.windY);
    drawVignette(
      ctx,
      viewW,
      viewH,
      this.player.hurt,
      this.player.hp === 1 && this.mode === "play",
      this.novaFlash,
      this.t,
    );

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawHud(
      ctx,
      {
        cssW,
        cssH,
        hp: this.player.hp,
        maxHp: this.player.maxHp,
        score: this.score,
        combo: this.combo,
        night: this.night,
        wave: this.wave,
        host: this.queue.length + this.demons.length,
        frost: this.player.frost,
        haste: this.player.haste,
        dashCd: this.player.dashCd,
        announce: this.announce,
        tutorial: this.tutorial,
        hurt: this.player.hurt,
        mode: this.mode,
        stick: this.stick,
        touch: cssW < 900,
      },
      this.t,
    );
  }

  private beginWave(): void {
    this.queue = planWave(this.wave);
    this.spawned = 0;
    this.spawnCd = 0.75;
    this.announce = waveCopy(this.wave);
    if (this.wave === 5) this.audio.boss();
  }

  private clearWave(): void {
    this.audio.wave();
    if (this.player.hp < this.player.maxHp) {
      this.player.hp += 1;
      this.floatAt(this.player.x, this.player.y - 40, "frost mends", "#d7f4ff");
    }
    this.burst(this.player.x, this.player.y, 18, "#e7f7ff", "spark");
    if (this.wave >= 5) {
      this.pendingVictory = 1.4;
      this.announce = { title: "Night broken", sub: "The host is shattered.", life: 1.8 };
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
    if (this.queue.length === 0 && this.demons.length === 0 && this.spawned > 0) this.clearWave();
  }

  private stepSpawns(dt: number, m: Metrics): void {
    if (this.mode !== "play" || this.pendingVictory > 0 || this.queue.length === 0) return;
    this.spawnCd -= dt;
    if (this.spawnCd > 0) return;
    const next = this.queue[0];
    if (!next) return;
    if (next !== "boss" && this.demons.length >= 6) return;
    this.queue.shift();
    this.spawned += 1;
    this.spawnDemon(next, m);
    this.spawnCd = next === "boss" ? 0.9 : this.wave === 1 ? 0.9 : 0.48;
  }

  private spawnDemon(kind: DemonKind, m: Metrics, at?: AimPoint): void {
    const hp = demonHp(kind, this.night);
    const r = demonRadius(kind);
    let x = 0;
    let y = 0;
    if (at) {
      x = at.x;
      y = at.y;
    } else {
      const angle = this.spawned * 2.39996 + this.wave * 0.9 + (Math.random() - 0.5) * 0.45;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const reachX = Math.abs(cos) > 0.05 ? (m.viewW / 2 + 90) / Math.abs(cos) : 4000;
      const reachY = Math.abs(sin) > 0.05 ? (m.viewH / 2 + 90) / Math.abs(sin) : 4000;
      const dist = Math.min(reachX, reachY) + 30 + Math.random() * 70;
      x = this.player.x + cos * dist;
      y = this.player.y + sin * dist;
    }
    const demon: Demon = {
      id: this.nextId++,
      kind,
      x,
      y,
      vx: 0,
      vy: 0,
      hp,
      maxHp: hp,
      r,
      hurt: 0,
      frost: 0,
      t: Math.random() * 4,
      phase: Math.random() * Math.PI * 2,
      spin: Math.random() < 0.5 ? -1 : 1,
      facing: 0,
      mode: "seek",
      attackT: kind === "boss" ? 1.7 : kind === "brute" ? 1.5 : 1.1,
      telegraph: 0,
      lockX: x,
      lockY: y,
      step: 0,
      dead: false,
    };
    this.demons.push(demon);
    this.burst(x, y, kind === "boss" ? 26 : 10, "#140e18", "smoke");
    if (kind === "boss") this.shake = Math.min(1, this.shake + 0.6);
  }

  private stepPlayer(dt: number, intent: Intent): void {
    const p = this.player;
    for (const g of p.ghosts) g.life -= dt;
    p.ghosts = p.ghosts.filter((g) => g.life > 0);
    if (p.downed) return;

    if (intent.aim) {
      const dx = intent.aim.x - p.x;
      const dy = intent.aim.y - p.y;
      if (dx * dx + dy * dy > 36) p.aim = Math.atan2(dy, dx);
    } else if (intent.ax * intent.ax + intent.ay * intent.ay > 0.04) {
      p.aim = Math.atan2(intent.ay, intent.ax);
    }
    if (Math.cos(p.aim) > 0.18) p.face = 1;
    else if (Math.cos(p.aim) < -0.18) p.face = -1;

    if (p.dashT > 0) {
      p.dashT -= dt;
      if (p.ghosts.length < 8) {
        p.ghosts.push({ x: p.x, y: p.y, aim: p.aim, face: p.face, life: 0.28 });
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      this.trail(p.x, p.y, -p.vx, -p.vy);
      p.lean = damp(p.lean, clamp(p.vy / 700, -0.4, 0.4), 8, dt);
      return;
    }

    let ax = intent.ax;
    let ay = intent.ay;
    const len = Math.hypot(ax, ay);
    if (len > 1) {
      ax /= len;
      ay /= len;
    }
    p.vx += ax * 1500 * dt;
    p.vy += ay * 1500 * dt;
    const drag = Math.exp(-2.5 * dt);
    p.vx *= drag;
    p.vy *= drag;
    const sp = Math.hypot(p.vx, p.vy);
    const max = 330;
    if (sp > max) {
      p.vx = (p.vx / sp) * max;
      p.vy = (p.vy / sp) * max;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.lean = damp(p.lean, clamp(p.vy / 800, -0.32, 0.32), 6, dt);
    if (sp > 140 && Math.random() < dt * 16) this.trail(p.x, p.y, -p.vx, -p.vy);
  }

  private tryDash(intent: Intent): void {
    const p = this.player;
    if (p.downed || p.dashCd > 0 || p.dashT > 0) return;
    let dx = intent.ax;
    let dy = intent.ay;
    if (dx * dx + dy * dy < 0.04) {
      dx = Math.cos(p.aim);
      dy = Math.sin(p.aim);
    }
    const len = Math.hypot(dx, dy) || 1;
    p.vx = (dx / len) * 740;
    p.vy = (dy / len) * 740;
    p.dashT = 0.22;
    p.dashCd = DASH_COOLDOWN;
    this.burst(p.x, p.y, 12, "#f4fbff", "spark");
    this.audio.dash();
  }

  private tryNova(): void {
    if (this.player.downed) return;
    if (this.player.frost < 1) {
      this.audio.deny();
      return;
    }
    this.player.frost = 0;
    this.novas.push({ x: this.player.x, y: this.player.y, r: 18, hit: new Set() });
    this.audio.nova();
    this.novaFlash = 0.22;
    this.shake = Math.min(1, this.shake + 0.4);
  }

  private stepShooting(fire: boolean): void {
    const p = this.player;
    if (!fire || p.fireCd > 0 || p.downed) return;
    p.fireCd = p.haste > 0 ? 0.07 : 0.135;
    const staff = staffEnds(p.x, p.y, p.aim, p.lean, p.face, this.t);
    const spread = (Math.random() - 0.5) * 0.05;
    const a = p.aim + spread;
    const speed = 860;
    this.balls.push({
      x: staff.tx,
      y: staff.ty,
      px: staff.tx,
      py: staff.ty,
      vx: Math.cos(a) * speed + p.vx * 0.22,
      vy: Math.sin(a) * speed + p.vy * 0.22,
      r: 11,
      life: 1.05,
      spin: Math.random() * 4,
      haste: p.haste > 0,
    });
    p.flash = 0.07;
    this.audio.shoot();
    this.burst(staff.tx, staff.ty, 4, "#e7f6ff", "spark");
  }

  private stepBalls(dt: number): void {
    for (const b of this.balls) {
      b.px = b.x;
      b.py = b.y;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      b.spin += dt * 9;
    }
    this.balls = this.balls.filter((b) => b.life > 0);
  }

  private stepDemons(dt: number): void {
    for (const d of this.demons) {
      if (d.dead) continue;
      d.t += dt;
      d.hurt = Math.max(0, d.hurt - dt);
      if (d.frost > 0) {
        d.frost -= dt;
        d.vx *= Math.exp(-8 * dt);
        d.vy *= Math.exp(-8 * dt);
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        continue;
      }
      d.telegraph = 0;
      this.think(d, dt);
    }
  }

  private think(d: Demon, dt: number): void {
    const p = this.player;
    const px = p.x + p.vx * 0.32;
    const py = p.y + p.vy * 0.32;
    const dx = px - d.x;
    const dy = py - d.y;
    const dist = Math.hypot(dx, dy) || 1;
    const scale = nightSpeed(this.night) * (this.wave === 1 ? 0.68 : this.wave === 2 ? 0.86 : 1);

    if (d.kind === "imp") {
      const ang = Math.atan2(dy, dx);
      const wob = Math.sin(d.t * 2.3 + d.phase) * 100;
      this.steer(
        d,
        px + Math.cos(ang + Math.PI / 2) * wob,
        py + Math.sin(ang + Math.PI / 2) * wob,
        158 * scale,
        3.5,
        dt,
      );
      return;
    }

    if (d.kind === "wraith") {
      d.attackT -= dt;
      if (d.mode === "dash") {
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.facing = Math.atan2(d.vy, d.vx);
        if (d.attackT <= 0) {
          d.mode = "seek";
          d.attackT = 1.3 + Math.random() * 0.5;
        }
        return;
      }
      const ang = Math.atan2(dy, dx);
      this.steer(
        d,
        p.x + Math.cos(ang + d.spin * 1.15) * 150,
        p.y + Math.sin(ang + d.spin * 1.15) * 150,
        175 * scale,
        4,
        dt,
      );
      if (d.attackT <= 0 && dist < 540) {
        d.mode = "dash";
        d.attackT = 0.28;
        d.vx = (dx / dist) * 540;
        d.vy = (dy / dist) * 540;
      }
      return;
    }

    if (d.kind === "brute") {
      this.heavyThink(d, dt, px, py, dist, 92 * scale, 460, 0.5, 2.15);
      return;
    }

    d.attackT -= dt;
    if (d.mode === "tele" || d.mode === "lunge") {
      this.heavyThink(d, dt, px, py, dist, 130 * scale, 430, 0.58, 1.5);
      return;
    }
    const bearing = Math.atan2(d.y - p.y, d.x - p.x);
    const orbit = bearing + d.spin * 0.85;
    this.steer(d, p.x + Math.cos(orbit) * 270, p.y + Math.sin(orbit) * 270, 130 * scale, 2.2, dt);
    if (d.attackT > 0) return;
    const pattern = d.step % 4;
    if (pattern === 2) {
      d.mode = "tele";
      d.attackT = 0.58;
      d.lockX = p.x + p.vx * 0.25;
      d.lockY = p.y + p.vy * 0.25;
      return;
    }
    if (pattern === 3) {
      this.summonImps(d);
      d.attackT = 2.4;
      d.step = (d.step + 1) % 4;
      return;
    }
    this.volley(d, px, py);
    d.attackT = 2.15;
    d.step = (d.step + 1) % 4;
  }

  private heavyThink(
    d: Demon,
    dt: number,
    px: number,
    py: number,
    dist: number,
    cruise: number,
    lunge: number,
    teleTime: number,
    recover: number,
  ): void {
    if (d.kind !== "boss") d.attackT -= dt;
    if (d.mode === "tele") {
      d.telegraph = 1;
      d.vx *= Math.exp(-7 * dt);
      d.vy *= Math.exp(-7 * dt);
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      if (d.attackT <= 0) {
        const lx = d.lockX - d.x;
        const ly = d.lockY - d.y;
        const l = Math.hypot(lx, ly) || 1;
        d.vx = (lx / l) * lunge;
        d.vy = (ly / l) * lunge;
        d.mode = "lunge";
        d.attackT = d.kind === "boss" ? 0.45 : 0.36;
      }
      return;
    }
    if (d.mode === "lunge") {
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.facing = Math.atan2(d.vy, d.vx);
      if (d.attackT <= 0) {
        d.mode = "seek";
        d.attackT = recover;
        if (d.kind === "boss") d.step = (d.step + 1) % 4;
      }
      return;
    }
    if (d.kind === "boss") return;
    this.steer(d, px, py, cruise, 2.4, dt);
    if (d.attackT <= 0 && dist < 460) {
      d.mode = "tele";
      d.attackT = teleTime;
      d.lockX = this.player.x;
      d.lockY = this.player.y;
    }
  }

  private summonImps(d: Demon): void {
    for (let i = 0; i < 2; i++) {
      if (this.demons.length >= 7) return;
      const a = Math.random() * Math.PI * 2;
      this.spawnDemon("imp", { cssW: 1, cssH: 1, dpr: 1, scale: 1, viewW: 800, viewH: 600 }, {
        x: d.x + Math.cos(a) * 78,
        y: d.y + Math.sin(a) * 78,
      });
    }
    this.audio.volley();
  }

  private volley(d: Demon, px: number, py: number): void {
    const base = Math.atan2(py - d.y, px - d.x);
    const count = 7;
    const speed = 150 + (this.night - 1) * 14;
    for (let i = 0; i < count; i++) {
      const a = base + (i - (count - 1) / 2) * 0.16;
      this.motes.push({
        x: d.x + Math.cos(a) * (d.r + 10),
        y: d.y + Math.sin(a) * (d.r + 10),
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        life: 4.3,
        r: 7,
      });
    }
    this.audio.volley();
  }

  private steer(d: Demon, tx: number, ty: number, speed: number, turn: number, dt: number): void {
    const dx = tx - d.x;
    const dy = ty - d.y;
    const dist = Math.hypot(dx, dy) || 1;
    const sp = speed * (dist > 920 ? 1.5 : 1);
    const k = 1 - Math.exp(-turn * dt);
    d.vx += ((dx / dist) * sp - d.vx) * k;
    d.vy += ((dy / dist) * sp - d.vy) * k;
    d.x += d.vx * dt;
    d.y += d.vy * dt;
    d.facing = Math.atan2(d.vy, d.vx);
  }

  private stepMotes(dt: number): void {
    const p = this.player;
    for (const m of this.motes) {
      const want = Math.atan2(p.y - m.y, p.x - m.x);
      const a = Math.atan2(m.vy, m.vx);
      const diff = clamp(wrapAngle(want - a), -0.75 * dt, 0.75 * dt);
      const na = a + diff;
      const sp = Math.hypot(m.vx, m.vy);
      m.vx = Math.cos(na) * sp;
      m.vy = Math.sin(na) * sp;
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      m.life -= dt;
    }
  }

  private stepPickups(dt: number): void {
    for (const item of this.pickups) {
      item.x += item.vx * dt;
      item.y += item.vy * dt;
      item.vx *= Math.exp(-0.5 * dt);
      item.vy *= Math.exp(-0.5 * dt);
      item.life -= dt;
    }
  }

  private stepNovas(dt: number): void {
    for (const ring of this.novas) {
      ring.r += dt * 560;
      for (const d of this.demons) {
        if (d.dead || ring.hit.has(d.id)) continue;
        const dx = d.x - ring.x;
        const dy = d.y - ring.y;
        if (dx * dx + dy * dy <= (ring.r + d.r) * (ring.r + d.r)) {
          ring.hit.add(d.id);
          this.hurtDemon(d, 2, true);
        }
      }
      for (const m of this.motes) {
        const dx = m.x - ring.x;
        const dy = m.y - ring.y;
        if (dx * dx + dy * dy <= (ring.r + m.r) * (ring.r + m.r)) m.life = 0;
      }
    }
    this.novas = this.novas.filter((ring) => ring.r < 250);
  }

  private collide(): void {
    const kept: Snowball[] = [];
    for (const b of this.balls) {
      let bestT: number | null = null;
      let best: Demon | null = null;
      for (const d of this.demons) {
        if (d.dead) continue;
        const t = segmentHit(b.px, b.py, b.x, b.y, d.x, d.y, d.r + b.r * 0.35);
        if (t !== null && (bestT === null || t < bestT)) {
          bestT = t;
          best = d;
        }
      }
      if (best && bestT !== null) {
        const ix = b.px + (b.x - b.px) * bestT;
        const iy = b.py + (b.y - b.py) * bestT;
        this.hurtDemon(best, 1, false);
        this.burst(ix, iy, 7, "#e7f7ff", "shard");
        continue;
      }
      let ate = false;
      for (const m of this.motes) {
        if (m.life <= 0) continue;
        if (segmentHit(b.px, b.py, b.x, b.y, m.x, m.y, m.r + b.r) !== null) {
          m.life = 0;
          ate = true;
          this.score += 15;
          this.player.frost = Math.min(1, this.player.frost + 0.05);
          this.burst(m.x, m.y, 4, "#ffb0a0", "spark");
          this.audio.chip();
          break;
        }
      }
      if (!ate) kept.push(b);
    }
    this.balls = kept;

    for (const d of this.demons) {
      if (!d.dead) this.touchPlayer(d.x, d.y, d.r * 0.82);
    }
    for (const m of this.motes) {
      if (m.life > 0) this.touchPlayer(m.x, m.y, m.r);
    }
    this.motes = this.motes.filter((m) => m.life > 0);

    for (const item of this.pickups) {
      const dx = item.x - this.player.x;
      const dy = item.y - this.player.y;
      if (dx * dx + dy * dy < 34 * 34) {
        item.life = 0;
        this.takePickup(item);
      }
    }
    this.pickups = this.pickups.filter((item) => item.life > 0);
    this.demons = this.demons.filter((d) => !d.dead);
  }

  private hurtDemon(d: Demon, dmg: number, nova: boolean): void {
    if (d.dead) return;
    d.hp -= dmg;
    d.hurt = 0.12;
    if (nova) d.frost = Math.max(d.frost, 1.35);
    const ang = Math.atan2(d.y - this.player.y, d.x - this.player.x);
    d.vx += Math.cos(ang) * (nova ? 140 : 46);
    d.vy += Math.sin(ang) * (nova ? 140 : 46);
    if (d.hp <= 0) this.killDemon(d);
    else {
      this.player.frost = Math.min(1, this.player.frost + 0.12);
      this.audio.chip();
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
    this.player.frost = Math.min(1, this.player.frost + (d.kind === "boss" ? 0.55 : 0.22));
    this.floatAt(d.x, d.y - d.r - 8, `+${gained}`, "#f4fbff");
    this.burst(d.x, d.y, d.kind === "boss" ? 34 : 14, "#e9f8ff", "shard");
    this.burst(d.x, d.y, d.kind === "boss" ? 16 : 8, "#121018", "smoke");
    this.shake = Math.min(1, this.shake + (d.kind === "boss" ? 0.95 : 0.3));
    this.hitStop = d.kind === "boss" ? 0.09 : 0.03;
    this.audio.shatter(this.combo);
    if (d.kind === "boss") {
      this.announce = { title: "The crown breaks", sub: "Finish whatever still flies.", life: 1.7 };
      this.dropAt(d.x - 16, d.y, "heart");
      this.dropAt(d.x + 16, d.y, "haste");
      return;
    }
    const drop = dropFor(d.kind, Math.random());
    if (drop) this.dropAt(d.x, d.y, drop);
  }

  private dropAt(x: number, y: number, kind: "heart" | "haste"): void {
    const a = Math.random() * Math.PI * 2;
    this.pickups.push({
      kind,
      x,
      y,
      vx: Math.cos(a) * 30,
      vy: Math.sin(a) * 30,
      life: 9,
    });
  }

  private takePickup(item: Pickup): void {
    if (item.kind === "heart") {
      if (this.player.hp < this.player.maxHp) {
        this.player.hp += 1;
        this.floatAt(this.player.x, this.player.y - 28, "mended", "#d7f4ff");
      } else {
        this.score += 200;
        this.floatAt(this.player.x, this.player.y - 28, "+200", "#d7f4ff");
      }
    } else {
      this.player.haste = 5;
      this.floatAt(this.player.x, this.player.y - 28, "swift snow", "#ffe1a8");
    }
    this.audio.pickup();
  }

  private touchPlayer(x: number, y: number, r: number): void {
    const p = this.player;
    if (p.downed || p.invuln > 0 || p.dashT > 0) return;
    const dx = p.x - x;
    const dy = p.y - y;
    const rr = 15 + r;
    if (dx * dx + dy * dy > rr * rr) return;
    p.hp -= 1;
    p.invuln = 1.25;
    p.hurt = 0.45;
    this.shake = Math.min(1, this.shake + 0.7);
    this.combo = 0;
    this.comboT = 0;
    const len = Math.hypot(dx, dy) || 1;
    p.vx = (dx / len) * 280;
    p.vy = (dy / len) * 280;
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
    this.burst(p.x, p.y, 28, "#d7f4ff", "shard");
    this.audio.fall();
    this.saveBest();
  }

  private followCam(dt: number): void {
    const p = this.player;
    const tx = p.x + Math.cos(p.aim) * 30 + p.vx * 0.14;
    const ty = p.y + Math.sin(p.aim) * 20 + p.vy * 0.14;
    this.cam.x = damp(this.cam.x, tx, 4.4, dt);
    this.cam.y = damp(this.cam.y, ty, 4.4, dt);
  }

  private readIntent(input: Input, m: Metrics): Intent {
    let ax = 0;
    let ay = 0;
    if (input.keys.has("KeyA") || input.keys.has("ArrowLeft")) ax -= 1;
    if (input.keys.has("KeyD") || input.keys.has("ArrowRight")) ax += 1;
    if (input.keys.has("KeyW") || input.keys.has("ArrowUp")) ay -= 1;
    if (input.keys.has("KeyS") || input.keys.has("ArrowDown")) ay += 1;
    const stickVec = input.stickVector();
    const stick = stickVec ? input.stickCss() : null;
    if (stickVec) {
      ax = stickVec.x;
      ay = stickVec.y;
    }
    let aim: AimPoint | null = null;
    let pointerAim = false;
    if (input.aimTouch) {
      aim = this.cssToWorld(input.aimTouch.x, input.aimTouch.y, m);
      pointerAim = true;
    } else if (input.mouseValid) {
      aim = this.cssToWorld(input.mouseX, input.mouseY, m);
      pointerAim = true;
    }
    return {
      ax,
      ay,
      aim,
      pointerAim,
      fire: input.keys.has("Space") || input.mouseDown || input.aimDown,
      dash: input.consumeDash(),
      nova: input.consumeNova(),
      stick,
    };
  }

  private cssToWorld(x: number, y: number, m: Metrics): AimPoint {
    const scale = m.cssW / m.viewW;
    const shake = this.shakeOffset();
    const vx = x / scale - shake.x;
    const vy = y / scale - shake.y;
    return { x: vx - m.viewW / 2 + this.cam.x, y: vy - m.viewH / 2 + this.cam.y };
  }

  private shakeOffset(): { x: number; y: number } {
    const mag = this.shake * this.shake * 10;
    return { x: Math.sin(this.t * 80) * mag, y: Math.cos(this.t * 67) * mag };
  }

  private driftFlakes(dt: number, speed = 0): void {
    const fall = 0.08 + Math.min(speed, 400) * 0.00004;
    for (const f of this.flakes) {
      f.u += f.drift * dt - this.windX * 0.00008 * dt;
      f.v += f.sp * dt + fall * dt * (0.4 + f.z) - this.windY * 0.00008 * dt;
      f.u = wrapUnit(f.u);
      f.v = wrapUnit(f.v);
    }
  }

  private stepParticles(dt: number): void {
    for (const p of this.particles) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.exp(-1.4 * dt);
      p.vy *= Math.exp(-1.4 * dt);
      p.rot += p.spin * dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
  }

  private stepFloaters(dt: number): void {
    for (const f of this.floaters) {
      f.life -= dt;
      f.y -= 28 * dt;
    }
    this.floaters = this.floaters.filter((f) => f.life > 0);
  }

  private burst(x: number, y: number, count: number, color: string, kind: Particle["kind"]): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 40 + Math.random() * 160;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: 0.35 + Math.random() * 0.35,
        max: 0.7,
        size: kind === "smoke" ? 6 + Math.random() * 8 : 2 + Math.random() * 3.5,
        color,
        rot: Math.random() * 6,
        spin: (Math.random() - 0.5) * 8,
        kind,
      });
    }
    if (this.particles.length > 420) this.particles.splice(0, this.particles.length - 420);
  }

  private trail(x: number, y: number, vx: number, vy: number): void {
    this.particles.push({
      x,
      y,
      vx: vx * 0.05 + (Math.random() - 0.5) * 20,
      vy: vy * 0.05 + (Math.random() - 0.5) * 20,
      life: 0.35,
      max: 0.35,
      size: 2.2,
      color: "#e7f6ff",
      rot: 0,
      spin: 0,
      kind: "puff",
    });
  }

  private floatAt(x: number, y: number, text: string, color: string): void {
    this.floaters.push({ x, y, text, life: 0.9, max: 0.9, color });
    if (this.floaters.length > 20) this.floaters.shift();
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
    y: 0,
    vx: 0,
    vy: 0,
    aim: -0.4,
    face: 1,
    lean: 0,
    hp: 5,
    maxHp: 5,
    invuln: 0,
    hurt: 0,
    frost: 0,
    fireCd: 0,
    dashT: 0,
    dashCd: 0,
    haste: 0,
    flash: 0,
    downed: false,
    ghosts: [],
  };
}

function waveCopy(wave: number): Announce {
  switch (wave) {
    case 1:
      return { title: "Wave 1", sub: "Five in the dark. Break them.", life: 2.2 };
    case 2:
      return { title: "Wave 2", sub: "A brute walks with them.", life: 2 };
    case 3:
      return { title: "Wave 3", sub: "Wraiths slip the moonlight.", life: 2 };
    case 4:
      return { title: "Wave 4", sub: "The host comes thicker.", life: 2 };
    default:
      return { title: "Ashmaw", sub: "Shatter the crown. Clear the escort.", life: 2.4 };
  }
}

function wrapUnit(v: number): number {
  return ((v % 1) + 1) % 1;
}

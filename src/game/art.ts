import { DASH_COOLDOWN, staffEnds } from "./logic.ts";
import type {
  Demon,
  Flake,
  Floater,
  HudModel,
  Mote,
  Nova,
  Particle,
  Pickup,
  Player,
  Snowball,
} from "./types.ts";

const INK = "#121a24";
const SKIN = "#f6e0d0";
const SKIN_SHADE = "#e4c2ac";
const HAIR = "#f4f8fc";
const HAIR_SHADE = "#c5d4e4";
const EYE = "#1c9a8f";
const HOOD = "#3e5a80";
const HOOD_DEEP = "#2a4360";
const HOOD_LIGHT = "#7d96b4";
const PANT = "#6e4e34";
const PANT_DEEP = "#3c291c";
const WOOD = "#c48955";
const WOOD_DEEP = "#5a341c";

interface Star {
  x: number;
  y: number;
  r: number;
  p: number;
  tw: number;
}

interface Cloud {
  x: number;
  y: number;
  w: number;
  h: number;
  p: number;
  a: number;
}

function mulberry(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(ix: number, iy: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function wrapMod(v: number, m: number): number {
  return ((v % m) + m) % m;
}

const STARS: Star[] = Array.from({ length: 110 }, (_, i) => {
  const rnd = mulberry(i + 3);
  return {
    x: rnd(),
    y: rnd(),
    r: rnd() * 1.35 + 0.35,
    p: 0.03 + rnd() * 0.07,
    tw: rnd() * Math.PI * 2,
  };
});

const CLOUDS: Cloud[] = Array.from({ length: 12 }, (_, i) => {
  const rnd = mulberry(400 + i);
  return {
    x: rnd(),
    y: rnd(),
    w: 200 + rnd() * 280,
    h: 32 + rnd() * 28,
    p: 0.12 + rnd() * 0.18,
    a: 0.045 + rnd() * 0.05,
  };
});

function frostBranch(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  len: number,
  depth: number,
): void {
  if (depth <= 0 || len < 2.4) return;
  const x2 = x + Math.cos(angle) * len;
  const y2 = y + Math.sin(angle) * len;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  frostBranch(ctx, x2, y2, angle - 0.55, len * 0.62, depth - 1);
  frostBranch(ctx, x2, y2, angle + 0.48, len * 0.55, depth - 1);
}

function limb(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  cx: number,
  cy: number,
  x2: number,
  y2: number,
  width: number,
): void {
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.quadraticCurveTo(cx, cy, x2, y2);
  ctx.strokeStyle = PANT_DEEP;
  ctx.lineWidth = width + 2.2;
  ctx.stroke();
  ctx.strokeStyle = PANT;
  ctx.lineWidth = width;
  ctx.stroke();
  ctx.fillStyle = "#2a1c12";
  ctx.beginPath();
  ctx.ellipse(x2, y2, width * 0.72, width * 0.42, 0.4, 0, Math.PI * 2);
  ctx.fill();
}

function heroEye(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  lookX: number,
  lookY: number,
  open: number,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale * Math.max(0.08, open));
  ctx.fillStyle = "#f5fffd";
  ctx.beginPath();
  ctx.ellipse(0, 0, 5.1, 6.3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.1;
  ctx.stroke();
  ctx.fillStyle = EYE;
  ctx.beginPath();
  ctx.ellipse(lookX, lookY, 2.9, 3.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#08332f";
  ctx.beginPath();
  ctx.arc(lookX + 0.2, lookY + 0.4, 1.45, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(lookX - 1.15, lookY - 1.5, 1.05, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function crystal(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rot: number,
  time: number,
  frost: number,
  flash: number,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  const ready = frost >= 1;
  const pulse = ready ? 0.7 + Math.sin(time * 9) * 0.3 : 0.25 + frost * 0.45;
  const radius = 15 + pulse * 12;
  const glow = ctx.createRadialGradient(0, 0, 1, 0, 0, radius);
  glow.addColorStop(0, `rgba(236, 250, 255, ${0.45 + pulse * 0.45})`);
  glow.addColorStop(1, "rgba(150, 210, 255, 0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(15, 0);
  ctx.lineTo(1, 5.5);
  ctx.lineTo(-9, 0);
  ctx.lineTo(1, -5.5);
  ctx.closePath();
  ctx.fillStyle = flash > 0 || ready ? "#ffffff" : "#e7f7ff";
  ctx.fill();
  ctx.strokeStyle = ready ? "#ffffff" : "#7ec8ea";
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.restore();
}

function torsoPath(ctx: CanvasRenderingContext2D, front: boolean): void {
  ctx.beginPath();
  if (front) {
    ctx.moveTo(-16, -16);
    ctx.bezierCurveTo(-32, -2, -30, 16, -16, 26);
    ctx.lineTo(16, 26);
    ctx.bezierCurveTo(30, 16, 28, -4, 15, -16);
    ctx.quadraticCurveTo(0, -10, -16, -16);
  } else {
    ctx.moveTo(-8, -16);
    ctx.bezierCurveTo(-26, -6, -24, 14, -12, 24);
    ctx.lineTo(14, 24);
    ctx.bezierCurveTo(24, 12, 22, -8, 12, -16);
    ctx.quadraticCurveTo(2, -10, -8, -16);
  }
  ctx.closePath();
}

function fillHoodie(ctx: CanvasRenderingContext2D, front: boolean): void {
  torsoPath(ctx, front);
  const cloth = ctx.createLinearGradient(-24, -18, 18, 28);
  cloth.addColorStop(0, HOOD_LIGHT);
  cloth.addColorStop(0.42, HOOD);
  cloth.addColorStop(1, HOOD_DEEP);
  ctx.fillStyle = cloth;
  ctx.fill();
  ctx.save();
  torsoPath(ctx, front);
  ctx.clip();
  ctx.strokeStyle = "rgba(244, 250, 255, 0.82)";
  ctx.lineWidth = 1.05;
  frostBranch(ctx, -6, -2, -0.7, front ? 16 : 13, 3);
  frostBranch(ctx, 7, 2, 0.55, front ? 13 : 11, 3);
  frostBranch(ctx, -1, 8, 1.3, 10, 2);
  frostBranch(ctx, 1, -6, -1.5, 9, 2);
  ctx.fillStyle = "rgba(255,255,255,0.42)";
  ctx.beginPath();
  ctx.ellipse(-6, 2, 9, 6, -0.4, 0, Math.PI * 2);
  ctx.ellipse(7, 8, 7, 5, 0.4, 0, Math.PI * 2);
  ctx.ellipse(0, -4, 6, 4, 0.2, 0, Math.PI * 2);
  ctx.ellipse(-2, 12, 5, 3, 0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  torsoPath(ctx, front);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.2;
  ctx.lineJoin = "round";
  ctx.stroke();
}

export function drawSky(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  camX: number,
  camY: number,
  time: number,
): void {
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, "#07091a");
  sky.addColorStop(0.42, "#12243f");
  sky.addColorStop(0.74, "#1a4554");
  sky.addColorStop(1, "#0d242c");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  const mx = w * 0.8 + Math.sin(camX * 0.002) * 26;
  const my = h * 0.15 + Math.sin(camY * 0.002) * 16;
  const moonGlow = ctx.createRadialGradient(mx, my, 20, mx, my, Math.max(w, h) * 0.55);
  moonGlow.addColorStop(0, "rgba(244, 228, 190, 0.2)");
  moonGlow.addColorStop(0.35, "rgba(120, 170, 190, 0.05)");
  moonGlow.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = moonGlow;
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (let i = 0; i < 3; i++) {
    const hue = i === 1 ? "rgba(170, 140, 255, 0.045)" : "rgba(90, 220, 200, 0.05)";
    ctx.strokeStyle = hue;
    ctx.lineWidth = 34 + i * 10;
    ctx.beginPath();
    const base = h * (0.18 + i * 0.08);
    for (let x = -20; x <= w + 20; x += 16) {
      const y =
        base +
        Math.sin(x * 0.008 + time * 0.25 + i) * 26 +
        Math.sin(x * 0.003 - time * 0.12 + i * 2) * 18;
      if (x === -20) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.restore();

  for (const s of STARS) {
    const x = wrapMod(s.x * w * 1.4 - camX * s.p, w);
    const y = wrapMod(s.y * h * 1.4 - camY * s.p, h);
    const tw = 0.45 + Math.sin(time * 1.7 + s.tw) * 0.35;
    ctx.globalAlpha = tw;
    ctx.fillStyle = "#f7fbff";
    ctx.beginPath();
    ctx.arc(x, y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  ctx.fillStyle = "#f6edd4";
  ctx.beginPath();
  ctx.arc(mx, my, Math.min(w, h) * 0.075, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(210, 196, 160, 0.45)";
  ctx.beginPath();
  ctx.ellipse(mx - 12, my - 6, 8, 6, 0.2, 0, Math.PI * 2);
  ctx.ellipse(mx + 10, my + 8, 6, 5, -0.4, 0, Math.PI * 2);
  ctx.ellipse(mx + 2, my - 14, 4, 3, 0, 0, Math.PI * 2);
  ctx.fill();
  const halo = ctx.createRadialGradient(mx, my, 20, mx, my, 90);
  halo.addColorStop(0, "rgba(255, 244, 214, 0.28)");
  halo.addColorStop(1, "rgba(255, 244, 214, 0)");
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(mx, my, 90, 0, Math.PI * 2);
  ctx.fill();

  const tile = 460;
  const parallax = 0.28;
  const ox = wrapMod(camX * parallax, tile);
  const oy = wrapMod(camY * parallax, tile);
  const baseX = Math.floor((camX * parallax) / tile);
  const baseY = Math.floor((camY * parallax) / tile);
  for (let iy = -1; iy < h / tile + 2; iy++) {
    for (let ix = -1; ix < w / tile + 2; ix++) {
      const seed = hash2(baseX + ix, baseY + iy);
      if (seed < 0.62) continue;
      const jx = hash2(baseX + ix, 17);
      const jy = hash2(9, baseY + iy);
      const x = ix * tile - ox + jx * 180;
      const y = iy * tile - oy + jy * 140;
      drawRuin(ctx, x, y, 70 + seed * 90, seed);
    }
  }

  for (const c of CLOUDS) {
    const x = wrapMod(c.x * w * 2 - camX * c.p, w + c.w) - c.w * 0.3;
    const y = wrapMod(c.y * h * 1.6 - camY * c.p, h + c.h);
    ctx.fillStyle = `rgba(226, 238, 246, ${c.a})`;
    ctx.beginPath();
    ctx.ellipse(x, y, c.w * 0.45, c.h, 0, 0, Math.PI * 2);
    ctx.ellipse(x + c.w * 0.28, y + 6, c.w * 0.32, c.h * 0.8, 0, 0, Math.PI * 2);
    ctx.ellipse(x - c.w * 0.22, y + 8, c.w * 0.28, c.h * 0.7, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawRuin(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  height: number,
  seed: number,
): void {
  ctx.fillStyle = seed > 0.8 ? "#1c4552" : "#163044";
  ctx.beginPath();
  if (seed > 0.85) {
    ctx.moveTo(x - 26, y + 16);
    ctx.lineTo(x - 26, y - height * 0.45);
    ctx.quadraticCurveTo(x, y - height * 0.85, x + 26, y - height * 0.45);
    ctx.lineTo(x + 26, y + 16);
    ctx.lineTo(x + 16, y + 16);
    ctx.lineTo(x + 16, y - height * 0.38);
    ctx.quadraticCurveTo(x, y - height * 0.62, x - 16, y - height * 0.38);
    ctx.lineTo(x - 16, y + 16);
    ctx.closePath();
  } else {
    ctx.moveTo(x - 16, y + 18);
    ctx.lineTo(x - 6, y - height * 0.35);
    ctx.lineTo(x + 2, y - height);
    ctx.lineTo(x + 10, y - height * 0.5);
    ctx.lineTo(x + 18, y + 14);
    ctx.closePath();
  }
  ctx.fill();
  ctx.strokeStyle = "rgba(190, 220, 230, 0.22)";
  ctx.lineWidth = 1.2;
  ctx.stroke();
}

export function drawFlakes(
  ctx: CanvasRenderingContext2D,
  flakes: Flake[],
  w: number,
  h: number,
  windX: number,
  windY: number,
): void {
  const stretch = Math.min(22, Math.hypot(windX, windY) * 0.03);
  for (const f of flakes) {
    const x = f.u * w;
    const y = f.v * h;
    const alpha = 0.28 + f.z * 0.55;
    ctx.strokeStyle = `rgba(255,255,255,${alpha})`;
    ctx.fillStyle = ctx.strokeStyle;
    ctx.lineWidth = f.z > 0.7 ? 1.7 : 1;
    if (stretch > 4) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - windX * 0.025 * f.z, y - windY * 0.025 * f.z + 5 * f.z);
      ctx.stroke();
    } else {
      const s = f.z > 0.65 ? 2.3 : 1.4;
      ctx.fillRect(x, y, s, s);
    }
  }
}

export function drawPortrait(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  time: number,
): void {
  const bob = Math.sin(time * 1.7) * 5;
  const blink = 1 - Math.pow(Math.max(0, Math.sin(time * 0.65)), 28) * 0.92;
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.scale(1.55, 1.55);

  ctx.fillStyle = "rgba(6, 14, 24, 0.28)";
  ctx.beginPath();
  ctx.ellipse(0, 62, 40, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  // Upper shaft sits behind the shoulder and clears the hair, like a staff at rest.
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(2, -4);
  ctx.quadraticCurveTo(46, -36, 78, -132);
  ctx.strokeStyle = "#4a2d18";
  ctx.lineWidth = 12;
  ctx.stroke();
  ctx.strokeStyle = "#c48955";
  ctx.lineWidth = 7;
  ctx.stroke();
  ctx.strokeStyle = "rgba(70, 38, 18, 0.55)";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(10, -16);
  ctx.quadraticCurveTo(40, -48, 62, -100);
  ctx.stroke();
  crystal(ctx, 78, -132, -1.25, time, 0.8, 0);

  limb(ctx, -10, 18, -20, 36, -12, 54, 7.5);
  limb(ctx, 9, 18, 18, 34, 11, 52, 7.5);

  hairBack(ctx);

  ctx.fillStyle = "#24364f";
  ctx.beginPath();
  ctx.moveTo(-22, -6);
  ctx.quadraticCurveTo(-30, 10, -16, 18);
  ctx.quadraticCurveTo(0, 8, 18, 18);
  ctx.quadraticCurveTo(30, 8, 20, -8);
  ctx.quadraticCurveTo(0, 0, -22, -6);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.stroke();

  fillHoodie(ctx, true);

  ctx.fillStyle = "#24384f";
  ctx.beginPath();
  ctx.ellipse(-8, 10, 9, 6.2, -0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.fillStyle = SKIN;
  ctx.beginPath();
  ctx.ellipse(-15, 8, 3.3, 2.3, 0.6, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = "#e4eef6";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-3, -12);
  ctx.quadraticCurveTo(-5, -2, -6, 4);
  ctx.moveTo(3, -12);
  ctx.quadraticCurveTo(5, -1, 7, 3);
  ctx.stroke();

  ctx.fillStyle = SKIN_SHADE;
  ctx.fillRect(-4.5, -24, 9, 12);

  ctx.fillStyle = SKIN;
  ctx.beginPath();
  ctx.ellipse(-16, -40, 3.2, 4.6, 0.2, 0, Math.PI * 2);
  ctx.ellipse(16, -40, 3.2, 4.6, -0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.3;
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(0, -42, 16.5, 18, 0, 0, Math.PI * 2);
  ctx.fillStyle = SKIN;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = "rgba(196, 120, 110, 0.28)";
  ctx.beginPath();
  ctx.ellipse(-8, -32, 3.2, 1.6, 0, 0, Math.PI * 2);
  ctx.ellipse(8, -32, 3.2, 1.6, 0, 0, Math.PI * 2);
  ctx.fill();

  const look = Math.sin(time * 0.45) * 0.35;
  heroEye(ctx, -6.5, -44, 1.05, 0.3, look, blink);
  heroEye(ctx, 7, -44, 1.12, 0.45, look, blink);

  ctx.strokeStyle = "#d5dee8";
  ctx.lineWidth = 1.5;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-12, -52);
  ctx.quadraticCurveTo(-7, -55, -2.5, -51);
  ctx.moveTo(3, -50.5);
  ctx.quadraticCurveTo(8, -54.5, 13, -50);
  ctx.stroke();

  ctx.strokeStyle = "rgba(176, 112, 96, 0.7)";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(1, -40);
  ctx.quadraticCurveTo(3.2, -36, 1, -33.5);
  ctx.stroke();

  ctx.strokeStyle = "#c48474";
  ctx.lineWidth = 1.45;
  ctx.beginPath();
  ctx.moveTo(-5, -30);
  ctx.quadraticCurveTo(2, -26.6, 9, -31);
  ctx.stroke();

  hairFront(ctx, time);

  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-34, 40);
  ctx.quadraticCurveTo(-24, 18, -8, 8);
  ctx.strokeStyle = "#4a2d18";
  ctx.lineWidth = 11;
  ctx.stroke();
  ctx.strokeStyle = "#c48955";
  ctx.lineWidth = 6.5;
  ctx.stroke();

  ctx.fillStyle = SKIN;
  ctx.beginPath();
  ctx.ellipse(-16, 16, 6.2, 5, 0.7, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.strokeStyle = WOOD;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-22, 18);
  ctx.lineTo(-10, 13);
  ctx.stroke();
  ctx.fillStyle = SKIN;
  ctx.beginPath();
  ctx.ellipse(-18, 12, 2.4, 3.1, 0.8, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function hairBack(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = HAIR_SHADE;
  ctx.beginPath();
  ctx.moveTo(-18, -36);
  ctx.lineTo(-28, -62);
  ctx.lineTo(-12, -46);
  ctx.lineTo(-10, -78);
  ctx.lineTo(-1, -48);
  ctx.lineTo(2, -84);
  ctx.lineTo(12, -50);
  ctx.lineTo(20, -76);
  ctx.lineTo(26, -44);
  ctx.lineTo(18, -34);
  ctx.quadraticCurveTo(0, -26, -18, -36);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = HAIR;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.8;
  ctx.stroke();
}

function hairFront(ctx: CanvasRenderingContext2D, time: number): void {
  ctx.fillStyle = HAIR;
  ctx.beginPath();
  ctx.moveTo(-16, -50);
  ctx.lineTo(-22, -66);
  ctx.lineTo(-8, -52);
  ctx.lineTo(-4, -70);
  ctx.lineTo(4, -52);
  ctx.lineTo(8, -68);
  ctx.lineTo(18, -50);
  ctx.lineTo(14, -46);
  ctx.quadraticCurveTo(0, -48, -16, -50);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  const dots: Array<[number, number]> = [
    [-8, -74],
    [2, -80],
    [16, -70],
    [-20, -58],
  ];
  for (const [dx, dy] of dots) {
    const tw = 0.4 + Math.sin(time * 3 + dx) * 0.4;
    ctx.globalAlpha = tw;
    ctx.beginPath();
    ctx.arc(dx, dy, 1.3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

export function drawHero(ctx: CanvasRenderingContext2D, p: Player, time: number): void {
  const bob = Math.sin(time * 3.1) * 3.2;
  const blink = p.downed ? 0.08 : 1 - Math.pow(Math.max(0, Math.sin(time * 0.7 + 1)), 28) * 0.9;
  ctx.save();
  if (p.invuln > 0 && !p.downed && Math.sin(time * 18) > 0.2) ctx.globalAlpha *= 0.55;
  ctx.save();
  ctx.translate(p.x, p.y + bob);
  if (p.downed) ctx.rotate(0.9);
  else ctx.rotate(p.lean);
  ctx.scale(p.face, 1);

  ctx.fillStyle = "rgba(6, 12, 22, 0.25)";
  ctx.beginPath();
  ctx.ellipse(0, 46, 26, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  limb(ctx, -4, 14, -16, 26, -6, 40, 6.2);
  limb(ctx, 6, 14, 16, 24, 8, 36, 6.2);

  ctx.fillStyle = HAIR;
  ctx.beginPath();
  ctx.moveTo(-6, -24);
  ctx.lineTo(-16, -46);
  ctx.lineTo(-2, -30);
  ctx.lineTo(2, -58);
  ctx.lineTo(10, -32);
  ctx.lineTo(16, -52);
  ctx.lineTo(18, -28);
  ctx.quadraticCurveTo(4, -20, -6, -24);
  ctx.fill();

  fillHoodie(ctx, false);

  ctx.fillStyle = SKIN_SHADE;
  ctx.fillRect(2, -22, 7, 8);
  ctx.fillStyle = SKIN;
  ctx.beginPath();
  ctx.ellipse(8, -34, 13, 14.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.8;
  ctx.stroke();

  ctx.fillStyle = SKIN;
  ctx.beginPath();
  ctx.ellipse(-4, -34, 2.6, 3.6, 0, 0, Math.PI * 2);
  ctx.fill();

  const lookY = Math.sin(p.aim) * 1.1;
  heroEye(ctx, 4, -35, 0.92, 1.1, lookY, blink);
  heroEye(ctx, 11, -35.5, 1, 1.2, lookY, blink);

  ctx.strokeStyle = "#d5dee8";
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(1, -44);
  ctx.quadraticCurveTo(6, -47, 10, -43);
  ctx.moveTo(10, -43);
  ctx.quadraticCurveTo(14, -46, 16, -42);
  ctx.stroke();

  ctx.strokeStyle = "#c48474";
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(6, -26);
  ctx.quadraticCurveTo(11, -23.6, 15, -26.5);
  ctx.stroke();

  ctx.fillStyle = HAIR;
  ctx.beginPath();
  ctx.moveTo(-2, -40);
  ctx.lineTo(-8, -54);
  ctx.lineTo(4, -42);
  ctx.lineTo(8, -60);
  ctx.lineTo(14, -42);
  ctx.lineTo(18, -54);
  ctx.lineTo(16, -36);
  ctx.quadraticCurveTo(6, -38, -2, -40);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.restore();

  const staff = staffEnds(p.x, p.y, p.aim, p.downed ? 0.2 : p.lean, p.face, time);
  const px = Math.cos(p.aim + Math.PI / 2) * 9;
  const py = Math.sin(p.aim + Math.PI / 2) * 9;
  const mx = (staff.sx + staff.tx) / 2 + px;
  const my = (staff.sy + staff.ty) / 2 + py;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(staff.sx, staff.sy);
  ctx.quadraticCurveTo(mx, my, staff.tx, staff.ty);
  ctx.strokeStyle = WOOD_DEEP;
  ctx.lineWidth = 7;
  ctx.stroke();
  ctx.strokeStyle = WOOD;
  ctx.lineWidth = 4.2;
  ctx.stroke();
  const hx = staff.sx + Math.cos(p.aim) * 12;
  const hy = staff.sy + Math.sin(p.aim) * 12;
  ctx.fillStyle = SKIN;
  ctx.beginPath();
  ctx.arc(hx, hy, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.3;
  ctx.stroke();
  crystal(ctx, staff.tx, staff.ty, p.aim, time, p.frost, p.flash);
  ctx.restore();
}

export function drawDemon(ctx: CanvasRenderingContext2D, d: Demon): void {
  ctx.save();
  ctx.translate(d.x, d.y);
  const aura = ctx.createRadialGradient(0, 0, d.r * 0.2, 0, 0, d.r * 2);
  aura.addColorStop(0, "rgba(90, 16, 28, 0.28)");
  aura.addColorStop(1, "rgba(90, 16, 28, 0)");
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(0, 0, d.r * 2, 0, Math.PI * 2);
  ctx.fill();
  if (d.kind === "wraith") ctx.globalAlpha = d.mode === "dash" ? 0.48 : 0.84;
  const flap = d.frost > 0 ? 0 : Math.sin(d.t * (d.kind === "boss" ? 5 : 9) + d.phase) * 0.42;
  const span = d.kind === "boss" ? 86 : d.kind === "brute" ? 40 : d.kind === "wraith" ? 24 : 30;
  wing(ctx, -1, flap, span, d.kind === "wraith");
  wing(ctx, 1, flap, span, d.kind === "wraith");

  if (d.kind === "boss") horns(ctx, 22, 36);
  else if (d.kind === "brute") horns(ctx, 12, 20);
  else if (d.kind === "imp") horns(ctx, 7, 12);

  const body = ctx.createRadialGradient(-d.r * 0.3, -d.r * 0.35, 2, 0, 0, d.r * 1.15);
  body.addColorStop(0, d.kind === "wraith" ? "#2a2044" : "#241c30");
  body.addColorStop(0.55, "#0c0a12");
  body.addColorStop(1, "#050308");
  ctx.fillStyle = body;
  ctx.beginPath();
  if (d.kind === "wraith") ctx.ellipse(0, 4, d.r * 0.55, d.r * 1.15, 0, 0, Math.PI * 2);
  else if (d.kind === "boss") ctx.ellipse(0, 2, d.r * 0.85, d.r * 0.95, 0, 0, Math.PI * 2);
  else ctx.ellipse(0, 0, d.r * 0.72, d.r * 0.86, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(214, 224, 236, 0.32)";
  ctx.lineWidth = d.kind === "boss" ? 2.4 : 1.4;
  ctx.stroke();

  if (d.kind === "boss" || d.kind === "brute") {
    ctx.strokeStyle = "rgba(255, 70, 48, 0.45)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-6, d.r * 0.15);
    ctx.lineTo(-2, d.r * 0.32);
    ctx.lineTo(3, d.r * 0.12);
    ctx.lineTo(7, d.r * 0.3);
    ctx.stroke();
  }

  const eye = d.kind === "wraith" ? "#d2b0ff" : "#ff3b2a";
  const eyeR = d.kind === "boss" ? 7.5 : d.kind === "brute" ? 4.2 : 3.1;
  const spread = d.kind === "boss" ? 16 : d.kind === "brute" ? 9 : 6;
  const eyeY = d.kind === "wraith" ? -2 : -d.r * 0.12;
  demonEye(ctx, -spread, eyeY, eyeR, eye);
  demonEye(ctx, spread, eyeY, eyeR, eye);
  if (d.kind === "boss") demonEye(ctx, 0, eyeY + 8, 3.2, eye);

  if (d.frost > 0) {
    ctx.strokeStyle = "rgba(210, 248, 255, 0.85)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, d.r + 4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = "rgba(230, 250, 255, 0.7)";
    ctx.beginPath();
    ctx.moveTo(-d.r, 0);
    ctx.lineTo(0, -d.r * 0.4);
    ctx.lineTo(d.r * 0.6, d.r * 0.2);
    ctx.stroke();
  }

  if (d.hurt > 0) {
    ctx.fillStyle = `rgba(236, 248, 255, ${Math.min(0.8, d.hurt * 5)})`;
    ctx.beginPath();
    ctx.arc(0, 0, d.r, 0, Math.PI * 2);
    ctx.fill();
  }

  if (d.kind === "boss" || (d.hp < d.maxHp && d.kind !== "imp")) {
    const bw = d.kind === "boss" ? 76 : 28;
    const by = -d.r - (d.kind === "boss" ? 28 : 16);
    ctx.fillStyle = "rgba(0,0,0,0.55)";
    ctx.fillRect(-bw / 2, by, bw, 5);
    ctx.fillStyle = d.kind === "boss" ? "#ff5a3c" : "#bfe8ff";
    ctx.fillRect(-bw / 2, by, bw * Math.max(0, d.hp / d.maxHp), 5);
  }

  if (d.mode === "tele" && d.telegraph > 0) {
    ctx.restore();
    ctx.save();
    ctx.strokeStyle = "rgba(255, 64, 48, 0.55)";
    ctx.lineWidth = d.kind === "boss" ? 14 : 8;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(d.x, d.y);
    ctx.lineTo(d.lockX, d.lockY);
    ctx.stroke();
    ctx.restore();
    return;
  }

  ctx.restore();
}

function wing(
  ctx: CanvasRenderingContext2D,
  side: number,
  flap: number,
  span: number,
  thin: boolean,
): void {
  ctx.save();
  ctx.scale(side, 1);
  ctx.rotate(-0.35 + flap);
  ctx.beginPath();
  ctx.moveTo(8, 0);
  if (thin) {
    ctx.quadraticCurveTo(span * 0.6, -8, span, 6);
    ctx.quadraticCurveTo(span * 0.4, 10, 6, 8);
  } else {
    ctx.quadraticCurveTo(span * 0.45, -span * 0.22, span, -4);
    ctx.quadraticCurveTo(span * 0.72, span * 0.18, span * 0.4, span * 0.28);
    ctx.quadraticCurveTo(span * 0.18, span * 0.08, 8, 8);
  }
  ctx.closePath();
  ctx.fillStyle = "#07060c";
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 90, 64, 0.28)";
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
}

function horns(ctx: CanvasRenderingContext2D, spread: number, len: number): void {
  ctx.fillStyle = "#07060c";
  ctx.beginPath();
  ctx.moveTo(-5, -6);
  ctx.lineTo(-spread, -len);
  ctx.lineTo(-1, -4);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(5, -6);
  ctx.lineTo(spread, -len);
  ctx.lineTo(1, -4);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(210,220,230,0.25)";
  ctx.lineWidth = 1;
  ctx.stroke();
}

function demonEye(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string,
): void {
  const glow = ctx.createRadialGradient(x, y, 0, x, y, r * 3.2);
  glow.addColorStop(0, color);
  glow.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, r * 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, r, r * 0.62, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#2a0604";
  ctx.beginPath();
  ctx.ellipse(x, y, r * 0.28, r * 0.45, 0, 0, Math.PI * 2);
  ctx.fill();
}

export function drawSnowball(ctx: CanvasRenderingContext2D, b: Snowball): void {
  ctx.save();
  ctx.translate(b.x, b.y);
  const glow = ctx.createRadialGradient(0, 0, 1, 0, 0, b.r * 2.6);
  glow.addColorStop(0, "rgba(255,255,255,0.95)");
  glow.addColorStop(0.45, b.haste ? "rgba(255, 214, 140, 0.4)" : "rgba(186, 226, 255, 0.38)");
  glow.addColorStop(1, "rgba(186, 226, 255, 0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, b.r * 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate(b.spin);
  ctx.fillStyle = "#f7fcff";
  ctx.beginPath();
  ctx.arc(0, 0, b.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = b.haste ? "#ffe1a4" : "#b7e2ff";
  ctx.beginPath();
  ctx.arc(-b.r * 0.25, -b.r * 0.25, b.r * 0.42, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawMote(ctx: CanvasRenderingContext2D, m: Mote): void {
  const glow = ctx.createRadialGradient(m.x, m.y, 1, m.x, m.y, m.r * 2.4);
  glow.addColorStop(0, "rgba(255, 80, 50, 0.9)");
  glow.addColorStop(1, "rgba(255, 40, 20, 0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(m.x, m.y, m.r * 2.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#140608";
  ctx.beginPath();
  ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ff4d38";
  ctx.beginPath();
  ctx.arc(m.x, m.y, m.r * 0.45, 0, Math.PI * 2);
  ctx.fill();
}

export function drawPickup(ctx: CanvasRenderingContext2D, p: Pickup, time: number): void {
  if (p.life < 2 && Math.sin(time * 16) > 0.2) return;
  ctx.save();
  ctx.translate(p.x, p.y);
  const pulse = 1 + Math.sin(time * 5) * 0.08;
  ctx.scale(pulse, pulse);
  if (p.kind === "heart") {
    ctx.fillStyle = "#d7f4ff";
    ctx.beginPath();
    ctx.moveTo(0, 8);
    ctx.lineTo(9, -2);
    ctx.lineTo(0, -10);
    ctx.lineTo(-9, -2);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#7ec8ea";
    ctx.lineWidth = 1.4;
    ctx.stroke();
  } else {
    ctx.strokeStyle = "#ffe1a2";
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 4);
      ctx.beginPath();
      ctx.moveTo(0, -9);
      ctx.lineTo(0, 9);
      ctx.stroke();
    }
  }
  ctx.restore();
}

export function drawNova(ctx: CanvasRenderingContext2D, n: Nova): void {
  const a = Math.max(0, 1 - n.r / 240);
  ctx.strokeStyle = `rgba(220, 248, 255, ${a})`;
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = `rgba(255,255,255,${a})`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(n.x, n.y, Math.max(0, n.r - 8), 0, Math.PI * 2);
  ctx.stroke();
}

export function drawParticles(ctx: CanvasRenderingContext2D, particles: Particle[]): void {
  for (const p of particles) {
    const a = Math.max(0, p.life / p.max);
    ctx.globalAlpha = a;
    ctx.fillStyle = p.color;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    if (p.kind === "shard") {
      ctx.beginPath();
      ctx.moveTo(p.size, 0);
      ctx.lineTo(0, p.size * 0.45);
      ctx.lineTo(-p.size * 0.7, 0);
      ctx.lineTo(0, -p.size * 0.45);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(0, 0, p.kind === "smoke" ? p.size * (1.4 - a * 0.4) : p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

export function drawFloaters(ctx: CanvasRenderingContext2D, floaters: Floater[]): void {
  ctx.textAlign = "center";
  ctx.font = "700 16px Outfit, system-ui, sans-serif";
  for (const f of floaters) {
    ctx.globalAlpha = Math.max(0, f.life / f.max);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
}

export function drawReticle(ctx: CanvasRenderingContext2D, x: number, y: number, time: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(time * 0.6);
  ctx.strokeStyle = "rgba(226, 246, 255, 0.85)";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(0, 0, 11, 0.4, Math.PI * 2 - 0.2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-16, 0);
  ctx.lineTo(-7, 0);
  ctx.moveTo(16, 0);
  ctx.lineTo(7, 0);
  ctx.moveTo(0, -16);
  ctx.lineTo(0, -7);
  ctx.moveTo(0, 16);
  ctx.lineTo(0, 7);
  ctx.stroke();
  ctx.restore();
}

export function drawVignette(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  hurt: number,
  low: boolean,
  flash: number,
  time: number,
): void {
  if (flash > 0) {
    ctx.fillStyle = `rgba(214, 244, 255, ${Math.min(0.28, flash)})`;
    ctx.fillRect(0, 0, w, h);
  }
  const edge = 0.38 + hurt * 0.25 + (low ? 0.08 + Math.sin(time * 6) * 0.06 : 0);
  const g = ctx.createRadialGradient(w / 2, h / 2, w * 0.28, w / 2, h / 2, w * 0.72);
  g.addColorStop(0, "rgba(0,0,0,0)");
  g.addColorStop(1, low ? `rgba(70, 10, 16, ${edge})` : `rgba(2, 6, 12, ${edge})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

export function drawTitleFoes(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  time: number,
): void {
  const narrow = w < 780;
  const specs: Array<{ x: number; y: number; kind: Demon["kind"]; r: number; phase: number }> = narrow
    ? [
        { x: w * 0.16, y: h * 0.12, kind: "imp", r: 16, phase: 0.4 },
        { x: w * 0.84, y: h * 0.13, kind: "brute", r: 24, phase: 1.7 },
        { x: w * 0.5, y: h * 0.08, kind: "wraith", r: 13, phase: 3.1 },
      ]
    : [
        { x: w * 0.5, y: h * 0.14, kind: "imp", r: 18, phase: 0.5 },
        { x: w * 0.9, y: h * 0.18, kind: "brute", r: 30, phase: 2.2 },
        { x: w * 0.62, y: h * 0.22, kind: "wraith", r: 15, phase: 4.1 },
      ];
  for (const s of specs) {
    const foe: Demon = {
      id: 0,
      kind: s.kind,
      x: s.x + Math.sin(time * 0.8 + s.phase) * 10,
      y: s.y + Math.cos(time * 0.6 + s.phase) * 8,
      vx: 0,
      vy: 0,
      hp: 3,
      maxHp: 3,
      r: s.r,
      hurt: 0,
      frost: 0,
      t: time + s.phase,
      phase: s.phase,
      spin: 1,
      facing: 0,
      mode: "seek",
      attackT: 1,
      telegraph: 0,
      lockX: 0,
      lockY: 0,
      step: 0,
      dead: false,
    };
    drawDemon(ctx, foe);
  }
}

function crystalHeart(ctx: CanvasRenderingContext2D, x: number, y: number, filled: boolean): void {
  ctx.beginPath();
  ctx.moveTo(x, y + 8);
  ctx.lineTo(x + 8, y);
  ctx.lineTo(x, y - 9);
  ctx.lineTo(x - 8, y);
  ctx.closePath();
  ctx.fillStyle = filled ? "#e7f7ff" : "rgba(231,247,255,0.12)";
  ctx.fill();
  ctx.strokeStyle = filled ? "#9fd4ef" : "rgba(190, 220, 236, 0.45)";
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

export function drawHud(ctx: CanvasRenderingContext2D, hud: HudModel, time: number): void {
  if (hud.mode === "title" || hud.mode === "over" || hud.mode === "victory") return;

  const font = "Outfit, system-ui, sans-serif";
  for (let i = 0; i < hud.maxHp; i++) crystalHeart(ctx, 28 + i * 26, 78, i < hud.hp);

  ctx.textAlign = "right";
  ctx.font = `600 22px ${font}`;
  ctx.fillStyle = "#f4fbff";
  ctx.fillText(hud.score.toLocaleString("en-US"), hud.cssW - 22, 46);
  if (hud.combo >= 2) {
    ctx.font = `700 15px ${font}`;
    ctx.fillStyle = "#9ee7ff";
    ctx.fillText(`x${hud.combo}`, hud.cssW - 22, 68);
  }

  ctx.textAlign = "center";
  ctx.font = `600 12px ${font}`;
  ctx.fillStyle = "#b7d4ea";
  ctx.fillText(`NIGHT ${hud.night}   ·   WAVE ${hud.wave}`, hud.cssW / 2, 34);
  ctx.font = `700 18px ${font}`;
  ctx.fillStyle = hud.host > 0 && hud.host <= 3 ? "#ffb4a4" : "#e8f6ff";
  ctx.fillText(hud.host > 0 ? `HOST ${hud.host}` : "SKY STILL", hud.cssW / 2, 58);

  let meterX = hud.cssW / 2;
  if (hud.touch && hud.cssW < 900) meterX = Math.min(meterX, hud.cssW * 0.42);
  const meterY = hud.cssH - 46;
  ctx.fillStyle = "rgba(8,16,28,0.45)";
  ctx.fillRect(meterX - 70, meterY - 8, 140, 10);
  const grad = ctx.createLinearGradient(meterX - 70, 0, meterX + 70, 0);
  grad.addColorStop(0, "#7ec8ea");
  grad.addColorStop(1, hud.frost >= 1 ? "#ffffff" : "#d7f4ff");
  ctx.fillStyle = grad;
  ctx.fillRect(meterX - 70, meterY - 8, 140 * Math.max(0, Math.min(1, hud.frost)), 10);
  ctx.strokeStyle = hud.frost >= 1 ? "#ffffff" : "rgba(190,230,255,0.4)";
  ctx.strokeRect(meterX - 70, meterY - 8, 140, 10);
  ctx.font = `700 11px ${font}`;
  ctx.fillStyle = hud.frost >= 1 ? "#ffffff" : "#c5e4f6";
  const ready = hud.frost >= 1;
  ctx.fillText(ready ? "NOVA READY" : hud.haste > 0 ? "SWIFT SNOW" : "NOVA", meterX, meterY + 18);
  if (ready) {
    ctx.globalAlpha = 0.35 + Math.sin(time * 8) * 0.25;
    ctx.strokeStyle = "#fff";
    ctx.strokeRect(meterX - 74, meterY - 12, 148, 18);
    ctx.globalAlpha = 1;
  }

  const dashX = meterX - 96;
  ctx.strokeStyle = "rgba(200,230,255,0.35)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(dashX, meterY - 2, 10, 0, Math.PI * 2);
  ctx.stroke();
  const readyDash = hud.dashCd <= 0;
  ctx.strokeStyle = readyDash ? "#e7f7ff" : "rgba(180,210,230,0.3)";
  ctx.beginPath();
  const sweep = readyDash ? Math.PI * 2 : Math.PI * 2 * (1 - hud.dashCd / DASH_COOLDOWN);
  ctx.arc(dashX, meterY - 2, 10, -Math.PI / 2, -Math.PI / 2 + sweep);
  ctx.stroke();

  if (hud.announce && hud.announce.life > 0) {
    const a = Math.min(1, hud.announce.life, 0.35) / 0.35;
    const fade = Math.min(1, a, hud.announce.life / 0.4);
    ctx.globalAlpha = Math.max(0, Math.min(1, fade));
    ctx.fillStyle = "rgba(6, 12, 22, 0.55)";
    const bw = Math.min(420, hud.cssW - 40);
    ctx.fillRect(hud.cssW / 2 - bw / 2, hud.cssH * 0.22, bw, 74);
    ctx.font = `700 28px Cinzel, Palatino, Georgia, serif`;
    ctx.fillStyle = "#f7fbff";
    ctx.fillText(hud.announce.title, hud.cssW / 2, hud.cssH * 0.22 + 34);
    ctx.font = `500 15px ${font}`;
    ctx.fillStyle = "#c5dfef";
    ctx.fillText(hud.announce.sub, hud.cssW / 2, hud.cssH * 0.22 + 58);
    ctx.globalAlpha = 1;
  }

  if (hud.mode === "play" && hud.tutorial > 0 && hud.wave === 1) {
    ctx.globalAlpha = Math.min(1, hud.tutorial);
    ctx.font = `600 15px ${font}`;
    ctx.fillStyle = "#e7f6ff";
    ctx.fillText("Hold to throw snow. Clear every demon.", hud.cssW / 2, hud.cssH * 0.72);
    ctx.globalAlpha = 1;
  }

  if (hud.stick) {
    ctx.strokeStyle = "rgba(210, 236, 255, 0.4)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(hud.stick.x, hud.stick.y, 48, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "rgba(236, 248, 255, 0.9)";
    ctx.beginPath();
    ctx.arc(hud.stick.x + hud.stick.dx, hud.stick.y + hud.stick.dy, 16, 0, Math.PI * 2);
    ctx.fill();
  }
}

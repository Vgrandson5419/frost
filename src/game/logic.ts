import type { DemonKind } from "./types.ts";

export const DASH_COOLDOWN = 1.05;

export function clamp(v: number, a: number, b: number): number {
  return Math.max(a, Math.min(b, v));
}

export function damp(current: number, target: number, speed: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-speed * dt));
}

export function wrapAngle(a: number): number {
  const tau = Math.PI * 2;
  let x = (a + Math.PI) % tau;
  if (x < 0) x += tau;
  return x - Math.PI;
}

export function planWave(wave: number): DemonKind[] {
  switch (wave) {
    case 1:
      return ["imp", "imp", "imp", "imp", "imp"];
    case 2:
      return ["imp", "imp", "imp", "imp", "imp", "imp", "brute"];
    case 3:
      return ["imp", "imp", "imp", "imp", "brute", "brute", "wraith"];
    case 4:
      return ["imp", "imp", "imp", "imp", "imp", "imp", "brute", "brute", "wraith", "wraith"];
    case 5:
      return ["boss", "imp", "imp", "wraith"];
    default:
      return ["imp", "imp", "imp", "imp", "imp"];
  }
}

export function demonRadius(kind: DemonKind): number {
  switch (kind) {
    case "imp":
      return 16;
    case "brute":
      return 28;
    case "wraith":
      return 15;
    case "boss":
      return 50;
  }
}

export function demonHp(kind: DemonKind, night: number): number {
  const n = Math.max(0, night - 1);
  switch (kind) {
    case "imp":
      return 1 + Math.floor(n / 2);
    case "brute":
      return 3 + n;
    case "wraith":
      return 2 + Math.floor(n / 2);
    case "boss":
      return 18 + n * 5;
  }
}

export function demonScore(kind: DemonKind): number {
  switch (kind) {
    case "imp":
      return 100;
    case "brute":
      return 250;
    case "wraith":
      return 160;
    case "boss":
      return 1000;
  }
}

export function nightSpeed(night: number): number {
  return 1 + Math.max(0, night - 1) * 0.1;
}

export function dropFor(kind: DemonKind, rng: number): "heart" | "haste" | null {
  if (kind === "imp") {
    if (rng < 0.08) return "heart";
    if (rng < 0.18) return "haste";
    return null;
  }
  if (kind === "brute") {
    if (rng < 0.22) return "heart";
    if (rng < 0.36) return "haste";
    return null;
  }
  if (kind === "wraith") {
    if (rng < 0.14) return "heart";
    if (rng < 0.26) return "haste";
    return null;
  }
  return rng < 0.5 ? "heart" : "haste";
}

/** Closest t in [0,1] if the segment passes within r of the circle. */
export function segmentHit(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  cx: number,
  cy: number,
  r: number,
): number | null {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const fx = x0 - cx;
  const fy = y0 - cy;
  const a = dx * dx + dy * dy;
  if (a < 1e-8) return fx * fx + fy * fy <= r * r ? 0 : null;
  const t = clamp(-(fx * dx + fy * dy) / a, 0, 1);
  const qx = fx + dx * t;
  const qy = fy + dy * t;
  return qx * qx + qy * qy <= r * r ? t : null;
}

export function circlesOverlap(
  x0: number,
  y0: number,
  r0: number,
  x1: number,
  y1: number,
  r1: number,
): boolean {
  const dx = x0 - x1;
  const dy = y0 - y1;
  const r = r0 + r1;
  return dx * dx + dy * dy <= r * r;
}

/** Staff grip and ice tip, matching the hero draw transform. */
export function staffEnds(
  x: number,
  y: number,
  aim: number,
  lean: number,
  face: number,
  time: number,
): { sx: number; sy: number; tx: number; ty: number } {
  const bob = Math.sin(time * 3.1) * 3.2;
  const lx = 18;
  const ly = -2;
  const flippedX = lx * face;
  const c = Math.cos(lean);
  const s = Math.sin(lean);
  const rx = flippedX * c - ly * s;
  const ry = flippedX * s + ly * c;
  const sx = x + rx;
  const sy = y + bob + ry;
  const len = 64;
  return {
    sx,
    sy,
    tx: sx + Math.cos(aim) * len,
    ty: sy + Math.sin(aim) * len,
  };
}

export function readInt(key: string): number {
  try {
    const n = Number(localStorage.getItem(key));
    if (!Number.isFinite(n) || n <= 0) return 0;
    return Math.min(Math.floor(n), 1_000_000_000);
  } catch {
    return 0;
  }
}

import type { DemonKind, Locomotion } from "./types.ts";

export const DASH_COOLDOWN = 1.05;
export const HUNT_ROUNDS = 5;
export const BOSS_WAVE = HUNT_ROUNDS + 1;
export const SUPER_KILLS = 10;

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

export function planWave(wave: number, level = 1): DemonKind[] {
  const extra = Math.max(0, Math.floor(level) - 1);
  if (wave >= BOSS_WAVE) {
    const escorts: DemonKind[] = ["imp", "imp", "imp", "imp", "wraith"];
    for (let i = 0; i < extra; i++) escorts.push(i % 2 === 0 ? "brute" : "imp");
    return ["boss", ...escorts];
  }
  const round = Math.min(Math.max(1, Math.floor(wave)), HUNT_ROUNDS);
  const count = 4 + round + extra;
  const list: DemonKind[] = [];
  for (let i = 0; i < count; i++) {
    if (round >= 2 && i === count - 1) list.push("brute");
    else if (round >= 3 && i === count - 2) list.push("wraith");
    else if (round >= 4 && i % 5 === 0) list.push("brute");
    else list.push("imp");
  }
  return list;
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

export const EYE = 1.62;

/** Flat camera axes. Yaw never changes, and neither vector has a vertical component. */
export function flatWish(yaw: number, forward: number, strafe: number): { x: number; z: number } {
  const fx = -Math.sin(yaw);
  const fz = -Math.cos(yaw);
  const rx = Math.cos(yaw);
  const rz = -Math.sin(yaw);
  return {
    x: fx * forward + rx * strafe,
    z: fz * forward + rz * strafe,
  };
}

export function stepLocomotion(current: Locomotion, toggle: boolean, landed: boolean): Locomotion {
  if (toggle) return current === "fly" ? "ground" : "fly";
  if (current === "fly" && landed) return "ground";
  return current;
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

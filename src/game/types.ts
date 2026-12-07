export type Mode = "title" | "play" | "break" | "pause" | "over" | "victory";

export type DemonKind = "imp" | "brute" | "wraith" | "boss";

export type DemonMode = "seek" | "tele" | "lunge" | "dash";

export interface Demon {
  id: number;
  kind: DemonKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  r: number;
  hurt: number;
  frost: number;
  t: number;
  phase: number;
  spin: number;
  facing: number;
  mode: DemonMode;
  attackT: number;
  telegraph: number;
  lockX: number;
  lockY: number;
  step: number;
  dead: boolean;
}

export interface Snowball {
  x: number;
  y: number;
  px: number;
  py: number;
  vx: number;
  vy: number;
  r: number;
  life: number;
  spin: number;
  haste: boolean;
}

export interface Mote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  r: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: string;
  rot: number;
  spin: number;
  kind: "spark" | "shard" | "smoke" | "puff";
}

export interface Floater {
  x: number;
  y: number;
  text: string;
  life: number;
  max: number;
  color: string;
}

export interface Pickup {
  kind: "heart" | "haste";
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
}

export interface Nova {
  x: number;
  y: number;
  r: number;
  hit: Set<number>;
}

export interface Ghost {
  x: number;
  y: number;
  aim: number;
  face: number;
  life: number;
}

export interface Player {
  x: number;
  y: number;
  vx: number;
  vy: number;
  aim: number;
  face: number;
  lean: number;
  hp: number;
  maxHp: number;
  invuln: number;
  hurt: number;
  frost: number;
  fireCd: number;
  dashT: number;
  dashCd: number;
  haste: number;
  flash: number;
  downed: boolean;
  ghosts: Ghost[];
}

export interface Announce {
  title: string;
  sub: string;
  life: number;
}

export interface Flake {
  u: number;
  v: number;
  z: number;
  sp: number;
  drift: number;
}

export interface Metrics {
  cssW: number;
  cssH: number;
  dpr: number;
  scale: number;
  viewW: number;
  viewH: number;
}

export interface StickVisual {
  x: number;
  y: number;
  dx: number;
  dy: number;
}

export interface HudModel {
  cssW: number;
  cssH: number;
  hp: number;
  maxHp: number;
  score: number;
  combo: number;
  night: number;
  wave: number;
  host: number;
  frost: number;
  haste: number;
  dashCd: number;
  announce: Announce | null;
  tutorial: number;
  hurt: number;
  mode: Mode;
  stick: StickVisual | null;
  touch: boolean;
}

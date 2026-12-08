import type { HeroId } from "./heroes.ts";

export type Mode = "title" | "play" | "break" | "pause" | "over" | "victory";

export type DemonKind = "imp" | "brute" | "wraith" | "boss";

export type DemonMode = "seek" | "dash";

export interface Demon {
  id: number;
  kind: DemonKind;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  hp: number;
  maxHp: number;
  r: number;
  hurt: number;
  frost: number;
  t: number;
  phase: number;
  mode: DemonMode;
  attackT: number;
  step: number;
  dead: boolean;
}

export interface Snowball {
  x: number;
  y: number;
  z: number;
  px: number;
  py: number;
  pz: number;
  vx: number;
  vy: number;
  vz: number;
  r: number;
  life: number;
  hero?: HeroId;
}

export interface AllyPose {
  id: HeroId;
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export interface Mote {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  r: number;
  life: number;
}

export interface Spark {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  max: number;
  color: number;
  shard: boolean;
}

export interface Floater {
  id: number;
  x: number;
  y: number;
  z: number;
  text: string;
  life: number;
  max: number;
  color: string;
}

export interface Pickup {
  id: number;
  kind: "heart" | "haste";
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
}

export interface Nova {
  x: number;
  y: number;
  z: number;
  r: number;
  max: number;
  life: number;
  hit: Set<number>;
}

export interface Player {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  pitch: number;
  hp: number;
  maxHp: number;
  invuln: number;
  hurt: number;
  frost: number;
  fireCd: number;
  dashT: number;
  dashCd: number;
  haste: number;
  downed: boolean;
}

export interface Announce {
  title: string;
  sub: string;
  life: number;
}

export interface Metrics {
  cssW: number;
  cssH: number;
  dpr: number;
}

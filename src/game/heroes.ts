export type HeroId = "soren" | "calder" | "vesper" | "hunter";

export interface Hero {
  id: HeroId;
  name: string;
  role: string;
  blurb: string;
  ball: number;
  ballEmit: number;
  glow: number;
  nova: number;
  burst: number;
  trail: number;
  ink: string;
}

export const HERO_IDS: readonly HeroId[] = ["soren", "calder", "vesper", "hunter"];

/** Original hunters. Their silhouettes follow the three references: silver hair and a crook, a gold dust weaver, and a pale warden between two steeds. */
export const HEROES: Record<HeroId, Hero> = {
  soren: {
    id: "soren",
    name: "Jake Frost",
    role: "Frost wanderer",
    blurb: "Silver and glacier blue. A crooked staff packs the wind into snow.",
    ball: 0xf7fbff,
    ballEmit: 0xd4f1ff,
    glow: 0xc5f0ff,
    nova: 0xd7f4ff,
    burst: 0xe7f6ff,
    trail: 0xf4fbff,
    ink: "#d7f4ff",
  },
  calder: {
    id: "calder",
    name: "Sandy",
    role: "Sand weaver",
    blurb: "Gold and ochre, wrapped in living dust.",
    ball: 0xffd56a,
    ballEmit: 0xff8a1e,
    glow: 0xffc14a,
    nova: 0xffe3a1,
    burst: 0xffd27a,
    trail: 0xffe08a,
    ink: "#ffe1a4",
  },
  vesper: {
    id: "vesper",
    name: "Pitch Black",
    role: "Night warden",
    blurb: "Pale, in a black coat, with two steeds and shards of night.",
    ball: 0x2a2148,
    ballEmit: 0xb388ff,
    glow: 0xc4b5fd,
    nova: 0xd4c6ff,
    burst: 0xb9a6ff,
    trail: 0xd2c4ff,
    ink: "#e4d8ff",
  },
  hunter: {
    id: "hunter",
    name: "Fortnite Hunter",
    role: "Rare",
    blurb: "A Fortnite outfit, worn on the night hunt.",
    ball: 0x1d4e89,
    ballEmit: 0x4aa3ff,
    glow: 0x4aa3ff,
    nova: 0x4aa3ff,
    burst: 0x1d4e89,
    trail: 0x4aa3ff,
    ink: "#4aa3ff",
  },
};

const HERO_KEY = "iceman-hero";

export function isHeroId(value: string | undefined): value is HeroId {
  return value === "soren" || value === "calder" || value === "vesper" || value === "hunter";
}

export function loadHero(): HeroId {
  try {
    const saved = localStorage.getItem(HERO_KEY);
    if (typeof saved === "string" && isHeroId(saved)) return saved;
  } catch {
    /* storage can be blocked */
  }
  return "soren";
}

export function saveHero(id: HeroId): void {
  try {
    localStorage.setItem(HERO_KEY, id);
  } catch {
    /* ignore */
  }
}

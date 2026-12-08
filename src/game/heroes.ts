export type HeroId = "soren" | "calder" | "vesper";

export interface Hero {
  id: HeroId;
  name: string;
  role: string;
  blurb: string;
  meter: string;
  ball: number;
  ballEmit: number;
  glow: number;
  nova: number;
  burst: number;
  trail: number;
  ink: string;
}

export const HERO_IDS: readonly HeroId[] = ["soren", "calder", "vesper"];

/** Original hunters. Their silhouettes follow the three references: silver hair and a crook, a gold dust weaver, and a pale warden between two steeds. */
export const HEROES: Record<HeroId, Hero> = {
  soren: {
    id: "soren",
    name: "Soren",
    role: "Frost wanderer",
    blurb: "Silver hair, a glacier-blue hoodie, and a crooked staff that packs the wind into snow.",
    meter: "Snow",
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
    name: "Calder",
    role: "Sand weaver",
    blurb: "Short and fierce. Spiked gold hair, an ochre cloak, and ribbons of living dust.",
    meter: "Dust",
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
    name: "Vesper",
    role: "Night warden",
    blurb: "Tall and pale in a black coat, with two spectral steeds. He throws shards of night.",
    meter: "Night",
    ball: 0x2a2148,
    ballEmit: 0xb388ff,
    glow: 0xc4b5fd,
    nova: 0xd4c6ff,
    burst: 0xb9a6ff,
    trail: 0xd2c4ff,
    ink: "#e4d8ff",
  },
};

const HERO_KEY = "iceman-hero";

export function isHeroId(value: string | undefined): value is HeroId {
  return value === "soren" || value === "calder" || value === "vesper";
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

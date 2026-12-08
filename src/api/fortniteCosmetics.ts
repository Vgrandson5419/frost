export interface FortniteVariantOption {
  tag: string;
  name: string;
  image: string;
}

export interface FortniteVariant {
  channel: string;
  type: string;
  options: FortniteVariantOption[];
}

export interface FortniteRarity {
  value: string;
  displayValue: string;
}

export interface FortniteCosmetic {
  id: string;
  name: string;
  description: string;
  rarity: FortniteRarity;
  icon: string;
  variants: FortniteVariant[];
}

export interface HunterTheme extends FortniteCosmetic {
  cloth: number;
  accent: number;
  ink: string;
}

export interface ThemeStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface ThemeFetch {
  (input: string): Promise<{ ok: boolean; json: () => Promise<unknown> }>;
}

/** Public outfit ids. Reroll walks this list; the game fetches only the one on screen. */
export const OUTFIT_IDS: readonly string[] = [
  "CID_028_Athena_Commando_F",
  "CID_017_Athena_Commando_M",
  "CID_052_Athena_Commando_F_PSBlue",
  "CID_175_Athena_Commando_M_Celestial",
  "CID_313_Athena_Commando_M_KpopFashion",
  "CID_084_Athena_Commando_M_Assassin",
];

export const CACHE_KEY = "iceman-fortnite-cosmetic";
export const FALLBACK_ACCENT = 0x4aa3ff;

const SEARCH = "https://fortnite-api.com/v2/cosmetics/br/search";

const RARITY_ACCENT: Record<string, number> = {
  common: 0xb7c6d4,
  uncommon: 0x7dcea0,
  rare: 0x4aa3ff,
  epic: 0xc4b5fd,
  legendary: 0xffd56a,
  mythic: 0xf5c16c,
};

let memory: HunterTheme | null = null;

export function resetHunterCache(): void {
  memory = null;
}

export function rarityAccent(value: string): number {
  return RARITY_ACCENT[value] ?? FALLBACK_ACCENT;
}

export function nextId(ids: readonly string[], current: string): string {
  if (ids.length === 0) return current;
  const index = ids.indexOf(current);
  return ids[(index + 1) % ids.length] ?? ids[0] ?? current;
}

export function parseCosmetic(payload: unknown): FortniteCosmetic | null {
  if (!payload || typeof payload !== "object") return null;
  const data = (payload as { data?: unknown }).data;
  if (!data || typeof data !== "object") return null;
  const row = data as Record<string, unknown>;
  if (typeof row.id !== "string" || row.id.length === 0) return null;
  if (typeof row.name !== "string" || row.name.length === 0) return null;
  const images = row.images;
  const icon = images && typeof images === "object" ? (images as { icon?: unknown }).icon : null;
  if (typeof icon !== "string" || icon.length === 0) return null;
  const rarity = row.rarity;
  if (!rarity || typeof rarity !== "object") return null;
  const rarityRow = rarity as { value?: unknown; displayValue?: unknown };
  if (typeof rarityRow.value !== "string" || typeof rarityRow.displayValue !== "string") return null;
  const description = typeof row.description === "string" ? row.description : "";
  return {
    id: row.id,
    name: row.name,
    description,
    rarity: { value: rarityRow.value, displayValue: rarityRow.displayValue },
    icon,
    variants: readVariants(row.variants),
  };
}

export function themeFrom(cosmetic: FortniteCosmetic, sampled: number | null): HunterTheme {
  const accent = rarityAccent(cosmetic.rarity.value);
  const cloth = sampled == null ? darken(accent) : sampled;
  return {
    ...cosmetic,
    cloth,
    accent,
    ink: hexCss(accent),
  };
}

export const FALLBACK_THEME: HunterTheme = {
  id: "fortnite-hunter",
  name: "Fortnite Hunter",
  description: "A Fortnite outfit, worn on the night hunt.",
  rarity: { value: "rare", displayValue: "Rare" },
  icon: "",
  variants: [],
  cloth: darken(FALLBACK_ACCENT),
  accent: FALLBACK_ACCENT,
  ink: hexCss(FALLBACK_ACCENT),
};

export function sampleCloth(pixels: Uint8ClampedArray, width: number, height: number): number | null {
  if (width < 1 || height < 1 || pixels.length < width * height * 4) return null;
  const x0 = Math.floor(width * 0.3);
  const x1 = Math.max(x0 + 1, Math.ceil(width * 0.7));
  const y0 = Math.floor(height * 0.3);
  const y1 = Math.max(y0 + 1, Math.ceil(height * 0.7));
  let r = 0;
  let g = 0;
  let b = 0;
  let n = 0;
  for (let y = y0; y < y1 && y < height; y++) {
    for (let x = x0; x < x1 && x < width; x++) {
      const i = (y * width + x) * 4;
      const alpha = pixels[i + 3] ?? 0;
      if (alpha < 128) continue;
      r += pixels[i] ?? 0;
      g += pixels[i + 1] ?? 0;
      b += pixels[i + 2] ?? 0;
      n += 1;
    }
  }
  if (n === 0) return null;
  return (Math.round(r / n) << 16) | (Math.round(g / n) << 8) | Math.round(b / n);
}

export function cachedOutfitId(storage: ThemeStore | null): string | null {
  const theme = readTheme(storage);
  if (!theme || theme.id === FALLBACK_THEME.id) return null;
  return theme.id;
}

export async function loadHunterTheme(opts: {
  fetch: ThemeFetch;
  storage: ThemeStore | null;
  id: string;
}): Promise<HunterTheme> {
  const stored = readTheme(opts.storage);
  if (stored && stored.id === opts.id) return stored;
  try {
    const response = await opts.fetch(`${SEARCH}?language=en&id=${encodeURIComponent(opts.id)}`);
    if (!response.ok) throw new Error("status");
    const cosmetic = parseCosmetic(await response.json());
    if (!cosmetic) throw new Error("parse");
    const theme = themeFrom(cosmetic, null);
    memory = theme;
    try {
      opts.storage?.setItem(CACHE_KEY, JSON.stringify(theme));
    } catch {
      /* storage can be blocked */
    }
    return theme;
  } catch {
    if (stored) return stored;
    return FALLBACK_THEME;
  }
}

function readTheme(storage: ThemeStore | null): HunterTheme | null {
  if (memory) return memory;
  if (!storage) return null;
  try {
    const raw = storage.getItem(CACHE_KEY);
    if (!raw) return null;
    const theme = parseTheme(JSON.parse(raw) as unknown);
    if (theme) memory = theme;
    return theme;
  } catch {
    return null;
  }
}

function parseTheme(value: unknown): HunterTheme | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  if (typeof row.id !== "string" || typeof row.name !== "string" || typeof row.description !== "string") return null;
  if (typeof row.icon !== "string" || typeof row.ink !== "string") return null;
  if (typeof row.cloth !== "number" || typeof row.accent !== "number") return null;
  const rarity = row.rarity;
  if (!rarity || typeof rarity !== "object") return null;
  const rarityRow = rarity as { value?: unknown; displayValue?: unknown };
  if (typeof rarityRow.value !== "string" || typeof rarityRow.displayValue !== "string") return null;
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    rarity: { value: rarityRow.value, displayValue: rarityRow.displayValue },
    icon: row.icon,
    variants: readVariants(row.variants),
    cloth: row.cloth,
    accent: row.accent,
    ink: row.ink,
  };
}

function readVariants(value: unknown): FortniteVariant[] {
  if (!Array.isArray(value)) return [];
  const variants: FortniteVariant[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== "object") continue;
    const row = entry as { channel?: unknown; type?: unknown; options?: unknown };
    if (typeof row.channel !== "string" || typeof row.type !== "string" || !Array.isArray(row.options)) continue;
    const options: FortniteVariantOption[] = [];
    for (const option of row.options) {
      if (!option || typeof option !== "object") continue;
      const item = option as { tag?: unknown; name?: unknown; image?: unknown };
      if (typeof item.tag !== "string" || typeof item.name !== "string" || typeof item.image !== "string") continue;
      options.push({ tag: item.tag, name: item.name, image: item.image });
    }
    variants.push({ channel: row.channel, type: row.type, options });
  }
  return variants;
}

function darken(hex: number): number {
  const r = Math.round(((hex >> 16) & 255) * 0.45);
  const g = Math.round(((hex >> 8) & 255) * 0.45);
  const b = Math.round((hex & 255) * 0.45);
  return (r << 16) | (g << 8) | b;
}

function hexCss(hex: number): string {
  return `#${hex.toString(16).padStart(6, "0")}`;
}

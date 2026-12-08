import assert from "node:assert/strict";
import {
  CACHE_KEY,
  FALLBACK_ACCENT,
  FALLBACK_THEME,
  OUTFIT_IDS,
  loadHunterTheme,
  nextId,
  parseCosmetic,
  rarityAccent,
  resetHunterCache,
  type ThemeStore,
} from "../src/api/fortniteCosmetics.ts";

const raider = {
  status: 200,
  data: {
    id: "CID_028_Athena_Commando_F",
    name: "Renegade Raider",
    description: "Rare renegade raider outfit.",
    rarity: { value: "rare", displayValue: "Rare" },
    images: { icon: "https://fortnite-api.com/images/cosmetics/br/cid_028_athena_commando_f/icon.png" },
    variants: [
      {
        channel: "Material",
        type: "STYLE",
        options: [
          { tag: "Mat1", name: "DEFAULT", image: "https://fortnite-api.com/images/cosmetics/br/cid_028_athena_commando_f/variants/material/mat1.png" },
        ],
      },
    ],
  },
};

const parsed = parseCosmetic(raider);
assert.ok(parsed);
assert.equal(parsed.id, "CID_028_Athena_Commando_F");
assert.equal(parsed.name, "Renegade Raider");
assert.equal(parsed.description, "Rare renegade raider outfit.");
assert.equal(parsed.rarity.displayValue, "Rare");
assert.equal(parsed.icon, raider.data.images.icon);
assert.equal(parsed.variants[0]?.options[0]?.name, "DEFAULT");

assert.equal(parseCosmetic({}), null);
assert.equal(parseCosmetic({ data: { id: "x", name: "No icon", rarity: { value: "rare", displayValue: "Rare" } } }), null);

assert.equal(nextId(OUTFIT_IDS, OUTFIT_IDS[0] ?? ""), OUTFIT_IDS[1]);
assert.equal(nextId(OUTFIT_IDS, OUTFIT_IDS[OUTFIT_IDS.length - 1] ?? ""), OUTFIT_IDS[0]);
assert.equal(nextId(OUTFIT_IDS, "missing"), OUTFIT_IDS[0]);

assert.equal(rarityAccent("legendary"), 0xffd56a);
assert.equal(rarityAccent("not-a-rarity"), FALLBACK_ACCENT);

function memoryStore(): ThemeStore & { dump: Map<string, string> } {
  const dump = new Map<string, string>();
  return {
    dump,
    getItem: (key) => dump.get(key) ?? null,
    setItem: (key, value) => {
      dump.set(key, value);
    },
  };
}

const store = memoryStore();
resetHunterCache();
const offline = await loadHunterTheme({
  fetch: async () => {
    throw new Error("offline");
  },
  storage: store,
  id: OUTFIT_IDS[0] ?? "",
});
assert.equal(offline.name, "Fortnite Hunter");
assert.equal(offline.accent, FALLBACK_THEME.accent);
assert.equal(store.dump.size, 0);

resetHunterCache();
let fetches = 0;
const saved = await loadHunterTheme({
  fetch: async () => {
    fetches += 1;
    return { ok: true, json: async () => raider };
  },
  storage: store,
  id: "CID_028_Athena_Commando_F",
});
assert.equal(saved.name, "Renegade Raider");
assert.equal(fetches, 1);
assert.ok(store.dump.get(CACHE_KEY)?.includes("Renegade Raider"));

const again = await loadHunterTheme({
  fetch: async () => {
    fetches += 1;
    throw new Error("rate limited");
  },
  storage: store,
  id: "CID_017_Athena_Commando_M",
});
assert.equal(again.name, "Renegade Raider");
assert.equal(fetches, 2);

const cached = await loadHunterTheme({
  fetch: async () => {
    fetches += 1;
    throw new Error("should not fetch");
  },
  storage: store,
  id: "CID_028_Athena_Commando_F",
});
assert.equal(cached.id, "CID_028_Athena_Commando_F");
assert.equal(fetches, 2);

console.log("fortnite cosmetics ok");

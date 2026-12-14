import { describe, expect, it } from "vitest";
import { createCosmeticService } from "../../../server/services/cosmeticService.js";
import { createGachaService } from "../../../server/services/gachaService.js";
import { getGachaOnlyLegendaryIds } from "../../../server/services/shopExclusives.js";

function createFakeDb({ cosmetics, ownedIds = [], packs, packItems }) {
  const rpcCalls = [];
  const fromCalls = [];
  const makeQuery = (table) => {
    const filters = [];
    const run = async () => {
      fromCalls.push(table);
      let rows = [];
      if (table === "gacha_packs") rows = packs;
      else if (table === "gacha_pack_items") rows = packItems;
      else if (table === "cosmetics") rows = cosmetics;
      else if (table === "user_cosmetics") rows = ownedIds.map((id) => ({ user_id: "u1", cosmetic_id: id }));
      else if (table === "gacha_pity") rows = [];

      for (const fn of filters) rows = rows.filter(fn);
      return { data: rows, error: null };
    };
    const q = {
      select: () => q,
      eq: (col, val) => { filters.push((r) => r[col] === val); return q; },
      in: (col, vals) => { filters.push((r) => vals.includes(r[col])); return q; },
      order: () => q,
      maybeSingle: async () => {
        const res = await run();
        return { data: res.data[0] ?? null, error: null };
      },
      then: (resolve, reject) => run().then(resolve, reject),
    };
    return q;
  };

  return {
    rpcCalls,
    fromCalls,
    from: (table) => makeQuery(table),
    storage: {
      from: () => ({
        getPublicUrl: (path) => ({ data: { publicUrl: `https://cdn.test/${path}` } }),
      }),
    },
    rpc: async (name, args) => {
      rpcCalls.push({ name, args });
      return { data: 500, error: null };
    },
  };
}

const sampleCosmetics = [
  { id: "leg-1", slug: "alpha-legend", name: "Alpha Legend", type: "avatar", rarity: "legendary", image_path: "cosmetics/a.png", is_active: true, is_free: false, price: 1000 },
  { id: "leg-2", slug: "beta-legend", name: "Beta Legend", type: "banner", rarity: "legendary", image_path: "cosmetics/b.png", is_active: true, is_free: false, price: 1000 },
  { id: "leg-3", slug: "gamma-legend", name: "Gamma Legend", type: "board", rarity: "legendary", image_path: "cosmetics/c.png", is_active: true, is_free: false, price: 1000 },
  { id: "leg-4", slug: "delta-legend", name: "Delta Legend", type: "card_back", rarity: "legendary", image_path: "cosmetics/d.png", is_active: true, is_free: false, price: 1000 },
  { id: "epic-1", slug: "echo-epic", name: "Echo Epic", type: "banner", rarity: "epic", image_path: "cosmetics/e.png", is_active: true, is_free: false, price: 500 },
  { id: "common-1", slug: "foxtrot-common", name: "Foxtrot Common", type: "avatar", rarity: "common", image_path: "cosmetics/f.png", is_active: true, is_free: false, price: 100 },
];

const packs = [{ id: "p1", slug: "standard", name: "Standard", kind: "standard", description: "", art_path: "", cost: 100, starts_at: null, ends_at: null, is_active: true, sort_order: 0 }];
const packItems = sampleCosmetics.map((c) => ({ pack_id: "p1", cosmetic_id: c.id, is_featured: false }));

describe("store vs gacha-only legendaries", () => {
  it("excludes half of individually buyable legendaries from the store while keeping them in gacha", async () => {
    const db = createFakeDb({ cosmetics: sampleCosmetics, packs, packItems });
    const cosmeticService = createCosmeticService(db);
    const gachaService = createGachaService(db);

    const exclusiveIds = getGachaOnlyLegendaryIds(sampleCosmetics);
    expect(exclusiveIds.size).toBe(2);

    const shopItems = await cosmeticService.listShop("u1");
    const shopLegendaries = shopItems.filter((item) => item.rarity === "legendary");
    expect(shopLegendaries).toHaveLength(2);
    for (const item of shopLegendaries) {
      expect(exclusiveIds.has(item.id)).toBe(false);
    }
    expect(shopItems.some((item) => item.id === "epic-1")).toBe(true);
    expect(shopItems.some((item) => item.id === "common-1")).toBe(true);

    const [pack] = await gachaService.listPacks("u1");
    const packLegendaries = pack.items.filter((item) => item.rarity === "legendary");
    expect(packLegendaries).toHaveLength(4);
    expect(packLegendaries.filter((item) => item.gachaOnly)).toHaveLength(2);
    expect(packLegendaries.filter((item) => !item.gachaOnly)).toHaveLength(2);
  });

  it("rejects direct shop purchase of a gacha-only legendary and allows buyable legendaries", async () => {
    const db = createFakeDb({ cosmetics: sampleCosmetics, packs, packItems });
    const cosmeticService = createCosmeticService(db);
    const exclusiveIds = [...getGachaOnlyLegendaryIds(sampleCosmetics)];
    const buyableLegendary = sampleCosmetics.find((c) => c.rarity === "legendary" && !exclusiveIds.includes(c.id));

    await expect(cosmeticService.purchase("u1", exclusiveIds[0])).rejects.toThrow(/only available in Gacha/i);
    expect(db.rpcCalls).toHaveLength(0);

    const result = await cosmeticService.purchase("u1", buyableLegendary.id);
    expect(result).toEqual({ pointsBalance: 500 });
    expect(db.rpcCalls).toHaveLength(1);
  });

  it("reuses cached shop and gacha catalogs across repeated calls", async () => {
    const db = createFakeDb({ cosmetics: sampleCosmetics, ownedIds: ["epic-1"], packs, packItems });
    const cosmeticService = createCosmeticService(db);
    const gachaService = createGachaService(db);

    await cosmeticService.listShop("u1");
    const afterFirstShop = db.fromCalls.length;
    await cosmeticService.listShop("u2");
    expect(db.fromCalls.slice(afterFirstShop)).toEqual(["user_cosmetics"]);

    db.fromCalls.length = 0;
    await gachaService.listPacks("u1");
    const afterFirstPacks = db.fromCalls.length;
    await gachaService.listPacks("u2");
    expect(db.fromCalls.slice(afterFirstPacks)).toEqual(["gacha_pity"]);
  });
});

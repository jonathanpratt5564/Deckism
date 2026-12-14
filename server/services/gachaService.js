// Gacha packs: listing the open packs and opening 1 or 10 cards.
// The roll rules live in gachaOdds.js; this file loads and saves everything around them.
// The database client is passed in so tests can use a fake one.
import {
  rollPack,
  rarityChances,
  PITY_LIMIT,
  FEATURED_RATE,
  PULL_SIZES,
} from "./gachaOdds.js";
import { getGachaOnlyLegendaryIds } from "./shopExclusives.js";

const PACK_COLUMNS =
  "id, slug, name, kind, description, art_path, cost, starts_at, ends_at, is_active, sort_order";
const COSMETIC_COLUMNS = "id, slug, name, type, rarity, image_path, is_free";
const MAX_SAVE_ATTEMPTS = 3;

function httpError(message, status) {
  const error = new Error(message);
  error.status = status;
  return error;
}

// A pack is open if it's switched on and today is between its start and end dates.
function isOpen(pack, now) {
  if (!pack.is_active) return false;
  if (pack.starts_at && new Date(pack.starts_at) > now) return false;
  if (pack.ends_at && new Date(pack.ends_at) <= now) return false;
  return true;
}

export function createGachaService(
  database,
  { random = Math.random, now = () => new Date() } = {},
) {
  // Turn a storage path like "cosmetics/banners/x.png" into a URL the browser can load.
  function imageUrl(path) {
    const storagePath = (path ?? "").replace(/^cosmetics\//, "");
    if (!storagePath) return "";
    const { data } = database.storage
      .from("cosmetics")
      .getPublicUrl(storagePath);
    return data?.publicUrl ?? "";
  }

  // Every item in the given packs, with its cosmetic's details.
  async function loadItems(packIds) {
    if (packIds.length === 0) return [];
    const { data: links, error } = await database
      .from("gacha_pack_items")
      .select("pack_id, cosmetic_id, is_featured")
      .in("pack_id", packIds);
    if (error) throw new Error(`Could not load pack items: ${error.message}`);

    const cosmeticIds = [
      ...new Set((links ?? []).map((link) => link.cosmetic_id)),
    ];
    if (cosmeticIds.length === 0) return [];
    const { data: cosmetics, error: cosmeticsError } = await database
      .from("cosmetics")
      .select(COSMETIC_COLUMNS)
      .in("id", cosmeticIds)
      .eq("is_active", true);
    if (cosmeticsError)
      throw new Error(`Could not load cosmetics: ${cosmeticsError.message}`);

    const gachaOnlyIds = getGachaOnlyLegendaryIds(
      (cosmetics ?? []).filter((row) => !row.is_free),
    );
    return (links ?? [])
      .map((link) => {
        const cosmetic = (cosmetics ?? []).find(
          (row) => row.id === link.cosmetic_id,
        );
        if (!cosmetic) return null; // switched off or deleted
        return {
          packId: link.pack_id,
          id: cosmetic.id,
          slug: cosmetic.slug,
          name: cosmetic.name,
          type: cosmetic.type,
          rarity: cosmetic.rarity ?? "common",
          imageUrl: imageUrl(cosmetic.image_path),
          isFeatured: Boolean(link.is_featured),
          gachaOnly: gachaOnlyIds.has(cosmetic.id),
        };
      })
      .filter(Boolean);
  }

  async function loadPity(userId, packIds) {
    if (packIds.length === 0) return [];
    const { data, error } = await database
      .from("gacha_pity")
      .select("pack_id, pity, guaranteed_featured, version")
      .eq("user_id", userId)
      .in("pack_id", packIds);
    if (error) throw new Error(`Could not load pity: ${error.message}`);
    return data ?? [];
  }

  // What the page shows about one pack.
  function describePack(pack, items, pityRow) {
    const packItems = items
      .filter((item) => item.packId === pack.id)
      .map(({ packId, ...item }) => item);
    return {
      id: pack.id,
      slug: pack.slug,
      name: pack.name,
      kind: pack.kind,
      description: pack.description ?? "",
      artUrl: imageUrl(pack.art_path),
      cost: pack.cost ?? 0,
      endsAt: pack.ends_at,
      items: packItems,
      odds: rarityChances(packItems),
      featuredRate:
        pack.kind === "featured" && packItems.some((item) => item.isFeatured)
          ? FEATURED_RATE
          : null,
      pity: {
        count: pityRow?.pity ?? 0,
        limit: PITY_LIMIT,
        guaranteedFeatured: Boolean(pityRow?.guaranteed_featured),
      },
      pullSizes: PULL_SIZES,
    };
  }

  // Save the player's new pity. `version` makes sure nobody else changed it since we read it.
  async function savePity(userId, packId, previous, next) {
    if (!previous) {
      const { error } = await database.from("gacha_pity").insert({
        user_id: userId,
        pack_id: packId,
        pity: next.pity,
        guaranteed_featured: next.guaranteedFeatured,
        version: 1,
      });
      if (error?.code === "23505") return false; // another roll created it first
      if (error) throw new Error(`Could not save pity: ${error.message}`);
      return true;
    }
    const { data, error } = await database
      .from("gacha_pity")
      .update({
        pity: next.pity,
        guaranteed_featured: next.guaranteedFeatured,
        version: previous.version + 1,
        updated_at: now().toISOString(),
      })
      .eq("user_id", userId)
      .eq("pack_id", packId)
      .eq("version", previous.version)
      .select("pack_id");
    if (error) throw new Error(`Could not save pity: ${error.message}`);
    return (data ?? []).length > 0;
  }

  const PACK_CATALOG_CACHE_TTL_MS = 30_000;
  let packCatalogCache = null;
  let packCatalogInFlight = null;

  async function loadPackCatalog(nowMs) {
    if (
      packCatalogCache &&
      nowMs >= packCatalogCache.loadedAtMs &&
      nowMs - packCatalogCache.loadedAtMs < PACK_CATALOG_CACHE_TTL_MS
    ) {
      return packCatalogCache;
    }
    if (packCatalogInFlight) return packCatalogInFlight;
    packCatalogInFlight = (async () => {
      const { data: packs, error } = await database
        .from("gacha_packs")
        .select(PACK_COLUMNS)
        .eq("is_active", true);
      if (error) throw new Error(`Could not load packs: ${error.message}`);
      const activePacks = packs ?? [];
      const items = await loadItems(activePacks.map((pack) => pack.id));
      packCatalogCache = { loadedAtMs: nowMs, packs: activePacks, items };
      return packCatalogCache;
    })().finally(() => {
      packCatalogInFlight = null;
    });
    return packCatalogInFlight;
  }

  return {
    // All packs that are open right now and have at least one prize, with this player's pity.
    async listPacks(userId) {
      const currentNow = now();
      const { packs, items } = await loadPackCatalog(currentNow.getTime());
      const open = packs.filter((pack) => isOpen(pack, currentNow));
      const ids = open.map((pack) => pack.id);
      const pityRows = await loadPity(userId, ids);

      return open
        .map((pack) =>
          describePack(
            pack,
            items,
            pityRows.find((row) => row.pack_id === pack.id),
          ),
        )
        .filter((pack) => pack.items.length > 0)
        .sort((a, b) => {
          const order = (pack) =>
            open.find((row) => row.id === pack.id)?.sort_order ?? 0;
          return order(a) - order(b) || a.name.localeCompare(b.name);
        });
    },

    // Open 1 or 10 cards from a pack. New cosmetics go straight to the player's inventory.
    async openPack(userId, packId, count) {
      if (!PULL_SIZES.includes(count))
        throw httpError("You can open 1 or 10 cards at a time.", 400);
      if (typeof packId !== "string" || !packId)
        throw httpError("Choose a pack.", 400);

      const { data: pack, error } = await database
        .from("gacha_packs")
        .select(PACK_COLUMNS)
        .eq("id", packId)
        .maybeSingle();
      if (error) throw new Error(`Could not load pack: ${error.message}`);
      if (!pack || !isOpen(pack, now()))
        throw httpError("This pack isn't available right now.", 404);
      if ((pack.cost ?? 0) > 0)
        throw httpError("Paid packs aren't set up yet.", 501);

      const items = (await loadItems([pack.id])).map(
        ({ packId: _ignored, ...item }) => item,
      );
      if (items.length === 0)
        throw httpError("This pack has no prizes right now.", 503);

      // Roll and save pity. If another roll for the same player saved in between, start over
      // with the fresh pity so no card is ever counted twice.
      let result = null;
      for (
        let attempt = 0;
        attempt < MAX_SAVE_ATTEMPTS && !result;
        attempt += 1
      ) {
        const [row] = await loadPity(userId, [pack.id]);
        const state = {
          pity: row?.pity ?? 0,
          guaranteedFeatured: Boolean(row?.guaranteed_featured),
        };
        const rolled = rollPack({
          items,
          count,
          state,
          featuredPack: pack.kind === "featured",
          random,
        });
        if (await savePity(userId, pack.id, row, rolled.state)) result = rolled;
      }
      if (!result)
        throw httpError("Too many packs opened at once. Try again.", 409);

      // Work out which cards are new. A second copy in the same pull counts as a duplicate.
      const ids = [...new Set(result.cards.map((card) => card.item.id))];
      const { data: ownedRows, error: ownedError } = await database
        .from("user_cosmetics")
        .select("cosmetic_id")
        .eq("user_id", userId)
        .in("cosmetic_id", ids);
      if (ownedError)
        throw new Error(
          `Could not check owned cosmetics: ${ownedError.message}`,
        );
      const owned = new Set((ownedRows ?? []).map((row) => row.cosmetic_id));
      const cards = result.cards.map((card) => {
        const duplicate = owned.has(card.item.id);
        owned.add(card.item.id);
        return {
          ...card.item,
          rarity: card.rarity,
          wasPity: card.wasPity,
          wasFeatured: card.wasFeatured,
          duplicate,
        };
      });

      // Add each new prize to the inventory ("already owned" errors from a parallel roll are fine).
      const newIds = cards
        .filter((card) => !card.duplicate)
        .map((card) => card.id);
      await Promise.all(
        newIds.map(async (cosmeticId) => {
          const { error: insertError } = await database
            .from("user_cosmetics")
            .insert({ user_id: userId, cosmetic_id: cosmeticId });
          if (insertError && insertError.code !== "23505") {
            throw new Error(`Could not add prize: ${insertError.message}`);
          }
        }),
      );

      const { error: historyError } = await database.from("gacha_pulls").insert(
        cards.map((card) => ({
          user_id: userId,
          pack_id: pack.id,
          cosmetic_id: card.id,
          rarity: card.rarity,
          was_featured: card.wasFeatured,
          was_pity: card.wasPity,
          duplicate: card.duplicate,
        })),
      );
      // The prizes are already saved, so a history problem shouldn't take them away.
      if (historyError)
        console.error("Could not save gacha history:", historyError);

      return {
        cards,
        pity: {
          count: result.state.pity,
          limit: PITY_LIMIT,
          guaranteedFeatured: result.state.guaranteedFeatured,
        },
      };
    },
  };
}

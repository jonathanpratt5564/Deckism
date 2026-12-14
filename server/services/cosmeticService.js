// Cosmetic inventory and equipping.// The database client is passed in so tests can use a fake one.
import { getGachaOnlyLegendaryIds } from "./shopExclusives.js";

// Each cosmetic type and the profile column that stores the equipped one.
// To add a new kind of cosmetic, add it here (and a column on `profiles`).
export const EQUIP_COLUMNS = {
  avatar: "avatar_id", // profile pictures
  banner: "banner_id", // profile banners
  board: "board_id", // map art
  card_back: "card_back_id", // deck / card art
};

const COSMETIC_COLUMNS = "id, slug, name, type, rarity, image_path";
const SHOP_COLUMNS = `${COSMETIC_COLUMNS}, price`;

function badRequest(message, status = 400) {
  const error = new Error(message);
  error.status = status;
  return error;
}

export function createCosmeticService(database) {
  const SHOP_CACHE_TTL_MS = 30_000;
  let cachedShopCatalog = null;

  async function loadShopCatalog() {
    const now = Date.now();
    if (cachedShopCatalog && cachedShopCatalog.expiresAt > now) {
      return cachedShopCatalog.items;
    }
    const { data: packs, error: packsError } = await database
      .from("gacha_packs").select("id, starts_at, ends_at")
      .eq("is_active", true);
    if (packsError) throw new Error(`Could not load shop packs: ${packsError.message}`);
    const nowDate = new Date(now);
    const openPacks = (packs ?? []).filter((pack) =>
      (!pack.starts_at || new Date(pack.starts_at) <= nowDate) &&
      (!pack.ends_at || new Date(pack.ends_at) > nowDate),
    );
    const packIds = openPacks.map((pack) => pack.id);
    let cosmeticIds = [];
    if (packIds.length > 0) {
      const { data: links, error: linksError } = await database
        .from("gacha_pack_items").select("cosmetic_id").in("pack_id", packIds);
      if (linksError) throw new Error(`Could not load shop pack items: ${linksError.message}`);
      cosmeticIds = [...new Set((links ?? []).map((row) => row.cosmetic_id))];
    }
    const { data: cosmetics, error: cosmeticsError } = cosmeticIds.length === 0
      ? { data: [], error: null }
      : await database.from("cosmetics").select(SHOP_COLUMNS).in("id", cosmeticIds).eq("is_active", true).eq("is_free", false).order("name");
    if (cosmeticsError) throw new Error(`Could not load shop cosmetics: ${cosmeticsError.message}`);
    const gachaOnlyIds = getGachaOnlyLegendaryIds(cosmetics ?? []);
    const catalog = (cosmetics ?? [])
      .filter((row) => !gachaOnlyIds.has(row.id))
      .map((row) => ({ ...toCosmetic(row), price: row.price }));
    cachedShopCatalog = { items: catalog, expiresAt: now + SHOP_CACHE_TTL_MS };
    return catalog;
  }

  // Turn a storage path like "cosmetics/banners/x.png" into a URL the browser can load.
  function toCosmetic(row) {
    const storagePath = (row.image_path ?? "").replace(/^cosmetics\//, "");
    const { data } = database.storage
      .from("cosmetics")
      .getPublicUrl(storagePath);
    return {
      id: row.id,
      slug: row.slug,
      name: row.name,
      type: row.type,
      rarity: row.rarity ?? "common",
      imageUrl: data?.publicUrl ?? "",
    };
  }

  async function ownsCosmetic(userId, cosmeticId) {
    const { data, error } = await database
      .from("user_cosmetics")
      .select("cosmetic_id")
      .eq("user_id", userId)
      .eq("cosmetic_id", cosmeticId)
      .maybeSingle();
    if (error)
      throw new Error(`Could not check cosmetic ownership: ${error.message}`);
    return Boolean(data);
  }

  return {
    // Active items offered directly for points in the cosmetic shop.
    async listShop(userId) {
      const [catalog, { data: ownedRows, error: ownedError }] = await Promise.all([
        loadShopCatalog(),
        database.from("user_cosmetics").select("cosmetic_id").eq("user_id", userId),
      ]);
      if (ownedError) throw new Error(`Could not load owned cosmetics: ${ownedError.message}`);
      const ownedIds = new Set((ownedRows ?? []).map((row) => row.cosmetic_id));
      return catalog.map((item) => ({ ...item, owned: ownedIds.has(item.id) }));
    },

    async purchase(userId, cosmeticId) {
      if (typeof cosmeticId !== "string") throw badRequest("Invalid cosmetic ID.");
      const { data: cosmetic, error: cosmeticError } = await database
        .from("cosmetics").select("id, slug, rarity, is_active, is_free, price")
        .eq("id", cosmeticId).maybeSingle();
      if (cosmeticError) throw new Error(`Could not load cosmetic: ${cosmeticError.message}`);
      if (!cosmetic || !cosmetic.is_active || cosmetic.is_free) throw badRequest("That item is not for sale.");
      const { data: packs, error: packsError } = await database.from("gacha_packs")
        .select("id, starts_at, ends_at").eq("is_active", true);
      if (packsError) throw new Error(`Could not verify shop packs: ${packsError.message}`);
      const now = new Date();
      const openPackIds = (packs ?? []).filter((pack) =>
        (!pack.starts_at || new Date(pack.starts_at) <= now) &&
        (!pack.ends_at || new Date(pack.ends_at) > now),
      ).map((pack) => pack.id);
      if (openPackIds.length === 0) throw badRequest("That item is not in an active gacha pack.");
      const { data: links, error: linksError } = await database.from("gacha_pack_items")
        .select("cosmetic_id").in("pack_id", openPackIds);
      if (linksError) throw new Error(`Could not verify shop item: ${linksError.message}`);
      const packCosmeticIds = [...new Set((links ?? []).map((row) => row.cosmetic_id))];
      if (!packCosmeticIds.includes(cosmeticId)) throw badRequest("That item is not in an active gacha pack.");
      if (cosmetic.rarity === "legendary") {
        const { data: legendaries, error: legError } = await database
          .from("cosmetics").select("id, slug, rarity")
          .in("id", packCosmeticIds).eq("is_active", true).eq("is_free", false).eq("rarity", "legendary");
        if (legError) throw new Error(`Could not verify shop exclusives: ${legError.message}`);
        if (getGachaOnlyLegendaryIds(legendaries ?? []).has(cosmeticId)) {
          throw badRequest("That legendary item is only available in Gacha.");
        }
      }
      const { data, error } = await database.rpc("purchase_shop_cosmetic", {
        p_user_id: userId,
        p_cosmetic_id: cosmeticId,
      });
      if (error) {
        if (error.message.includes("not enough points")) throw badRequest("You do not have enough points.");
        if (error.message.includes("already own")) throw badRequest("You already own that item.");
        throw new Error(`Could not purchase cosmetic: ${error.message}`);
      }
      return { pointsBalance: data };
    },

    // Every cosmetic the player owns, plus which one of each type is equipped.
    async listInventory(userId) {
      const { data: ownedRows, error: ownedError } = await database
        .from("user_cosmetics")
        .select("cosmetic_id, acquired_at")
        .eq("user_id", userId);
      if (ownedError)
        throw new Error(
          `Could not load owned cosmetics: ${ownedError.message}`,
        );

      const { data: profile, error: profileError } = await database
        .from("profiles")
        .select(Object.values(EQUIP_COLUMNS).join(", "))
        .eq("id", userId)
        .single();
      if (profileError)
        throw new Error(
          `Could not load equipped cosmetics: ${profileError.message}`,
        );

      const equipped = Object.fromEntries(
        Object.entries(EQUIP_COLUMNS).map(([type, column]) => [
          type,
          profile?.[column] ?? null,
        ]),
      );

      const ownedIds = (ownedRows ?? []).map((row) => row.cosmetic_id);
      if (ownedIds.length === 0) return { items: [], equipped };

      const { data: cosmetics, error: cosmeticsError } = await database
        .from("cosmetics")
        .select(COSMETIC_COLUMNS)
        .in("id", ownedIds);
      if (cosmeticsError)
        throw new Error(`Could not load cosmetics: ${cosmeticsError.message}`);

      const acquiredAtByCosmeticId = new Map();
      for (const owned of ownedRows ?? []) {
        if (!acquiredAtByCosmeticId.has(owned.cosmetic_id)) {
          acquiredAtByCosmeticId.set(owned.cosmetic_id, owned.acquired_at);
        }
      }
      const items = (cosmetics ?? []).map((row) => ({
        ...toCosmetic(row),
        acquiredAt: acquiredAtByCosmeticId.get(row.id) ?? null,
      }));
      return { items, equipped };
    },

    // Equip one owned cosmetic, or pass cosmeticId: null to unequip that type.
    async equip(userId, input) {
      const type = input?.type;
      const cosmeticId = input?.cosmeticId ?? null;
      const column = EQUIP_COLUMNS[type];
      if (!column) throw badRequest("Unknown cosmetic type.");

      if (cosmeticId !== null) {
        if (typeof cosmeticId !== "string")
          throw badRequest("Invalid cosmetic ID.");
        if (!(await ownsCosmetic(userId, cosmeticId)))
          throw badRequest("You do not own that cosmetic.");

        const { data: cosmetic, error } = await database
          .from("cosmetics")
          .select("id, type")
          .eq("id", cosmeticId)
          .maybeSingle();
        if (error)
          throw new Error(`Could not check cosmetic type: ${error.message}`);
        if (!cosmetic || cosmetic.type !== type)
          throw badRequest("That cosmetic can't be equipped there.");
      }

      const { error: updateError } = await database
        .from("profiles")
        .update({ [column]: cosmeticId })
        .eq("id", userId);
      if (updateError)
        throw new Error(`Could not equip cosmetic: ${updateError.message}`);
      return { type, cosmeticId };
    },
  };
}

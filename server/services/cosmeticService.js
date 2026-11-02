// Cosmetic inventory, equipping, and the gacha.
// The database client is passed in so tests can use a fake one.
import { GACHA_POOL, RARITY_WEIGHTS } from "./gachaPool.js";

// Each cosmetic type and the profile column that stores the equipped one.
// To add a new kind of cosmetic, add it here (and a column on `profiles`).
export const EQUIP_COLUMNS = {
  avatar: "avatar_id", // profile pictures
  banner: "banner_id", // profile banners
  board: "board_id", // map art
  card_back: "card_back_id", // deck / card art
};

const COSMETIC_COLUMNS = "id, slug, name, type, rarity, image_path";

function badRequest(message, status = 400) {
  const error = new Error(message);
  error.status = status;
  return error;
}

export function createCosmeticService(
  database,
  { pool = GACHA_POOL, random = Math.random } = {},
) {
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

  async function getGacha() {
    const slugs = pool.map((entry) => entry.slug);
    if (slugs.length === 0) return { prizes: [] };

    const { data, error } = await database
      .from("cosmetics")
      .select(COSMETIC_COLUMNS)
      .in("slug", slugs)
      .eq("is_active", true);
    if (error) throw new Error(`Could not load gacha prizes: ${error.message}`);

    // Keep the pool's order, skip prizes that aren't in the database yet.
    const cosmeticsBySlug = new Map();
    for (const cosmetic of data ?? []) {
      if (!cosmeticsBySlug.has(cosmetic.slug)) {
        cosmeticsBySlug.set(cosmetic.slug, cosmetic);
      }
    }

    const prizes = pool
      .map((entry) => {
        const row = cosmeticsBySlug.get(entry.slug);
        if (!row) return null;
        const cosmetic = toCosmetic(row);
        return {
          ...cosmetic,
          weight: entry.weight ?? RARITY_WEIGHTS[cosmetic.rarity] ?? 1,
        };
      })
      .filter(Boolean);

    const totalWeight = prizes.reduce((sum, prize) => sum + prize.weight, 0);
    return {
      prizes: prizes.map(({ weight, ...prize }) => ({
        ...prize,
        chance: totalWeight > 0 ? weight / totalWeight : 0,
      })),
    };
  }

  return {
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

    // The prizes and their odds, for the gacha screen.
    getGacha,

    // One free roll: pick a prize by weight and add it to the player's inventory.
    async roll(userId) {
      const { prizes } = await getGacha();
      if (prizes.length === 0)
        throw badRequest("The gacha has no prizes right now.", 503);

      let ticket = random();
      let prize = prizes[prizes.length - 1];
      for (const candidate of prizes) {
        if (ticket < candidate.chance) {
          prize = candidate;
          break;
        }
        ticket -= candidate.chance;
      }

      // Already owned prizes are reported as duplicates instead of being added twice.
      const duplicate = await ownsCosmetic(userId, prize.id);
      if (!duplicate) {
        const { error } = await database
          .from("user_cosmetics")
          .insert({ user_id: userId, cosmetic_id: prize.id });
        if (error && error.code !== "23505")
          throw new Error(`Could not add prize: ${error.message}`);
      }
      return { prize, duplicate };
    },
  };
}

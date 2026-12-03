import { validateDeck } from "../../shared/src/deck.ts";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LIST_COLUMNS = "id, owner_id, source_deck_id, name, cards, ap_card_ids, published_at, profiles!community_decks_owner_id_fkey(username)";

function httpError(message, status) {
  return Object.assign(new Error(message), { status });
}

function requireId(value, message = "Invalid deck ID.") {
  if (typeof value !== "string" || !UUID_PATTERN.test(value)) {
    throw httpError(message, 400);
  }
}

function listWindow(input = {}) {
  const offset = Number(input.offset ?? 0);
  const limit = Number(input.limit ?? 20);
  if (!Number.isInteger(offset) || offset < 0 || !Number.isInteger(limit) || limit < 1 || limit > 100) {
    throw httpError("offset must be at least 0 and limit must be between 1 and 100.", 400);
  }
  return { offset, limit };
}

function toCommunityDeck(row) {
  const profile = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles;
  return {
    id: row.id,
    ownerId: row.owner_id,
    sourceDeckId: row.source_deck_id,
    name: row.name,
    cards: row.cards,
    apCardIds: row.ap_card_ids,
    publishedAt: row.published_at,
    author: profile?.username ?? "Unknown player",
  };
}

export function createCommunityDeckService(database, deckService) {
  return {
    async list(input) {
      const { offset, limit } = listWindow(input);
      const { data, error } = await database.from("community_decks")
        .select(LIST_COLUMNS)
        .order("published_at", { ascending: false })
        .order("id", { ascending: false })
        .range(offset, offset + limit - 1);
      if (error) throw new Error(`Could not load community decks: ${error.message}`);
      return (data ?? []).map(toCommunityDeck);
    },

    async listMine(userId, input) {
      const { offset, limit } = listWindow(input);
      const { data, error } = await database.from("community_decks")
        .select(LIST_COLUMNS)
        .eq("owner_id", userId)
        .order("published_at", { ascending: false })
        .order("id", { ascending: false })
        .range(offset, offset + limit - 1);
      if (error) throw new Error(`Could not load your published decks: ${error.message}`);
      return (data ?? []).map(toCommunityDeck);
    },

    async get(communityDeckId) {
      requireId(communityDeckId, "Invalid community deck ID.");
      const { data, error } = await database.from("community_decks")
        .select(LIST_COLUMNS)
        .eq("id", communityDeckId)
        .maybeSingle();
      if (error) throw new Error(`Could not load community deck: ${error.message}`);
      if (!data) throw httpError("Community deck not found.", 404);
      return toCommunityDeck(data);
    },

    async publish(userId, sourceDeckId) {
      requireId(sourceDeckId);
      const deck = await deckService.getDeck(userId, sourceDeckId);
      if (deck.isDraft !== false) {
        throw httpError("Only complete decks can be published.", 400);
      }
      const errors = validateDeck(deck);
      if (errors.length) {
        throw httpError(`Only valid decks can be published: ${errors.join(" ")}`, 400);
      }

      const { data, error } = await database.from("community_decks")
        .insert({
          owner_id: userId,
          source_deck_id: deck.id,
          name: deck.name,
          cards: structuredClone(deck.cards),
          ap_card_ids: [...deck.apCardIds],
        })
        .select(LIST_COLUMNS)
        .single();
      if (error) {
        if (error.code === "23505") throw httpError("This deck is already published.", 409);
        throw new Error(`Could not publish deck: ${error.message}`);
      }
      return toCommunityDeck(data);
    },

    async unpublish(userId, communityDeckId) {
      requireId(communityDeckId, "Invalid community deck ID.");
      const { data, error } = await database.from("community_decks")
        .delete()
        .eq("id", communityDeckId)
        .eq("owner_id", userId)
        .select("id")
        .maybeSingle();
      if (error) throw new Error(`Could not remove published deck: ${error.message}`);
      if (!data) throw httpError("Published deck not found.", 404);
    },
  };
}

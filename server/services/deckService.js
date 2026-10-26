import { MAX_DECKS } from "../../shared/src/deckLimits.ts";

const columns = "id, name, cards, ap_card_ids, created_at, slot";
function toDeck(row) {
  return { id: row.id, name: row.name, cards: row.cards,
    apCardIds: row.ap_card_ids, createdAt: row.created_at, slot: row.slot };
}

function validateName(input) {
  const name = typeof input?.name === "string" ? input.name.trim() : "";
  if (!name || [...name].length > 50) {
    const error = new Error("Deck name must be 1–50 characters.");
    error.status = 400;
    throw error;
  }
  return name;
}

function validateId(deckId) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(deckId)) {
    throw Object.assign(new Error("Invalid deck ID."), { status: 400 });
  }
}

function notFound() {
  return Object.assign(new Error("Deck not found."), { status: 404 });
}

// Inject the client to test persistence operations without account credentials.
export function createDeckService(database) {
  async function insertDeck(userId, name, cards, apCardIds) {
    const { data, error } = await database.from("decks")
      .insert({ user_id: userId, name, cards, ap_card_ids: apCardIds })
      .select(columns).single();
    if (error?.message === "DECK_CAPACITY_REACHED" ||
        (error?.code === "23505" && error.message.includes("decks_owner_slot_unique"))) {
      throw Object.assign(new Error(`Deck capacity reached (${MAX_DECKS} decks maximum).`), { status: 409 });
    }
    if (error) throw new Error(`Could not create deck: ${error.message}`);
    return toDeck(data);
  }

  return {
    async listDecks(userId) {
      const { data, error } = await database.from("decks").select(columns)
        .eq("user_id", userId).order("slot", { ascending: true })
        .order("id", { ascending: true });
      if (error) throw new Error(`Could not load decks: ${error.message}`);
      return (data ?? []).map(toDeck);
    },
    async createDeck(userId, input) {
      const name = validateName(input);
      // New decks are empty drafts. Ownership and contents come from the server.
      return insertDeck(userId, name, [], []);
    },
    async renameDeck(userId, deckId, input) {
      const name = validateName(input);
      validateId(deckId);
      const { data, error } = await database.from("decks").update({ name })
        .eq("user_id", userId).eq("id", deckId).select(columns).maybeSingle();
      if (error) throw new Error(`Could not rename deck: ${error.message}`);
      if (!data) throw notFound();
      return toDeck(data);
    },
    async duplicateDeck(userId, deckId, input = {}) {
      validateId(deckId);
      const { data, error } = await database.from("decks").select(columns)
        .eq("user_id", userId).eq("id", deckId).maybeSingle();
      if (error) throw new Error(`Could not load source deck: ${error.message}`);
      if (!data) throw notFound();
      const defaultName = [...data.name].slice(0, 45).join("") + " Copy";
      const name = validateName({ name: input?.name === undefined ? defaultName : input.name });
      // Copy the persisted list, never client-supplied contents, ID, or slot.
      return insertDeck(userId, name, structuredClone(data.cards), [...data.ap_card_ids]);
    },
    async deleteDeck(userId, deckId, input) {
      validateId(deckId);
      if (input?.confirm !== true) {
        throw Object.assign(new Error("Confirm deletion before removing the deck."), { status: 400 });
      }
      const { data, error } = await database.from("decks").delete()
        .eq("user_id", userId).eq("id", deckId).select("id").maybeSingle();
      if (error) throw new Error(`Could not delete deck: ${error.message}`);
      if (!data) throw notFound();
    },
  };
}

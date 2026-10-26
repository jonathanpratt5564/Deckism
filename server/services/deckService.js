const columns = "id, name, cards, ap_card_ids, created_at";
function toDeck(row) {
  return { id: row.id, name: row.name, cards: row.cards,
    apCardIds: row.ap_card_ids, createdAt: row.created_at };
}

function validateName(input) {
  const name = typeof input?.name === "string" ? input.name.trim() : "";
  if (!name || name.length > 50) {
    const error = new Error("Deck name must be 1–50 characters.");
    error.status = 400;
    throw error;
  }
  return name;
}

// Inject the client to test persistence operations without account credentials.
export function createDeckService(database) {
  return {
    async listDecks(userId) {
      const { data, error } = await database.from("decks").select(columns)
        .eq("user_id", userId).order("created_at", { ascending: true })
        .order("id", { ascending: true });
      if (error) throw new Error(`Could not load decks: ${error.message}`);
      return (data ?? []).map(toDeck);
    },
    async createDeck(userId, input) {
      const name = validateName(input);
      // New decks are empty drafts. Ownership and contents come from the server.
      const { data, error } = await database.from("decks")
        .insert({ user_id: userId, name, cards: [], ap_card_ids: [] })
        .select(columns).single();
      if (error?.message === "DECK_CAPACITY_REACHED" ||
          (error?.code === "23505" && error.message.includes("decks_owner_slot_unique"))) {
        const capacityError = new Error("Deck capacity reached (10 decks maximum).");
        capacityError.status = 409;
        throw capacityError;
      }
      if (error) throw new Error(`Could not create deck: ${error.message}`);
      return toDeck(data);
    },
    async renameDeck(userId, deckId, input) {
      const name = validateName(input);
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(deckId)) {
        const error = new Error("Invalid deck ID.");
        error.status = 400;
        throw error;
      }
      const { data, error } = await database.from("decks").update({ name })
        .eq("user_id", userId).eq("id", deckId).select(columns).maybeSingle();
      if (error) throw new Error(`Could not rename deck: ${error.message}`);
      if (!data) {
        const error = new Error("Deck not found.");
        error.status = 404;
        throw error;
      }
      return toDeck(data);
    },
  };
}

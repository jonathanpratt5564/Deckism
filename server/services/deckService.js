import { validateDeck, getCardCopyLimit } from "../../shared/src/deck.ts";
import { MAX_DECKS } from "../../shared/src/deckLimits.ts";
import { cardsById } from "../../shared/src/cards/index.ts";

const columns = "id, name, cards, ap_card_ids, created_at, slot, is_draft, is_favorite, is_archived";
function toDeck(row) {
  return { id: row.id, name: row.name, cards: row.cards,
    isFavorite: row.is_favorite ?? false, isArchived: row.is_archived ?? false,
    isDraft: row.is_draft ?? true, apCardIds: row.ap_card_ids, createdAt: row.created_at, slot: row.slot };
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

function assertCompleteDeck(contents, isDraft) {
  if (isDraft) return;
  const errors = validateDeck(contents);
  if (errors.length) {
    throw Object.assign(new Error(`Cannot save a complete deck: ${errors.join(" ")}`), { status: 400 });
  }
}

// Inject the client to test persistence operations without account credentials.
export function createDeckService(database) {
  async function insertDeck(userId, name, cards, apCardIds, isDraft = true) {
    assertCompleteDeck({ cards, apCardIds }, isDraft);
    const { data, error } = await database.from("decks")
      .insert({ user_id: userId, name, cards, ap_card_ids: apCardIds, is_draft: isDraft })
      .select(columns).single();
    if (error?.message === "DECK_CAPACITY_REACHED" ||
        (error?.code === "23505" && error.message.includes("decks_owner_slot_unique"))) {
      throw Object.assign(new Error(`Deck capacity reached (${MAX_DECKS} decks maximum).`), { status: 409 });
    }
    if (error) throw new Error(`Could not create deck: ${error.message}`);
    return toDeck(data);
  }

  async function updateDeck(userId, deckId, fields, errorMessage) {
    const { data, error } = await database.from("decks").update(fields)
      .eq("user_id", userId).eq("id", deckId).select(columns).maybeSingle();
    if (error) throw new Error(`${errorMessage}: ${error.message}`);
    if (!data) throw notFound();
    return toDeck(data);
  }

  return {
    async listVersions(userId, deckId) {
      await this.getDeck(userId, deckId);
      const { data, error } = await database.from("deck_versions")
        .select("id, name, cards, ap_card_ids, is_draft, saved_at, archived_at")
        .eq("user_id", userId).eq("deck_id", deckId)
        .order("archived_at", { ascending: false }).order("id", { ascending: false });
      if (error) throw new Error(`Could not load version history: ${error.message}`);
      return (data ?? []).map((row) => ({ id: row.id, name: row.name,
        cards: row.cards, apCardIds: row.ap_card_ids, isDraft: row.is_draft,
        savedAt: row.saved_at, archivedAt: row.archived_at }));
    },
    async restoreVersion(userId, deckId, versionId, input) {
      validateId(deckId);
      validateId(versionId);
      if (input?.confirm !== true) {
        throw Object.assign(new Error("Confirm restoration before replacing the deck."), { status: 400 });
      }
      const { data, error } = await database.rpc("restore_deck_version", {
        owner_id: userId, target_deck_id: deckId, version_id: versionId,
      });
      if (error) throw new Error(`Could not restore deck: ${error.message}`);
      if (!data?.length) throw notFound();
      return toDeck(data[0]);
    },
    async listDecks(userId) {
      const { data, error } = await database.from("decks").select(columns)
        .eq("user_id", userId).order("slot", { ascending: true })
        .order("id", { ascending: true });
      if (error) throw new Error(`Could not load decks: ${error.message}`);
      return (data ?? []).map(toDeck);
    },
    async getDeck(userId, deckId) {
      validateId(deckId);
      const { data, error } = await database.from("decks").select(columns)
        .eq("user_id", userId).eq("id", deckId).maybeSingle();
      if (error) throw new Error(`Could not load deck: ${error.message}`);
      if (!data) throw notFound();
      return toDeck(data);
    },
    async createDeck(userId, input) {
      const name = validateName(input);
      // New decks are empty drafts. Ownership and contents come from the server.
      return insertDeck(userId, name, [], []);
    },
    async renameDeck(userId, deckId, input) {
      const name = validateName(input);
      validateId(deckId);
      return updateDeck(userId, deckId, { name }, "Could not rename deck");
    },
    async updateDeckSettings(userId, deckId, input) {
      validateId(deckId);
      const { isFavorite, isArchived } = input ?? {};
      if ((isFavorite === undefined && isArchived === undefined) ||
          (isFavorite !== undefined && typeof isFavorite !== "boolean") ||
          (isArchived !== undefined && typeof isArchived !== "boolean")) {
        throw Object.assign(new Error("Provide isFavorite or isArchived as a boolean."), { status: 400 });
      }
      const fields = {
        ...(isFavorite !== undefined ? { is_favorite: isFavorite } : {}),
        ...(isArchived !== undefined ? { is_archived: isArchived } : {}),
      };
      return updateDeck(userId, deckId, fields, "Could not save deck settings");
    },
    async updateDeckContents(userId, deckId, input) {
      validateId(deckId);
      if (!Array.isArray(input?.cards) || !Array.isArray(input?.apCardIds)) {
        throw Object.assign(new Error("Deck cards and AP cards must be arrays."), { status: 400 });
      }

      let totalCards = 0;
      const quantities = new Map();
      for (const entry of input.cards) {
        const card = typeof entry?.cardId === "string" && Object.hasOwn(cardsById, entry.cardId)
          ? cardsById[entry.cardId]
          : undefined;
        if (!card || card.type === "AP" ||
            !Number.isSafeInteger(entry.quantity) || entry.quantity < 1 || entry.quantity > 4) {
          throw Object.assign(new Error("Deck contains an invalid card or quantity."), { status: 400 });
        }
        const quantity = (quantities.get(entry.cardId) ?? 0) + entry.quantity;
        if (quantity > getCardCopyLimit(entry.cardId)) {
          throw Object.assign(new Error(`Maximum ${getCardCopyLimit(entry.cardId)} copies of ${entry.cardId}.`), { status: 400 });
        }
        quantities.set(entry.cardId, quantity);
        totalCards += entry.quantity;
      }
      if (totalCards > 50) {
        throw Object.assign(new Error("A deck cannot contain more than 50 cards."), { status: 400 });
      }
      if (input.apCardIds.length > 3 || input.apCardIds.some((id) =>
        typeof id !== "string" || !Object.hasOwn(cardsById, id) || cardsById[id].type !== "AP")) {
        throw Object.assign(new Error("Deck contains invalid AP cards."), { status: 400 });
      }

      if (input.isDraft !== undefined && typeof input.isDraft !== "boolean") {
        throw Object.assign(new Error("isDraft must be a boolean."), { status: 400 });
      }
      const isDraft = input.isDraft ?? true;
      assertCompleteDeck(input, isDraft);
      return updateDeck(userId, deckId,
        { cards: input.cards, ap_card_ids: input.apCardIds, is_draft: isDraft }, "Could not save deck");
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
      return insertDeck(userId, name, structuredClone(data.cards), [...data.ap_card_ids], data.is_draft ?? true);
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

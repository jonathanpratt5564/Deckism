// npm test -- tests/server/decks/deckService.test.mjs
// - Duplicates only the saved contents and lets the database allocate identity and slot.
// - Does not insert when the source is missing or cannot be loaded.
// - Rejects deletion confirmation when missing, empty, false, or the string 'true'.
// - Scopes confirmed deletion to the owner and requested deck.
// - Propagates rename and deletion failures.

// - Renames only the requested owned deck without changing its cards.
// - Returns not found for missing or unowned decks.
// - Rejects invalid rename names and IDs before writing.
// - Creates a trimmed, empty draft owned by the authenticated account.
// - Rejects null input, missing names, whitespace-only names, non-string names, and names over 50 characters
//   before writing.
// - Loads decks using the authenticated owner and maps persisted card contents.
// - Propagates database failures instead of reporting a successful save or empty list.
// - Rejects incomplete non-drafts without touching the database.
// - Rejects draft status values of 'false', 'true', 0, and null.
// - Rejects complete 50-card decks exceeding Special, Color, or Final trigger limits while allowing the same
//   drafts.
// - Persists valid complete decks with server-validated contents.
// - Cannot duplicate a corrupted complete deck as complete.

import { afterEach, describe, it, expect, vi } from "vitest";
import { jjkBlueSukunaStarterDeck } from "../../../shared/src/starterDecks/jjkBlueSukunaStarterDeck.ts";
import { cards, cardsById } from "../../../shared/src/cards/index.ts";
import { starterDecks } from "../../../shared/src/starterDecks/index.ts";
import { getDeckStatus } from "../../../shared/src/savedDeck.ts";
import { createDeckService } from "../../../server/services/deckService.js";

function setup(result) {
  const query = {};
  for (const method of ["select", "eq", "order", "insert", "update", "delete"]) {
    query[method] = vi.fn(() => query);
  }
  query.single = vi.fn(async () => result);
  query.maybeSingle = vi.fn(async () => result);
  query.then = (resolve, reject) => Promise.resolve(result).then(resolve, reject);
  const database = { from: vi.fn(() => query) };
  return { query, database, service: createDeckService(database) };
}

describe("saved decks", () => {
  afterEach(() => { delete cardsById["JJK-9-999"]; });
  const deckId = "12345678-1234-1234-1234-123456789abc";

  it.each(starterDecks)("copies starter $id into an independent complete personal deck", async (starter) => {
    const { service, query } = setup({ data: null, error: null });
    query.single.mockImplementation(async () => ({
      data: { ...query.insert.mock.calls[0][0], id: deckId, slot: 3 }, error: null,
    }));
    const copy = await service.duplicateDeck("owner", starter.id, {
      user_id: "other", slot: 8, cards: [], apCardIds: [], isDraft: true, isArchived: true,
    });
    expect(query.maybeSingle).not.toHaveBeenCalled();
    expect(query.insert).toHaveBeenCalledWith({
      user_id: "owner", name: [...starter.name].slice(0, 45).join("") + " Copy",
      cards: starter.cards, ap_card_ids: starter.apCardIds, is_draft: false,
    });
    expect(copy).toMatchObject({ id: deckId, slot: 3, isArchived: false, isFavorite: false });
    expect(getDeckStatus(copy)).toBe("Complete");
    expect(copy.cards[0]).not.toBe(starter.cards[0]);
    expect(copy.apCardIds).not.toBe(starter.apCardIds);
  });

  it("rejects unknown starter IDs without inserting anything", async () => {
    const { service, query } = setup({});
    for (const id of ["starter-unknown", "constructor", "__proto__"]) {
      await expect(service.duplicateDeck("owner", id)).rejects.toMatchObject({ status: 400 });
    }
    expect(query.insert).not.toHaveBeenCalled();
  });

  it("duplicates only the saved contents and lets the database allocate identity and slot", async () => {
    const original = { id: deckId, name: "Source", cards: [{ cardId: "card", quantity: 3 }], ap_card_ids: ["ap"], slot: 1 };
    const { service, query } = setup({ data: original, error: null });
    query.single.mockResolvedValueOnce({ data: { ...original, id: "copy-id", name: "Source Copy", slot: 2 }, error: null });
    const copy = await service.duplicateDeck("owner", deckId, { cards: [], slot: 1, user_id: "other" });
    expect(copy).toMatchObject({ id: "copy-id", name: "Source Copy", slot: 2, cards: original.cards });
    expect(query.insert).toHaveBeenCalledWith({ user_id: "owner", name: "Source Copy", cards: original.cards, ap_card_ids: ["ap"], is_draft: true });
    expect(query.eq).toHaveBeenCalledWith("user_id", "owner");
    expect(query.eq).toHaveBeenCalledWith("id", deckId);
  });

  it("does not insert when the source is missing or cannot be loaded", async () => {
    const { service, query } = setup({ data: null, error: null });
    await expect(service.duplicateDeck("owner", deckId)).rejects.toMatchObject({ status: 404 });
    query.maybeSingle.mockResolvedValueOnce({ data: null, error: { message: "offline" } });
    await expect(service.duplicateDeck("owner", deckId)).rejects.toThrow("Could not load source deck");
    expect(query.insert).not.toHaveBeenCalled();
  });

  it.each([undefined, {}, { confirm: false }, { confirm: "true" }])("requires literal confirmation: %j", async (input) => {
    const { service, database } = setup({});
    await expect(service.deleteDeck("owner", deckId, input)).rejects.toMatchObject({ status: 400 });
    expect(database.from).not.toHaveBeenCalled();
  });

  it("scopes confirmed deletion to the owner and requested deck", async () => {
    const { service, query } = setup({ data: { id: deckId }, error: null });
    await service.deleteDeck("owner", deckId, { confirm: true });
    expect(query.delete).toHaveBeenCalledOnce();
    expect(query.eq).toHaveBeenCalledWith("user_id", "owner");
    expect(query.eq).toHaveBeenCalledWith("id", deckId);
  });

  it("propagates rename and deletion failures", async () => {
    const { service } = setup({ data: null, error: { message: "offline" } });
    await expect(service.renameDeck("owner", deckId, { name: "New" })).rejects.toThrow("Could not rename deck");
    await expect(service.deleteDeck("owner", deckId, { confirm: true })).rejects.toThrow("Could not delete deck");
  });

  it("renames only the requested owned deck without changing its cards", async () => {
    const cards = [{ cardId: "card", quantity: 4 }];
    const { service, query } = setup({ data: {
      id: deckId, name: "New name", cards, ap_card_ids: ["ap"],
    }, error: null });
    expect(await service.renameDeck("owner", deckId, { name: " New name ", cards: [] }))
      .toMatchObject({ name: "New name", cards, apCardIds: ["ap"] });
    expect(query.update).toHaveBeenCalledWith({ name: "New name" });
    expect(query.eq).toHaveBeenCalledWith("user_id", "owner");
    expect(query.eq).toHaveBeenCalledWith("id", deckId);
  });

  it("returns not found for missing or unowned decks", async () => {
    const { service } = setup({ data: null, error: null });
    await expect(service.renameDeck("other", deckId, { name: "New" }))
      .rejects.toMatchObject({ status: 404 });
  });

  it("rejects invalid rename names and IDs before writing", async () => {
    const { service, database } = setup({});
    await expect(service.renameDeck("owner", deckId, { name: " " })).rejects.toMatchObject({ status: 400 });
    await expect(service.renameDeck("owner", "bad", { name: "Name" })).rejects.toMatchObject({ status: 400 });
    expect(database.from).not.toHaveBeenCalled();
  });
  it("creates a trimmed, empty draft owned by the authenticated account", async () => {
    const row = { id: "new-id", name: "Sukuna", cards: [], ap_card_ids: [] };
    const { service, query } = setup({ data: row, error: null });
    const deck = await service.createDeck("owner", {
      name: "  Sukuna  ", user_id: "other", cards: [{ cardId: "bad", quantity: 50 }],
    });
    expect(query.insert).toHaveBeenCalledWith({
      user_id: "owner", name: "Sukuna", cards: [], ap_card_ids: [], is_draft: true,
    });
    expect(deck).toMatchObject({ id: "new-id", name: "Sukuna", apCardIds: [] });
  });

  it.each([null, {}, { name: "   " }, { name: 42 }, { name: "a".repeat(51) }])(
    "rejects invalid names before writing: %j", async (input) => {
      const { service, database } = setup({});
      await expect(service.createDeck("owner", input)).rejects.toMatchObject({ status: 400 });
      expect(database.from).not.toHaveBeenCalled();
    },
  );

  it("loads decks using the authenticated owner and maps persisted card contents", async () => {
    const cards = [{ cardId: "card", quantity: 4 }];
    const { service, query } = setup({ data: [
      { id: "saved", name: "Returning deck", cards, ap_card_ids: ["ap"] },
    ], error: null });
    expect(await service.listDecks("returning-user")).toEqual([
      { id: "saved", name: "Returning deck", cards, apCardIds: ["ap"], createdAt: undefined, isDraft: true,
        isFavorite: false, isArchived: false },
    ]);
    expect(query.eq).toHaveBeenCalledWith("user_id", "returning-user");
  });

  it("propagates database failures instead of reporting a successful save or empty list", async () => {
    const { service } = setup({ data: null, error: { message: "offline" } });
    await expect(service.createDeck("owner", { name: "Deck" })).rejects.toThrow("Could not create deck");
    await expect(service.listDecks("owner")).rejects.toThrow("Could not load decks");
  });
  it("rejects incomplete non-drafts without touching the database", async () => {
    const { service, database } = setup({});
    await expect(service.updateDeckContents("owner", deckId, { cards: [], apCardIds: [], isDraft: false }))
      .rejects.toMatchObject({ status: 400, message: expect.stringContaining("Expected 50 main-deck cards; found 0.") });
    expect(database.from).not.toHaveBeenCalled();
  });

  it.each(["false", "true", 0, null])("rejects non-boolean draft status %j", async (isDraft) => {
    const { service, database } = setup({});
    await expect(service.updateDeckContents("owner", deckId, { cards: [], apCardIds: [], isDraft }))
      .rejects.toMatchObject({ status: 400 });
    expect(database.from).not.toHaveBeenCalled();
  });

  it.each(["special", "color", "final"])("rejects a complete 50-card deck with too many %s triggers but permits a draft", async (trigger) => {
    const matching = cards.filter((card) => card.trigger === trigger).slice(0, 2);
    if (matching.length === 1) {
      cardsById["JJK-9-999"] = { ...matching[0], id: "JJK-9-999" };
      matching.push(cardsById["JJK-9-999"]);
    }
    const contents = { cards: matching.map((card) => ({ cardId: card.id, quantity: 3 })), apCardIds: [...jjkBlueSukunaStarterDeck.apCardIds] };
    let remaining = 44;
    for (const card of cards.filter((card) => card.type !== "AP" && !["special", "color", "final"].includes(card.trigger))) {
      const quantity = Math.min(remaining, 4);
      if (!quantity) break;
      contents.cards.push({ cardId: card.id, quantity });
      remaining -= quantity;
    }
    expect(remaining).toBe(0);
    const { service, database, query } = setup({ data: { id: deckId, cards: contents.cards, ap_card_ids: contents.apCardIds, is_draft: true }, error: null });
    await expect(service.updateDeckContents("owner", deckId, { ...contents, isDraft: false }))
      .rejects.toMatchObject({ status: 400, message: expect.stringContaining(`Maximum 4 ${trigger} trigger cards; found 6.`) });
    expect(database.from).not.toHaveBeenCalled();
    await expect(service.updateDeckContents("owner", deckId, { ...contents, isDraft: true })).resolves.toMatchObject({ isDraft: true });
    expect(query.update).toHaveBeenCalledWith({ cards: contents.cards, ap_card_ids: contents.apCardIds, is_draft: true });
  });

  it("persists valid complete decks with server-validated contents", async () => {
    const { cards, apCardIds } = jjkBlueSukunaStarterDeck;
    const { service, query } = setup({ data: { id: deckId, cards, ap_card_ids: apCardIds, is_draft: false }, error: null });
    await expect(service.updateDeckContents("owner", deckId, { cards, apCardIds, isDraft: false })).resolves.toMatchObject({ isDraft: false });
    expect(query.update).toHaveBeenCalledWith({ cards, ap_card_ids: apCardIds, is_draft: false });
  });

  it("cannot duplicate a corrupted complete deck as complete", async () => {
    const { service, query } = setup({ data: { id: deckId, name: "Invalid", cards: [], ap_card_ids: [], is_draft: false }, error: null });
    await expect(service.duplicateDeck("owner", deckId)).rejects.toMatchObject({ status: 400 });
    expect(query.insert).not.toHaveBeenCalled();
  });

});

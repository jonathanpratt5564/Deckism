import { describe, it, expect, vi } from "vitest";
import { createDeckService } from "./deckService.js";

function setup(result) {
  const query = {};
  for (const method of ["select", "eq", "order", "insert", "update"]) {
    query[method] = vi.fn(() => query);
  }
  query.single = vi.fn(async () => result);
  query.maybeSingle = vi.fn(async () => result);
  query.then = (resolve, reject) => Promise.resolve(result).then(resolve, reject);
  const database = { from: vi.fn(() => query) };
  return { query, database, service: createDeckService(database) };
}

describe("saved decks", () => {
  const deckId = "12345678-1234-1234-1234-123456789abc";

  it("reports the database capacity rejection as a conflict", async () => {
    const { service } = setup({ data: null, error: { code: "P0001", message: "DECK_CAPACITY_REACHED" } });
    await expect(service.createDeck("owner", { name: "Eleventh" }))
      .rejects.toMatchObject({ status: 409 });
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
      user_id: "owner", name: "Sukuna", cards: [], ap_card_ids: [],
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
      { id: "saved", name: "Returning deck", cards, apCardIds: ["ap"], createdAt: undefined },
    ]);
    expect(query.eq).toHaveBeenCalledWith("user_id", "returning-user");
  });

  it("propagates database failures instead of reporting a successful save or empty list", async () => {
    const { service } = setup({ data: null, error: { message: "offline" } });
    await expect(service.createDeck("owner", { name: "Deck" })).rejects.toThrow("Could not create deck");
    await expect(service.listDecks("owner")).rejects.toThrow("Could not load decks");
  });
});

// npm test -- tests/server/decks/communityDeckService.test.mjs
// - Publishes a complete saved-deck snapshot owned by the requester.
// - Does not publish drafts or invalid saved decks.
// - Lists newest first with a bounded page.
// - Returns one published deck and rejects a missing deck.
// - Reports duplicate publications as a conflict.
// - Only unpublishes the requester’s own post.

import { describe, expect, it, vi } from "vitest";
import { jjkBlueSukunaStarterDeck } from "../../../shared/src/starterDecks/jjkBlueSukunaStarterDeck.ts";
import { createCommunityDeckService } from "../../../server/services/communityDeckService.js";

function setup(result = { data: [], error: null }) {
  const query = {};
  for (const method of ["select", "order", "range", "eq", "insert", "delete"]) {
    query[method] = vi.fn(() => query);
  }
  query.single = vi.fn(async () => result);
  query.maybeSingle = vi.fn(async () => result);
  query.then = (resolve, reject) => Promise.resolve(result).then(resolve, reject);
  const database = { from: vi.fn(() => query) };
  const deckService = { getDeck: vi.fn() };
  return { query, database, deckService, service: createCommunityDeckService(database, deckService) };
}

const deckId = "12345678-1234-1234-1234-123456789abc";
const communityDeckId = "abcdefab-cdef-cdef-cdef-abcdefabcdef";

describe("community decks", () => {
  it("publishes a complete saved-deck snapshot owned by the requester", async () => {
    const published = { id: communityDeckId, owner_id: "owner", source_deck_id: deckId, name: "Starter", cards: [], ap_card_ids: [], published_at: "2026-12-02T00:00:00Z", profiles: { username: "Chance" } };
    const { service, deckService, query } = setup({ data: published, error: null });
    deckService.getDeck.mockResolvedValue({ id: deckId, name: "Starter", cards: jjkBlueSukunaStarterDeck.cards, apCardIds: jjkBlueSukunaStarterDeck.apCardIds, isDraft: false });

    await expect(service.publish("owner", deckId)).resolves.toMatchObject({ id: communityDeckId, author: "Chance" });
    expect(deckService.getDeck).toHaveBeenCalledWith("owner", deckId);
    expect(query.insert).toHaveBeenCalledWith(expect.objectContaining({ owner_id: "owner", source_deck_id: deckId, name: "Starter" }));
  });

  it("does not publish drafts or invalid saved decks", async () => {
    const { service, deckService, database } = setup();
    deckService.getDeck.mockResolvedValue({ id: deckId, name: "Draft", cards: [], apCardIds: [], isDraft: true });
    await expect(service.publish("owner", deckId)).rejects.toMatchObject({ status: 400 });
    expect(database.from).not.toHaveBeenCalled();
  });

  it("lists newest first with a bounded page", async () => {
    const { service, query } = setup({ data: [], error: null });
    await service.list({ offset: 20, limit: 10 });
    expect(query.order).toHaveBeenNthCalledWith(1, "published_at", { ascending: false });
    expect(query.range).toHaveBeenCalledWith(20, 29);
  });

  it("returns one published deck and rejects a missing deck", async () => {
    const row = { id: communityDeckId, owner_id: "owner", source_deck_id: deckId, name: "Starter", cards: [], ap_card_ids: [], published_at: "2026-12-02T00:00:00Z", profiles: { username: "Chance" } };
    const { service, query } = setup({ data: row, error: null });
    await expect(service.get(communityDeckId)).resolves.toMatchObject({ id: communityDeckId, author: "Chance" });
    expect(query.eq).toHaveBeenCalledWith("id", communityDeckId);
    query.maybeSingle.mockResolvedValueOnce({ data: null, error: null });
    await expect(service.get(communityDeckId)).rejects.toMatchObject({ status: 404 });
  });

  it("reports duplicate publications as a conflict", async () => {
    const { service, deckService } = setup({ data: null, error: { code: "23505", message: "duplicate" } });
    deckService.getDeck.mockResolvedValue({ id: deckId, name: "Starter", cards: jjkBlueSukunaStarterDeck.cards, apCardIds: jjkBlueSukunaStarterDeck.apCardIds, isDraft: false });
    await expect(service.publish("owner", deckId)).rejects.toMatchObject({ status: 409 });
  });

  it("only unpublishes the requester’s own post", async () => {
    const { service, query } = setup({ data: { id: communityDeckId }, error: null });
    await expect(service.unpublish("owner", communityDeckId)).resolves.toBeUndefined();
    expect(query.eq).toHaveBeenCalledWith("id", communityDeckId);
    expect(query.eq).toHaveBeenCalledWith("owner_id", "owner");
  });
});

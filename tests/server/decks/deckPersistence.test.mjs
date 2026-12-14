// npm test -- tests/server/decks/deckPersistence.test.mjs
// - Creates a named draft and loads it through a fresh service instance.
// - Duplicates persisted contents independently and assigns a new ID and slot.
// - Allocates slots for creates and copies, then reuses deleted slots.
// - Requires explicit confirmation and rejects another account's operations.
// - Keeps default copy names within 50 characters and accepts an explicit name.
// - Database constraints prevent nonpositive and occupied slots.
// - RLS hides other users' decks and prevents inserting for another owner.
// - Persists completion, preserves it on duplication, and rejects invalid complete updates.
// - Does not let authenticated clients insert unvalidated complete decks directly.
// - Reopens an incomplete saved draft and continues editing the same deck.

import { beforeAll, beforeEach, afterAll, describe, it, expect } from "vitest";
import { createDeckService } from "../../../server/services/deckService.js";
import { createDeckTestDatabase, ownerId, otherId } from "../helpers/deckTestDatabase.mjs";
import { jjkBlueSukunaStarterDeck } from "../../../shared/src/starterDecks/jjkBlueSukunaStarterDeck.ts";

describe("deck persistence and database constraints", () => {
  let pg, database, service;
  beforeAll(async () => {
    ({ pg, database } = await createDeckTestDatabase());
    service = createDeckService(database);
  }, 20000);
  beforeEach(async () => { await pg.exec("TRUNCATE public.decks"); });
  afterAll(async () => { await pg?.close(); });

  it("creates a named draft and loads it through a fresh service instance", async () => {
    const deck = await service.createDeck(ownerId, { name: "  Sukuna  " });
    expect(deck).toMatchObject({ name: "Sukuna", slot: 1, cards: [], apCardIds: [] });
    expect(await createDeckService(database).listDecks(ownerId)).toEqual([deck]);
    expect(await service.listDecks(otherId)).toEqual([]);
  });

  it("persists starter copies as private, independently editable personal decks", async () => {
    const starter = jjkBlueSukunaStarterDeck;
    const original = structuredClone(starter);
    const copy = await service.duplicateDeck(ownerId, starter.id);
    const second = await service.duplicateDeck(ownerId, starter.id);
    expect(copy).toMatchObject({ cards: starter.cards, apCardIds: starter.apCardIds, isDraft: false, slot: 1 });
    expect(second.id).not.toBe(copy.id);
    expect(second.slot).toBe(2);
    await expect(service.getDeck(otherId, copy.id)).rejects.toMatchObject({ status: 404 });
    await service.renameDeck(ownerId, copy.id, { name: "My build" });
    await service.updateDeckContents(ownerId, copy.id, { cards: [], apCardIds: [], isDraft: true });
    await service.updateDeckSettings(ownerId, copy.id, { isArchived: true });
    const fresh = createDeckService(database);
    expect(await fresh.getDeck(ownerId, copy.id)).toMatchObject({
      name: "My build", cards: [], apCardIds: [], isDraft: true, isArchived: true,
    });
    expect(await fresh.getDeck(ownerId, second.id)).toEqual(second);
    expect(starter).toEqual(original);
  });

  it("duplicates persisted contents independently and assigns a new ID and slot", async () => {
    const source = await service.createDeck(ownerId, { name: "Original" });
    const cards = [{ cardId: "JJK_1_035", quantity: 4 }];
    await pg.query("UPDATE decks SET cards = $1, ap_card_ids = $2 WHERE id = $3",
      [JSON.stringify(cards), ["JJK_1_AP01"], source.id]);
    const copy = await service.duplicateDeck(ownerId, source.id);
    expect(copy).toMatchObject({ name: "Original Copy", slot: 2, cards, apCardIds: ["JJK_1_AP01"] });
    expect(copy.id).not.toBe(source.id);
    await service.renameDeck(ownerId, copy.id, { name: "Independent" });
    await pg.query("UPDATE decks SET cards = '[]'::jsonb WHERE id = $1", [copy.id]);
    expect((await service.listDecks(ownerId))[0]).toMatchObject({ name: "Original", cards });
  });

  it("allocates slots for creates and copies, then reuses deleted slots", async () => {
    const decks = [];
    for (let i = 1; i <= 15; i++) {
      const deck = await service.createDeck(ownerId, { name: `Deck ${i}` });
      expect(deck.slot).toBe(i);
      decks.push(deck);
    }
    expect((await service.duplicateDeck(ownerId, decks[0].id)).slot).toBe(16);
    expect((await service.duplicateDeck(ownerId, jjkBlueSukunaStarterDeck.id)).slot).toBe(17);
    expect((await service.createDeck(otherId, { name: "Separate account" })).slot).toBe(1);
    await service.deleteDeck(ownerId, decks[3].id, { confirm: true });
    await service.deleteDeck(ownerId, decks[1].id, { confirm: true });
    expect((await service.duplicateDeck(ownerId, decks[0].id)).slot).toBe(2);
    expect((await service.createDeck(ownerId, { name: "Reused" })).slot).toBe(4);
    expect(await service.listDecks(ownerId)).toHaveLength(17);
  });

  it("requires explicit confirmation and rejects another account's operations", async () => {
    const source = await service.createDeck(ownerId, { name: "Private" });
    await expect(service.deleteDeck(ownerId, source.id, {})).rejects.toMatchObject({ status: 400 });
    for (const operation of [
      () => service.renameDeck(otherId, source.id, { name: "Stolen" }),
      () => service.duplicateDeck(otherId, source.id),
      () => service.deleteDeck(otherId, source.id, { confirm: true }),
    ]) await expect(operation()).rejects.toMatchObject({ status: 404 });
    expect(await service.listDecks(ownerId)).toEqual([source]);
    await service.deleteDeck(ownerId, source.id, { confirm: true });
    expect(await service.listDecks(ownerId)).toEqual([]);
    await expect(service.deleteDeck(ownerId, source.id, { confirm: true })).rejects.toMatchObject({ status: 404 });
  });

  it("keeps default copy names within 50 characters and accepts an explicit name", async () => {
    const source = await service.createDeck(ownerId, { name: "x".repeat(50) });
    expect((await service.duplicateDeck(ownerId, source.id)).name).toBe("x".repeat(45) + " Copy");
    expect((await service.duplicateDeck(ownerId, source.id, { name: " Custom " })).name).toBe("Custom");
    await expect(service.duplicateDeck(ownerId, source.id, { name: " " })).rejects.toMatchObject({ status: 400 });
  });

  it("database constraints prevent nonpositive and occupied slots", async () => {
    const first = await service.createDeck(ownerId, { name: "First" });
    const second = await service.createDeck(ownerId, { name: "Second" });
    await expect(pg.query("UPDATE decks SET slot = 0 WHERE id = $1", [first.id])).rejects.toMatchObject({ code: "23514" });
    await expect(pg.query("UPDATE decks SET slot = 1 WHERE id = $1", [second.id])).rejects.toMatchObject({ code: "23505" });
  });

  it("RLS hides other users' decks and prevents inserting for another owner", async () => {
    await service.createDeck(otherId, { name: "Private" });
    await pg.exec(`SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub', '${ownerId}', false);`);
    try {
      expect((await pg.query("SELECT * FROM public.decks")).rows).toEqual([]);
      await expect(pg.query("INSERT INTO public.decks(user_id, name) VALUES ($1, 'Forbidden')", [otherId]))
        .rejects.toMatchObject({ code: "42501" });
      await pg.query("INSERT INTO public.decks(user_id, name) VALUES ($1, 'Owned')", [ownerId]);
      expect((await pg.query("SELECT name FROM public.decks")).rows).toEqual([{ name: "Owned" }]);
    } finally {
      await pg.exec("RESET ROLE");
    }
  });
  it("persists completion, preserves it on duplication, and rejects invalid complete updates", async () => {
    const draft = await service.createDeck(ownerId, { name: "Validated" });
    expect(draft.isDraft).toBe(true);
    const contents = { cards: jjkBlueSukunaStarterDeck.cards, apCardIds: jjkBlueSukunaStarterDeck.apCardIds, isDraft: false };
    const complete = await service.updateDeckContents(ownerId, draft.id, contents);
    expect(complete.isDraft).toBe(false);
    expect(await createDeckService(database).getDeck(ownerId, draft.id)).toEqual(complete);
    expect((await service.duplicateDeck(ownerId, draft.id)).isDraft).toBe(false);
    await expect(service.updateDeckContents(ownerId, draft.id, { cards: [], apCardIds: [], isDraft: false }))
      .rejects.toMatchObject({ status: 400 });
    expect(await service.getDeck(ownerId, draft.id)).toEqual(complete);
    expect((await service.updateDeckContents(ownerId, draft.id, { cards: [], apCardIds: [], isDraft: true })).isDraft).toBe(true);
  });

  it("does not let authenticated clients insert unvalidated complete decks directly", async () => {
    await pg.exec(`SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub', '${ownerId}', false);`);
    try {
      await expect(pg.query("INSERT INTO decks(user_id, name, is_draft) VALUES ($1, 'Bypass', false)", [ownerId]))
        .rejects.toMatchObject({ code: "42501" });
    } finally { await pg.exec("RESET ROLE"); }
  });

  it("reopens an incomplete saved draft and continues editing the same deck", async () => {
    const draft = await service.createDeck(ownerId, { name: "Work in progress" });
    const contents = { cards: [{ cardId: "JJK-1-036", quantity: 2 }], apCardIds: ["JJK-1-AP01"], isDraft: true };
    await service.updateDeckContents(ownerId, draft.id, contents);
    const fresh = createDeckService(database);
    expect(await fresh.getDeck(ownerId, draft.id)).toMatchObject(contents);
    expect((await fresh.listDecks(ownerId))[0]).toMatchObject({ id: draft.id, ...contents });
    const continued = await fresh.updateDeckContents(ownerId, draft.id, { ...contents, cards: [{ cardId: "JJK-1-036", quantity: 3 }] });
    expect(continued).toMatchObject({ id: draft.id, isDraft: true, cards: [{ cardId: "JJK-1-036", quantity: 3 }] });
  });

});

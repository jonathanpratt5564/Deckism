// npm test -- tests/server/decks/deckSettings.test.mjs
// - Persists independent settings across sessions and leaves version history for content changes.
// - Rejects non-owners and invalid combined updates without partially writing.
// - Rechecks a previously selected deck at game start and allows a valid deck after restoration.

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { jjkBlueSukunaStarterDeck } from "../../../shared/src/starterDecks/jjkBlueSukunaStarterDeck.ts";
import { createDeckService } from "../../../server/services/deckService.js";
import { createDeckTestDatabase, ownerId, otherId } from "../helpers/deckTestDatabase.mjs";
import { createGameDeckService } from "../../../server/services/gameDeckService.js";

describe("saved deck settings", () => {
  let pg, database, service;
  beforeAll(async () => {
    ({ pg, database } = await createDeckTestDatabase({ versions: true }));
    service = createDeckService(database);
  }, 20000);
  afterAll(async () => { await pg?.close(); });

  it("persists independent settings across sessions and leaves version history for content changes", async () => {
    const deck = await service.createDeck(ownerId, { name: "Library deck" });
    expect(deck).toMatchObject({ isFavorite: false, isArchived: false });
    await Promise.all([
      service.updateDeckSettings(ownerId, deck.id, { isFavorite: true }),
      service.updateDeckSettings(ownerId, deck.id, { isArchived: true }),
    ]);
    const returning = createDeckService(database);
    expect(await returning.getDeck(ownerId, deck.id)).toEqual({ ...deck, isFavorite: true, isArchived: true });
    expect(await returning.listVersions(ownerId, deck.id)).toEqual([]);

    const copy = await returning.duplicateDeck(ownerId, deck.id);
    expect(copy).toMatchObject({ isFavorite: false, isArchived: false });
    await returning.renameDeck(ownerId, deck.id, { name: "Renamed" });
    const [version] = await returning.listVersions(ownerId, deck.id);
    expect(await returning.restoreVersion(ownerId, deck.id, version.id, { confirm: true }))
      .toEqual({ ...deck, isFavorite: true, isArchived: true });
    expect(await returning.updateDeckSettings(ownerId, deck.id, { isArchived: false }))
      .toEqual({ ...deck, isFavorite: true });
    await returning.updateDeckSettings(ownerId, deck.id, { isFavorite: false });
    expect(await createDeckService(database).getDeck(ownerId, deck.id)).toEqual(deck);
  });

  it("rejects non-owners and invalid combined updates without partially writing", async () => {
    const deck = await service.createDeck(ownerId, { name: "Protected deck" });
    await expect(service.updateDeckSettings(otherId, deck.id, { isArchived: true }))
      .rejects.toMatchObject({ status: 404 });
    for (const input of [null, {}, { isFavorite: "true" }, { isFavorite: true, isArchived: null }]) {
      await expect(service.updateDeckSettings(ownerId, deck.id, input)).rejects.toMatchObject({ status: 400 });
    }
    expect(await service.getDeck(ownerId, deck.id)).toEqual(deck);
  });

  it("rechecks a previously selected deck at game start and allows a valid deck after restoration", async () => {
    const draft = await service.createDeck(ownerId, { name: "Gameplay deck" });
    const selection = createGameDeckService(service);
    await service.updateDeckContents(ownerId, draft.id, { ...jjkBlueSukunaStarterDeck, isDraft: false });
    await selection.select(ownerId, draft.id);
    await service.updateDeckSettings(ownerId, draft.id, { isArchived: true });
    await expect(selection.loadPlayerDeck(ownerId)).rejects.toThrow("Archived decks cannot be used");
    await expect(selection.select(ownerId, draft.id)).rejects.toMatchObject({ status: 400 });
    await service.updateDeckSettings(ownerId, draft.id, { isArchived: false });
    await expect(selection.select(ownerId, draft.id)).resolves.toBe(draft.id);
    await expect(selection.loadPlayerDeck(ownerId)).resolves.toMatchObject({ id: draft.id });
  });
});

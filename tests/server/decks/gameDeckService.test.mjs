// npm test -- tests/server/decks/gameDeckService.test.mjs
// - Requires a selection and never trusts an opponent's deck ID.
// - Rejects draft and invalid decks during selection and queue entry.
// - Reloads decks for private, casual, ranked, and tournament play and rejects a deck changed to draft.
// - Rejects selected decks that subsequently become invalid or are deleted.
// - Uses each owner's saved cards without exposing deck contents in public match metadata.
// - Requires a fresh valid deck at confirmation if a queued deck becomes invalid.
// - Revalidates a previously played deck when confirming a rematch ready check.
// - Does not queue a cancelled search after asynchronous validation finishes.
// - Lets every player select the built-in starter without a saved deck and validates it at match start.

import { describe, expect, it, vi } from "vitest";
import { createGameDeckService } from "../../../server/services/gameDeckService.js";
import { createInitialGame } from "../../../server/services/gameSetupService.js";
import { MatchService } from "../../../server/services/matchService.js";
import { jjkBlueSukunaStarterDeck, saoPurpleYunoStarterDeck, starterDecks } from "../../../shared/src/starterDecks/index.ts";

function setup() {
  const decks = new Map(["one", "two"].map((user) => [user, {
    ...structuredClone(jjkBlueSukunaStarterDeck), id: `${user}-deck`, name: `${user} deck`, isDraft: false,
  }]));
  const deckService = { getDeck: vi.fn(async (user, id) => {
    const deck = decks.get(user);
    if (!deck || deck.id !== id) throw Object.assign(new Error("Deck not found."), { status: 404 });
    return structuredClone(deck);
  }) };
  const selection = createGameDeckService(deckService);
  const matches = new MatchService(null, undefined, {
    createGameState: createInitialGame,
    loadPlayerDeck: (user) => selection.loadPlayerDeck(user),
    loadReadyDeck: (user, deckId) => selection.inspectDeck(user, deckId),
  });
  const players = ["one", "two"].map((id) => ({ id, username: id, socketIds: [`${id}-socket`] }));
  const selectBoth = () => Promise.all(players.map((player) => selection.select(player.id, `${player.id}-deck`)));
  return { decks, deckService, selection, matches, players, selectBoth };
}

describe("saved decks for authoritative gameplay", () => {
  it("requires a selection and never trusts an opponent's deck ID", async () => {
    const { selection, deckService } = setup();
    await expect(selection.loadPlayerDeck("one")).rejects.toThrow("Select a complete deck");
    await expect(selection.select("one", "two-deck")).rejects.toMatchObject({ status: 404 });
    expect(deckService.getDeck).toHaveBeenCalledWith("one", "two-deck");
    expect(selection.selectedId("one")).toBeNull();
  });

  it.each(["draft", "invalid"])("rejects a %s deck at selection and queue entry", async (kind) => {
    const { decks, selection, matches } = setup();
    const deck = decks.get("one");
    if (kind === "draft") deck.isDraft = true;
    else deck.cards.pop();
    await expect(selection.select("one", "one-deck")).rejects.toThrow("cannot be played");
    await expect(matches.findPublicMatch("one-socket", "one", "one")).rejects.toThrow();
    expect(matches.queuedUser.size).toBe(0);
    expect(matches.matches.size).toBe(0);
  });

  it.each(["private", "casual", "ranked", "tournament"])("reloads decks before %s play and rejects a deck changed to draft", async (mode) => {
    const { decks, selection, matches, players, selectBoth } = setup();
    await selectBoth();
    expect(selection.selectedId("one")).toBe("one-deck");
    decks.get("one").isDraft = true;
    await expect(matches.startMatchForPlayers(players, mode)).rejects.toThrow("Draft decks cannot be used");
    expect(matches.matches.size).toBe(0);
    expect(matches.userMatch.size).toBe(0);
    expect(matches.startingUsers.size).toBe(0);
  });

  it.each(["invalid", "deleted"])("rejects %s decks even after selection", async (kind) => {
    const { decks, matches, players, selectBoth } = setup();
    await selectBoth();
    if (kind === "deleted") decks.delete("one");
    else decks.get("one").apCardIds.pop();
    await expect(matches.startMatchForPlayers(players)).rejects.toThrow();
    expect(matches.matches.size).toBe(0);
  });

  it("uses each owner's saved cards without exposing deck contents in public match metadata", async () => {
    const { decks, matches, players, selectBoth } = setup();
    decks.get("one").cards[0].cardId = "JJK-1-035";
    await selectBoth();
    const match = await matches.startMatchForPlayers(players);
    const game = matches.matches.get(match.id).gameState;
    const allMainCards = (player) => [...player.deck, ...player.hand, ...player.life];
    expect(allMainCards(game.player1)).toHaveLength(50);
    expect(allMainCards(game.player1).filter((card) => card.card.id === "JJK-1-035")).toHaveLength(4);
    expect(allMainCards(game.player2).filter((card) => card.card.id === "JJK-1-035")).toHaveLength(0);
    expect(match.players.every((player) => !("deck" in player))).toBe(true);
  });

  it("requires a fresh valid deck at confirmation if a queued deck becomes invalid", async () => {
    const { decks, matches, selectBoth } = setup();
    await selectBoth();
    expect(await matches.findPublicMatch("one-socket", "one", "one", "casual")).toEqual({ queued: true });
    decks.get("one").isDraft = true;
    const { preMatch } = await matches.findPublicMatch("two-socket", "two", "two", "casual");
    await expect(matches.setReady(preMatch.id, "one", true, preMatch.revision)).rejects.toThrow("Draft decks");
    expect(matches.queuedUser.size).toBe(0);
    expect(matches.matches.size).toBe(0);
  });

  it("revalidates a previously played deck when confirming a rematch ready check", async () => {
    const { decks, matches, players, selectBoth } = setup();
    await selectBoth();
    const match = await matches.startMatchForPlayers(players);
    await matches.forfeitUser("one");
    decks.get("one").isDraft = true;
    expect((await matches.requestRematch(match.id, "one", "one-socket")).started).toBe(false);
    const { preMatch } = await matches.requestRematch(match.id, "two", "two-socket");
    await expect(matches.setReady(preMatch.id, "one", true, preMatch.revision)).rejects.toThrow("Draft decks");
    expect(matches.matches.size).toBe(1);
  });

  it("does not queue a cancelled search after asynchronous validation finishes", async () => {
    let finish;
    const matches = new MatchService(null, undefined, { loadPlayerDeck: () => new Promise((resolve) => { finish = resolve; }) });
    const search = matches.findPublicMatch("socket", "one", "one");
    expect(matches.cancelPublicSearch("socket", "one")).toBe(true);
    finish({});
    expect(await search).toMatchObject({ cancelled: true, queued: false });
    expect(matches.queuedUser.size).toBe(0);
  });
  it("lets every player select the built-in starter without a saved deck and validates it at match start", async () => {
    const { decks, deckService, selection, matches, players } = setup();
    decks.clear();
    for (const player of players) {
      expect(await selection.select(player.id, jjkBlueSukunaStarterDeck.id)).toBe(jjkBlueSukunaStarterDeck.id);
    }
    const loaded = await selection.loadPlayerDeck("one");
    expect(loaded.name).toBe("Blue JJK Starter Deck");
    loaded.cards[0].quantity = 99;
    expect((await selection.loadPlayerDeck("two")).cards[0].quantity).toBe(4);
    expect((await matches.startMatchForPlayers(players)).status).toBe("ready");
    expect(await selection.select("one", saoPurpleYunoStarterDeck.id)).toBe(saoPurpleYunoStarterDeck.id);
    expect((await selection.loadPlayerDeck("one")).name).toBe("Purple Yuno");
    for (const starter of starterDecks) {
      expect(await selection.select("two", starter.id)).toBe(starter.id);
    }
    expect(deckService.getDeck).not.toHaveBeenCalled();
  });

});

/*
 * Run from the repository root:
 * npx vitest run --config tests/vitest.config.mts tests/server/matches/preMatch.test.mjs
 *
 * Tests:
 * - Pairing publishes both selected deck snapshots and initial readiness to both sockets.
 * - Spectators cannot join, confirm, or select another player's deck.
 * - Valid confirmations and cancellations publish synchronized readiness.
 * - Draft and invalid decks are rejected with explanations.
 * - Deck changes reset both statuses, publish the new contents, and reject stale confirmations.
 * - One confirmation cannot start a match, while two start one game with the confirmed snapshots.
 * - A disconnect resets readiness, and reconnecting restores the same ready check.
 * - An in-flight confirmation cannot commit after the player cancels it.
 * - Two ranked players paired by the periodic queue pass enter a ready check.
 * - An accepted private rematch opens a fresh ready check and allows a different deck.
 */
import { describe, expect, it, vi } from "vitest";
import { MatchService } from "../../../server/services/matchService.js";
import { createInitialGame } from "../../../server/services/gameSetupService.js";
import { jjkBlueSukunaStarterDeck as starter } from "../../../shared/src/starterDecks/jjkBlueSukunaStarterDeck.ts";

async function setup() {
  const makeDeck = (id, name) => ({ ...structuredClone(starter), id, name });
  const alice = makeDeck("alice", "Alice's deck");
  const bob = makeDeck("bob", "Bob's deck");
  const replacement = makeDeck("replacement", "Replacement deck");
  replacement.cards[0].cardId = "JJK-1-035";
  const draft = { ...makeDeck("draft", "Draft deck"), isDraft: true };
  const invalid = makeDeck("invalid", "Invalid deck");
  invalid.cards = [];
  const available = { alice: [alice, replacement, draft, invalid], bob: [bob] };
  const loadReadyDeck = vi.fn(async (user, id) => {
    const deck = available[user]?.find((entry) => entry.id === id);
    if (!deck) throw new Error("Deck not found.");
    return structuredClone(deck);
  });
  const updated = vi.fn();
  const createGameState = vi.fn(createInitialGame);
  const service = new MatchService(undefined, undefined, {
    loadPlayerDeck: async (user) => available[user][0],
    loadReadyDeck, onReadyChanged: updated, createGameState,
  });
  expect(await service.findPublicMatch("sa", "alice", "Alice")).toEqual({ queued: true });
  const { preMatch, match } = await service.findPublicMatch("sb", "bob", "Bob");
  expect(match).toBeUndefined();
  return { service, preMatch, updated, createGameState, loadReadyDeck, alice, bob, replacement };
}

describe("public pre-match ready checks", () => {
  it("publishes both selected decks to both players and limits access to participants", async () => {
    const { service, preMatch, updated, alice, bob } = await setup();
    expect(updated).toHaveBeenLastCalledWith(preMatch, ["sa", "sb"]);
    expect(preMatch.players).toEqual([
      expect.objectContaining({ username: "Alice", ready: false, deck: expect.objectContaining({ name: alice.name, cards: alice.cards }) }),
      expect.objectContaining({ username: "Bob", ready: false, deck: expect.objectContaining({ name: bob.name, apCardIds: bob.apCardIds }) }),
    ]);
    expect(() => service.joinReadyCheck(preMatch.id, "stranger", "ss")).toThrow("no longer available");
    await expect(service.setReady(preMatch.id, "stranger", true, 0)).rejects.toThrow("no longer available");
    await expect(service.selectReadyDeck(preMatch.id, "alice", "bob")).rejects.toThrow("Deck not found");
  });

  it("broadcasts confirmation and cancellation without starting a one-sided match", async () => {
    const { service, preMatch: { id }, updated, createGameState } = await setup();
    const ready = await service.setReady(id, "alice", true, 0);
    expect(ready.preMatch.players.map((player) => player.ready)).toEqual([true, false]);
    expect(updated).toHaveBeenLastCalledWith(ready.preMatch, ["sa", "sb"]);
    const cancelled = await service.setReady(id, "alice", false, 0);
    expect(cancelled.preMatch.players.map((player) => player.ready)).toEqual([false, false]);
    expect(updated).toHaveBeenLastCalledWith(cancelled.preMatch, ["sa", "sb"]);
    expect(createGameState).not.toHaveBeenCalled();
  });

  it.each([["draft", /Draft decks/], ["invalid", /50/]])("rejects a %s deck", async (deck, explanation) => {
    const { service, preMatch: { id }, createGameState } = await setup();
    const updated = await service.selectReadyDeck(id, "alice", deck);
    await expect(service.setReady(id, "alice", true, updated.revision)).rejects.toThrow(explanation);
    expect(service.joinReadyCheck(id, "bob", "sb").players[0].ready).toBe(false);
    expect(createGameState).not.toHaveBeenCalled();
  });

  it("resets readiness on a deck change and starts once with the confirmed decks", async () => {
    const { service, preMatch: { id }, updated, createGameState, replacement, bob } = await setup();
    await service.setReady(id, "bob", true, 0);
    const changed = await service.selectReadyDeck(id, "alice", replacement.id);
    expect(changed.players.map((player) => player.ready)).toEqual([false, false]);
    expect(changed.players[0].deck.cards).toEqual(replacement.cards);
    expect(updated).toHaveBeenLastCalledWith(changed, ["sa", "sb"]);
    await expect(service.setReady(id, "bob", true, 0)).rejects.toThrow(/review both decks/i);
    await service.setReady(id, "bob", true, changed.revision);
    expect(createGameState).not.toHaveBeenCalled();
    const { match } = await service.setReady(id, "alice", true, changed.revision);
    expect(match.id).toBe(id);
    expect(createGameState).toHaveBeenCalledTimes(1);
    expect(createGameState.mock.calls[0][0].map((player) => player.deck)).toEqual([replacement, bob]);
    await expect(service.setReady(id, "alice", true, changed.revision)).rejects.toThrow("no longer available");
  });

  it("resets readiness on disconnect and restores access on reconnect", async () => {
    const { service, preMatch: { id } } = await setup();
    await service.setReady(id, "alice", true, 0);
    service.leaveReadySocket("sb", "bob");
    const offline = service.joinReadyCheck(id, "alice", "sa");
    expect(offline.players.map((player) => player.ready)).toEqual([false, false]);
    expect(offline.players[1].connected).toBe(false);
    await expect(service.setReady(id, "alice", true, offline.revision)).rejects.toThrow("reconnect");
    expect(service.joinReadyCheck(id, "bob", "sb-new").players[1].connected).toBe(true);
  });

  it("does not let an in-flight confirmation override cancellation", async () => {
    const { service, preMatch: { id }, loadReadyDeck, alice } = await setup();
    let finish;
    loadReadyDeck.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    const confirmation = service.setReady(id, "alice", true, 0);
    await service.setReady(id, "alice", false, 0);
    finish(alice);
    await expect(confirmation).rejects.toThrow("ready check changed");
    expect(service.joinReadyCheck(id, "bob", "sb").players[0].ready).toBe(false);
  });

  it("opens a ready check when ranked search windows expand enough to pair", async () => {
    const updated = vi.fn();
    const service = new MatchService(undefined, undefined, {
      loadPlayerDeck: async () => starter,
      loadRankedRating: async (id) => id === "alice" ? 1000 : 1150,
      onReadyChanged: updated,
    });
    clearInterval(service.rankedQueueTimer);
    expect(await service.findPublicMatch("sa", "alice", "Alice", "ranked")).toEqual({ queued: true });
    expect(await service.findPublicMatch("sb", "bob", "Bob", "ranked")).toEqual({ queued: true });
    for (const entry of service.publicQueues.ranked) entry.enqueuedAt -= 5000;
    await service.processRankedQueue();
    expect(updated).toHaveBeenLastCalledWith(expect.objectContaining({ mode: "ranked" }), ["sa", "sb"]);
    expect(service.matches.size).toBe(0);
  });

  it("allows changing decks before starting an accepted private rematch", async () => {
    const { alice, bob, replacement, loadReadyDeck } = await setup();
    const service = new MatchService(undefined, undefined, { createGameState: createInitialGame, loadReadyDeck });
    const original = service.createMatchForPlayers([
      { id: "alice", username: "Alice", socketIds: ["sa"], deck: alice },
      { id: "bob", username: "Bob", socketIds: ["sb"], deck: bob },
    ]);
    await service.forfeitUser("alice");
    expect((await service.requestRematch(original.id, "alice", "sa")).started).toBe(false);
    const { preMatch } = await service.requestRematch(original.id, "bob", "sb");
    expect(preMatch.mode).toBe("private");
    expect(preMatch.players.map((player) => [player.deck.id, player.ready])).toEqual([["alice", false], ["bob", false]]);
    expect(service.matches.size).toBe(1);
    expect(service.joinRematchReadyCheck(original.id, "bob", "sb-new")).toEqual(preMatch);
    const changed = await service.selectReadyDeck(preMatch.id, "alice", replacement.id);
    await service.setReady(preMatch.id, "alice", true, changed.revision);
    expect(service.matches.size).toBe(1);
    const { match } = await service.setReady(preMatch.id, "bob", true, changed.revision);
    expect(match.matchType).toBe("private");
    expect(service.matches.get(match.id).players[0].deckSnapshot.id).toBe(replacement.id);
  });
});

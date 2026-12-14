// npm test -- tests/server/matches/matchService.test.mjs
// - Records public events in order.
// - Shows revealed public cards with identifiers.
// - Shows readable resolved effect text.
// - Does not expose hidden card details for draw events.
// - Starts at 100 MMR and widens by 100 every five seconds.
// - Pairs only when both players' ranges cover the rating gap.
// - Chooses the closest eligible rating instead of the first queued player.
// - Advances a connected player's remaining phases when their turn timer expires.
// - Auto-concedes after disconnect grace plus the turn timeout.
// - Skips the reconnect grace period after the disconnect limit is reached.
// - Only sends private candidates to the designated chooser.
// - Rejects invalid choices without committing and resumes a valid choice once.
// - Completes the match and releases its players after lethal combat.
// - Persists the decks used by each player with a completed match.
// - Saves the start time, turn count, a copy of both decks, and each player's stats for the match summary.
// - Copies each player's deck when the match is created, so later edits don't change the summary.
// - Adds round-based schmeckles to both balances once when a match completes.
// - Broadcasts ranked points and rewards to both players when a ranked match is forfeited.
// - Captures initial replay state and keeps replay access limited to match participants.
// - Records UUID-safe history and releases both players when either player concedes a starter-deck match.
// - Records a normally completed starter match without saving built-in IDs as UUIDs.

import { jjkBlueSukunaStarterDeck, saoPurpleYunoStarterDeck } from "../../../shared/src/starterDecks/index.ts";
import { afterEach, describe, expect, it, vi } from "vitest";

import { MatchService } from "../../../server/services/matchService.js";

describe("MatchService public logging", () => {
  it("records public events in order", () => {
    const service = new MatchService();
    const match = service.createMatch({ username: "Player One" });

    service.recordEvent(match.matchId, {
      type: "draw",
      turn: 1,
      player: "Player One",
      count: 2,
    });
    const result = service.recordEvent(match.matchId, {
      type: "damage",
      turn: 1,
      player: "Opponent",
      amount: 1,
    });

    expect(result.view.log.slice(1)).toEqual([
      "Turn 1 - Player One drew 2 cards.",
      "Turn 1 - Opponent took 1 damage.",
    ]);
  });

  it("shows revealed public cards with identifiers", () => {
    const service = new MatchService();
    const match = service.createMatch({ username: "Player One" });

    const result = service.recordEvent(match.matchId, {
      type: "reveal",
      turn: 2,
      player: "Opponent",
      cards: [{ cardId: "JJK-1-058", cardName: "Masamichi Yaga" }],
      reason: "trigger",
    });

    expect(result.entry.message).toBe(
      "Turn 2 - Opponent revealed JJK-1-058 (Masamichi Yaga) from trigger.",
    );
  });

  it("shows readable resolved effect text", () => {
    const service = new MatchService();
    const match = service.createMatch({ username: "Player One" });

    const result = service.recordEvent(match.matchId, {
      type: "effect",
      turn: 3,
      card: { cardId: "JJK-1-036", cardName: "Kiyotaka Ijichi" },
      timing: "main",
      effectText: "This character gains 1 energy generation this turn.",
    });

    expect(result.entry.message).toBe(
      "Turn 3 - JJK-1-036 (Kiyotaka Ijichi) [main]: This character gains 1 energy generation this turn.",
    );
  });

  it("does not expose hidden card details for draw events", () => {
    const service = new MatchService();
    const match = service.createMatch({ username: "Player One" });

    const result = service.recordEvent(match.matchId, {
      type: "draw",
      turn: 1,
      player: "Opponent",
      count: 1,
      cards: [{ cardId: "JJK-1-058", cardName: "Masamichi Yaga" }],
    });

    expect(result.entry.message).toBe("Turn 1 - Opponent drew 1 card.");
    expect(result.entry.message).not.toContain("JJK-1-058");
    expect(result.entry.message).not.toContain("Masamichi Yaga");
  });
});

describe("ranked matchmaking windows", () => {
  const service = new MatchService();

  it("starts at 100 MMR and widens by 100 every five seconds", () => {
    const entry = { enqueuedAt: 0 };
    expect(service.rankedRange(entry, 0)).toBe(100);
    expect(service.rankedRange(entry, 4999)).toBe(100);
    expect(service.rankedRange(entry, 5000)).toBe(200);
    expect(service.rankedRange(entry, 10000)).toBe(300);
  });

  it("pairs only when both players' ranges cover the rating gap", () => {
    const queue = [
      { rating: 1000, enqueuedAt: 0 },
      { rating: 1150, enqueuedAt: 0 },
    ];
    service.publicQueues.ranked = queue;
    expect(service.findRankedPair(4999)).toBeNull();
    expect(service.findRankedPair(5000)).toEqual([0, 1]);
    expect(service.findRankedPair(20000)).toEqual([0, 1]);

    const newlyQueued = { rating: 1150, enqueuedAt: 20000 };
    expect(
      service.findRankedOpponentIndex(queue.slice(0, 1), newlyQueued, 20000),
    ).toBe(-1);
  });

  it("chooses the closest eligible rating instead of the first queued player", () => {
    const queue = [
      { rating: 950, enqueuedAt: 0 },
      { rating: 1050, enqueuedAt: 0 },
      { rating: 1030, enqueuedAt: 0 },
    ];
    expect(
      service.findRankedOpponentIndex(
        queue,
        { rating: 1000, enqueuedAt: 0 },
        0,
      ),
    ).toBe(2);
  });
});

import { createGame } from "../../../engine/src/game.ts";
import { card as fixtureCard } from "../../engine/abilities/abilityFixture.ts";
import { processGameAction } from "../../../engine/src/actionProcessor.ts";
import { resolveCardEffects } from "../../../engine/src/effectResolver.ts";

afterEach(() => {
  vi.useRealTimers();
});

describe("match timers", () => {
  it("advances a connected player's remaining phases when their turn timer expires", async () => {
    vi.useFakeTimers();
    const game = createGame([], [fixtureCard("start-draw")]);
    game.activePlayer = "player1";
    game.firstPlayer = "player1";
    game.secondPlayer = "player2";
    game.gamePhase = "mainFirstPlayer";
    const service = new MatchService(null, 1000, {
      createGameState: () => game,
      processGameAction,
      playTimerMs: 1000,
    });
    const state = service.createMatchForPlayers([
      { id: "one", username: "One", socketIds: ["socket-one"] },
      { id: "two", username: "Two", socketIds: ["socket-two"] },
    ]);
    const match = service.matches.get(state.id);

    await vi.advanceTimersByTimeAsync(1000);

    expect(match.status).toBe("ready");
    expect(match.gameState.activePlayer).toBe("player2");
    expect(match.gameState.gamePhase).toMatch(/SecondPlayer$/);
    expect(match.result).toBeUndefined();
    service.clearPlayTimer(match);
  });

  it("auto-concedes after disconnect grace plus the turn timeout", async () => {
    vi.useFakeTimers();
    const game = createGame([], []);
    game.activePlayer = "player1";
    game.firstPlayer = "player1";
    game.secondPlayer = "player2";
    game.gamePhase = "mainFirstPlayer";
    const changes = [];
    const service = new MatchService((change) => changes.push(change), 1000, {
      createGameState: () => game,
      playTimerMs: 1000,
    });
    const state = service.createMatchForPlayers([
      { id: "one", username: "One", socketIds: ["socket-one"] },
      { id: "two", username: "Two", socketIds: ["socket-two"] },
    ]);
    const match = service.matches.get(state.id);
    const disconnectStartedAt = Date.now();

    service.leaveSocket("socket-one");
    expect(match.players[0].disconnectDeadlineAt).toBe(
      disconnectStartedAt + 2000,
    );
    expect(
      service.getPlayerGameView(match, "two").opponentDisconnectDeadlineAt,
    ).toBe(disconnectStartedAt + 2000);
    await vi.advanceTimersByTimeAsync(1999);
    expect(match.status).toBe("ready");
    await vi.advanceTimersByTimeAsync(1);

    expect(match.status).toBe("completed");
    expect(match.result).toMatchObject({
      winnerId: "two",
      loserId: "one",
      reason: "disconnect_timeout",
    });
    expect(changes.at(-1).match.status).toBe("completed");
  });

  it("skips the reconnect grace period after the disconnect limit is reached", async () => {
    vi.useFakeTimers();
    const game = createGame([], []);
    game.activePlayer = "player1";
    game.firstPlayer = "player1";
    game.secondPlayer = "player2";
    game.gamePhase = "mainFirstPlayer";
    const service = new MatchService(null, 5000, {
      createGameState: () => game,
      playTimerMs: 1000,
      maxDisconnectCount: 1,
    });
    const state = service.createMatchForPlayers([
      { id: "one", username: "One", socketIds: ["socket-one"] },
      { id: "two", username: "Two", socketIds: ["socket-two"] },
    ]);
    const match = service.matches.get(state.id);
    const disconnectStartedAt = Date.now();

    service.leaveSocket("socket-one");
    expect(match.players[0].disconnectCount).toBe(1);
    expect(match.players[0].disconnectDeadlineAt).toBe(
      disconnectStartedAt + 1000,
    );
    expect(service.getMatch(match.id).players[0].noGracePeriod).toBe(true);
    await vi.advanceTimersByTimeAsync(1000);

    expect(match.status).toBe("completed");
    expect(match.result.reason).toBe("disconnect_timeout");
  });
});

function abilityFixture({
  awardMatchPoints,
  saveMatchResult,
  matchType = "private",
} = {}) {
  const game = createGame([], []);
  game.activePlayer = "player1";
  game.firstPlayer = "player1";
  game.secondPlayer = "player2";
  game.gamePhase = "mainFirstPlayer";
  const instance = (id, abilities = []) => ({
    instanceId: id,
    card: {
      id,
      name: id,
      type: "Character",
      color: "Blue",
      baseBp: 3000,
      baseAp: 0,
      baseEnergyRequired: 0,
      numericModifiers: new Map(),
      booleanModifiers: new Set(),
      abilities,
    },
    bp: 3000,
    apCost: 0,
    energyRequired: 0,
    energyGeneration: 0,
    active: true,
    faceUp: true,
    frozen: false,
    statModifiers: [],
    location: [],
  });
  const source = instance("source", [
    {
      timing: "onPlay",
      steps: [
        { do: "draw", n: 1 },
        { do: "fromHand", side: "opponent", min: 1, max: 1, to: "sideline" },
      ],
    },
  ]);
  source.location = game.player1.frontLine;
  game.player1.frontLine.push(source);
  const secret = instance("opponent-secret");
  secret.location = game.player2.hand;
  game.player2.hand.push(secret);
  const drawn = instance("private-draw");
  drawn.location = game.player1.deck;
  game.player1.deck.push(drawn);
  resolveCardEffects(game, "player1", source, "onPlay");
  const service = new MatchService(null, 1000, {
    createGameState: () => game,
    processGameAction,
    awardMatchPoints,
    saveMatchResult,
  });
  const publicMatch = service.createMatchForPlayers(
    [
      { id: "one", username: "One", socketIds: [] },
      { id: "two", username: "Two", socketIds: [] },
    ],
    matchType,
  );
  return { service, match: service.matches.get(publicMatch.id) };
}

describe("ability choice projection and commits", () => {
  it("redacts hidden stack identities from the other seat", () => {
    const { service, match } = abilityFixture();
    const host = match.gameState.player1.frontLine[0];
    host.stackedInstances = [
      { ...host, faceUp: false, instanceId: "private-under", card: { ...host.card, id: "KGR-1-022" } },
      { ...host, faceUp: true, instanceId: "raid-base" },
    ];
    const own = service.getPlayerGameView(match, "one").you.frontLine[0];
    const other = service.getPlayerGameView(match, "two");
    expect(own.privateUnder).toEqual([{ instanceId: "private-under", cardId: "KGR-1-022" }]);
    expect(other.opponent.frontLine[0].underCount).toBe(1);
    expect(JSON.stringify(other)).not.toMatch(/private-under|KGR-1-022/);
    const prompt = match.gameState.effects.pending;
    prompt.revealedCards = [{ instanceId: "private-under", cardId: "KGR-1-022" }];
    expect(service.getPlayerGameView(match, "one").revealedUnder).toBeUndefined();
    prompt.publicReveal = true;
    const revealed = service.getPlayerGameView(match, "one");
    expect(revealed.revealedUnder).toEqual(["KGR-1-022"]);
    expect(revealed.pendingEffect).toBeUndefined();
  });

  it("only sends private candidates to the designated chooser", () => {
    const { service, match } = abilityFixture();
    const controller = service.getPlayerGameView(match, "one");
    const chooser = service.getPlayerGameView(match, "two");
    expect(controller.pendingEffect).toBeUndefined();
    expect(controller.waitingForEffect).toBe(true);
    expect(JSON.stringify(controller)).not.toContain("opponent-secret");
    expect(chooser.pendingEffect.choiceCards).toEqual([
      { instanceId: "opponent-secret", cardId: "opponent-secret" },
    ]);
    expect(JSON.stringify(chooser)).not.toContain("private-draw");
  });
  it("rejects invalid choices without committing and resumes a valid choice once", async () => {
    const { service, match } = abilityFixture();
    const request = (requestId, ids) => ({
      matchId: match.id,
      requestId,
      expectedVersion: 0,
      action: { type: "resolveEffect", choice: { targetInstanceIds: ids } },
    });
    const rejected = await service.processPlayerAction(
      "two",
      request("bad", ["private-draw"]),
    );
    expect(rejected.ok).toBe(false);
    expect(match.gameVersion).toBe(0);
    expect(match.gameState.player2.hand).toHaveLength(1);
    const accepted = await service.processPlayerAction(
      "two",
      request("good", ["opponent-secret"]),
    );
    expect(accepted.ok).toBe(true);
    expect(match.gameState.player1.hand).toHaveLength(1);
    expect(match.gameState.player2.hand).toHaveLength(0);
    expect(match.gameVersion).toBe(1);
    await service.processPlayerAction(
      "two",
      request("good", ["opponent-secret"]),
    );
    expect(match.gameVersion).toBe(1);
  });
});

it("completes the match and releases its players after lethal combat", async () => {
  const { service, match } = abilityFixture();
  match.gameState.effects = undefined;
  match.gameState.gamePhase = "attackFirstPlayer";
  const attack = await service.processPlayerAction("one", {
    matchId: match.id,
    requestId: "attack",
    expectedVersion: 0,
    action: { type: "attack", instanceId: "source" },
  });
  expect(attack.ok).toBe(true);
  expect(match.status).toBe("completed");
  expect(match.result).toEqual({
    winnerId: "one",
    loserId: "two",
    reason: "life",
  });
  expect(service.userMatch.has("one")).toBe(false);
  expect(service.userMatch.has("two")).toBe(false);
});

it("persists the decks used by each player with a completed match", async () => {
  const savedResults = [];
  const service = new MatchService(null, undefined, {
    saveMatchResult: async (result) => savedResults.push(result),
  });
  const created = service.createMatchForPlayers([
    { id: "one", username: "One", socketIds: [], deck: { id: "deck-one" } },
    { id: "two", username: "Two", socketIds: [], deck: { id: "deck-two" } },
  ]);
  const match = service.matches.get(created.id);
  match.result = { winnerId: "one", loserId: "two", reason: "life" };

  await service.persistMatchResult(match);

  expect(savedResults).toHaveLength(1);
  expect(savedResults[0]).toMatchObject({
    winnerDeckId: "deck-one",
    loserDeckId: "deck-two",
  });
});

it("saves the start time, turn count, a copy of both decks, and each player's stats for the match summary", async () => {
  const saved = [];
  const { service, match } = abilityFixture({
    saveMatchResult: async (result) => saved.push(result),
  });
  const deck = {
    id: "deck-one",
    name: "Cursed Rush",
    cards: [{ cardId: "JJK-1-036", quantity: 4 }],
    apCardIds: ["AP-1"],
  };
  match.players[0].deckSnapshot = {
    ...deck,
    cards: [...deck.cards],
    apCardIds: [...deck.apCardIds],
  };
  match.gameState.effects = undefined;
  match.gameState.gamePhase = "attackFirstPlayer";
  await service.processPlayerAction("one", {
    matchId: match.id,
    requestId: "attack",
    expectedVersion: 0,
    action: { type: "attack", instanceId: "source" },
  });
  expect(saved).toHaveLength(1);
  expect(Date.parse(saved[0].startedAt)).not.toBeNaN();
  expect(saved[0].turnCount).toBe(match.gameState.turn);
  expect(saved[0].winnerDeck).toEqual(deck);
  expect(saved[0].loserDeck).toBeNull();
  expect(saved[0].winnerStats).toMatchObject({
    cardsPlayed: 0,
    attacks: 1,
    abilitiesUsed: 0,
    lifeLeft: expect.any(Number),
  });
  expect(saved[0].loserStats).toMatchObject({
    cardsPlayed: 0,
    attacks: 0,
    abilitiesUsed: 0,
    lifeLeft: 0,
  });
});
it("copies each player's deck when the match is created, so later edits don't change the summary", () => {
  const service = new MatchService(null, undefined, {});
  const deck = {
    id: "deck-one",
    name: "Cursed Rush",
    cards: [{ cardId: "JJK-1-036", quantity: 4 }],
    apCardIds: [],
  };
  const created = service.createMatchForPlayers([
    { id: "one", username: "One", socketIds: [], deck },
    { id: "two", username: "Two", socketIds: [] },
  ]);
  deck.name = "Renamed later";
  deck.cards[0].quantity = 1;
  const [one, two] = service.matches.get(created.id).players;
  expect(one.deckSnapshot).toEqual({
    id: "deck-one",
    name: "Cursed Rush",
    cards: [{ cardId: "JJK-1-036", quantity: 4 }],
    apCardIds: [],
  });
  expect(two.deckSnapshot).toBeNull();
});

it("adds round-based schmeckles to both balances once when a match completes", async () => {
  const balances = new Map([
    ["one", 0],
    ["two", 0],
  ]);
  const awarded = new Set();
  const awardCalls = [];
  const awardMatchPoints = async (matchId, playerId, points) => {
    awardCalls.push({ matchId, playerId, points });
    const key = `${matchId}:${playerId}`;
    const isNewAward = !awarded.has(key);
    if (isNewAward) {
      awarded.add(key);
      balances.set(playerId, balances.get(playerId) + points);
    }
    return {
      data: [{ awarded: isNewAward, points_balance: balances.get(playerId) }],
      error: null,
    };
  };
  const { service, match } = abilityFixture({
    awardMatchPoints,
    matchType: "ranked",
  });
  match.gameState.effects = undefined;
  match.gameState.gamePhase = "attackFirstPlayer";
  match.gameState.round = 4;
  const attackRequest = {
    matchId: match.id,
    requestId: "award-attack",
    expectedVersion: 0,
    action: { type: "attack", instanceId: "source" },
  };
  const completion = await service.processPlayerAction("one", attackRequest);

  expect(completion.ok).toBe(true);
  expect(awardCalls).toHaveLength(2);
  expect(balances).toEqual(
    new Map([
      ["one", 80],
      ["two", 60],
    ]),
  );
  expect(service.getPlayerGameView(match, "one").reward).toMatchObject({
    points: 80,
    balance: 80,
    endingRound: 4,
    outcome: "victory",
  });
  expect(service.getPlayerGameView(match, "two").reward).toMatchObject({
    points: 60,
    balance: 60,
    endingRound: 4,
    outcome: "defeat",
  });

  await service.processPlayerAction("one", attackRequest);
  expect(awardCalls).toHaveLength(2);
  expect(balances).toEqual(
    new Map([
      ["one", 80],
      ["two", 60],
    ]),
  );
});

it("broadcasts ranked points and rewards to both players when a ranked match is forfeited", async () => {
  const changes = [];
  const rankedCalls = [];
  const rankedProgress = new Map([
    ["one", { displayedPointsChange: 20, displayedPoints: 1020, tier: 11 }],
    ["two", { displayedPointsChange: -20, displayedPoints: 980, tier: 10 }],
  ]);
  const service = new MatchService(
    (change) => changes.push(change),
    undefined,
    {
      createGameState: () => createGame([], []),
      applyRankedResult: async (result) => { rankedCalls.push(result); return rankedProgress; },
    },
  );
  const match = service.createMatchForPlayers(
    [
      { id: "one", username: "One", socketIds: ["one-socket"] },
      { id: "two", username: "Two", socketIds: ["two-socket"] },
    ],
    "ranked",
  );

  await service.forfeitUser("two");

  expect(rankedCalls[0]).toMatchObject({ winnerId: "one", loserId: "two", resultReason: "resigned" });

  const finalChange = changes.at(-1);
  const oneUpdate = finalChange.gameUpdates.find((update) =>
    update.socketIds.includes("one-socket"),
  );
  const twoUpdate = finalChange.gameUpdates.find((update) =>
    update.socketIds.includes("two-socket"),
  );
  expect(finalChange.match.id).toBe(match.id);
  expect(oneUpdate.view.rankedProgress).toEqual(rankedProgress.get("one"));
  expect(twoUpdate.view.rankedProgress).toEqual(rankedProgress.get("two"));
  expect(oneUpdate.view.reward).toMatchObject({ outcome: "victory" });
  expect(twoUpdate.view.reward).toMatchObject({ outcome: "defeat" });
  expect(
    service.matches
      .get(match.id)
      .players.every((player) => player.socketIds.size === 0),
  ).toBe(true);
});

it.each(["resigned", "disconnect_timeout", "play_timeout"])(
  "passes the %s reason to ranked settlement for the losing player",
  async (reason) => {
    let rankedInput;
    const service = new MatchService(null, 1000, {
      createGameState: () => createGame([], []),
      applyRankedResult: async (input) => { rankedInput = input; return new Map(); },
    });
    const match = service.createMatchForPlayers([
      { id: "one", username: "One", socketIds: [] },
      { id: "two", username: "Two", socketIds: [] },
    ], "ranked");
    service.userMatch.set("two", match.id);
    await service.forfeitUser("two", reason);
    expect(rankedInput).toMatchObject({ matchId: match.id, winnerId: "one", loserId: "two", resultReason: reason });
  },
);

const savedDeckUuid = "12345678-1234-1234-1234-123456789abc";

it("captures initial replay state and keeps replay access limited to match participants", async () => {
  const saved = [];
  const service = new MatchService(null, 1000, {
    createGameState: () => createGame([], []),
    saveMatchResult: async (result) => saved.push(result),
  });
  const matchState = service.createMatchForPlayers([
    { id: "one", username: "One", socketIds: [] },
    { id: "two", username: "Two", socketIds: [] },
  ]);
  const match = service.matches.get(matchState.id);
  expect(match.replaySnapshots).toHaveLength(1);
  expect(match.replaySnapshots[0].you.hand).toEqual([]);
  match.status = "completed";
  match.result = { winnerId: "one", loserId: "two", reason: "life" };
  match.logEntries.push({
    id: 2,
    turn: 1,
    text: "One wins.",
    message: "Turn 1 - One wins.",
  });
  match.replaySnapshots.push(match.replaySnapshots[0]);
  await service.persistMatchResult(match);
  expect(saved[0].replay.initial.phase).toBe("setup");
  expect(saved[0].replay.entries[0].snapshot.phase).toBe("setup");
  const live = await service.getReplay(match.id, "one");
  expect(live).toMatchObject({
    id: match.id,
    entries: [{ text: "One wins." }],
  });
  expect(live.entries).toEqual(saved[0].replay.entries);
  expect(live.initial).toEqual(saved[0].replay.initial);
  expect(await service.getReplay(match.id, "outsider")).toBeNull();
});

it("persists one replay snapshot for every action including the final result entry", async () => {
  const saved = [];
  const service = new MatchService(null, 1000, {
    createGameState: () => createGame([], []),
    saveMatchResult: async (result) => saved.push(result),
  });
  const state = service.createMatchForPlayers([
    { id: "one", username: "One", socketIds: [] },
    { id: "two", username: "Two", socketIds: [] },
  ]);
  const match = service.matches.get(state.id);
  match.status = "completed";
  match.result = { winnerId: "one", loserId: "two", reason: "life" };
  service.appendLog(match, "One won the match.");
  await service.persistMatchResult(match);
  expect(saved[0].replay.entries).toHaveLength(match.logEntries.length - 1);
  expect(saved[0].replay.entries.at(-1).snapshot.phase).toBe(match.gameState.gamePhase);
});

it.each(["one", "two"])(
  "records UUID-safe history and releases both players when %s concedes a starter match",
  async (concedingPlayer) => {
    const saved = [];
    const changes = [];
    const service = new MatchService(
      (change) => changes.push(change),
      undefined,
      {
        saveMatchResult: async (result) => {
          // Model the match_results saved-deck UUID columns, including the nullable built-in reference.
          for (const id of [result.winnerDeckId, result.loserDeckId]) {
            expect(id === null || /^[0-9a-f-]{36}$/i.test(id)).toBe(true);
          }
          saved.push(result);
        },
      },
    );
    const match = service.createMatchForPlayers([
      {
        id: "one",
        username: "One",
        socketIds: ["socket-one"],
        deck: jjkBlueSukunaStarterDeck,
      },
      {
        id: "two",
        username: "Two",
        socketIds: ["socket-two"],
        deck: { id: savedDeckUuid },
      },
    ]);
    const result = await service.forfeitUser(concedingPlayer);
    expect(result.status).toBe("completed");
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({
      winnerDeckId: concedingPlayer === "one" ? savedDeckUuid : null,
      loserDeckId: concedingPlayer === "one" ? null : savedDeckUuid,
      resultReason: "resigned",
    });
    expect(service.userMatch.size).toBe(0);
    expect(service.socketMatch.size).toBe(0);
    expect(changes.at(-1).match.status).toBe("completed");
  },
);

it("records a normally completed starter match without saving built-in IDs as UUIDs", async () => {
  const saved = [];
  const { service, match } = abilityFixture({
    saveMatchResult: async (result) => saved.push(result),
  });
  match.players[0].deckId = saoPurpleYunoStarterDeck.id;
  match.players[1].deckId = jjkBlueSukunaStarterDeck.id;
  match.gameState.effects = undefined;
  match.gameState.gamePhase = "attackFirstPlayer";
  const result = await service.processPlayerAction("one", {
    matchId: match.id,
    requestId: "attack",
    expectedVersion: 0,
    action: { type: "attack", instanceId: "source" },
  });
  expect(result.ok).toBe(true);
  expect(saved).toHaveLength(1);
  expect(saved[0]).toMatchObject({
    winnerDeckId: null,
    loserDeckId: null,
    resultReason: "life",
  });
  expect(service.userMatch.size).toBe(0);
});

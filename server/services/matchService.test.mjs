import { describe, expect, it } from "vitest";

import { MatchService } from "./matchService.js";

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

import { createGame } from "../../engine/src/game.ts";
import { processGameAction } from "../../engine/src/actionProcessor.ts";
import { resolveCardEffects } from "../../engine/src/effectResolver.ts";

function abilityFixture({ awardMatchPoints, matchType = "private" } = {}) {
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
  });
  const publicMatch = service.createMatchForPlayers([
    { id: "one", username: "One", socketIds: [] },
    { id: "two", username: "Two", socketIds: [] },
  ], matchType);
  return { service, match: service.matches.get(publicMatch.id) };
}

describe("ability choice projection and commits", () => {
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
    const rejected = await service.processPlayerAction("two", request("bad", ["private-draw"]));
    expect(rejected.ok).toBe(false);
    expect(match.gameVersion).toBe(0);
    expect(match.gameState.player2.hand).toHaveLength(1);
    const accepted = await service.processPlayerAction("two", request("good", ["opponent-secret"]));
    expect(accepted.ok).toBe(true);
    expect(match.gameState.player1.hand).toHaveLength(1);
    expect(match.gameState.player2.hand).toHaveLength(0);
    expect(match.gameVersion).toBe(1);
    await service.processPlayerAction("two", request("good", ["opponent-secret"]));
    expect(match.gameVersion).toBe(1);
  });
});

it("completes the match and releases its players after lethal combat", async () => {
  const { service, match } = abilityFixture();
  match.gameState.effects = undefined;
  match.gameState.gamePhase = "attackFirstPlayer";
  const attack = await service.processPlayerAction("one", { matchId: match.id, requestId: "attack", expectedVersion: 0, action: { type: "attack", instanceId: "source" } });
  expect(attack.ok).toBe(true);
  const damage = await service.processPlayerAction("two", { matchId: match.id, requestId: "damage", expectedVersion: 1, action: { type: "resolveEffect", choice: { targetInstanceIds: [] } } });
  expect(damage.ok).toBe(true);
  expect(match.status).toBe("completed");
  expect(match.result).toEqual({ winnerId: "one", loserId: "two", reason: "life" });
  expect(service.userMatch.has("one")).toBe(false);
  expect(service.userMatch.has("two")).toBe(false);
});

it("adds round-based schmeckles to both balances once when a match completes", async () => {
  const balances = new Map([["one", 0], ["two", 0]]);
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
  const damageRequest = {
    matchId: match.id,
    requestId: "award-damage",
    expectedVersion: 1,
    action: { type: "resolveEffect", choice: { targetInstanceIds: [] } },
  };

  await service.processPlayerAction("one", attackRequest);
  const completion = await service.processPlayerAction("two", damageRequest);

  expect(completion.ok).toBe(true);
  expect(awardCalls).toHaveLength(2);
  expect(balances).toEqual(new Map([["one", 80], ["two", 60]]));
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

  await service.processPlayerAction("two", damageRequest);
  expect(awardCalls).toHaveLength(2);
  expect(balances).toEqual(new Map([["one", 80], ["two", 60]]));
});

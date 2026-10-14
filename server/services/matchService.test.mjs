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
      "Turn 2 - Opponent revealed JJK-1-058 (Masamichi Yaga) from trigger."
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
      "Turn 3 - JJK-1-036 (Kiyotaka Ijichi) [main]: This character gains 1 energy generation this turn."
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

// npm --prefix frontend test -- tests/frontend/lib/deckAnalytics.test.ts
// - Counts every copy in the card type and color distributions, with percentages.
// - Shows every energy and AP cost in range, including empty ones.
// - Counts triggers by type, with cards without a trigger grouped together.
// - Works out average costs, the BP spread, and energy generation.
// - Includes unrecognized cards only in the card-type breakdown and ignores empty or invalid quantities.
// - Returns empty results for an empty deck.
// - Uses the real card list by default.

import { describe, expect, it } from "vitest";
import type { Card } from "../../../shared/src/card";
import { analyzeDeck, NO_TRIGGER_LABEL, UNKNOWN_LABEL } from "../../../frontend/src/lib/deckAnalytics";
// Small made-up cards so the expected numbers are easy to check by hand.
const card = (id: string, fields: Partial<Card>): Card => ({
  id,
  name: id,
  type: "Character",
  color: "Blue",
  numericModifiers: new Map(),
  booleanModifiers: new Set(),
  ...fields,
});
const cards: Record<string, Card> = {
  yuji: card("yuji", {
    baseEnergyRequired: 1,
    baseAp: 1,
    baseBp: 2000,
    baseEnergyGeneration: 1,
    trigger: "draw",
  }),
  megumi: card("megumi", {
    color: "Red",
    baseEnergyRequired: 3,
    baseAp: 1,
    baseBp: 3500,
    trigger: "color",
  }),
  sukuna: card("sukuna", {
    color: "Red",
    baseEnergyRequired: 5,
    baseAp: 2,
    baseBp: 5000,
    baseEnergyGeneration: 2,
  }),
  blackFlash: card("blackFlash", {
    type: "Event",
    baseEnergyRequired: 2,
    baseAp: 1,
    trigger: "special",
  }),
  shibuya: card("shibuya", {
    type: "Field",
    color: "Purple",
    baseEnergyRequired: 0,
    baseAp: 1,
  }),
};
const lookup = (id: string) => cards[id];
describe("deck analytics", () => {
  it("counts every copy in the card type and color distributions, with percentages", () => {
    const stats = analyzeDeck(
      [
        { cardId: "yuji", quantity: 4 },
        { cardId: "megumi", quantity: 2 },
        { cardId: "blackFlash", quantity: 3 },
        { cardId: "shibuya", quantity: 1 },
      ],
      lookup,
    );
    expect(stats.totalCards).toBe(10);
    expect(stats.cardTypes).toEqual([
      { label: "Character", count: 6, percent: 60 },
      { label: "Event", count: 3, percent: 30 },
      { label: "Field", count: 1, percent: 10 },
    ]);
    // Colors always come out in the same order: Red, Blue, Green, Yellow, Purple.
    expect(stats.colors).toEqual([
      { label: "Red", count: 2, percent: 20 },
      { label: "Blue", count: 7, percent: 70 },
      { label: "Purple", count: 1, percent: 10 },
    ]);
  });
  it("shows every energy and AP cost in range, including empty ones", () => {
    const stats = analyzeDeck(
      [
        { cardId: "shibuya", quantity: 1 }, // cost 0
        { cardId: "yuji", quantity: 4 }, // cost 1
        { cardId: "sukuna", quantity: 1 }, // cost 5
      ],
      lookup,
    );
    expect(
      stats.energyCosts.map((bucket) => [bucket.label, bucket.count]),
    ).toEqual([
      ["0", 1],
      ["1", 4],
      ["2", 0],
      ["3", 0],
      ["4", 0],
      ["5", 1],
    ]);
    expect(stats.apCosts.map((bucket) => [bucket.label, bucket.count])).toEqual(
      [
        ["1", 5],
        ["2", 1],
      ],
    );
  });
  it("counts triggers by type, with cards without a trigger grouped together", () => {
    const stats = analyzeDeck(
      [
        { cardId: "yuji", quantity: 4 },
        { cardId: "megumi", quantity: 2 },
        { cardId: "blackFlash", quantity: 1 },
        { cardId: "sukuna", quantity: 3 },
      ],
      lookup,
    );
    expect(
      stats.triggers.map((bucket) => [bucket.label, bucket.count]),
    ).toEqual([
      ["Draw", 4],
      ["Color", 2],
      ["Special", 1],
      [NO_TRIGGER_LABEL, 3],
    ]);
  });
  it("works out average costs, the BP spread, and energy generation", () => {
    const stats = analyzeDeck(
      [
        { cardId: "yuji", quantity: 2 }, // cost 1, AP 1, 2000 BP, +1 energy each
        { cardId: "sukuna", quantity: 2 }, // cost 5, AP 2, 5000 BP, +2 energy each
        { cardId: "blackFlash", quantity: 1 }, // cost 2, AP 1, an Event so no BP
      ],
      lookup,
    );
    expect(stats.averageEnergyCost).toBe(2.8); // (1+1+5+5+2) / 5
    expect(stats.averageApCost).toBe(1.4); // (1+1+2+2+1) / 5
    expect(stats.bp).toEqual({
      min: 2000,
      max: 5000,
      average: 3500,
      characters: 4,
    });
    expect(stats.energyGenerators).toBe(4);
    expect(stats.totalEnergyGeneration).toBe(6);
  });
  it("puts unrecognized cards under card types only, and ignores empty or broken quantities", () => {
    const stats = analyzeDeck(
      [
        { cardId: "yuji", quantity: 2 },
        { cardId: "not-a-card", quantity: 1 },
        { cardId: "megumi", quantity: 0 },
        { cardId: "sukuna", quantity: -3 },
        { cardId: "shibuya", quantity: 1.5 },
      ],
      lookup,
    );
    expect(stats.totalCards).toBe(3);
    expect(stats.unknownCards).toBe(1);
    expect(stats.cardTypes.map((bucket) => bucket.label)).toEqual([
      "Character",
      UNKNOWN_LABEL,
    ]);
    expect(stats.colors).toEqual([{ label: "Blue", count: 2, percent: 66.7 }]);
  });
  it("returns empty results for an empty deck", () => {
    const stats = analyzeDeck([], lookup);
    expect(stats.totalCards).toBe(0);
    expect(stats.cardTypes).toEqual([]);
    expect(stats.energyCosts).toEqual([]);
    expect(stats.averageEnergyCost).toBeNull();
    expect(stats.bp).toBeNull();
  });
  it("uses the real card list by default", () => {
    const stats = analyzeDeck([{ cardId: "JJK-1-036", quantity: 4 }]);
    expect(stats.totalCards).toBe(4);
    expect(stats.unknownCards).toBe(0);
  });
});

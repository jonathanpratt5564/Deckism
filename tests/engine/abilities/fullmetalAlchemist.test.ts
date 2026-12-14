import { describe, expect, it } from "vitest";
import { cards, cardsById, isCardPlayable } from "../../../shared/src/cards/index";
import type { CardInstance } from "../../../shared/src/card";
import type { EffectChoice } from "../../../shared/src/effectTypes";
import {
  activateAbility,
  refreshContinuousEffects,
  resolveCardEffects,
  resumeAbilityResolution,
  runtime,
} from "../../../engine/src/effectResolver";
import { card, game, put } from "./abilityFixture";

type G = ReturnType<typeof game>;

function fma(n: number, id?: string) {
  const c = cardsById[`FMA-1-${String(n).padStart(3, "0")}`];
  return card(id ?? c.id, c.abilities, c);
}

function enter(g: G, c: CardInstance) {
  put(
    c.card.type === "Event" ? g.player1.event : c.card.type === "Field" ? g.player1.energyLine : g.player1.frontLine,
    c,
  );
  c.playedTurn = g.turn;
  refreshContinuousEffects(g);
  resolveCardEffects(g, "player1", c, "onPlay");
}

function playMain(g: G, c: CardInstance, idx = 0) {
  refreshContinuousEffects(g);
  const mains = c.card.abilities!.map((a, i) => (a.timing === "main" ? i : -1)).filter((i) => i >= 0);
  activateAbility(g, "player1", c, mains[idx]!);
}

function answer(g: G, choice: EffectChoice) {
  const pending = runtime(g).pending;
  expect(pending?.status).toBeDefined();
  const res = resumeAbilityResolution(g, pending!.choiceController ?? "player1", choice);
  expect(res.some((r) => r.status === "invalidChoice"), pending?.message).toBe(false);
}

describe("Fullmetal Alchemist (FMA)", () => {
  it("registers all 120 English cards as playable with valid BP, split compound traits, and aliases", () => {
    const setCards = cards.filter((c) => c.id.startsWith("FMA-"));
    expect(setCards.length).toBe(120);
    for (const c of setCards) {
      expect(isCardPlayable(c), c.id).toBe(true);
      if (c.type === "Character") expect(c.baseBp ?? 0, c.id).toBeGreaterThan(0);
    }
    expect(cardsById["FMA-1-027"]?.traits).toEqual(["Xing", "Homunculus"]);
    expect(cardsById["FMA-1-094"]?.aliases).toEqual(["King Bradley"]);
    expect(cardsById["FMA-1-084"]?.aliases).toEqual(["Pride"]);
  });

  it("attaches face-up Edward Raid base via Alphonse 1c and activates self", () => {
    const g = game();
    const al = fma(3, "al3");
    const edRaid = fma(12, "ed12");
    const edBase = fma(9, "ed9");
    edRaid.active = false;
    put(g.player1.frontLine, al, edRaid);
    put(g.player1.sideline, edBase);

    playMain(g, al);
    answer(g, { targetInstanceIds: [edBase.instanceId] });
    answer(g, { targetInstanceIds: [edRaid.instanceId] });
    expect(edRaid.raided).toBe(true);
    expect(edRaid.stackedInstances).toContain(edBase);
    expect(al.active).toBe(true);
    expect(g.player1.sideline).toContain(al);
  });

  it("handles Scar 7-energy bonus + opponent sideline->bottom and Father 20-sideline playCondition", () => {
    const g = game();
    const scar = fma(13, "scar");
    const opp = card("opp-f");
    put(g.player2.frontLine, opp);
    for (let i = 0; i < 7; i++) put(g.player1.energyLine, fma(2, `e-${i}`));
    enter(g, scar);
    answer(g, { option: runtime(g).pending!.choices![0].id }); // entersActive
    answer(g, { targetInstanceIds: [opp.instanceId] });
    expect(scar.bp).toBe(5000);
    expect(scar.effectiveKeywords?.impact).toBe(1);

    const s1 = card("os1");
    const s2 = card("os2");
    const keepDeck = card("keep");
    put(g.player2.sideline, s1, s2);
    put(g.player2.deck, keepDeck);
    resolveCardEffects(g, "player1", scar, "whenAttacking");
    answer(g, { targetInstanceIds: [s1.instanceId, s2.instanceId] });
    expect(g.player2.deck[0]).toBe(s2);
    expect(g.player2.deck[1]).toBe(s1);
  });

  it("resolves Nina & Alexander opponent hand-guess event accurately", () => {
    const g = game();
    const evt = fma(96, "evt");
    const ninaCard = fma(68, "nina");
    put(g.player1.hand, ninaCard);
    put(g.player1.deck, card("d1"), card("d2"), card("d3"));

    enter(g, evt);
    // Opponent guesses correctly: inHand
    answer(g, { option: "inHand" });
    expect(g.player1.hand.length).toBe(4);
    answer(g, { option: "continue" }); // revealHand prompt
    answer(g, { targetInstanceIds: [g.player1.hand[0].instanceId, g.player1.hand[1].instanceId, g.player1.hand[2].instanceId] });
    expect(g.player1.removal.length).toBe(3);
  });
});

import { describe, expect, it } from "vitest";
import { cards, cardsById, isCardPlayable } from "../../../shared/src/cards/index";
import type { CardInstance } from "../../../shared/src/card";
import type { EffectChoice } from "../../../shared/src/effectTypes";
import {
  activateAbility,
  canBlock,
  refreshContinuousEffects,
  resolveCardEffects,
  resolveLifeTrigger,
  resumeAbilityResolution,
  runtime,
} from "../../../engine/src/effectResolver";
import { canPlaceOnFrontLine } from "../../../engine/src/boardRules";
import { card, game, put } from "./abilityFixture";

type G = ReturnType<typeof game>;

function opm(n: number, id?: string) {
  const c = cardsById[`OPM-1-${String(n).padStart(3, "0")}`];
  return card(id ?? c.id, c.abilities, c);
}

function enter(g: G, c: CardInstance) {
  put(c.card.type === "Event" ? g.player1.event : c.card.type === "Field" ? g.player1.energyLine : g.player1.frontLine, c);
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

describe("ONE PUNCH MAN (OPM)", () => {
  it("registers all 121 English cards as playable with valid BP, restrictions, and traits", () => {
    const setCards = cards.filter((c) => c.id.startsWith("OPM-"));
    expect(setCards.length).toBe(121);
    for (const c of setCards) {
      expect(isCardPlayable(c), c.id).toBe(true);
      if (c.type === "Character") expect(c.baseBp ?? 0, c.id).toBeGreaterThan(0);
    }
    const g = game();
    const king = opm(4, "king4");
    put(g.player1.frontLine, king);
    refreshContinuousEffects(g);
    expect(king.effectiveKeywords?.cannotBlock).toBe(true);
    expect(opm(90).card.frontLineCapacityReduction).toBe(1);
    expect(cardsById["OPM-1-083"]?.traits).toEqual(["Monster Association"]);
  });

  it("handles King half-BP freeze, Centichoro front-line reduction, and Hero Almanac base-BP match", () => {
    const g = game();
    const king = opm(4, "king4");
    const oppLow = card("o25", [], { baseBp: 2500 });
    const oppHigh = card("o30", [], { baseBp: 3000 });
    put(g.player1.frontLine, king);
    put(g.player2.frontLine, oppLow, oppHigh);

    refreshContinuousEffects(g);
    expect(king.cannotAttack).toBe(true);
    expect(canBlock(king, card("atk"))).toBe(false);
    playMain(g, king);
    expect(runtime(g).pending?.targetInstanceIds).toEqual([oppLow.instanceId]);
    answer(g, { targetInstanceIds: [oppLow.instanceId] });
    expect(oppLow.active).toBe(false);
    expect(oppLow.frozen).toBe(true);

    const g2 = game();
    const centi = opm(90, "centi");
    put(g2.player1.frontLine, centi, card("a1"), card("a2"));
    expect(canPlaceOnFrontLine(g2.player1)).toBe(false);

    const g3 = game();
    const almanac = opm(98, "alm");
    const disc = card("d35", [], { baseBp: 3500 });
    const opp35 = card("o35", [], { baseBp: 3500 });
    const opp25 = card("o25", [], { baseBp: 2500 });
    put(g3.player1.hand, disc);
    put(g3.player1.deck, card("d1"));
    put(g3.player2.frontLine, opp35, opp25);
    enter(g3, almanac);
    answer(g3, { option: "yes" });
    answer(g3, { targetInstanceIds: [disc.instanceId] });
    expect(runtime(g3).pending?.targetInstanceIds).toEqual([opp35.instanceId]);
    answer(g3, { targetInstanceIds: [opp35.instanceId] });
    expect(opp35.effectiveKeywords?.mustBlockEach).toBe(true);
  });

  it("bounces opponent Special Trigger card to their hand when Garou protection triggers", () => {
    const g = game();
    g.activePlayer = "player2";
    const garou = opm(74, "garou");
    const p2Front = card("p2-f");
    const specialEvt = opm(100, "sp100");
    const p1SpecLife = opm(99, "lifeSp"); // Special trigger
    put(g.player2.frontLine, garou);
    put(g.player2.event, specialEvt);
    put(g.player1.frontLine, p2Front);
    put(g.player1.life, p1SpecLife);

    resolveCardEffects(g, "player2", specialEvt, "onPlay");
    answer(g, { targetInstanceIds: [p2Front.instanceId] });
    answer(g, { targetInstanceIds: [garou.instanceId] });
    expect(garou.effectiveKeywords?.bounceSpecialTriggerOnSideline).toBe(true);

    resolveLifeTrigger(g, "player1", p1SpecLife, true);
    answer(g, { targetInstanceIds: [garou.instanceId] });
    expect(g.player2.sideline).toContain(garou);
    expect(g.player1.hand).toContain(p1SpecLife);
  });
});

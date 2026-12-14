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
import { processGameAction } from "../../../engine/src/actionProcessor";
import { card, game, put } from "./abilityFixture";

type G = ReturnType<typeof game>;

function nik(n: number, id?: string, set = "1") {
  const c = cardsById[`NIK-${set}-${String(n).padStart(3, "0")}`];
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

describe("GODDESS OF VICTORY: NIKKE (NIK)", () => {
  it("registers all 128 English cards as playable with valid BP and split dual affinities", () => {
    const setCards = cards.filter((c) => c.id.startsWith("NIK-"));
    expect(setCards.length).toBe(128);
    for (const c of setCards) {
      expect(isCardPlayable(c), c.id).toBe(true);
      if (c.type === "Character") expect(c.baseBp ?? 0, c.id).toBeGreaterThan(0);
    }
    expect(cardsById["NIK-1-009"]?.traits).toEqual(["Elysion", "Counters"]);
    expect(cardsById["NIK-2-013"]?.traits).toEqual(["Pilgrim", "Old Tales"]);
  });

  it("triggers Jackal allyRestedByOwnAbility +1000 BP and Viper additive [Damage (+1)]", () => {
    const g = game();
    const viper = nik(15, "viper");
    const jackal = nik(22, "jackal");
    const target = nik(19, "modernia"); // 4000 BP, no base Damage
    const opp = card("opp1", [], { baseBp: 3000 });
    put(g.player1.frontLine, viper, jackal, target);
    put(g.player2.frontLine, opp);

    playMain(g, viper);
    answer(g, { targetInstanceIds: [target.instanceId] });
    answer(g, { targetInstanceIds: [target.instanceId] });
    expect(target.active).toBe(false);
    expect(target.effectiveKeywords?.damage).toBe(2); // 1 base + 1
    expect(jackal.bp).toBe(3500);
    expect(opp.bp).toBe(2500);
  });

  it("scales Dorothy 5c Raid removal by opponent [Trigger] count and schedules Pilgrims end-of-attack draw", () => {
    const g = game();
    const dor = nik(43, "dor");
    const noTrigAllies = [nik(37, "i1"), nik(38, "i2"), nik(39, "i3")];
    const oppTrig1 = card("t1", [], { trigger: "draw" });
    const oppTrig2 = card("t2", [], { trigger: "active" });
    const oppTarget = card("ot", [], { baseBp: 2000 });
    put(g.player1.frontLine, ...noTrigAllies);
    put(g.player1.energyLine, nik(40, "i4"));
    put(g.player2.frontLine, oppTarget, oppTrig1);
    put(g.player2.energyLine, oppTrig2);
    enter(g, dor);
    answer(g, { targetInstanceIds: [oppTarget.instanceId] });
    expect(g.player2.sideline).toContain(oppTarget);

    const g2 = game();
    g2.gamePhase = "attackFirstPlayer";
    const pilgrims = nik(65, "pilg");
    put(g2.player1.deck, card("d1"), card("d2"), card("d3"));
    enter(g2, pilgrims);
    processGameAction(g2, "player1", { type: "advancePhase" });
    answer(g2, { option: "yes" });
    answer(g2, { targetInstanceIds: [g2.player1.hand[0].instanceId] });
    expect(g2.player1.hand.length).toBe(2);
    expect(g2.player1.sideline.some((c) => c.instanceId === "d1" || c.instanceId === "d2" || c.instanceId === "d3")).toBe(true);
  });
});

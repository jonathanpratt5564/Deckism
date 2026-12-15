import { describe, expect, it } from "vitest";
import { cards, cardsById, isCardPlayable } from "../../../shared/src/cards/index";
import type { CardInstance } from "../../../shared/src/card";
import type { EffectChoice } from "../../../shared/src/effectTypes";
import {
  activateAbility,
  canRaidTarget,
  refreshContinuousEffects,
  resolveCardEffects,
  resumeAbilityResolution,
  runtime,
} from "../../../engine/src/effectResolver";
import { card, game, put } from "./abilityFixture";

type G = ReturnType<typeof game>;

function cgh(n: number, id?: string, set: "1" | "2" = "1") {
  const c = cardsById[`CGH-${set}-${String(n).padStart(3, "0")}`];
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

describe("Code Geass (CGH)", () => {
  it("registers all 196 English cards cleanly with valid BP, Zero aliases, and trait-based Raids", () => {
    const setCards = cards.filter((c) => c.id.startsWith("CGH-"));
    expect(setCards.length).toBe(196);
    for (const c of setCards) {
      expect(isCardPlayable(c), c.id).toBe(true);
      if (c.type === "Character") expect(c.baseBp ?? 0, c.id).toBeGreaterThan(0);
    }
    expect(cardsById["CGH-1-009"]?.aliases).toEqual(["Lelouch Lamperouge"]);
    expect(cardsById["CGH-2-008"]?.aliases).toEqual(["Lelouch Lamperouge"]);
    expect(cardsById["CGH-2-009"]?.aliases).toEqual(["Lelouch Lamperouge"]);

    const g = game();
    const gekkaFhs = cgh(25, "gekka25", "1");
    const fhsBase = cgh(18, "asahina", "1");
    const nonFhs = cgh(1, "ohgi", "1");
    put(g.player1.hand, gekkaFhs);
    put(g.player1.frontLine, fhsBase, nonFhs);
    expect(canRaidTarget(g, "player1", gekkaFhs, fhsBase)).toBe(true);
    expect(canRaidTarget(g, "player1", gekkaFhs, nonFhs)).toBe(false);
  });

  it("handles Lancelot bottom-stack return, Rolo AP removal, and Tianzi hand-discard recovery", () => {
    const g = game();
    const lancelot = cgh(59, "lancelot", "1");
    const bottomBase = cgh(34, "suzakuBot", "1");
    const topBase = cgh(35, "suzakuTop", "1");
    lancelot.raided = true;
    lancelot.stackedInstances = [bottomBase, topBase];
    lancelot.cardStack = [bottomBase.card, topBase.card];
    put(g.player1.frontLine, lancelot);
    const s = cgh(30, "obedience", "1");
    put(g.player2.frontLine, lancelot);
    g.player1.frontLine = [];
    // Simulate opponent sidelining Lancelot via resolveCardEffects
    const p2Card = card("killer", [
      { timing: "onPlay", steps: [{ do: "select", side: "opponent", zones: ["frontLine"], min: 1, max: 1, prompt: "pick" }, { do: "act", target: { ref: "selected" }, action: { action: "sideline" } }] },
    ]);
    put(g.player1.frontLine, p2Card);
    refreshContinuousEffects(g);
    resolveCardEffects(g, "player1", p2Card, "onPlay");
    answer(g, { targetInstanceIds: [lancelot.instanceId] });
    expect(g.player2.hand).toContain(bottomBase);
    expect(g.player2.sideline).toContain(lancelot);
    expect(g.player2.sideline).toContain(topBase);
    void s;

    const g2 = game();
    const rolo = cgh(16, "rolo", "2");
    const mainLow = cgh(15, "mainTarget", "2"); // has [Activate: Main], BP 3000, Gen 1
    const noMain = cgh(6, "noMain", "2"); // no Activate: Main
    put(g2.player1.ap, card("ap1"));
    put(g2.player2.frontLine, mainLow, noMain);
    enter(g2, rolo);
    answer(g2, { option: "yes" });
    answer(g2, { targetInstanceIds: [mainLow.instanceId] });
    expect(g2.player2.sideline).toContain(mainLow);

    const g3 = game();
    const tianzi = cgh(20, "tianzi", "2");
    const xingke = cgh(23, "xingke", "2");
    const dropped = cgh(1, "drop1", "2");
    put(g3.player1.energyLine, tianzi);
    put(g3.player1.hand, dropped);
    put(g3.player1.deck, card("d1"));
    enter(g3, xingke);
    answer(g3, { targetInstanceIds: [dropped.instanceId] });
    answer(g3, { option: "yes" });
    answer(g3, { targetInstanceIds: [dropped.instanceId] });
    expect(g3.player1.hand).toContain(dropped);
    expect(tianzi.active).toBe(false);
  });

  it("handles sideline C.C. recursion, Lelouch 2-AP modal discard upgrade, and Military Buildup", () => {
    const g = game();
    const cc = cgh(39, "cc", "2");
    const p1 = cgh(1, "p1", "1");
    const p2 = cgh(2, "p2", "1");
    put(g.player1.sideline, cc);
    put(g.player1.hand, p1, p2);
    playMain(g, cc);
    answer(g, { option: "yes" });
    answer(g, { targetInstanceIds: [p1.instanceId, p2.instanceId] });
    expect(g.player1.hand).toContain(cc);
    expect(g.player1.sideline).toContain(p1);
    expect(g.player1.sideline).toContain(p2);

    const g2 = game();
    const lelouch = cgh(42, "lelouch42", "2");
    const ap2Card = cgh(38, "ap2", "2");
    const opp = card("opp4k", [], { baseBp: 4000 });
    put(g2.player1.hand, ap2Card);
    put(g2.player1.ap, card("ap1", [], { active: false }));
    put(g2.player2.frontLine, opp);
    lelouch.active = false;
    enter(g2, lelouch);
    answer(g2, { option: "yes" });
    answer(g2, { targetInstanceIds: [ap2Card.instanceId] });
    answer(g2, { options: ["0", "1"] });
    answer(g2, { targetInstanceIds: [opp.instanceId] });
    expect(opp.bp).toBe(1000);
    expect(lelouch.active).toBe(true);

    const g3 = game();
    const buildup = cgh(67, "buildup", "1");
    const ally1 = cgh(34, "a1", "1");
    const ally2 = cgh(34, "a2", "1");
    const opp3k = card("opp3k", [], { baseBp: 3000 });
    put(g3.player1.frontLine, ally1, ally2);
    put(g3.player2.frontLine, opp3k);
    enter(g3, buildup); // 1000 + 2*1000 = 3000 max
    answer(g3, { targetInstanceIds: [opp3k.instanceId] });
    expect(g3.player2.sideline).toContain(opp3k);
  });

  it("rests and freezes active targets for CGH-2-026 and CGH-2-034", () => {
    const g1 = game();
    const opp1 = card("opp1");
    put(g1.player2.frontLine, opp1);
    enter(g1, cgh(26, "rolo26", "2"));
    answer(g1, { targetInstanceIds: [opp1.instanceId] });
    expect(opp1.active).toBe(false);
    expect(opp1.frozen).toBe(true);

    const g2 = game();
    const rolo = cgh(26, "roloField", "2");
    const opp2 = card("opp2");
    put(g2.player1.frontLine, rolo);
    put(g2.player2.frontLine, opp2);
    put(g2.player1.deck, card("draw"));
    enter(g2, cgh(34, "geass34", "2"));
    answer(g2, { option: "0" });
    answer(g2, { targetInstanceIds: [opp2.instanceId] });
    expect(opp2.active).toBe(false);
    expect(opp2.frozen).toBe(true);
    expect(g2.player1.hand).toHaveLength(1);
  });
});

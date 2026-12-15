import { describe, expect, it } from "vitest";
import { cards, cardsById, isCardPlayable } from "../../../shared/src/cards/index";
import type { CardInstance } from "../../../shared/src/card";
import type { EffectChoice } from "../../../shared/src/effectTypes";
import { canPlaceOnFrontLine } from "../../../engine/src/boardRules";
import {
  activateAbility,
  refreshContinuousEffects,
  resolveCardEffects,
  resumeAbilityResolution,
  runtime,
} from "../../../engine/src/effectResolver";
import { card, game, put } from "./abilityFixture";

type G = ReturnType<typeof game>;

function kmy(n: number, id?: string, set: "1" | "2" | "3" | "P" = "1") {
  const c = cardsById[`KMY-${set}-${String(n).padStart(3, "0")}`];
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

describe("Demon Slayer (KMY)", () => {
  it("registers all 209 English cards cleanly with valid BP, aliases, and Muzan 20-sideline front gate", () => {
    const setCards = cards.filter((c) => c.id.startsWith("KMY-"));
    expect(setCards.length).toBe(209);
    for (const c of setCards) {
      expect(isCardPlayable(c), c.id).toBe(true);
      if (c.type === "Character") expect(c.baseBp ?? 0, c.id).toBeGreaterThan(0);
    }
    expect(cardsById["KMY-1-036"]?.aliases).toEqual(["Muzan Kibutsuji"]);
    expect(cardsById["KMY-1-060"]?.aliases).toEqual(["Daki"]);
    expect(cardsById["KMY-1-091"]?.aliases).toEqual(["Inosuke Hashibira"]);
    expect(cardsById["KMY-1-092"]?.aliases).toEqual(["Tanjiro Kamado"]);
    expect(cardsById["KMY-1-093"]?.aliases).toEqual(["Zenitsu Agatsuma"]);

    const g = game();
    const muzan = kmy(35, "muzan35", "1");
    for (let i = 0; i < 19; i++) put(g.player1.sideline, card(`s${i}`));
    expect(canPlaceOnFrontLine(g.player1, muzan)).toBe(false);
    put(g.player1.sideline, card("s19"));
    expect(canPlaceOnFrontLine(g.player1, muzan)).toBe(true);
  });

  it("handles Nichirin Sword once-per-target choice, triggers, and The Raging Sword", () => {
    const g = game();
    const swordA = kmy(41, "swordA", "3");
    const swordB = kmy(41, "swordB", "3");
    const tanjiro = kmy(17, "tanjiro17", "3");
    const tanjiroOther = kmy(15, "tanjiro15", "3");
    const raging = kmy(46, "raging", "3");
    put(g.player1.energyLine, swordA, swordB);
    put(g.player1.frontLine, tanjiro, tanjiroOther);
    put(g.player1.deck, card("d1"), card("d2"));

    playMain(g, swordA);
    answer(g, { targetInstanceIds: [tanjiro.instanceId] });
    answer(g, { option: "no" });
    expect(tanjiro.bp).toBe(5000);
    expect(tanjiro.effectiveKeywords?.impact).toBe(1);

    // Second Nichirin Sword cannot re-target the same Tanjiro this turn
    playMain(g, swordB);
    expect(runtime(g).pending?.targetInstanceIds).toEqual([tanjiroOther.instanceId]);
    answer(g, { targetInstanceIds: [tanjiroOther.instanceId] });
    answer(g, { option: "no" });
    expect(tanjiroOther.bp).toBe(4000);

    enter(g, raging);
    answer(g, { targetInstanceIds: [tanjiro.instanceId] });
    answer(g, { option: "0" });
    expect(tanjiro.bp).toBe(6000);
    expect(tanjiro.effectiveKeywords?.impact).toBe(2);
  });

  it("handles Muzan sacrifice-draw + play, Hantengu sideline split, and Zohakuten face-down stack + exit replay", () => {
    const g = game();
    const muzan = kmy(49, "muzan49", "3");
    const sac1 = kmy(59, "sac1", "3");
    const purple3 = kmy(53, "daki3", "3");
    put(g.player1.frontLine, sac1);
    put(g.player1.hand, purple3);
    put(g.player1.deck, card("d1"));
    enter(g, muzan);
    answer(g, { targetInstanceIds: [sac1.instanceId] });
    expect(g.player1.sideline).toContain(sac1);
    expect(g.player1.hand.some((c) => c.instanceId === "d1")).toBe(true);
    playMain(g, muzan);
    answer(g, { targetInstanceIds: [purple3.instanceId] });
    answer(g, { option: "frontLine" });
    expect(g.player1.frontLine).toContain(purple3);

    const g2 = game();
    const hantengu = kmy(55, "hantengu", "3");
    const aizetsu = kmy(56, "aizetsu", "3");
    const urogi = kmy(57, "urogi", "3");
    const karaku = kmy(58, "karaku", "3");
    put(g2.player1.sideline, hantengu, aizetsu, urogi, karaku);
    resolveCardEffects(g2, "player1", hantengu, "whenSidelined");
    answer(g2, { targetInstanceIds: [aizetsu.instanceId, urogi.instanceId, karaku.instanceId] });
    answer(g2, { targetInstanceIds: [aizetsu.instanceId, urogi.instanceId] });
    expect(g2.player1.frontLine).toContain(aizetsu);
    expect(g2.player1.frontLine).toContain(urogi);
    expect(g2.player1.hand).toContain(karaku);

    const g3 = game();
    const zohakuten = kmy(60, "zohakuten", "3");
    const a2 = kmy(56, "a2", "3");
    const u2 = kmy(57, "u2", "3");
    const k2 = kmy(58, "k2", "3");
    put(g3.player1.energyLine, a2, u2, k2);
    put(g3.player1.deck, card("d1"), card("d2"), card("d3"));
    put(g3.player1.ap, card("ap1", [], { active: false }));
    enter(g3, zohakuten);
    answer(g3, { targetInstanceIds: [a2.instanceId, u2.instanceId, k2.instanceId] });
    // Two pending triggers queued in reverse/queue order: Kuro/Urogi/Aizetsu
    while (runtime(g3).pending) {
      const p = runtime(g3).pending!;
      if (p.choices?.length) answer(g3, { option: p.choices[0].id });
      else if (p.targetInstanceIds?.length) answer(g3, { targetInstanceIds: p.targetInstanceIds.slice(0, 1) });
      else break;
    }
    refreshContinuousEffects(g3);
    expect(zohakuten.bp).toBe(4500);
    expect(zohakuten.effectiveKeywords?.damage).toBe(2);
    expect(zohakuten.effectiveKeywords?.doubleAttack).toBe(true);
    expect(g3.player1.ap[0].active).toBe(true); // Karaku sidelined by Zohakuten activated 1 AP
  });

  it("handles Kyojuro BP range boost, Nezuko base return, and Promo Akaza replacement", () => {
    const g = game();
    const kyojuro = kmy(71, "kyo71", "3");
    const drop = card("drop");
    const burnEvent = kmy(73, "fire", "3"); // base 3000 max, boosted +1000 -> 4000
    const opp4k = card("opp4k", [], { baseBp: 4000 });
    put(g.player1.frontLine, kyojuro);
    put(g.player1.hand, drop, card("drop2"));
    put(g.player1.deck, card("d1"));
    put(g.player2.frontLine, opp4k);
    playMain(g, kyojuro);
    answer(g, { targetInstanceIds: [drop.instanceId] });
    enter(g, burnEvent);
    answer(g, { targetInstanceIds: [opp4k.instanceId] });
    answer(g, { targetInstanceIds: [g.player1.hand[0].instanceId] });
    expect(g.player2.sideline).toContain(opp4k);

    const g2 = game();
    const nezuko = kmy(21, "nez21", "3");
    const base = kmy(18, "nez18", "3");
    nezuko.raided = true;
    nezuko.stackedInstances = [base];
    nezuko.cardStack = [base.card];
    put(g2.player2.frontLine, nezuko);
    const bounce = card("bouncer", [{ timing: "onPlay", steps: [{ do: "select", side: "opponent", zones: ["frontLine"], min: 1, max: 1, prompt: "pick" }, { do: "act", target: { ref: "selected" }, action: { action: "toHand" } }] }]);
    put(g2.player1.frontLine, bounce);
    refreshContinuousEffects(g2);
    resolveCardEffects(g2, "player1", bounce, "onPlay");
    answer(g2, { targetInstanceIds: [nezuko.instanceId] });
    expect(g2.player2.hand).toContain(nezuko);
    expect(g2.player2.hand).toContain(base);

    const g3 = game();
    const akaza = kmy(2, "akazaP", "P");
    put(g3.player2.frontLine, akaza);
    const kill = card("kill", [{ timing: "onPlay", steps: [{ do: "select", side: "opponent", zones: ["frontLine"], min: 1, max: 1, prompt: "pick" }, { do: "act", target: { ref: "selected" }, action: { action: "sideline" } }] }]);
    put(g3.player1.frontLine, kill);
    refreshContinuousEffects(g3);
    resolveCardEffects(g3, "player1", kill, "onPlay");
    answer(g3, { targetInstanceIds: [akaza.instanceId] });
    answer(g3, { option: "yes" });
    expect(g3.player2.energyLine).toContain(akaza);
  });

  it("rests and freezes an active target for Muichiro Tokito (KMY-1-024)", () => {
    const g = game();
    const opp = card("opp");
    put(g.player2.frontLine, opp);
    enter(g, kmy(24, "mui24", "1"));
    answer(g, { targetInstanceIds: [opp.instanceId] });
    expect(opp.active).toBe(false);
    expect(opp.frozen).toBe(true);
  });
});

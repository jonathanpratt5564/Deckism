import { describe, expect, it } from "vitest";
import { cards, cardsById, isCardPlayable } from "../../../shared/src/cards/index";
import type { CardInstance } from "../../../shared/src/card";
import type { EffectChoice } from "../../../shared/src/effectTypes";
import {
  activateAbility,
  canBlock,
  refreshContinuousEffects,
  resolveCardEffects,
  resumeAbilityResolution,
  runtime,
} from "../../../engine/src/effectResolver";
import { card, game, put } from "./abilityFixture";

type G = ReturnType<typeof game>;

function yyh(n: number, id?: string, set = "1") {
  const c = cardsById[`YYH-${set}-${String(n).padStart(3, "0")}`];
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

describe("Yu Yu Hakusho (YYH)", () => {
  it("registers all 125 English cards as playable with valid BP, aliases, and raidOnly flags", () => {
    const setCards = cards.filter((c) => c.id.startsWith("YYH-"));
    expect(setCards.length).toBe(125);
    for (const c of setCards) {
      expect(isCardPlayable(c), c.id).toBe(true);
      if (c.type === "Character") expect(c.baseBp ?? 0, c.id).toBeGreaterThan(0);
    }
    expect(cardsById["YYH-1-005"]?.aliases).toEqual(["Beautiful Suzuki"]);
    expect(cardsById["YYH-1-087"]?.aliases).toEqual(["Kurama"]);
    expect(cardsById["YYH-1-025"]?.raidOnly).toBe(true);
    expect(cardsById["YYH-1-047"]?.raidOnly).toBe(true);
  });

  it("handles Rainbow Cyclone multi-type look, Koenma choose-two upgrade, and Hiei sideline event casting", () => {
    const g = game();
    const rc = yyh(34, "rc");
    const c1 = yyh(1, "ch");
    const e1 = yyh(31, "ev");
    const f1 = yyh(29, "fd");
    put(g.player1.deck, f1, e1, c1);
    enter(g, rc);
    expect(g.player1.hand).toContain(c1);
    expect(g.player1.hand).toContain(e1);
    expect(g.player1.hand).toContain(f1);

    const g2 = game();
    const koenma = yyh(50, "koenma");
    const bot57 = yyh(57, "botan"); // Choose one: +1000 BP ally OR if 5000+ ally draw 1
    const yusuke5k = yyh(38, "yus5k"); // 5000 BP
    const underCard = card("under");
    underCard.faceUp = false;
    koenma.stackedInstances = [underCard];
    put(g2.player1.energyLine, koenma);
    put(g2.player1.frontLine, yusuke5k);
    put(g2.player1.deck, card("d1"));
    enter(g2, bot57);
    answer(g2, { option: "koenma" });
    answer(g2, { options: ["0", "1"] });
    answer(g2, { targetInstanceIds: [yusuke5k.instanceId] });
    expect(yusuke5k.bp).toBe(6000);
    expect(g2.player1.hand.some((c) => c.instanceId === "d1")).toBe(true);
    expect(koenma.active).toBe(false);

    const g3 = game();
    const hiei = yyh(83, "hiei");
    const dragon = yyh(97, "dragon");
    const opp = card("opp4k", [], { baseBp: 4000 });
    put(g3.player1.ap, card("ap1"));
    put(g3.player1.sideline, dragon);
    put(g3.player2.frontLine, opp);
    enter(g3, hiei);
    answer(g3, { targetInstanceIds: [dragon.instanceId] });
    answer(g3, { targetInstanceIds: [opp.instanceId] });
    expect(g3.player2.sideline).toContain(opp);
    expect(g3.player1.removal).toContain(dragon);
  });

  it("enforces Younger Toguro Promo attack gate and <= 3500 block restriction", () => {
    const g = game();
    const tog = yyh(1, "togP", "P");
    const fodder = yyh(26, "bya");
    put(g.player1.frontLine, tog, fodder);
    refreshContinuousEffects(g);
    expect(tog.cannotAttack).toBe(true);
    expect(canBlock(tog, card("atk35", [], { baseBp: 3500 }))).toBe(false);
    const atk40 = card("atk40", [], { baseBp: 4000 });
    atk40.bp = 4000;
    expect(canBlock(tog, atk40)).toBe(true);

    put(g.player1.deck, card("d1"), card("d2"));
    playMain(g, tog);
    answer(g, { targetInstanceIds: [fodder.instanceId] });
    expect(tog.cannotAttack).toBe(false);
    expect(tog.effectiveKeywords?.frontEnergy).toBe(true);
  });
});

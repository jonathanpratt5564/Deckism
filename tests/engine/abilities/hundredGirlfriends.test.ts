import { describe, expect, it } from "vitest";
import { cards, cardsById, isCardPlayable } from "../../../shared/src/cards/index";
import type { CardInstance } from "../../../shared/src/card";
import type { EffectChoice } from "../../../shared/src/effectTypes";
import {
  canBlock,
  refreshContinuousEffects,
  resolveCardEffects,
  resolveLifeTrigger,
  resumeAbilityResolution,
  runtime,
} from "../../../engine/src/effectResolver";
import { card, game, put } from "./abilityFixture";

type G = ReturnType<typeof game>;

function rly(n: number, id?: string) {
  const c = cardsById[`RLY-1-${String(n).padStart(3, "0")}`];
  return card(id ?? c.id, c.abilities, c);
}

function enter(g: G, c: CardInstance) {
  put(
    c.card.type === "Event"
      ? g.player1.event
      : c.card.type === "Field"
        ? g.player1.energyLine
        : g.player1.frontLine,
    c,
  );
  c.playedTurn = g.turn;
  refreshContinuousEffects(g);
  resolveCardEffects(g, "player1", c, "onPlay");
}

function answer(g: G, choice: EffectChoice) {
  const pending = runtime(g).pending;
  expect(pending?.status).toBeDefined();
  const res = resumeAbilityResolution(g, pending!.choiceController ?? "player1", choice);
  expect(res.some((r) => r.status === "invalidChoice"), pending?.message).toBe(false);
}

describe("The 100 Girlfriends (RLY)", () => {
  it("registers all 96 English cards as playable with valid BP, triggers, and Hanazono Family traits", () => {
    const set = cards.filter((c) => c.id.startsWith("RLY-"));
    expect(set).toHaveLength(96);
    expect(set.filter((c) => c.type === "AP")).toHaveLength(14);
    expect(set.filter((c) => c.raid)).toHaveLength(6);
    for (const c of set) {
      expect(isCardPlayable(c), c.id).toBe(true);
      if (c.type === "Character") expect(c.baseBp, c.id).toBeGreaterThan(0);
      if (c.trigger) expect(c.abilities?.some((a) => a.timing === "trigger"), c.id).toBe(true);
      if (c.abilityText?.includes("[When Played]")) {
        expect(c.abilities?.some((a) => a.timing === "onPlay"), c.id).toBe(true);
      }
    }
    expect(set.filter((c) => c.traits?.includes("Hanazono Family"))).toHaveLength(21);
  });

  it("scales Rentaro by unique girlfriend names and enforces Shizuka energy-4 unblockability", () => {
    const g = game();
    const rentaro = rly(2, "rent");
    put(g.player1.frontLine, rentaro, rly(3, "g1"), rly(10, "g2"), rly(13, "g3"));
    refreshContinuousEffects(g);
    expect(rentaro.bp).toBe(5000);
    expect(rentaro.effectiveKeywords?.impact).toBeUndefined();

    put(g.player1.energyLine, rly(16, "g4"), rly(19, "g5"), rly(26, "g6"));
    refreshContinuousEffects(g);
    expect(rentaro.effectiveKeywords?.impact).toBe(1);
    expect(rentaro.effectiveKeywords?.damage).toBe(2);

    const shizuka = rly(67, "shiz");
    const opp3 = card("o3", [], { baseEnergyRequired: 3, baseBp: 4000 });
    const opp4 = card("o4", [], { baseEnergyRequired: 4, baseBp: 4000 });
    put(g.player1.frontLine, shizuka);
    put(g.player2.frontLine, opp3, opp4);
    refreshContinuousEffects(g);
    expect(canBlock(opp3, shizuka)).toBe(true);
    expect(canBlock(opp4, shizuka)).toBe(false);
  });

  it("resolves Karane Raid draw scaling, Five-Timer declareEnergy, and Human Magnet Medicine different-name recovery", () => {
    const g = game();
    for (let i = 0; i < 4; i++) put(g.player2.deck, card(`p2d${i}`));
    const bigOpp = card("big", [], { baseBp: 3500 });
    put(g.player2.frontLine, bigOpp);
    enter(g, rly(9, "kar9"));
    answer(g, { targetInstanceIds: [bigOpp.instanceId] });
    expect(g.player2.hand).toHaveLength(2); // 3500 BP sidelined -> opponent draws 2

    const g2 = game();
    const topCard = card("top4", [], { baseEnergyRequired: 4 });
    put(g2.player1.deck, topCard);
    const ally = card("ally", [], { baseBp: 2000 });
    ally.active = false;
    const ap1 = card("ap1", [], { type: "AP" });
    ap1.active = false;
    put(g2.player1.frontLine, ally);
    put(g2.player1.ap, ap1);
    enter(g2, rly(38, "five"));
    answer(g2, { option: "4" });
    answer(g2, { targetInstanceIds: [ally.instanceId] });
    answer(g2, { targetInstanceIds: [ap1.instanceId] });
    expect(g2.player1.hand).toContain(topCard);
    expect(ally.bp).toBe(3000);
    expect(ap1.active).toBe(true);

    const g3 = game();
    const nano = rly(47, "n-f");
    const nanoGrave = rly(48, "n-g");
    const shizGrave = rly(61, "s-g");
    put(g3.player1.frontLine, nano);
    put(g3.player1.sideline, nanoGrave, shizGrave);
    enter(g3, rly(79, "mag"));
    answer(g3, { targetInstanceIds: [nano.instanceId] });
    // Cannot recover nanoGrave (same name), can recover shizGrave
    expect(runtime(g3).pending?.targetInstanceIds).toEqual([shizGrave.instanceId]);
    answer(g3, { targetInstanceIds: [shizGrave.instanceId] });
    expect(g3.player1.hand).toContain(shizGrave);
  });

  it("replaces green Color Trigger when Nano Eiai 3c is on opponent-turn front line", () => {
    const g = game();
    g.activePlayer = "player2";
    const nano52 = rly(52, "n52");
    const colorLife = rly(58, "lifeColor");
    const cheapChar = rly(47, "cheap");
    put(g.player1.frontLine, nano52);
    put(g.player1.life, colorLife);
    put(g.player1.deck, card("d1"));
    put(g.player1.hand, cheapChar);

    resolveLifeTrigger(g, "player1", colorLife, true);
    answer(g, { option: "0" }); // Choose Nano Eiai replacement
    answer(g, { targetInstanceIds: [cheapChar.instanceId] });
    answer(g, { option: "frontLine" });
    expect(g.player1.frontLine).toContain(cheapChar);
    expect(cheapChar.active).toBe(true);
    expect(g.player1.hand.some((c) => c.instanceId === "d1")).toBe(true);
  });
});

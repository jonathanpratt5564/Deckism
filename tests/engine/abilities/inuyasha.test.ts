import { describe, expect, it } from "vitest";
import { cards, cardsById, isCardPlayable } from "../../../shared/src/cards/index";
import type { Ability } from "../../../shared/src/abilityTypes";
import type { CardInstance } from "../../../shared/src/card";
import type { EffectChoice } from "../../../shared/src/effectTypes";
import {
  activateAbility,
  applyCardAction,
  canBlock,
  refreshContinuousEffects,
  resolveAbilityQueue,
  resolveCardEffects,
  resumeAbilityResolution,
  runtime,
} from "../../../engine/src/effectResolver";
import { card, game, put } from "./abilityFixture";

type G = ReturnType<typeof game>;

function iys(n: number, id?: string) {
  const c = cardsById[`IYS-1-${String(n).padStart(3, "0")}`];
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

describe("Inuyasha (IYS)", () => {
  it("registers all 92 English cards as playable with valid BP, triggers, and traits", () => {
    const set = cards.filter((c) => c.id.startsWith("IYS-"));
    expect(set).toHaveLength(92);
    expect(set.filter((c) => c.type === "AP")).toHaveLength(12);
    expect(set.filter((c) => c.raid)).toHaveLength(6);
    for (const c of set) {
      expect(isCardPlayable(c), c.id).toBe(true);
      if (c.type === "Character") expect(c.baseBp, c.id).toBeGreaterThan(0);
      if (c.trigger) expect(c.abilities?.some((a) => a.timing === "trigger"), c.id).toBe(true);
      if (c.abilityText?.includes("[When Played]")) {
        expect(c.abilities?.some((a) => a.timing === "onPlay"), c.id).toBe(true);
      }
    }
    expect(set.filter((c) => c.traits?.includes("Naraku's Faction"))).toHaveLength(18);
    expect(cardsById["IYS-1-030"].aliases).toContain("Naraku");
  });

  it("activates Sesshomaru bonuses when another ally was played from sideline this turn", () => {
    const g = game();
    const s6 = iys(6, "s6");
    const s9 = iys(9, "s9");
    const filler = card("f1");
    put(g.player1.frontLine, s6, s9);
    put(g.player1.energyLine, filler);
    refreshContinuousEffects(g);
    expect(s6.bp).toBe(3000);
    expect(s9.effectiveKeywords?.impact).toBeUndefined();

    filler.playedFromSidelineTurn = g.turn;
    (runtime(g).playedFromSideline ??= {}).player1 = g.turn;
    refreshContinuousEffects(g);
    expect(s6.bp).toBe(4000);
    expect(s9.bp).toBe(5000);
    expect(s9.effectiveKeywords?.impact).toBe(1);
  });

  it("supports Naraku face-down stacking, returnInstead, and replaying base from sideline", () => {
    const g = game();
    const base = iys(25, "n-base");
    const raid = iys(28, "n-raid");
    const shard1 = iys(34, "shard1");
    const shard2 = iys(34, "shard2");
    const shard3 = iys(34, "shard3");
    raid.raided = true;
    base.faceUp = true;
    shard1.faceUp = false;
    shard2.faceUp = false;
    shard3.faceUp = false;
    raid.stackedInstances = [base, shard1, shard2, shard3];
    put(g.player1.frontLine, raid);
    refreshContinuousEffects(g);
    expect(raid.effectiveKeywords?.returnInstead).toBe(true);

    // Opponent sideline attempts to bounce it to hand instead, and base goes to sideline and replays resting
    raid.battleSidelinedTurn = g.turn;
    applyCardAction([raid], { action: "sideline" }, { game: g, source: card("opp"), controllerId: "player2" });
    resolveAbilityQueue(g);
    answer(g, { targetInstanceIds: [base.instanceId] });
    expect(g.player1.hand).toContain(raid);
    expect(g.player1.frontLine.includes(base) || g.player1.energyLine.includes(base)).toBe(true);
    expect(base.active).toBe(false);
  });

  it("handles Inuyasha self-rest -> re-stand + Double Attack and Hiraikotsu discard draw", () => {
    const g = game();
    const inu = iys(46, "inu46");
    const sango = iys(56, "sango");
    const hiraikotsu = iys(80, "hirai");
    const discardStep = iys(63, "kagome");
    put(g.player1.frontLine, inu, sango);
    put(g.player1.hand, hiraikotsu);
    for (let i = 0; i < 4; i++) put(g.player1.deck, card(`d${i}`));

    applyCardAction([inu], { action: "rest" }, { game: g, source: inu, controllerId: "player1" });
    inu.playedTurn = g.turn;
    playMain(g, inu);
    answer(g, { option: "1" }); // Double Attack
    expect(inu.active).toBe(true);
    expect(inu.effectiveKeywords?.doubleAttack).toBe(true);

    enter(g, discardStep); // draw 1 then discard 1
    const handBefore = g.player1.hand.length;
    answer(g, { targetInstanceIds: [hiraikotsu.instanceId] });
    expect(g.player1.hand.length).toBe(handBefore); // -1 discarded, +1 drawn by Hiraikotsu
  });

  it("enforces Wind Tunnel Miroku AP discount and Inuyasha 4c block restriction", () => {
    const g = game();
    const inu44 = iys(44, "inu44");
    const wind = iys(77, "wind");
    put(g.player1.frontLine, inu44);
    put(g.player1.hand, wind);
    refreshContinuousEffects(g);
    expect(canBlock(inu44, card("att"))).toBe(false);
    expect(wind.apCost).toBe(2);

    put(g.player1.energyLine, iys(68, "miroku"));
    refreshContinuousEffects(g);
    expect(wind.apCost).toBe(1);
  });
});

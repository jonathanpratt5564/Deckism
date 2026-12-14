import { describe, expect, it } from "vitest";
import { cards, cardsById, isCardPlayable } from "../../../shared/src/cards/index";
import type { CardInstance } from "../../../shared/src/card";
import type { EffectChoice } from "../../../shared/src/effectTypes";
import {
  activateAbility,
  applyCardAction,
  matchesCardFilter,
  refreshContinuousEffects,
  resolveCardEffects,
  resumeAbilityResolution,
  runtime,
} from "../../../engine/src/effectResolver";
import { onPlay, oppFront, sideline } from "../../../shared/src/abilityShortcuts";
import { card, game, put } from "./abilityFixture";

type G = ReturnType<typeof game>;

function kj8(n: number, id?: string) {
  const c = cardsById[`KJ8-1-${String(n).padStart(3, "0")}`];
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

describe("Kaiju No. 8 (KJ8)", () => {
  it("registers all 93 English cards as playable with valid BP, triggers, and 7 Raids", () => {
    const set = cards.filter((c) => c.id.startsWith("KJ8-"));
    expect(set).toHaveLength(93);
    expect(set.filter((c) => c.type === "AP")).toHaveLength(13);
    expect(set.filter((c) => c.raid)).toHaveLength(7);
    for (const c of set) {
      expect(isCardPlayable(c), c.id).toBe(true);
      if (c.type === "Character") expect(c.baseBp, c.id).toBeGreaterThan(0);
      if (c.trigger) expect(c.abilities?.some((a) => a.timing === "trigger"), c.id).toBe(true);
      if (c.abilityText?.includes("[When Played]")) {
        expect(c.abilities?.some((a) => a.timing === "onPlay"), c.id).toBe(true);
      }
    }
  });

  it("treats 2-cost Kikoru as 3 required energy on field and scales 4c Raid Kikoru tiers", () => {
    const g = game();
    const k18 = kj8(18, "k18");
    const r11 = kj8(11, "r11");
    const k20 = kj8(20, "k20");
    const k18b = kj8(18, "k18b");
    put(g.player1.frontLine, k18, r11, k20, k18b);
    refreshContinuousEffects(g);

    expect(matchesCardFilter(k18, { energy: { min: 3, max: 3 } }, { game: g, controllerId: "player1", source: k20 })).toBe(true);
    expect(k20.bp).toBe(5000); // +1000 from 3 other 3-energy allies on same line (18, 11, 18b)
    expect(k20.effectiveKeywords?.impact).toBe(1);
    expect(k18.bp).toBe(3500);
  });

  it("protects Mina Ashiro via Bakko target tax and resolves Kaiju No. 8 8c energy-line push", () => {
    const g = game();
    const bakko = kj8(23, "bakko");
    const mina = kj8(1, "mina");
    put(g.player1.frontLine, bakko, mina);
    refreshContinuousEffects(g);
    expect(mina.effectiveKeywords?.targetTaxCharOrEvent).toBeUndefined();
    g.activePlayer = "player2";
    refreshContinuousEffects(g);
    expect(mina.effectiveKeywords?.targetTaxCharOrEvent).toBe(true);

    // Bakko imposes target-tax on opponent Character/Event targeting Mina during opponent's turn
    const pingEvt = card("opp-evt", [onPlay([oppFront({}, 1, 1), sideline])], { type: "Event" });
    put(g.player2.event, pingEvt);
    resolveCardEffects(g, "player2", pingEvt, "onPlay");
    // Empty hand on player2 -> cannot pay target tax to choose Mina, only Bakko targetable
    expect(runtime(g).pending?.targetInstanceIds).toEqual([bakko.instanceId]);
    delete runtime(g).pending;
    runtime(g).queue = [];

    const p2Hand = card("p2h");
    put(g.player2.hand, p2Hand);
    const pingEvt2 = card("opp-evt2", [onPlay([oppFront({}, 1, 1), sideline])], { type: "Event" });
    put(g.player2.event, pingEvt2);
    resolveCardEffects(g, "player2", pingEvt2, "onPlay");
    expect(runtime(g).pending?.targetInstanceIds).toContain(mina.instanceId);
    delete runtime(g).pending;
    delete runtime(g).ordering;
    runtime(g).queue = [];
    g.activePlayer = "player1";

    const k55 = kj8(55, "k55");
    const opp = card("opp-f");
    put(g.player2.frontLine, opp);
    enter(g, k55);
    answer(g, { option: runtime(g).pending!.choices![0].id }); // resolve entersActive first
    answer(g, { targetInstanceIds: [opp.instanceId] });
    expect(k55.active).toBe(true);
    expect(g.player2.energyLine).toContain(opp);
    expect(opp.effectiveKeywords?.cannotMove).toBe(true);
  });

  it("handles Hoshina re-stand after being rested and double attack toggle", () => {
    const g = game();
    const h69 = kj8(69, "h69");
    const h71 = kj8(71, "h71");
    put(g.player1.frontLine, h69, h71);
    // Simulate Hoshina 69 rested then re-activated earlier this turn while active now
    applyCardAction([h69], { action: "rest" }, { game: g, source: h69, controllerId: "player1" });
    applyCardAction([h69], { action: "activate" }, { game: g, source: h69, controllerId: "player1" });
    expect(h69.active).toBe(true);
    expect(h69.restedByAbilityTurn).toBe(g.turn);

    playMain(g, h71);
    answer(g, { targetInstanceIds: [h69.instanceId] });
    expect(h69.active).toBe(false);
    expect(h71.effectiveKeywords?.doubleAttack).toBe(true);
  });
});

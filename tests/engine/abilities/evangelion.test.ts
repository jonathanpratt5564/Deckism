import { describe, expect, it } from "vitest";
import { cards, cardsById, isCardPlayable } from "../../../shared/src/cards/index";
import type { CardInstance } from "../../../shared/src/card";
import type { EffectChoice } from "../../../shared/src/effectTypes";
import {
  refreshContinuousEffects,
  resolveCardEffects,
  resolveLifeTrigger,
  resumeAbilityResolution,
  runtime,
} from "../../../engine/src/effectResolver";
import { card, game, put } from "./abilityFixture";

type G = ReturnType<typeof game>;

function eva(n: number, id?: string) {
  const c = cardsById[`EVA-1-${String(n).padStart(3, "0")}`];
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

function answer(g: G, choice: EffectChoice) {
  const pending = runtime(g).pending;
  expect(pending?.status).toBeDefined();
  const res = resumeAbilityResolution(g, pending!.choiceController ?? "player1", choice);
  expect(res.some((r) => r.status === "invalidChoice"), pending?.message).toBe(false);
}

describe("Evangelion: New Theatrical Edition (EVA)", () => {
  it("registers all 118 English cards as playable with valid BP, traits, aliases, and multi-raid", () => {
    const setCards = cards.filter((c) => c.id.startsWith("EVA-"));
    expect(setCards.length).toBe(118);
    for (const c of setCards) {
      expect(isCardPlayable(c), c.id).toBe(true);
      if (c.type === "Character") expect(c.baseBp ?? 0, c.id).toBeGreaterThan(0);
    }
    expect(cardsById["EVA-1-040"]?.traits).toEqual(["WILLE"]);
    expect(cardsById["EVA-1-033"]?.aliases).toContain("Evangelion Test Type-01 (Spear of Gaius)");
    expect(cardsById["EVA-1-034"]?.raidTargetFilter).toEqual({ names: ["Shinji Ikari", "Kaworu Nagisa"] });
  });

  it("handles Misato Get-Trigger replacement and Mari Draw->Get trigger replacement", () => {
    const g = game();
    g.activePlayer = "player2";
    const misato = eva(8, "misato");
    const getChar = eva(5, "rei-get"); // E4 get trigger -> give 4 energy
    put(g.player1.energyLine, misato, eva(7, "e2"), eva(7, "e2b")); // total 4+ energy
    const disc = card("d1");
    put(g.player1.hand, disc);
    put(g.player1.life, getChar);

    resolveLifeTrigger(g, "player1", getChar, true);
    answer(g, { option: "0" });
    answer(g, { targetInstanceIds: [disc.instanceId] });
    expect(g.player1.frontLine).toContain(getChar);
    expect(getChar.active).toBe(false);

    const g2 = game();
    g2.activePlayer = "player2";
    const mari = eva(18, "mari18");
    const drawLife = eva(14, "draw-life");
    put(g2.player1.frontLine, mari);
    put(g2.player1.life, drawLife);
    resolveLifeTrigger(g2, "player1", drawLife, true);
    answer(g2, { option: "0" });
    expect(g2.player1.hand).toContain(drawLife);
  });

  it("attaches one Rei of each energy on EVA-1-079, returns 2 to re-stand, and rests energy for EVA-1-104", () => {
    const g = game();
    const eva79 = eva(79, "eva79");
    const r0 = eva(69, "rei0");
    const r1 = eva(70, "rei1");
    const r1b = eva(70, "rei1b");
    put(g.player1.sideline, r0, r1, r1b);
    enter(g, eva79);
    expect(eva79.stackedInstances?.length).toBe(2); // 0E and 1E once each
    refreshContinuousEffects(g);
    expect(eva79.bp).toBe(5000); // not zero face-down -> no +5000

    eva79.active = false;
    resolveCardEffects(g, "player1", eva79, "endAttack");
    answer(g, { targetInstanceIds: [r0.instanceId, r1.instanceId] });
    expect(eva79.active).toBe(true);
    refreshContinuousEffects(g);
    expect(eva79.bp).toBe(10000);
    expect(eva79.effectiveKeywords?.impact).toBe(3);

    const g2 = game();
    const eva104 = eva(104, "eva104");
    const e1 = eva(93, "e4"); // E4
    const e2 = eva(94, "e6"); // E6
    put(g2.player1.frontLine, eva104);
    put(g2.player1.energyLine, e1, e2);
    resolveCardEffects(g2, "player1", eva104, "whenAttacking");
    answer(g2, { targetInstanceIds: [e1.instanceId, e2.instanceId] }); // total 10 >= 8
    expect(eva104.bp).toBe(7000);
    expect(eva104.effectiveKeywords?.damage).toBe(2);
  });

  it("recovers triggerless life card on EVA-1-092 Mari during opponent turn", () => {
    const g = game();
    g.activePlayer = "player2";
    const mari92 = eva(92, "mari92");
    const allies = [eva(86, "n1"), eva(86, "n2"), eva(86, "n3")];
    const noTrigLife = eva(86, "life0");
    put(g.player1.frontLine, mari92, ...allies);
    put(g.player1.life, noTrigLife);

    resolveLifeTrigger(g, "player1", noTrigLife, true);
    answer(g, { option: "yes" });
    answer(g, { targetInstanceIds: [noTrigLife.instanceId] });
    expect(mari92.active).toBe(false);
    expect(g.player1.hand).toContain(noTrigLife);
  });
});

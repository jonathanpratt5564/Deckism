import { describe, expect, it } from "vitest";
import { cards, cardsById, isCardPlayable } from "../../../shared/src/cards/index";
import type { CardInstance } from "../../../shared/src/card";
import type { EffectChoice } from "../../../shared/src/effectTypes";
import {
  activateAbility,
  refreshContinuousEffects,
  resolveAbilityQueue,
  resolveCardEffects,
  resumeAbilityResolution,
  runtime,
  totalEnergy,
} from "../../../engine/src/effectResolver";
import { mainAbility } from "../../../shared/src/abilityShortcuts";
import { card, game, put } from "./abilityFixture";

type G = ReturnType<typeof game>;

function bcv(n: number, id?: string) {
  const c = cardsById[`BCV-1-${String(n).padStart(3, "0")}`];
  return card(id ?? c.id, c.abilities, c);
}

function playMain(g: G, c: CardInstance, side: "player1" | "player2" = "player1", idx = 0) {
  refreshContinuousEffects(g);
  const mains = c.card.abilities!.map((a, i) => (a.timing === "main" ? i : -1)).filter((i) => i >= 0);
  activateAbility(g, side, c, mains[idx]!);
}

function answer(g: G, choice: EffectChoice) {
  const pending = runtime(g).pending;
  expect(pending?.status).toBeDefined();
  const res = resumeAbilityResolution(g, pending!.choiceController ?? "player1", choice);
  expect(res.some((r) => r.status === "invalidChoice"), pending?.message).toBe(false);
}

describe("Black Clover (BCV)", () => {
  it("registers all 120 English cards as playable with valid BP, traits, and deckEnergyRequired", () => {
    const setCards = cards.filter((c) => c.id.startsWith("BCV-"));
    expect(setCards.length).toBe(120);
    for (const c of setCards) {
      expect(isCardPlayable(c), c.id).toBe(true);
      if (c.type === "Character") {
        expect(c.baseBp ?? 0, c.id).toBeGreaterThan(0);
      }
    }
    expect(cardsById["BCV-1-004"]?.traits).toEqual(["Black Bulls"]);
    expect(cardsById["BCV-1-112"]?.deckEnergyRequired).toBe(3);
  });

  it("activates Zora oppActivateMain draw when opponent activates Main ability", () => {
    const g = game();
    const zora = bcv(8, "zora");
    const ally = bcv(2, "asta");
    const oppMain = card("opp-main", [mainAbility([], [])]);
    put(g.player1.frontLine, zora, ally);
    put(g.player1.deck, card("d1"), card("d2"));
    put(g.player2.frontLine, oppMain);

    g.activePlayer = "player2";
    g.gamePhase = "main";
    playMain(g, oppMain, "player2");
    expect(g.player1.hand.length).toBe(1);
  });

  it("triggers Tree of Qliphoth alternate win at end of attack phase", () => {
    const g = game();
    const tree = bcv(28, "tree");
    const vanica = bcv(17, "vanica");
    const zenon = bcv(20, "zenon");
    const dante = bcv(24, "dante");
    put(g.player1.energyLine, tree);
    put(g.player1.frontLine, vanica, zenon, dante);
    expect(g.player1.deck.length).toBe(0);

    resolveCardEffects(g, "player1", tree, "attackPhaseEnd");
    expect(g.winner).toBe("player1");
  });

  it("enables front-line energy generation on Rill Boismortier and plays revealed Yuno target", () => {
    const g = game();
    const rill = bcv(62, "rill");
    for (let i = 0; i < 6; i++) put(g.player1.energyLine, bcv(2, `bb-${i}`));
    put(g.player1.frontLine, rill);
    refreshContinuousEffects(g);
    const before = totalEnergy(g.player1);
    playMain(g, rill);
    expect(totalEnergy(g.player1)).toBe(before + rill.energyGeneration);

    const g2 = game();
    const yuno = bcv(58, "yuno58");
    const greenTarget = bcv(35, "g35"); // E3 AP1 Green Character
    put(g2.player1.frontLine, yuno);
    put(g2.player1.hand, card("disc"));
    put(g2.player1.deck, greenTarget); // top of deck
    resolveCardEffects(g2, "player1", yuno, "whenAttacking");
    answer(g2, { option: "yes" });
    answer(g2, { targetInstanceIds: [g2.player1.hand[0].instanceId] });
    answer(g2, { option: "frontLine" });
    expect(g2.player1.frontLine).toContain(greenTarget);
    expect(greenTarget.active).toBe(false);
    resolveAbilityQueue(g2);
  });
});

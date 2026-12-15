// npm test -- tests/engine/abilities/rurouniKenshin.test.ts

import { describe, expect, it } from "vitest";
import { cards, cardsById } from "../../../shared/src/cards/index";
import { processGameAction } from "../../../engine/src/actionProcessor";
import { getLegalGameActions } from "../../../engine/src/legalActions";
import { playPrice, resolveCardEffects, resumeAbilityResolution } from "../../../engine/src/effectResolver";
import { card, game, put } from "./abilityFixture";

describe("Rurouni Kenshin card effects", () => {
    function printed(id: string) {
        const definition = cardsById[id];
        expect(definition, id).toBeDefined();
        return card(id, definition.abilities, definition);
    }

    it("registers every numbered card and all AP prints as playable", () => {
        const rnk = cards.filter(({ id }) => id.startsWith("RNK-"));
        expect(rnk).toHaveLength(120);
        expect(rnk.every(({ implemented }) => implemented === true)).toBe(true);
        for (let number = 1; number <= 113; number++)
            expect(cardsById[`RNK-1-${String(number).padStart(3, "0")}`]?.implemented, String(number)).toBe(true);
    });

    it("registers Kenshin aliases, affinities, and movement restrictions", () => {
        expect(cardsById["RNK-1-002"].aliases).toContain("Kenshin Himura");
        expect(cardsById["RNK-1-014"].traits).toContain("Oniwaban Group");
        expect(cardsById["RNK-1-043"].traits).toContain("Ten Swords");
        expect(cardsById["RNK-1-111"].cannotPlayToFrontLine).toBe(true);
        expect(cardsById["RNK-1-111"].canOnlyMoveToFrontLineByAbility).toBe(true);
    });

    it("applies the next-card AP discount only to matching Saito cards", () => {
        const g = game();
        const discountSource = printed("RNK-1-048");
        const matching = card("saito", [], {
            name: "Hajime Saito",
            type: "Character",
            baseAp: 1,
            baseEnergyRequired: 3,
            baseEnergyGeneration: 1,
        });
        const other = card("other", [], {
            name: "Sanosuke Sagara",
            type: "Character",
            baseAp: 1,
            baseEnergyRequired: 3,
            baseEnergyGeneration: 1,
        });
        put(g.player1.frontLine, discountSource);
        put(g.player1.hand, matching, other);

        resolveCardEffects(g, "player1", discountSource, "onPlay");
        expect(playPrice(g, "player1", matching).ap).toBe(0);
        expect(playPrice(g, "player1", other).ap).toBe(1);
    });

    it("only gives Sojiro's optional draw and Impact when played from outside the hand", () => {
        const fromHandGame = game();
        const fromHand = printed("RNK-1-059");
        fromHand.playedFromHand = true;
        put(fromHandGame.player1.frontLine, fromHand);

        resolveCardEffects(fromHandGame, "player1", fromHand, "onPlay");
        expect(fromHandGame.player1.hand).toHaveLength(0);
        expect(fromHand.effectiveKeywords?.impact).toBeUndefined();

        const fromSidelineGame = game();
        const fromSideline = printed("RNK-1-059");
        fromSideline.playedFromHand = false;
        put(fromSidelineGame.player1.frontLine, fromSideline);
        put(fromSidelineGame.player1.deck, card("drawn"));

        resolveCardEffects(fromSidelineGame, "player1", fromSideline, "onPlay");
        expect(fromSidelineGame.effects?.pending?.message).toContain("Draw a card?");
        resumeAbilityResolution(fromSidelineGame, "player1", { option: "yes" });
        expect(fromSidelineGame.player1.hand).toHaveLength(1);
        expect(fromSideline.effectiveKeywords?.impact).toBe(1);
    });

    it("moves a character defeated by Kenshin to the energy line", () => {
        const g = game();
        g.gamePhase = "attackFirstPlayer";
        const kenshin = printed("RNK-1-085");
        const defender = card("defender", [], { baseBp: 1000 });
        put(g.player1.frontLine, kenshin);
        put(g.player2.frontLine, defender);

        const attack = processGameAction(g, "player1", { type: "attack", instanceId: kenshin.instanceId });
        expect(attack.ok).toBe(true);
        const block = processGameAction(g, "player2", {
            type: "resolveEffect",
            choice: { targetInstanceIds: [defender.instanceId] },
        });
        expect(block.ok).toBe(true);
        expect(g.player2.energyLine).toContain(defender);
        expect(g.player2.sideline).not.toContain(defender);
    });

    it("moves up to one opposing character to the energy line when Kenshin is played", () => {
        const g = game();
        const ryuutsuisen = printed("RNK-1-106");
        const target = card("target");
        put(g.player1.frontLine, ryuutsuisen);
        put(g.player2.frontLine, target);

        resolveCardEffects(g, "player1", ryuutsuisen, "onPlay");
        resumeAbilityResolution(g, "player1", { targetInstanceIds: [target.instanceId] });

        expect(g.player2.energyLine).toContain(target);
        expect(g.player2.frontLine).not.toContain(target);
    });

    it("offers an energy-line replacement when Kenshin defeats a character into a full line", () => {
        const g = game();
        g.gamePhase = "attackFirstPlayer";
        const kenshin = printed("RNK-1-085");
        const defender = card("defender", [], { baseBp: 1000 });
        const blockers = [defender, card("blocker-2"), card("blocker-3"), card("blocker-4")];
        const energy = [1, 2, 3, 4].map(number => card(`energy-${number}`));
        put(g.player1.frontLine, kenshin);
        put(g.player2.frontLine, ...blockers);
        put(g.player2.energyLine, ...energy);

        expect(processGameAction(g, "player1", { type: "attack", instanceId: kenshin.instanceId }).ok).toBe(true);
        const battle = processGameAction(g, "player2", {
            type: "resolveEffect",
            choice: { targetInstanceIds: [defender.instanceId] },
        });
        expect(battle.ok).toBe(true);
        expect(g.effects?.pending?.message).toContain("Choose an energy-line card");

        const replacement = processGameAction(g, "player2", {
            type: "resolveEffect",
            choice: { targetInstanceIds: [energy[0].instanceId] },
        });
        expect(replacement.ok).toBe(true);
        expect(g.player2.removal).toContain(energy[0]);
        expect(g.player2.energyLine).toContain(defender);
    });

    it("enables Saito's energy-line attack and snipe after its on-play condition", () => {
        const g = game();
        g.gamePhase = "attackFirstPlayer";
        const saito = printed("RNK-1-040");
        const target = card("target", [], { baseBp: 1000 });
        put(g.player1.energyLine, saito);
        put(g.player2.frontLine, target);

        resolveCardEffects(g, "player1", saito, "onPlay");
        saito.active = true;
        const actions = getLegalGameActions(g, "player1");
        expect(actions.attacks).toContainEqual({
            instanceId: saito.instanceId,
            snipeTargetIds: [target.instanceId],
        });
        expect(processGameAction(g, "player1", {
            type: "attack",
            instanceId: saito.instanceId,
            targetInstanceId: target.instanceId,
        }).ok).toBe(true);
        expect(g.player1.frontLine).toContain(saito);
        expect(g.player2.sideline).toContain(target);
    });

    it("lets active Shikijo replace an opponent ability moving Aoshi", () => {
        const g = game();
        const aoshi = printed("RNK-1-014");
        const shikijo = printed("RNK-1-013");
        const opponentEffect = card("opponent-effect", [{
            timing: "onPlay",
            steps: [
                { do: "select", side: "opponent", zones: ["frontLine"], filter: { names: ["Aoshi Shinomori"] }, min: 1, max: 1, prompt: "Choose Aoshi" },
                { do: "act", target: { ref: "selected" }, action: { action: "toHand" } },
            ],
        }], { type: "Character" });
        put(g.player1.frontLine, aoshi, shikijo);
        put(g.player2.frontLine, opponentEffect);

        resolveCardEffects(g, "player2", opponentEffect, "onPlay");
        resumeAbilityResolution(g, "player2", { targetInstanceIds: [aoshi.instanceId] });
        expect(g.effects?.pending?.message).toContain("Sideline the active Shikijo");

        resumeAbilityResolution(g, "player1", { option: "yes" });
        expect(g.player1.frontLine).toContain(aoshi);
        expect(g.player1.sideline).toContain(shikijo);
        expect(g.player1.hand).not.toContain(aoshi);
    });

    it("restores verified baseBp values for every RNK character with +/- printed BP", () => {
        const expected: Record<string, number> = {
            "RNK-1-008": 5000,
            "RNK-1-010": 3000,
            "RNK-1-011": 4000,
            "RNK-1-015": 2000,
            "RNK-1-018": 4000,
            "RNK-1-019": 3000,
            "RNK-1-038": 2500,
            "RNK-1-040": 4000,
            "RNK-1-043": 3000,
            "RNK-1-046": 3000,
            "RNK-1-050": 4000,
            "RNK-1-076": 3000,
            "RNK-1-077": 4000,
            "RNK-1-093": 3000,
            "RNK-1-105": 4000,
        };
        for (const [id, bp] of Object.entries(expected)) {
            expect(cardsById[id]?.baseBp, id).toBe(bp);
        }
        const missing = cards.filter((c) => c.id.startsWith("RNK-") && c.type === "Character" && !(c.baseBp && c.baseBp > 0));
        expect(missing.map((c) => c.id)).toEqual([]);
    });
});

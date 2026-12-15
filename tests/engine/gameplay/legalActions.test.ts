// npm test -- tests/engine/gameplay/legalActions.test.ts
// - Every advertised play and main ability is accepted by the action processor.
// - Uses modified energy requirements and rejects unaffordable cards.
// - Still exposes valid raid targets when both lines are full.
// - Does not expose ordinary actions to the inactive player or during a pending choice.
// - Every advertised move and attack is accepted.

import { describe, expect, it } from "vitest";
import { createPracticeGame } from "../../../frontend/src/game/practiceGame";
import { getLegalGameActions } from "../../../engine/src/legalActions";
import { processGameAction } from "../../../engine/src/actionProcessor";
import { move } from "../../../engine/src/gameActions";

describe("authoritative legal interaction options", () => {
    it("every advertised play and main ability is accepted by the action processor", () => {
        const game = createPracticeGame(),
            player = game.player1;
        for (const id of ["JJK-1-061", "JJK-1-063"]) {
            const card = player.deck.find((card) => card.card.id === id)!;
            move(card, card.location, player.hand, "top");
        }
        const legal = getLegalGameActions(game, "player1");
        for (const play of legal.plays) {
            for (const line of play.lines)
                expect(
                    processGameAction(structuredClone(game), "player1", {
                        type: "playCard",
                        instanceId: play.instanceId,
                        line,
                    }).ok,
                ).toBe(true);
            for (const raidTargetId of play.raidTargetIds)
                expect(
                    processGameAction(structuredClone(game), "player1", {
                        type: "playCard",
                        instanceId: play.instanceId,
                        raidTargetId,
                    }).ok,
                ).toBe(true);
            if (play.event)
                expect(
                    processGameAction(structuredClone(game), "player1", {
                        type: "playCard",
                        instanceId: play.instanceId,
                    }).ok,
                ).toBe(true);
        }
        for (const ability of legal.abilities)
            expect(
                processGameAction(structuredClone(game), "player1", {
                    type: "activateAbility",
                    instanceId: ability.instanceId,
                    abilityIndex: ability.abilityIndex,
                }).ok,
            ).toBe(true);
        expect(legal.plays.some((play) => play.event)).toBe(true);
    });
    it("uses modified energy requirements and rejects unaffordable cards", () => {
        const game = createPracticeGame(),
            card = game.player1.hand.find((card) => card.card.id === "JJK-1-038")!;
        card.statModifiers.push({ stat: "cost", value: 10, duration: "thisTurn" });
        expect(
            getLegalGameActions(game, "player1").plays.some(
                (play) => play.instanceId === card.instanceId,
            ),
        ).toBe(false);
        expect(
            processGameAction(structuredClone(game), "player1", {
                type: "playCard",
                instanceId: card.instanceId,
                line: "energyLine",
            }).ok,
        ).toBe(false);
    });
    it("still exposes valid raid targets when both lines are full", () => {
        const game = createPracticeGame(),
            player = game.player1;
        for (const line of [player.frontLine, player.energyLine]) {
            const card = player.deck.find((card) => card.card.type === "Character")!;
            move(card, card.location, line, "top");
        }
        const source = player.hand.find((card) => card.card.id === "JJK-1-040")!;
        const play = getLegalGameActions(game, "player1").plays.find(
            (play) => play.instanceId === source.instanceId,
        )!;
        expect(play.lines).toEqual(["frontLine", "energyLine"]);
        expect(play.raidTargetIds.length).toBeGreaterThan(0);
        expect(
            processGameAction(structuredClone(game), "player1", {
                type: "playCard",
                instanceId: source.instanceId,
                raidTargetId: play.raidTargetIds[0],
            }).ok,
        ).toBe(true);
    });
    it("does not expose ordinary actions to the inactive player or during a pending choice", () => {
        const game = createPracticeGame();
        expect(getLegalGameActions(game, "player2")).toEqual({
            plays: [],
            moves: [],
            abilities: [],
            attacks: [],
        });
        const source = game.player1.hand.find((card) => card.card.id === "JJK-1-038")!;
        processGameAction(game, "player1", {
            type: "playCard",
            instanceId: source.instanceId,
            line: "energyLine",
        });
        expect(getLegalGameActions(game, "player1")).toEqual({
            plays: [],
            moves: [],
            abilities: [],
            attacks: [],
        });
    });
    it("every advertised move and attack is accepted", () => {
        const game = createPracticeGame();
        game.gamePhase = "moveFirstPlayer";
        const moves = getLegalGameActions(game, "player1").moves;
        expect(moves).toHaveLength(3);
        for (const instanceId of moves)
            expect(
                processGameAction(structuredClone(game), "player1", {
                    type: "moveToFront",
                    instanceId,
                }).ok,
            ).toBe(true);
        game.gamePhase = "attackFirstPlayer";
        for (const attack of getLegalGameActions(game, "player1").attacks)
            expect(
                processGameAction(structuredClone(game), "player1", {
                    type: "attack",
                    instanceId: attack.instanceId,
                }).ok,
            ).toBe(true);
    });
    it("allows playing to a full front or energy line by prompting to send a card in that line to removal", () => {
        for (const line of ["frontLine", "energyLine"] as const) {
            const game = createPracticeGame(),
                player = game.player1;
            const targetLine = player[line];
            while (targetLine.length < 4) {
                const filler = player.deck.find((card) => card.card.type === "Character")!;
                move(filler, filler.location, targetLine, "top");
            }
            const source = player.hand.find((card) => card.card.id === "JJK-1-038")!;
            const victim = targetLine[0];
            const res = processGameAction(game, "player1", {
                type: "playCard",
                instanceId: source.instanceId,
                line,
            });
            expect(res.ok, line).toBe(true);
            expect(game.effects?.pending).toMatchObject({
                status: "requiresTarget",
                message: "Choose a card to move to removal to clear a slot",
                targetInstanceIds: targetLine.map((c) => c.instanceId),
                minimumTargets: 1,
                maximumTargets: 1,
            });
            const resolved = processGameAction(game, "player1", {
                type: "resolveEffect",
                choice: { targetInstanceIds: [victim.instanceId] },
            });
            expect(resolved.ok, line).toBe(true);
            expect(player.removal).toContain(victim);
            expect(player[line]).toContain(source);
            expect(player[line]).toHaveLength(4);
            expect(source.playedFromHand).toBe(true);
            expect(source.playedFromAbilityTurn).toBeUndefined();
        }
    });
});

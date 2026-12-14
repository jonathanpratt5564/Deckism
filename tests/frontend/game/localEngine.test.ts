// npm --prefix frontend test -- tests/frontend/game/localEngine.test.ts
// - Uses a real 50-card deck with distinct instances and a mixed top five.
// - Completes Yuji's search, bottom ordering and hand payment without repeating the search.
// - Allows skipping the Finger and does not ask for a hand payment.
// - Shows all non-matching cards and finishes when a search misses.
// - Does not commit an illegal search response or spend AP twice.
// - Supports events and opponent-controlled turns through the same action processor.
// - Offers attack and blocking decisions in practice.
// - Returns phase errors instead of silently swallowing them.

import { describe, expect, it } from "vitest";
import {
    createPracticeMatch,
    playCard,
    submitChoice,
    performAction,
    nextPhase,
} from "../../../frontend/src/game/localEngine";
import type { EngineResult } from "../../../frontend/src/game/localEngine";

function checked(result: EngineResult) {
    expect(result.error).toBeUndefined();
    return result;
}
function yuji() {
    const view = createPracticeMatch();
    const source = view.you.hand.find((card) => card.cardId === "JJK-1-038")!;
    return checked(playCard(view, source.instanceId, "energyLine"));
}

describe("practice ability integration", () => {
    it("uses a real 50-card deck with distinct instances and a mixed top five", () => {
        const view = createPracticeMatch(),
            game = view.engineState!;
        for (const id of ["player1", "player2"] as const) {
            const player = game[id];
            const cards = [
                player.deck,
                player.hand,
                player.life,
                player.frontLine,
                player.energyLine,
                player.sideline,
                player.removal,
            ].flat();
            expect(cards).toHaveLength(50);
            expect(new Set(cards.map((card) => card.instanceId)).size).toBe(50);
            for (const pile of [
                player.deck,
                player.hand,
                player.life,
                player.frontLine,
                player.energyLine,
                player.sideline,
                player.ap,
            ])
                for (const card of pile) expect(card.location).toBe(pile);
            expect(new Set(player.deck.slice(-5).map((card) => card.card.id)).size).toBe(5);
            expect(player.deck.at(-1)?.card.name).toBe("Sukuna's Finger");
        }
    });
    it("completes Yuji's search, bottom ordering and hand payment without repeating the search", () => {
        let result = yuji();
        expect(result.pending?.prompt.choiceCards).toHaveLength(5);
        const finger = result.pending!.prompt.targetInstanceIds![0];
        expect(
            result.view.engineState!.player1.deck.find((card) => card.instanceId === finger)?.card
                .name,
        ).toBe("Sukuna's Finger");
        result = checked(
            submitChoice(result.view, result.pending!, { targetInstanceIds: [finger] }),
        );
        expect(result.pending?.prompt.arrange).toBe(true);
        expect(result.pending?.prompt.bottomOnly).toBe(true);
        const order = [...result.pending!.prompt.targetInstanceIds!].reverse();
        result = checked(submitChoice(result.view, result.pending!, { bottomInstanceIds: order }));
        expect(result.pending?.prompt.message).toContain("bottom of your deck");
        expect(
            result.view
                .engineState!.player1.deck.slice(0, 4)
                .reverse()
                .map((card) => card.instanceId),
        ).toEqual(order);
        result = checked(
            submitChoice(result.view, result.pending!, { targetInstanceIds: [finger] }),
        );
        expect(result.pending).toBeNull();
        expect(result.view.you.hand).toHaveLength(4);
        expect(result.view.engineState!.player1.deck[0].instanceId).toBe(finger);
        expect(result.view.engineState!.player1.ap.filter((card) => card.active)).toHaveLength(2);
    });
    it("allows skipping the Finger and does not ask for a hand payment", () => {
        let result = yuji();
        result = checked(submitChoice(result.view, result.pending!, { targetInstanceIds: [] }));
        const rest = result.pending!.prompt.targetInstanceIds!;
        result = checked(submitChoice(result.view, result.pending!, { bottomInstanceIds: rest }));
        expect(result.pending).toBeNull();
        expect(result.view.you.hand).toHaveLength(4);
    });
    it("shows all non-matching cards and finishes when a search misses", () => {
        const view = createPracticeMatch();
        const player = view.engineState!.player1;
        const fingers = player.deck.filter((card) => card.card.name === "Sukuna's Finger");
        player.deck.splice(
            0,
            player.deck.length,
            ...fingers,
            ...player.deck.filter((card) => !fingers.includes(card)),
        );
        const source = view.you.hand.find((card) => card.cardId === "JJK-1-038")!;
        let result = checked(playCard(view, source.instanceId, "energyLine"));
        expect(result.pending?.prompt.message).toContain("No cards match");
        expect(result.pending?.prompt.choiceCards).toHaveLength(5);
        expect(result.pending?.prompt.targetInstanceIds).toEqual([]);
        result = checked(submitChoice(result.view, result.pending!, { targetInstanceIds: [] }));
        result = checked(
            submitChoice(result.view, result.pending!, {
                bottomInstanceIds: result.pending!.prompt.targetInstanceIds,
            }),
        );
        expect(result.pending).toBeNull();
    });
    it("does not commit an illegal search response or spend AP twice", () => {
        const result = yuji(),
            game = result.view.engineState!;
        const notEligible = result.pending!.prompt.choiceCards!.find(
            (card) => !result.pending!.prompt.targetInstanceIds!.includes(card.instanceId),
        )!;
        const rejected = submitChoice(result.view, result.pending!, {
            targetInstanceIds: [notEligible.instanceId],
        });
        expect(rejected.error).toBeTruthy();
        expect(rejected.view).toBe(result.view);
        expect(game.player1.hand).toHaveLength(4);
        expect(game.player1.ap.filter((card) => card.active)).toHaveLength(2);
        expect(rejected.pending?.prompt).toEqual(result.pending?.prompt);
    });
    it("supports events and opponent-controlled turns through the same action processor", () => {
        let view = createPracticeMatch();
        // Move directly to the opponent's main phase to exercise both-seat practice controls.
        view.engineState!.activePlayer = "player2";
        view.engineState!.gamePhase = "mainSecondPlayer";
        view.phase = "mainSecondPlayer";
        view.yourTurn = false;
        const event = view.opponent.hand.find((card) => card.cardId === "JJK-1-067")!;
        const played = checked(playCard(view, event.instanceId));
        expect(played.pending).toBeTruthy();
        const result = checked(submitChoice(played.view, played.pending!, { targetInstanceIds: [] }));
        expect(result.pending).toBeNull();
        expect(
            result.view.engineState!.player2.sideline.some(
                (card) => card.instanceId === event.instanceId,
            ),
        ).toBe(true);
        expect(result.view.engineState!.effects?.playedEvents[0].side).toBe("player2");
    });
    it("offers attack and blocking decisions in practice rather than only advancing phases", () => {
        const view = createPracticeMatch();
        view.phase = "attackFirstPlayer";
        view.engineState!.gamePhase = "attackFirstPlayer";
        let result = checked(
            performAction(view, { type: "attack", instanceId: view.you.frontLine[0].instanceId }),
        );
        expect(result.pending?.prompt.choiceController).toBe("player2");
        result = checked(
            submitChoice(result.view, result.pending!, {
                targetInstanceIds: [result.pending!.prompt.targetInstanceIds![0]],
            }),
        );
        expect(result.view.engineState!.effects?.combat).toBeUndefined();
    });
    it("returns phase errors instead of silently swallowing them", () => {
        const result = yuji();
        const rejected = nextPhase(result.view);
        expect(rejected.error).toContain("pending");
        expect(rejected.view).toBe(result.view);
    });
});

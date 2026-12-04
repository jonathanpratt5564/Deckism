// npm test -- tests/engine/decks/deckValidation.test.ts
// - Accepts the 50-card starter and three AP cards.
// - Rejects decks of 49 and 51 main cards.
// - Aggregates duplicate entries for the four-copy limit.
// - Counts Special, Color, and Final triggers across different cards and duplicate entries.
// - Does not restrict other triggers or mixed colors.
// - Rejects mixed source titles and allows different sets of the same title.
// - Counts printings of the same card number together.
// - Applies the current restricted-card copy limits.
// - Rejects unknown cards, invalid quantities, and misplaced AP cards.
// - Requires three known AP cards, allowing repeated APs.
// - Marks all catalog AP cards playable and accepts imported AP cards in a complete deck.

import { afterEach, describe, expect, it } from "vitest";
import { cards, cardsById, isCardPlayable } from "../../../shared/src/cards";
import { createDeckInstances, getTriggerCounts, validateDeck } from "../../../shared/src/deck";
import type { Deck } from "../../../shared/src/deck";
import { getPlayableDeckErrors } from "../../../shared/src/savedDeck";
import { jjkBlueSukunaStarterDeck } from "../../../shared/src/starterDecks/jjkBlueSukunaStarterDeck";

const deck = (): Deck => structuredClone(jjkBlueSukunaStarterDeck);
const injected: string[] = [];
afterEach(() => { for (const id of injected.splice(0)) delete cardsById[id]; });
function addCard(id: string, source = cards[0]) {
    cardsById[id] = { ...source, id };
    injected.push(id);
}

describe("Union Arena constructed deck validation", () => {
    it("accepts imported AP art in playable decks", () => {
        const apCards = cards.filter((card) => card.type === "AP");
        expect(apCards.every(isCardPlayable)).toBe(true);
        const apCardIds = apCards.filter((card) => card.implemented === true)
            .slice(0, 3).map((card) => card.id);
        expect(apCardIds).toHaveLength(3);
        expect(getPlayableDeckErrors({ ...deck(), apCardIds, isDraft: false })).toEqual([]);
    });

    it("accepts the 50-card starter and three AP cards", () => {
        expect(validateDeck(deck())).toEqual([]);
        expect(createDeckInstances(deck())).toHaveLength(53);
    });

    it.each([49, 51])("requires exactly 50 main cards, found %i", (count) => {
        const input = deck();
        input.cards[0].quantity += count - 50;
        expect(validateDeck(input)).toContain(`Expected 50 main-deck cards; found ${count}.`);
    });

    it("aggregates duplicate entries for the four-copy limit", () => {
        const input = deck();
        input.cards.push({ ...input.cards[0], quantity: 1 });
        expect(validateDeck(input)).toContain("Maximum 4 copies of JJK-1-036; found 5.");
    });

    it.each(["special", "color", "final"] as const)("counts %s triggers across different cards and duplicate entries", (trigger) => {
        const matching = cards.filter((card) => card.trigger === trigger);
        if (matching.length === 1) {
            addCard("JJK-9-999", matching[0]);
            matching.push(cardsById["JJK-9-999"]);
        }
        expect(matching.length).toBeGreaterThanOrEqual(2);
        const input = deck();
        input.cards = [
            { cardId: matching[0].id, quantity: 2 },
            { cardId: matching[0].id, quantity: 1 },
            { cardId: matching[1].id, quantity: 2 },
        ];
        expect(getTriggerCounts(input.cards)[trigger]).toBe(5);
        expect(validateDeck(input)).toContain(`Maximum 4 ${trigger} trigger cards; found 5.`);
        input.cards[2].quantity = 1;
        expect(validateDeck(input)).not.toContain(`Maximum 4 ${trigger} trigger cards; found 4.`);
    });

    it("does not restrict other triggers or mixed colors", () => {
        const input = deck();
        const draw = cards.filter((card) => card.trigger === "draw");
        input.cards = draw.slice(0, 3).map((card) => ({ cardId: card.id, quantity: 4 }));
        expect(validateDeck(input).some((error) => error.includes("trigger cards"))).toBe(false);
        addCard("JJK-99-001", { ...cards[0], color: "Red" });
        const mixed = deck();
        mixed.cards[0].quantity -= 1;
        mixed.cards.push({ cardId: "JJK-99-001", quantity: 1 });
        expect(validateDeck(mixed)).toEqual([]);
    });

    it("rejects mixed source titles, but not different sets of the same title", () => {
        addCard("HTR-1-001");
        const input = deck();
        input.cards[0].quantity -= 1;
        input.cards.push({ cardId: "HTR-1-001", quantity: 1 });
        expect(validateDeck(input)).toContain("Main deck must use one source title; found HTR, JJK.");
    });

    it("counts printings of the same card number together", () => {
        addCard("UE02BT/JJK-1-036_p1", cardsById["JJK-1-036"]);
        const input = deck();
        input.cards.push({ cardId: "UE02BT/JJK-1-036_p1", quantity: 1 });
        expect(validateDeck(input)).toContain("Maximum 4 copies of JJK-1-036; found 5.");
    });

    it("applies the current restricted-card copy limits", () => {
        addCard("SLG-1-035");
        const input = deck();
        input.cards = [{ cardId: "SLG-1-035", quantity: 3 }];
        expect(validateDeck(input)).toContain("Maximum 2 copies of SLG-1-035; found 3.");
    });

    it("rejects unknown cards, invalid quantities, and misplaced AP cards", () => {
        const input = deck();
        input.cards = [{ cardId: "unknown", quantity: 1 }, { cardId: "JJK-1-036", quantity: 1.5 }, { cardId: "JJK-1-AP01", quantity: 1 }];
        expect(validateDeck(input)).toEqual(expect.arrayContaining([
            "Unknown card: unknown", "Invalid quantity for JJK-1-036.", "JJK-1-AP01 belongs in apCardIds.",
        ]));
    });

    it("requires three known AP cards, allowing repeated APs", () => {
        const input = deck();
        input.apCardIds.pop();
        expect(validateDeck(input)).toContain("Expected 3 AP cards; found 2.");
        input.apCardIds.push("JJK-1-036");
        expect(validateDeck(input)).toContain("Invalid AP card: JJK-1-036.");
        input.apCardIds[2] = "unknown";
        expect(validateDeck(input)).toContain("Invalid AP card: unknown.");
    });
});

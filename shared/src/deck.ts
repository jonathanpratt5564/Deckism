// authors: Jonathan Pratt

import type { Card, CardInstance } from "../../shared/src/card.js";
import { cardsById } from "../../shared/src/cards/index.js";

function generateUUID(): string {
    if (typeof globalThis !== "undefined" && globalThis.crypto?.randomUUID) {
        return globalThis.crypto.randomUUID();
    }
    return "inst-" + Math.random().toString(36).slice(2, 11) + "-" + Date.now().toString(36); // silly unique way for random
}


export interface DeckEntry { // a card in a deck
  cardId: string;
  quantity: number;
}

export interface Deck {
  id: string; // id for sharing/copying to/from other players
  name: string;
  cards: DeckEntry[];
  apCardIds: string[];
}

function getCard(id: string): Card | undefined { // finds a card instance by id, returns undefined if not found
    return Object.hasOwn(cardsById, id)
        ? cardsById[id]
        : undefined;
}

// Standard constructed rules, shared by the editor, API, and game setup.
export const MAIN_DECK_LIMIT = 50;
export const AP_CARD_LIMIT = 3;
export const CARD_COPY_LIMIT = 4;
export const LIMITED_TRIGGERS = ["special", "color", "final"] as const;
export const TRIGGER_LIMIT = 4;

// Official North American restrictions effective November 1, 2026.
// https://www.unionarena-tcg.com/na/rules/limited.php
const restrictedCopies: Record<string, number> = {
    "HTR-1-026": 3,
    "HTR-1-029": 3,
    "HTR-2-011": 14,
    "JJK-3-072": 3,
    "SLG-1-030": 12,
    "SLG-1-035": 2,
    "EVA-1-051": 1,
    "EVA-1-063": 1,
};

function cardNumber(id: string): string {
    // Set prefixes and alternate illustrations do not give extra copies.
    return id.split("/").pop()!.replace(/_p\d+$/i, "");
}

export function getCardCopyLimit(id: string): number {
    return restrictedCopies[cardNumber(id)] ?? CARD_COPY_LIMIT;
}

export function getTriggerCounts(entries: DeckEntry[]) {
    const counts = { special: 0, color: 0, final: 0 };
    for (const entry of entries) {
        const trigger = getCard(entry.cardId)?.trigger;
        if (Number.isSafeInteger(entry.quantity) && entry.quantity > 0 &&
            (trigger === "special" || trigger === "color" || trigger === "final")) {
            counts[trigger] += entry.quantity;
        }
    }
    return counts;
}

export function validateDeck(deck: Pick<Deck, "cards" | "apCardIds">): string[] {
    const errors: string[] = [];
    let totalCards = 0;
    const copiesByCardId = new Map<string, number>(); // can't have more than 4 of a card... most of the time
    const triggerTotals = getTriggerCounts(deck.cards);
    const titles = new Set<string>();

    for (const entry of deck.cards) {
        const card = getCard(entry.cardId);

        if (!card) {
            errors.push(`Unknown card: ${entry.cardId}`);
        } else if (card.type === "AP") {
            errors.push(`${entry.cardId} belongs in apCardIds.`);
        }

        if (
            !Number.isSafeInteger(entry.quantity) ||
            entry.quantity < 1 ||
            entry.quantity > 50
        ) {
            errors.push(`Invalid quantity for ${entry.cardId}.`);
        } else {
            totalCards += entry.quantity;

            if (card && card.type !== "AP") {
                const number = cardNumber(card.id);
                copiesByCardId.set(number, (copiesByCardId.get(number) ?? 0) + entry.quantity);
                titles.add(number.split("-")[0]);
            }
        }
    }

    for (const [id, quantity] of copiesByCardId) {
        const limit = getCardCopyLimit(id);
        if (quantity > limit) errors.push(`Maximum ${limit} copies of ${id}; found ${quantity}.`);
    }

    for (const [trigger, quantity] of Object.entries(triggerTotals)) {
        if (quantity > TRIGGER_LIMIT) {
            errors.push(`Maximum ${TRIGGER_LIMIT} ${trigger} trigger cards; found ${quantity}.`);
        }
    }

    if (totalCards !== MAIN_DECK_LIMIT) {
        errors.push(`Expected ${MAIN_DECK_LIMIT} main-deck cards; found ${totalCards}.`);
    }

    if (titles.size > 1) {
        errors.push(`Main deck must use one source title; found ${[...titles].sort().join(", ")}.`);
    }
    if (deck.apCardIds.length !== AP_CARD_LIMIT) {
        errors.push(`Expected ${AP_CARD_LIMIT} AP cards; found ${deck.apCardIds.length}.`);
    }
    for (const id of deck.apCardIds) {
        const card = getCard(id);
        if (!card || card.type !== "AP") errors.push(`Invalid AP card: ${id}.`);
    }

    return errors;
}

function createInstance(cardId: string): Card {
    const template = getCard(cardId);

    if (!template) {
        throw new Error(`Unknown card: ${cardId}`);
    }

    return {
        ...structuredClone(template), // makes independent copy of the card for the instance
        //instanceID: generateUUID(), //havent implemented card instance functionality yet
        //active: false,
       // faceUp: false,
       // stuckResting: false,
    };
}

export function createDeckInstances(deck: Deck): Card[] {
    const errors = validateDeck(deck);

    if (errors.length > 0) {
        throw new Error(errors.join("\n"));
    }

    const mainDeck: Card[] = [];

    for (const entry of deck.cards) {
        for (let copy = 0; copy < entry.quantity; copy++) {
            mainDeck.push(createInstance(entry.cardId));
        }
    }

    const apCards = deck.apCardIds.map(createInstance);

    //first 50 are the deck, last 3 are AP.
    return [...mainDeck, ...apCards];
}

//Convert a validated deck list into the mutable card instances expected by the engine.
//Added by Anthony, createCardInstances prepares the cards for a game
//It turns each card in a deck list into a separate, mutable card instance.
export function createCardInstances(deck: Deck): CardInstance[] {
    const instances = createDeckInstances(deck).map((card): CardInstance => ({
        instanceId: generateUUID(),
        card,
        active: false,
        faceUp: false,
        frozen: false,
        bp: card.baseBp ?? 0,
        apCost: card.baseAp ?? 0,
        energyRequired: card.baseEnergyRequired ?? 0,
        energyGeneration: card.baseEnergyGeneration ?? 0,
        statModifiers: [],
        location: [],
    }));

    // Before createGame splits the main deck and AP pile, all instances share this source list.
    for (const instance of instances) instance.location = instances;
    return instances;
}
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

export function validateDeck(deck: Deck): string[] {
    const errors: string[] = [];
    let totalCards = 0;
    const copiesByCardId = new Map<string, number>(); // can't have more than 4 of a card... most of the time
    const triggerTotals = { special: 0, color: 0, final: 0 }; // can't have more than 4 of any of these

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
                // combine copies even when the same card appears in multiple entries.
                copiesByCardId.set(
                    entry.cardId,
                    (copiesByCardId.get(entry.cardId) ?? 0) + entry.quantity,
                );

                const trigger = card.trigger;
                if (trigger === "special" || trigger === "color" || trigger === "final") {
                    //HIGHKEY deal with this later we are not setup enough yet - jon
                }
            }
        }
    }

    for (const [cardId, quantity] of copiesByCardId) {
        /*const limit = getCard(cardId)?.maxCopies ?? 4;
        if (quantity > limit) {
            errors.push(`Maximum ${limit} copies of ${cardId}; found ${quantity}.`);
        } // revisit */
    }

    for (const [trigger, quantity] of Object.entries(triggerTotals)) {
        if (quantity > 4) {
            errors.push(`Maximum 4 ${trigger} trigger cards; found ${quantity}.`);
        }
    }

    if (totalCards !== 50) {
        errors.push(`Expected 50 main-deck cards; found ${totalCards}.`);
    }

    // Union Arena decks are built from a single title (series).
    // need to enforce this later maybe, if we add more than JJK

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
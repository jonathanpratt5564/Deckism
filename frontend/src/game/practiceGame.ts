// A repeatable mid-game position for testing effects with real card instances.
import type { CardInstance } from "../../../shared/src/card";
import type { Deck } from "../../../shared/src/deck";
import { createCardInstances } from "../../../shared/src/deck";
import { createGame } from "../../../engine/src/game";
import { drawLife, shuffle } from "../../../engine/src/gameActions";
import { refreshContinuousEffects } from "../../../engine/src/effectResolver";

const practiceDeck: Deck = {
    id: "practice-blue-jjk",
    name: "Blue JJK effect practice",
    cards: [
        { cardId: "JJK-1-035", quantity: 2 },
        ...["036", "037", "038", "039", "040", "041"].map((number) => ({
            cardId: `JJK-1-${number}`,
            quantity: 4,
        })),
        ...["042", "043", "044", "045", "047", "050", "054", "056", "061"].map((number) => ({
            cardId: `JJK-1-${number}`,
            quantity: 2,
        })),
        { cardId: "JJK-1-063", quantity: 4 },
        { cardId: "JJK-1-067", quantity: 2 },
    ],
    apCardIds: ["JJK-1-AP01", "JJK-1-AP01", "JJK-1-AP01"],
};

// Moving existing instances keeps the deck count and duplicate-card identities honest.
function take(deck: CardInstance[], cardId: string, destination: CardInstance[]): void {
    const index = deck.findIndex((card) => card.card.id === cardId);
    if (index < 0) throw new Error(`Practice deck is missing ${cardId}.`);
    const [card] = deck.splice(index, 1);
    destination.push(card);
    card.location = destination;
    card.active = true;
    card.faceUp = true;
}

export function createPracticeGame() {
    const game = createGame(createCardInstances(practiceDeck), createCardInstances(practiceDeck));
    game.firstPlayer = "player1";
    game.secondPlayer = "player2";
    game.activePlayer = "player1";
    game.gamePhase = "mainFirstPlayer";
    game.turn = 3;
    game.round = 2;
    for (const id of ["player1", "player2"] as const) {
        const player = game[id];
        const front = id === "player1" ? ["035", "041", "039"] : ["038", "040", "041"];
        const hand =
            id === "player1"
                ? ["037", "038", "039", "040", "041"]
                : ["036", "038", "040", "061", "067"];
        for (const number of front) take(player.deck, `JJK-1-${number}`, player.frontLine);
        for (const number of ["036", "037", "036"])
            take(player.deck, `JJK-1-${number}`, player.energyLine);
        for (const number of hand) take(player.deck, `JJK-1-${number}`, player.hand);
        for (const number of ["063", "067"]) take(player.deck, `JJK-1-${number}`, player.sideline);
        // Yuji's first search has a Finger and four different non-Finger cards.
        const opening: CardInstance[] = [];
        for (const number of ["063", "044", "050", "042", "045"])
            take(player.deck, `JJK-1-${number}`, opening);
        shuffle(player.deck);
        drawLife(player, 7);
        for (const card of opening.reverse()) {
            player.deck.push(card);
            card.location = player.deck;
            card.faceUp = false;
            card.active = false;
        }
        for (const card of player.ap) {
            card.faceUp = true;
            card.active = true;
        }
    }
    refreshContinuousEffects(game);
    return game;
}

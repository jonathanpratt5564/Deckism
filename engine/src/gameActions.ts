import { 
    GameState, 
    PlayerState
} from "../../shared/src/gameTypes.js"

import { CardInstance } from "../../shared/src/card.js"

export function shuffle(deck: CardInstance[]): void { // Self explanatory, randomly swap each card with another card in the deck
    for (let i = deck.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [deck[i], deck[j]] = [deck[j], deck[i]];
    }
}

    export function draw(
        player: PlayerState, 
        amount: number
    ): void { // Self explanatory, draw a certain amount of cards from the player's deck to their hand
        for (let i = 0; i < amount; i++) {
            const card = player.deck.pop();
            if (card) {
                player.hand.push(card);
            } else {
                // Game Over
            }
        }
    }

export function mulligan(
    player: PlayerState,
    mulligan: boolean
): void { // If the player chooses to mulligan, return their hand to the deck, draw 7 new cards, and shuffle the deck
    if (mulligan) {
        player.deck.unshift(...player.hand); // Place hand at bottom of deck
        player.hand = [];                    // Clear the hand
        draw(player, 7);                     // Draw 7 new cards from top of deck
        shuffle(player.deck);                  // Shuffle the deck
    }
}

export function drawLife(
    player: PlayerState,
    amount: number
): void { // draw a certain amount of cards from the player's deck to their life pile
    for (let i = 0; i < amount; i++) {
        const card = player.deck.pop();                        // Take card from top of deck
        if (card) {
            player.life.push(card);                            // Place card in life pile
        }
    }
}


// Move

export function move(
    player: PlayerState,
    card: CardInstance
): void { 
    
    const cardIndex = player.energyLine.findIndex(
        c => c.instanceId === card.instanceId
    );

    if (cardIndex === -1) {
        return; // Card isn't in the energy line
    }

    const [movedCard] = player.energyLine.splice(cardIndex, 1);

    player.frontLine.push(movedCard);

    return;
}

// Play

export function play(
    player: PlayerState,
    card: CardInstance,
    target: String
): void { // This will handle the main phase of the game, where the active player can perform actions like attacking or using cards
    // do something
    if (target === "energyLine") {
        player.energyLine.push(card);
    } else if (target === "frontLine") {
        player.frontLine.push(card);
    } else if (target === "event") {
        player.event.push(card);
    }
}

// Attack

export function attack(
    card: CardInstance,
    target: String
): void {
    // do something
    card.active = false;
}

// End Turn

export function endTurn(
    player: PlayerState
): void {

    
    // Active any cards in energy line that are resting and not frozen
    for (const card of player.energyLine) {
        if (!card.active && !card.frozen) {
            card.active = true;
        }
    }
    
    // Active any cards in front line that are resting and not frozen

    for (const card of player.frontLine) {
        if (!card.active && !card.frozen) {
            card.active = true;
        }
    }

    // Active any AP that are resting
    for (const card of player.ap) {
        if (!card.active) {
            card.active = true;
        }
    }   
}

// Start Turn

export function startTurn(
    game: GameState,
    player: PlayerState
){
    // cleanse 

    // reset per-turn info

    // draw
    draw(player, 1);

    // flipAp
    if (game.round === 2 || game.round === 3) {
        flipAp(game, game.activePlayer);
    }
}

// Flip AP
export function flipAp(
    game: GameState,
    player: string
): void {

    const firstPlayer = game.firstPlayer === "player1" ? game.player1 : game.player2;
    const secondPlayer = game.secondPlayer === "player1" ? game.player1 : game.player2;

    if (player === game.firstPlayer && game.round === 2) {
        firstPlayer.ap[1].faceUp = true;
        firstPlayer.ap[1].active = true;
    } else if (player === game.firstPlayer && game.round === 3) {
        firstPlayer.ap[2].faceUp = true;
        firstPlayer.ap[2].active = true;
    } else if (player === game.secondPlayer && game.round === 3) {
        secondPlayer.ap[2].faceUp = true;
        secondPlayer.ap[2].active = true;
    }

    return;
}

// Game Over

export function gameOver(): void {

}
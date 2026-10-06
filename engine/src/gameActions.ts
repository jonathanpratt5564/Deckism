export function mulligan(
    player: PlayerState,
    mulligan: boolean
): void { // If the player chooses to mulligan, return their hand to the deck, draw 7 new cards, and shuffle the deck
    if (mulligan) {
        player.deck.unshift(...player.hand); // Place hand at bottom of deck
        player.hand = [];                    // Clear the hand
        drawCards(player, 7);                // Draw 7 new cards from top of deck
        shuffleDeck(player.deck);            // Shuffle the deck
    }
}


export function life(
    game: GameState,
    player: PlayerState
): void {                                                      // Draw 7 cards from the player's deck to their life pile
    drawToLife(player, 7);
    if (game.gamePhase === "drawLifeFirstPlayer") {            // If first player has drawn their life cards, move to second player's turn to draw life cards
        game.gamePhase = "drawLifeSecondPlayer";
    } else if (game.gamePhase === "drawLifeSecondPlayer") {    // If second player has drawn their life cards, move to first player's first turn
        game.gamePhase = "mainFirstPlayer";
        game.turn++;                                           // Increment the turn counter when both players have drawn their life cards
    }
}
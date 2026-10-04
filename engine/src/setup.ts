// This is what will set up the game after the game state is created

import { 
    GameState, 
    PlayerState, 
    CardInstance 
} from "../../shared/src/gameTypes.js"

export function shuffleDeck(deck: CardInstance[]): void { // Self explanatory, randomly swap each card with another card in the deck
    for (let i = deck.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [deck[i], deck[j]] = [deck[j], deck[i]];
    }
}

export function drawCards(
    player: PlayerState, 
    amount: number
): void { // Self explanatory, draw a certain amount of cards from the player's deck to their hand
    for (let i = 0; i < amount; i++) {
        const card = player.deck.pop();
        if (card) {
            player.hand.push(card);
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
        drawCards(player, 7);                // Draw 7 new cards from top of deck
        shuffleDeck(player.deck);            // Shuffle the deck
    }
}

export function life(
    game: GameState,
    player: PlayerState
): void {                                                      // Draw 7 cards from the player's deck to their life pile
    for (let i = 0; i < 7; i++) {
        const card = player.deck.pop();                        // Take card from top of deck
        if (card) {
            player.life.push(card);                            // Place card in life pile
        }
    }
    if (game.gamePhase === "drawLifeFirstPlayer") {            // If first player has drawn their life cards, move to second player's turn to draw life cards
        game.gamePhase = "drawLifeSecondPlayer";
    } else if (game.gamePhase === "drawLifeSecondPlayer") {    // If second player has drawn their life cards, move to first player's first turn
        game.gamePhase = "mainFirstPlayer";
        game.turn++;                                           // Increment the turn counter when both players have drawn their life cards
    }
}

export function startGame(game: GameState): GameState { // This will perform the initial setup of the game

    const firstPlayer = game.firstPlayer === "player1" ? game.player1 : game.player2;
    const secondPlayer = game.secondPlayer === "player1" ? game.player1 : game.player2;

    shuffleDeck(game.player1.deck);
    shuffleDeck(game.player2.deck);

    drawCards(game.player1, 7);
    drawCards(game.player2, 7);

    firstPlayer.ap[0].faceUp = true;
    firstPlayer.ap[1].faceUp = false;
    firstPlayer.ap[2].faceUp = false;

    secondPlayer.ap[0].faceUp = true;
    secondPlayer.ap[0].faceUp = true;
    secondPlayer.ap[0].faceUp = false;

    game.gamePhase = "mulliganFirstPlayer";             // Set the game phase to the first player's mulligan phase
 
    return game;
}

export function resolveMulligan(
    game: GameState,
    wantsMulligan: boolean
): GameState {
    const firstPlayer = game.firstPlayer === "player1" ? game.player1 : game.player2;
    const secondPlayer = game.secondPlayer === "player1" ? game.player1 : game.player2;

    if (game.activePlayer === game.firstPlayer) {     // If the active player is the first player, resolve their mulligan decision
        mulligan(firstPlayer, wantsMulligan);         // Mulligan

        game.activePlayer = game.secondPlayer;        // Change the active player to second player
        game.gamePhase = "mulliganSecondPlayer";      // Change the game phase to second player's mulligan phase

    } else {                                          // If the active player is the second player, resolve their mulligan decision
        mulligan(secondPlayer, wantsMulligan);        // Mulligan

        game.activePlayer = game.firstPlayer;         // Change the active player to first player
        game.gamePhase = "drawLifeFirstPlayer";       // Change the game phase to first player's draw life phase
    }

    return game;
}
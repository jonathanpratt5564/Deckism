// This will be what creates the game state itself

import { 
    GameState, 
    PlayerState
} from "../../shared/src/gameTypes.js"

import { CardInstance } from "../../shared/src/card.js"

import { shuffle, draw, mulligan, state } from "./gameActions.js";

export function createGame(
    player1Deck: CardInstance[],
    player2Deck: CardInstance[]
): GameState {

    
    const decidingPlayer: "player1" | "player2" =
        Math.random() < 0.5 ? "player1" : "player2";

    const player1: PlayerState = {
        deck: player1Deck.slice(0, 50), // First 50 cards are the deck, the rest are action points
        hand: [],
        life: [],
        frontLine: [],
        sideline: [],
        energyLine: [],
        removal: [],
        event: [],
        ap: player1Deck.slice(50),      // Remaining cards are action points
        opponent: undefined as unknown as PlayerState
    };

    const player2: PlayerState = {
        deck: player2Deck.slice(0, 50), // First 50 cards are the deck, the rest are action points
        hand: [],
        life: [],
        frontLine: [],
        sideline: [],
        energyLine: [],
        removal: [],
        event: [],
        ap: player2Deck.slice(50),      // Remaining cards are action points
        opponent: player1
    };

    player1.opponent = player2;
    player2.opponent = player1;

    return {
        player1,
        player2,
        activePlayer: decidingPlayer,
        firstPlayer: decidingPlayer,
        secondPlayer: decidingPlayer === "player1" ? "player2" : "player1",
        turn: 1,
        round: 1,
        gamePhase: "setup"
    };
}

export function startGame(
    game: GameState
): GameState { // This will perform the initial setup of the game

    const firstPlayer = game.firstPlayer === "player1" ? game.player1 : game.player2;
    const secondPlayer = game.secondPlayer === "player1" ? game.player1 : game.player2;
    
    shuffle(firstPlayer.deck);
    shuffle(secondPlayer.deck);

    draw(firstPlayer, 7);  // Draw 7 cards for the first player
    draw(secondPlayer, 7); // Draw 7 cards for the second player

    game.gamePhase = "decideFirstPlayer";

    return game;
}

export function resolveFirstPlayer(
    game: GameState,
    wantsFirst: boolean
): GameState {

    if (!wantsFirst) { 
        game.activePlayer = game.secondPlayer;
        game.secondPlayer = game.firstPlayer
        game.firstPlayer = game.activePlayer;
    }
        
    const firstPlayer = game.firstPlayer === "player1" ? game.player1 : game.player2;
    const secondPlayer = game.secondPlayer === "player1" ? game.player1 : game.player2;

    state(firstPlayer.ap[0], "faceUp");
    state(firstPlayer.ap[0], "active");
    state(firstPlayer.ap[1], "faceDown");
    state(firstPlayer.ap[1], "resting");
    state(firstPlayer.ap[2], "faceDown");
    state(firstPlayer.ap[2], "resting");

    state(secondPlayer.ap[0], "faceUp");
    state(secondPlayer.ap[0], "active");
    state(secondPlayer.ap[1], "faceUp");
    state(secondPlayer.ap[1], "active");
    state(secondPlayer.ap[2], "faceDown");
    state(secondPlayer.ap[2], "resting");

    game.gamePhase = "mulliganFirstPlayer";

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

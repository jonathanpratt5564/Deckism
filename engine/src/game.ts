// This will be what creates the game state itself

import { 
    GameState, 
    PlayerState, 
    CardInstance 
} from "../../shared/src/gameTypes.js"


export function createGame(
    player1Deck: CardInstance[],
    player2Deck: CardInstance[]
): GameState {

    
    const startingPlayer: "player1" | "player2" =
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
        ap: player1Deck.slice(50)       // Remaining cards are action points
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
        ap: player2Deck.slice(50)       // Remaining cards are action points
    };

    return {
        player1,
        player2,
        activePlayer: startingPlayer,
        firstPlayer: startingPlayer,
        secondPlayer: startingPlayer === "player1" ? "player2" : "player1",
        gamePhase: "setup",
        turn: 0
    };
}
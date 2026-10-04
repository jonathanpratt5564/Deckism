import { GameState, PlayerState, CardInstance } from "../../shared/src/gameTypes.js"

export function createGame(
    player1Deck: CardInstance[],
    player2Deck: CardInstance[]
): GameState {

    const player1: PlayerState = {
        deck: [...player1Deck],
        hand: [],
        life: [],
        frontLine: [],
        sideline: [],
        energyLine: [],
        removal: [],
        ap: []
    };

    const player2: PlayerState = {
        deck: [...player2Deck],
        hand: [],
        life: [],
        frontLine: [],
        sideline: [],
        energyLine: [],
        removal: [],
        ap: []
    };

    return {
        player1,
        player2,
        activePlayer: "player1"
    };
}

export function startGame(game: GameState): GameState {
    return game;
}
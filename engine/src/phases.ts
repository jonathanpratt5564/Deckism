// This is what will handle phases of the game after setup

import { 
    GameState, 
    PlayerState
} from "../../shared/src/gameTypes.js"

import { CardInstance, Modifier } from "../../shared/src/card.js"

import {
    startTurn,
    move,
    play,
    attack,
    endTurn
} from "./gameActions.js"

/*
drawFirstPlayer
drawSecondPlayer
moveFirstPlayer
moveSecondPlayer
mainFirstPlayer
mainSecondPlayer
attackFirstPlayer
attackSecondPlayer
endFirstPlayer
endSecondPlayer
 */

export function canMove(
    player: PlayerState
): boolean { // Can the player move
    const fromEnergy = player.energyLine.some(card => card.card.type === "Character");
    const fromFront = player.frontLine.some(card => card.card.type === "Character" && card.card.booleanModifiers.has(Modifier.Step));
    return fromEnergy || fromFront;
}

export function canAttack(
    player: PlayerState
): boolean { // Can the player attack
    return player.frontLine.some(card => card.card.type === "Character" && card.active);
}


export function nextPhase(
    game: GameState
): void { // This will handle the transition between phases of the game, moving to the next phase in the game loop
    const firstPlayer = game.firstPlayer === "player1" ? game.player1 : game.player2;
    const secondPlayer = game.secondPlayer === "player1" ? game.player1 : game.player2;
    switch (game.gamePhase) {
        case "drawFirstPlayer":
            // Handle the draw phase to move or main phase for the first player
            game.gamePhase = canMove(firstPlayer) 
                ? "moveFirstPlayer" 
                : "mainFirstPlayer";
            return;
        case "drawSecondPlayer":
            // Handle the draw phase to move or main phase for the second player
            game.gamePhase = canMove(secondPlayer) 
                ? "moveSecondPlayer" 
                : "mainSecondPlayer";
            return;
        case "moveFirstPlayer":
            // Handle the move phase to main phase for the first player
            game.gamePhase = "mainFirstPlayer";
            return;
        case "moveSecondPlayer":
            // Handle the move phase to main phase for the second player
            game.gamePhase = "mainSecondPlayer";
            return;
        case "mainFirstPlayer":
            // Handle the main phase to attack or end phase for the first player
            game.gamePhase = canAttack(firstPlayer) 
                ? "attackFirstPlayer" 
                : "endFirstPlayer";
            return;
        case "mainSecondPlayer":
            // Handle the main phase to attack or end phase for the second player
            game.gamePhase = canAttack(secondPlayer) 
                ? "attackSecondPlayer" 
                : "endSecondPlayer";
            return;
        case "attackFirstPlayer":
            // Handle the attack phase to end phase for the first player
            game.gamePhase = "endFirstPlayer";
            return;
        case "attackSecondPlayer":
            // Handle the attack phase to end phase for the second player
            game.gamePhase = "endSecondPlayer";
            return;
        case "endFirstPlayer":
            // Handle the end phase to draw phase for the first player
            game.gamePhase = "drawSecondPlayer";
            game.activePlayer = game.secondPlayer;
            game.turn++;
            return;
        case "endSecondPlayer":
            // Handle the end phase to draw phase for the second player
            game.gamePhase = "drawFirstPlayer";
            game.activePlayer = game.firstPlayer;
            game.turn++;
            game.round++;
            return;
    }
}

/*
export function phases(
    game: GameState,
    player: PlayerState,
    card?: CardInstance,
    target?: string
): void {
    if (
        game.gamePhase === "drawFirstPlayer" || 
        game.gamePhase === "drawSecondPlayer"
    ) {
        startTurn(game, player);
        nextPhase(game);

    } else if (
        game.gamePhase === "moveFirstPlayer" || 
        game.gamePhase === "moveSecondPlayer"
    ) {
        if (!card) {
            return;
        }
        move(player, card);
    } else if (
        game.gamePhase === "mainFirstPlayer" ||
        game.gamePhase === "mainSecondPlayer"
    ) {
        if (!card || !target) {
            return;
        }
        play(player, card, target);
    } else if (
        game.gamePhase === "attackFirstPlayer" ||
        game.gamePhase === "attackSecondPlayer"
    ) {
        if (!card || !target) {
            return;
        }
        let skip: boolean = true;
        attack(card, target);
        for ( const card of player.frontLine) {
            if (card.active) {
                skip = false;
            }
        }
        if (skip) {
            nextPhase(game);
        }
    } else if (
        game.gamePhase === "endFirstPlayer" ||
        game.gamePhase === "endSecondPlayer"
    ) {
        endTurn(player);
        nextPhase(game);
    }

    return;
}
    */
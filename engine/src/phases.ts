// This is what will handle phases of the game after setup

import { 
    GameState, 
    PlayerState,        
    CardInstance 
} from "../../shared/src/gameTypes.js"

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
gameOver
 */

export function nextPhase(
    game: GameState
): void { // This will handle the transition between phases of the game, moving to the next phase in the game loop
    const firstPlayer = game.firstPlayer === "player1" ? game.player1 : game.player2;
    const secondPlayer = game.secondPlayer === "player1" ? game.player1 : game.player2;
    switch (game.gamePhase) {
        case "drawFirstPlayer":
            if (firstPlayer.energyLine.length === 0) {
                game.gamePhase = "mainFirstPlayer";
            } else {
                game.gamePhase = "moveFirstPlayer";
            }
            break;
        case "drawSecondPlayer":
            if (secondPlayer.energyLine.length === 0) {
                game.gamePhase = "mainSecondPlayer";
            } else {
                game.gamePhase = "moveSecondPlayer";
            }
            break;
        case "moveFirstPlayer":
            game.gamePhase = "mainFirstPlayer";
            break;
        case "moveSecondPlayer":
            game.gamePhase = "mainSecondPlayer";
            break;
        case "mainFirstPlayer":
            if (firstPlayer.frontLine.length === 0) {
                game.gamePhase = "endFirstPlayer";
            } else {
                game.gamePhase = "attackFirstPlayer";
            }
            break;
        case "mainSecondPlayer":
            if (secondPlayer.frontLine.length === 0) {
                game.gamePhase = "endSecondPlayer";
            } else {
                game.gamePhase = "attackSecondPlayer";
            }
            break;
        case "attackFirstPlayer":
            game.gamePhase = "endFirstPlayer";
            break;
        case "attackSecondPlayer":
            game.gamePhase = "endSecondPlayer";
            break;
        case "endFirstPlayer":
            game.gamePhase = "drawSecondPlayer";
            break;
        case "endSecondPlayer":
            game.gamePhase = "drawFirstPlayer";
            game.turn++;
            break;
    }
}

export function phases(
    game: GameState,
    player: PlayerState,
    card: CardInstance,
    target: String
): GameState {
    if (
        game.gamePhase === "drawFirstPlayer" || 
        game.gamePhase === "drawSecondPlayer"
    ) {
        drawCard(player);
        if (game.turn <= 3) {
            flipAP(game, game.activePlayer);
        }
        nextPhase(game);

    } else if (
        game.gamePhase === "moveFirstPlayer" || 
        game.gamePhase === "moveSecondPlayer"
    ) {
        moveCard(player, card);
    } else if (
        game.gamePhase === "mainFirstPlayer" ||
        game.gamePhase === "mainSecondPlayer"
    ) {
        play(player, card, target);
    } else if (
        game.gamePhase === "attackFirstPlayer" ||
        game.gamePhase === "attackSecondPlayer"
    ) {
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

    return game;
}

export function drawCard(
player: PlayerState
): void { 
    const card = player.deck.pop(); // Take card from top of deck
    if (card) {
        player.hand.push(card); // Place card in hand
    }
}

export function flipAP(
    game: GameState,
    player: string
): void {

    const firstPlayer = game.firstPlayer === "player1" ? game.player1 : game.player2;
    const secondPlayer = game.secondPlayer === "player1" ? game.player1 : game.player2;

    if (player === game.firstPlayer && game.turn === 2) {
        firstPlayer.ap[1].faceUp = true;
    } else if (player === game.firstPlayer && game.turn === 3) {
        firstPlayer.ap[2].faceUp = true;
    } else if (player === game.secondPlayer && game.turn === 3) {
        secondPlayer.ap[2].faceUp = true;
    }

    return;
}

export function moveCard(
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

export function attack(
    card: CardInstance,
    target: String
): void {
    // do something
    card.active = false;
}

export function endTurn(
    player: PlayerState
): void {

    // Check if player has cards in energy lane
    // Check if player has rested card in energy lane
    // Check if card can be activated
    // Activate card

    for (const card of player.energyLine) {
    if (!card.active && !card.stuckResting) {
        card.active = true;
    }
}
    
    // Check if player has cards in front line
    // Check if player has rested card in front line
    // Check if card can be activated
    // Activate card

    for (const card of player.frontLine) {
        if (!card.active && !card.stuckResting) {
            card.active = true;
        }
    }

    // Check if an AP card is resting
    // Activate
    for (const card of player.ap) {
        if (!card.active) {
            card.active = true;
        }
    }   
}

export function gameOver(): void {

}
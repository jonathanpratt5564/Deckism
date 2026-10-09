import { 
    GameState, 
    PlayerState
} from "../../shared/src/gameTypes.js"

import { 
    CardInstance,
    ModifierDuration 
} from "../../shared/src/card.js"

// Shuffle

export function shuffle(deck: CardInstance[]): void { // Self explanatory, randomly swap each card with another card in the deck
    for (let i = deck.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [deck[i], deck[j]] = [deck[j], deck[i]];
    }
}

// Draw

export function draw(
    player: PlayerState, 
    amount: number
): void { // Self explanatory, draw a certain amount of cards from the player's deck to their hand
    for (let i = 0; i < amount; i++) {
        const card = player.deck.pop();
        if (card) {
            player.hand.push(card);
        } else {
            // TODO: Game Over
        }
    }
}

// Mulligan 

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

// Draw Life

export function drawLife(
    player: PlayerState,
    amount: number
): void { // draw a certain amount of cards from the player's deck to their life pile
    for (let i = 0; i < amount; i++) {
        const card = player.deck.pop();                        // Take card from top of deck
        if (card) {
            player.life.push(card);                            // Place card in life pile
        } else {
            // TODO: Game Over
        }
    }
}

// Move

export function move(
    card: CardInstance,
    from: CardInstance[],
    to: CardInstance[],
    position: "top" | "bottom"
): void { 
    
    // Find where in "from" the card is
    const cardIndex = from.findIndex(
        c => c.instanceId === card.instanceId
    );
    // Remove card from "from"
    const [movedCard] = from.splice(cardIndex, 1);
    // Move card to either top or bottom of "to"
    (position === "top") ? to.push(movedCard) : to.unshift(movedCard);

    return;
}

// Play

export function play(
    card: CardInstance,
    from: CardInstance[],
    to: CardInstance[]
): void { // This will handle the main phase of the game, where the active player can perform actions like attacking or using cards
    
    // Find where in "from" the card is
    const cardIndex = from.findIndex(
        c => c.instanceId === card.instanceId
    );
    // Remove card from "from"
    const [playedCard] = from.splice(cardIndex, 1);
    // Play card to top of "to"
    to.push(playedCard);

    return;
}

// Raid

export function raid(

): void {

}

// Scry

export function scry(

): void {

}

// ModifyAp, Bp, EnergyCost, EnergyGen

export function modify(
    card: CardInstance,
    stat: "ap" | "bp" | "cost" | "gen",
    amount: number,
    duration: ModifierDuration
) {
    card.statModifiers.push({ stat, value: amount, duration });
}


// Attack

export function attack(
    card: CardInstance,
): void {
    // do something
    card.active = false;
    return;
}


// Block

export function block(
    player: PlayerState,
    blocker: CardInstance,
    attacker: CardInstance
): void {

    // TODO: blocking twice or maybe "next time set to resting, stay active" or something

     (blocker.bp <= attacker.bp) 
     ? move(blocker, blocker.location, player.sideline, "top") // Losing
     : state(blocker, "resting");                              // Winning         
}

// State: active, frozen, faceUp

export function state(
    card: CardInstance,
    newState: "active" | "resting" | "frozen" | "unfrozen" | "faceUp" | "faceDown"

): void {
    switch (newState) {
        case "active":
            card.active = true;
            return;
        case "resting":
            card.active = false;
            return;
        case "frozen":
            card.frozen = true;
            return;
        case "unfrozen":
            card.frozen = false;
            return;
        case "faceUp":
            card.faceUp = true;
            return;
        case "faceDown":
            card.faceUp = false;
            return;
    }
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







/* 

Just gonna start listing out what all 57 cards and their abilities would do here:



1. 

    Main ability, rest this card, once per turn, increase the energy generated by this character by an additional [blue]
    for the rest of the turn. At the end of main, retire

    1. we need some way to know it's main and activate this ability
    2. state(card, "resting")
    3. modify(card, "gen", 1, "thisTurn")
    4. when nextphase is called on main we need to run move(card, card.location, player.sideline, "top")

2.

    Get trigger

    1. move(card, card.location, player.hand, "top")

3.

    Draw trigger

    1. move(card, card.location, player.hand, "top")




*/

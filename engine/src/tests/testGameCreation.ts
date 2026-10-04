import { CardInstance } from "../../../shared/src/gameTypes.js";
import { createGame } from "../../src/game.js";
import { 
    startGame,
    resolveMulligan,
    life
} from "../../src/setup.js";

const deck1: CardInstance[] = Array.from({length: 53 }, (_, i) => ({
    instanceId: `p1-card-${i}`,
    cardId: `card-${i}`,
    active: false,
    faceUp: false,
    stuckResting: false
}))

const deck2: CardInstance[] = Array.from({length: 53 }, (_, i) => ({
    instanceId: `p2-card-${i}`,
    cardId: `card-${i}`,
    active: false,
    faceUp: false,
    stuckResting: false
}))
    
const game = createGame(deck1, deck2);
const startedGame = startGame(game);

console.log("Starting player:", startedGame.activePlayer);
console.log("Phase:", startedGame.gamePhase);

// Fake first player's mulligan decision
resolveMulligan(startedGame, true);

// Fake second player's mulligan decision
resolveMulligan(startedGame, true);

// At this point both players have decided.
// Now perform the life setup.
life(startedGame, startedGame.player1);
life(startedGame, startedGame.player2);

console.log("Game created:", startedGame);
console.log("Phase:", startedGame.gamePhase);
console.log("P1 deck:", startedGame.player1.deck.length);
console.log("P1 hand:", startedGame.player1.hand.length);
//console.log("P1 AP:", startedGame.player1.ap);
console.log("P2 deck:", startedGame.player2.deck.length);
console.log("P2 hand:", startedGame.player2.hand.length);
//console.log("P2 AP:", startedGame.player2.ap);
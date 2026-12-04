import { CardInstance, Card, Modifier } from "../../../shared/src/card.js";
import { createGame } from "../../../engine/src/game.js";
import { 
    startGame,
    resolveFirstPlayer,
    resolveMulligan,
} from "../../../engine/src/game.js";
import { drawLife } from "../../../engine/src/gameActions.js";

const baseCard: Card = {
    id: "test-card",
    name: "Test Card",
    type: "Character",
    color: "Blue",
    baseBp: 1000,
    baseAp: 1,
    baseEnergyRequired: 1,
    baseEnergyGeneration: 1,
    numericModifiers: new Map(),
    booleanModifiers: new Set()
};

const deck1: CardInstance[] = Array.from({length: 53 }, (_, i) => ({
    instanceId: `p1-card-${i}`,
    card: i >= 50 ? { ...baseCard, id: `p1-ap-${i}`, type: "AP", color: null } : { ...baseCard, id: `p1-card-${i}` },
    active: false,
    faceUp: false,
    frozen: false,
    bp: baseCard.baseBp ?? 0,
    apCost: baseCard.baseAp ?? 0,
    energyRequired: baseCard.baseEnergyRequired ?? 0,
    energyGeneration: baseCard.baseEnergyGeneration ?? 0,
    statModifiers: [],
    location: []
}))

const deck2: CardInstance[] = Array.from({length: 53 }, (_, i) => ({
    instanceId: `p2-card-${i}`,
    card: i >= 50 ? { ...baseCard, id: `p2-ap-${i}`, type: "AP", color: null } : { ...baseCard, id: `p2-card-${i}` },
    active: false,
    faceUp: false,
    frozen: false,
    bp: baseCard.baseBp ?? 0,
    apCost: baseCard.baseAp ?? 0,
    energyRequired: baseCard.baseEnergyRequired ?? 0,
    energyGeneration: baseCard.baseEnergyGeneration ?? 0,
    statModifiers: [],
    location: []
}))

for (const card of deck1) card.location = deck1;
for (const card of deck2) card.location = deck2;
    
const game = createGame(deck1, deck2);
const startedGame = startGame(game);

console.log("Starting player:", startedGame.activePlayer);
console.log("Phase:", startedGame.gamePhase);

resolveFirstPlayer(startedGame, true);

// Fake first player's mulligan decision
resolveMulligan(startedGame, true);

// Fake second player's mulligan decision
resolveMulligan(startedGame, true);

// At this point both players have decided.
// Now perform the life setup.
drawLife(startedGame.player1, 7);
drawLife(startedGame.player2, 7);

console.log("Game created:", startedGame);
console.log("Phase:", startedGame.gamePhase);
console.log("P1 deck:", startedGame.player1.deck.length);
console.log("P1 hand:", startedGame.player1.hand.length);
//console.log("P1 AP:", startedGame.player1.ap);
console.log("P2 deck:", startedGame.player2.deck.length);
console.log("P2 hand:", startedGame.player2.hand.length);
//console.log("P2 AP:", startedGame.player2.ap);

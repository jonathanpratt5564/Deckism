import type { Ability } from "../../../shared/src/abilityTypes";
import type { Card, CardInstance } from "../../../shared/src/card";
import { createGame } from "../../../engine/src/game";

export function card(id: string, abilities: Ability[] = [], extra: Partial<Card> = {}): CardInstance {
    return {
        instanceId: id,
        card: {
            id,
            name: id,
            type: "Character",
            color: "Blue",
            baseBp: 3000,
            baseAp: 0,
            baseEnergyRequired: 0,
            baseEnergyGeneration: 1,
            numericModifiers: new Map(),
            booleanModifiers: new Set(),
            abilities,
            ...extra,
        },
        active: true,
        faceUp: true,
        frozen: false,
        bp: 3000,
        apCost: 0,
        energyRequired: 0,
        energyGeneration: 1,
        statModifiers: [],
        location: [],
    };
}
export function put(pile: CardInstance[], ...instances: CardInstance[]) {
    for (const instance of instances) {
        pile.push(instance);
        instance.location = pile;
    }
}
export function game() {
    const game = createGame([], []);
    game.activePlayer = "player1";
    game.firstPlayer = "player1";
    game.secondPlayer = "player2";
    game.gamePhase = "mainFirstPlayer";
    return game;
}

import type { CardInstance } from "../../shared/src/card";
import type { GameState, PlayerState } from "../../shared/src/gameTypes";

const BASE_FRONT_LINE_CAPACITY = 4;

export function frontLineCapacity(player: PlayerState, entering?: CardInstance): number {
    const reductions = player.frontLine.reduce(
        (sum, card) => sum + (card.card.frontLineCapacityReduction ?? 0),
        entering && !player.frontLine.includes(entering)
            ? entering.card.frontLineCapacityReduction ?? 0
            : 0,
    );
    return Math.max(0, BASE_FRONT_LINE_CAPACITY - reductions);
}

export function canPlaceOnFrontLine(player: PlayerState, entering?: CardInstance): boolean {
    if (
        entering?.card.minSidelineForFrontLine !== undefined &&
        !entering.baseAbilitiesLostUntil &&
        player.sideline.length < entering.card.minSidelineForFrontLine
    )
        return false;
    return player.frontLine.length < frontLineCapacity(player, entering);
}

// Playing a card, moving it normally, and moving it by an ability have different restrictions.
export function canChangeLine(player: PlayerState, card: CardInstance, source?: CardInstance, opponentEffect = false): boolean {
    if (opponentEffect && card.effectiveKeywords?.resistRestAndBounce) return false;
    if (card.card.type !== "Character" || card.effectiveKeywords?.cannotMove) return false;
    const front = player.frontLine.includes(card);
    if (!front && !player.energyLine.includes(card)) return false;
    if (card.baseAbilitiesLostUntil) return true;
    if (front) return !card.card.cannotMoveToEnergyLine;
    if (player.sideline.length < (card.card.minSidelineForFrontLine ?? 0)) return false;
    if (card.card.frontMovement === "ownAbility") return source === card;
    if (card.card.frontMovement === "anyAbility") return !!source;
    return !card.card.cannotPlayToFrontLine && (!card.card.canOnlyMoveToFrontLineByAbility || !!source);
}

// Evaluate the finished board, never a temporary five-card line during an exchange.
export function canSwapLines(player: PlayerState, a: CardInstance, b: CardInstance, source?: CardInstance, opponentEffect = false): boolean {
    const [front, back] = player.frontLine.includes(a) ? [a, b] : [b, a];
    return player.frontLine.includes(front) && player.energyLine.includes(back) &&
        canChangeLine(player, front, source, opponentEffect) && canChangeLine(player, back, source, opponentEffect) &&
        canPlaceOnFrontLine({ ...player, frontLine: player.frontLine.filter(c => c !== front) }, back);
}

export function canMoveInPhase(game: GameState, id: "player1" | "player2", card: CardInstance): boolean {
    const player = game[id];
    if (card.movedTurn === game.turn || !canChangeLine(player, card)) return false;
    if (player.frontLine.includes(card)) return !!card.effectiveKeywords?.step;
    return !game.effects?.restrictedMoves?.some(rule =>
        rule.playerId === id && rule.turn === game.turn && rule.direction === "toFront");
}

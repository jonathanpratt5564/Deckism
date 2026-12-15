import { totalEnergy, getArmedEffects } from "../../../engine/src/effectResolver";
// Practice mode uses the same ability interpreter and action validation as online play.
import type { CardInstance } from "../../../shared/src/card";
import type { GameState } from "../../../shared/src/gameTypes";
import type { MatchAction } from "../../../shared/src/match";
import { createPracticeGame } from "./practiceGame";
import { getLegalGameActions } from "../../../engine/src/legalActions";
import { processGameAction } from "../../../engine/src/actionProcessor";
import { runtime } from "../../../engine/src/effectResolver";
import type { MatchChoice, MatchPrompt, MatchView, SideView, SlotView } from "./matchView";

export type Line = "frontLine" | "energyLine";
export interface PendingEffect {
    prompt: MatchPrompt;
    sourceId: string;
    abilityIndex: number;
    activate?: boolean;
}
export interface EngineResult {
    view: MatchView;
    pending: PendingEffect | null;
    error?: string;
}
export function apAvailable(side: SideView): number {
    return side.ap.filter((card) => card.faceUp && card.active).length;
}

function gameFor(view: MatchView): GameState {
    if (!view.engineState) throw new Error("Practice mode needs an initialized game state.");
    return view.engineState;
}
function project(view: MatchView, game: GameState): MatchView {
    const slot = (
        card: CardInstance,
        ownerId: "player1" | "player2",
        includeArmed = false,
    ): SlotView => {
        const armedEffects = includeArmed ? getArmedEffects(game, ownerId, card) : [];
        const frozen = includeArmed && Boolean(
            card.frozen ||
            card.heldThroughAttack ||
            card.heldByFront?.length ||
            card.readyLockedBy?.length,
        );
        return {
            underCount: card.stackedInstances?.filter(c => !c.faceUp).length,
            privateUnder: card.stackedInstances?.filter(c => !c.faceUp).map(c => ({ instanceId: c.instanceId, cardId: c.card.id })),
            ...(armedEffects.length && { armedEffects }),
            ...(frozen && { frozen: true }),
            instanceId: card.instanceId,
            cardId: card.card.id,
            bp: card.bp,
            gen: card.energyGeneration,
            active: card.active,
            apCost: card.apCost,
            energyRequired: card.energyRequired,
            keywords: card.effectiveKeywords,
            cannotAttack: card.cannotAttack,
        };
    };
    const side = (id: "player1" | "player2", previous: SideView): SideView => {
        const player = game[id];
        return {
            ...previous,
            hand: player.hand.map((card) => slot(card, id, false)),
            handCount: player.hand.length,
            deckCount: player.deck.length,
            lifeCount: player.life.length,
            frontLine: player.frontLine.map((card) => slot(card, id, true)),
            energyLine: player.energyLine.map((card) => slot(card, id, true)),
            ap: player.ap.map(({ card, faceUp, active }) => ({
                faceUp,
                active,
                ...(faceUp && { cardId: card.id }),
            })),
            sideline: player.sideline.map((card) => ({ instanceId: card.instanceId, cardId: card.card.id})),
            sidelineCount: player.sideline.length,
            removal: player.removal.map((card) => ({ instanceId: card.instanceId, cardId: card.card.id })),
            removalCount: player.removal.length,
            energyTotal: totalEnergy(player),
            energyActive: totalEnergy(player, true),
        };
    };
    const pending = game.effects?.pending;
    let activeEffect: MatchView["activeEffect"];
    if (pending && pending.abilityIndex >= 0) {
        const all = [
            ...game.player1.frontLine, ...game.player1.energyLine, ...game.player1.event, ...game.player1.sideline, ...game.player1.removal, ...game.player1.hand, ...game.player1.life,
            ...game.player2.frontLine, ...game.player2.energyLine, ...game.player2.event, ...game.player2.sideline, ...game.player2.removal, ...game.player2.hand, ...game.player2.life,
        ];
        const sourceCard = all.find((c) => c.instanceId === pending.sourceInstanceId);
        activeEffect = {
            ...(sourceCard?.card?.id && { sourceCardId: sourceCard.card.id }),
            actor: pending.choiceController === "player1" ? "you" : "opponent",
            message: pending.message ?? "Resolving ability",
        };
    }

    const combat = game.effects?.combat;
    let activeAttack: MatchView["activeAttack"];
    if (combat) {
        const attackerState = game[combat.controllerId];
        const defenderState = game[combat.defenderId];
        const attacker = [...attackerState.frontLine, ...attackerState.energyLine].find(
            (card) => card.instanceId === combat.attackerId,
        );
        if (attacker) {
            const snipeTarget = combat.snipeTargetId
                ? defenderState.frontLine.find((card) => card.instanceId === combat.snipeTargetId)
                : undefined;
            activeAttack = {
                side: combat.controllerId === "player1" ? "you" : "opponent",
                instanceId: attacker.instanceId,
                cardId: attacker.card.id,
                bp: attacker.bp,
                baseBp: attacker.card.baseBp ?? attacker.bp,
                keywords: attacker.effectiveKeywords,
                ...(snipeTarget?.card?.name && { snipeTargetName: snipeTarget.card.name }),
            };
        }
    }

    return {
        ...view,
        activeEffect,
        activeAttack,
        engineState: game,
        sidelines: game.player1.sideline.length,
        discards: game.player1.removal.length,
        phase: game.gamePhase,
        turn: game.turn,
        yourTurn: game.activePlayer === "player1",
        you: side("player1", view.you),
        opponent: side("player2", view.opponent),
    };
}
export function createPracticeMatch(): MatchView {
    const blank: SideView = {
        name: "",
        hand: [],
        handCount: 0,
        deckCount: 0,
        lifeCount: 0,
        frontLine: [],
        energyLine: [],
        energyTotal: 0,
        energyActive: 0,
        ap: [],
    };
    const game = createPracticeGame();
    return project(
        {
            turn: game.turn,
            phase: game.gamePhase,
            yourTurn: true,
            matchType: "Local effect practice",
            sidelines: 0,
            discards: 0,
            abilitiesUsed: [],
            log: [
                "Practice position ready. You control both players; Yuji's first search contains a Finger.",
            ],
            you: { ...blank, name: "You" },
            opponent: { ...blank, name: "Opponent" },
        },
        game,
    );
}
export function pendingEffect(view: MatchView): PendingEffect | null {
    const prompt = view.engineState?.effects?.pending;
    return prompt
        ? {
              sourceId: prompt.sourceInstanceId,
              abilityIndex: prompt.abilityIndex,
              prompt: {
                  ...prompt,
                  message: prompt.message ?? "Resolve ability",
                  status: prompt.status === "requiresTarget" ? "requiresTarget" : "requiresChoice",
              },
          }
        : null;
}
export function performAction(
    view: MatchView,
    action: MatchAction,
    chooser?: "player1" | "player2",
): EngineResult {
    const candidate = structuredClone(gameFor(view));
    const result = processGameAction(candidate, chooser ?? candidate.activePlayer, action);
    if (result.ok === false) return { view, pending: pendingEffect(view), error: result.error };
    const next = project(
        {
            ...view,
            log: [
                ...view.log,
                ...result.events.map((event) => `Turn ${candidate.turn} - ${event}`),
            ],
        },
        candidate,
    );
    return { view: next, pending: pendingEffect(next) };
}
export function legalDestinations(view: MatchView, slot: SlotView): Line[] {
    const game = gameFor(view);
    return (
        getLegalGameActions(game, game.activePlayer).plays.find(
            (play) => play.instanceId === slot.instanceId,
        )?.lines ?? []
    );
}
export function playCard(
    view: MatchView,
    instanceId: string,
    line?: Line,
    raidTargetId?: string,
): EngineResult {
    return performAction(view, { type: "playCard", instanceId, line, raidTargetId });
}
export function availableMainAbilities(view: MatchView) {
    const game = gameFor(view);
    return getLegalGameActions(game, game.activePlayer).abilities;
}
export function abilityPrompt(view: MatchView, instanceId: string): PendingEffect | null {
    const game = gameFor(view),
        source = [...game[game.activePlayer].frontLine, ...game[game.activePlayer].energyLine].find(
            (card) => card.instanceId === instanceId,
        );
    if (!source || !view.phase.startsWith("main") || runtime(game).pending) return null;
    const abilities = availableMainAbilities(view).filter(
        (ability) => ability.instanceId === instanceId,
    );
    if (!abilities.length) return null;
    return {
        sourceId: instanceId,
        abilityIndex: abilities.length === 1 ? abilities[0].abilityIndex : -1,
        activate: true,
        prompt: {
            status: "requiresChoice",
            message: `Activate ${source.card.name}'s ability?`,
            choices: [
                ...(abilities.length === 1
                    ? [{ id: "yes", label: "Yes" }]
                    : abilities.map((ability) => ({
                          id: String(ability.abilityIndex),
                          label: ability.label,
                      }))),
                { id: "no", label: "Cancel" },
            ],
        },
    };
}

export function submitChoice(
    view: MatchView,
    pending: PendingEffect,
    choice: MatchChoice,
): EngineResult {
    if (pending.activate)
        return choice.option === "no"
            ? { view, pending: null }
            : performAction(view, {
                  type: "activateAbility",
                  instanceId: pending.sourceId,
                  abilityIndex:
                      pending.abilityIndex < 0 ? Number(choice.option) : pending.abilityIndex,
              });
    return performAction(
        view,
        { type: "resolveEffect", choice },
        view.engineState?.effects?.pending?.choiceController,
    );
}
export function canMoveToFront(view: MatchView, instanceId: string): boolean {
    const side = view.yourTurn ? view.you : view.opponent;
    return (
        view.phase.startsWith("move") &&
        side.frontLine.length < 4 &&
        side.energyLine.some((card) => card.instanceId === instanceId)
    );
}
export function moveToFront(view: MatchView, instanceId: string): EngineResult {
    return performAction(view, { type: "moveToFront", instanceId });
}
export function nextPhase(view: MatchView): EngineResult {
    return performAction(view, { type: "advancePhase" });
}

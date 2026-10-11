import type {
    CardEffect,
    CardEffectId,
    CardEffectTiming,
    CardInstance
} from "../../shared/src/card.js";
import type { GameState, PlayerState } from "../../shared/src/gameTypes.js";

import {
    ap,
    draw,
    modify,
    move,
    state
} from "./gameActions.js";

export type PlayerId = "player1" | "player2";

export interface EffectChoice {
    targetInstanceIds?: string[];
    option?: string;
    options?: string[];
    stage?: string;
}

export interface EffectResolution {
    effectId: CardEffectId;
    timing: CardEffectTiming;
    status:
        | "resolved"
        | "notImplemented"
        | "requiresTarget"
        | "requiresChoice"
        | "invalidChoice";
    message?: string;
    targetInstanceIds?: string[];
    minimumTargets?: number;
    maximumTargets?: number;
    optional?: boolean;
    choices?: { id: string; label: string }[];
    choiceCards?: CardInstance[];
    effectIndex?: number;
    resumeStage?: string;
    resumeOptions?: string[];
    choiceController?: PlayerId;
}

export interface EffectContext {
    game: GameState;
    controllerId: PlayerId;
    controller: PlayerState;
    opponent: PlayerState;
    source: CardInstance;
    effect: CardEffect;
    choice: EffectChoice;
}

export type EffectHandler = (context: EffectContext) => EffectResolution;

function resolved(context: EffectContext): EffectResolution {
    return {
        effectId: context.effect.effectId,
        timing: context.effect.timing,
        status: "resolved"
    };
}

function notImplemented(effectId: CardEffectId): EffectHandler {
    return (context) => ({
        effectId,
        timing: context.effect.timing,
        status: "notImplemented",
        message: `No engine handler has been implemented for ${effectId}.`
    });
}

function getPlayers(
    game: GameState,
    controllerId: PlayerId
): { controller: PlayerState; opponent: PlayerState } {
    return controllerId === "player1"
        ? { controller: game.player1, opponent: game.player2 }
        : { controller: game.player2, opponent: game.player1 };
}

export function getPlayerId(game: GameState, player: PlayerState): PlayerId {
    if (player === game.player1) return "player1";
    if (player === game.player2) return "player2";
    throw new Error("Player is not part of this game.");
}

function effectEnabled(source: CardInstance, effect: CardEffect): boolean {
    return !effect.requiresRaid || source.raided === true;
}

function chooseTargets(
    context: EffectContext,
    candidates: CardInstance[],
    minimumTargets: number,
    maximumTargets: number,
    message: string,
    apply: (targets: CardInstance[]) => void
): EffectResolution {
    if (candidates.length === 0 && minimumTargets === 0) return resolved(context);
    if (context.choice.option === "skip" && minimumTargets === 0) return resolved(context);

    const targetIds = context.choice.targetInstanceIds;
    if (targetIds === undefined) {
        return {
            effectId: context.effect.effectId,
            timing: context.effect.timing,
            status: "requiresTarget",
            targetInstanceIds: candidates.map((card) => card.instanceId),
            minimumTargets,
            maximumTargets,
            optional: minimumTargets === 0,
            message
        };
    }

    if (
        targetIds.length < minimumTargets ||
        targetIds.length > maximumTargets ||
        new Set(targetIds).size !== targetIds.length
    ) {
        return {
            effectId: context.effect.effectId,
            timing: context.effect.timing,
            status: "invalidChoice",
            message: `Choose between ${minimumTargets} and ${maximumTargets} legal targets.`
        };
    }

    const selected = targetIds.map((id) => candidates.find((card) => card.instanceId === id));
    if (selected.some((card) => !card)) {
        return {
            effectId: context.effect.effectId,
            timing: context.effect.timing,
            status: "invalidChoice",
            message: "The selected card is not a legal effect target."
        };
    }

    apply(selected as CardInstance[]);
    return resolved(context);
}

const drawOne: EffectHandler = (context) => {
    draw(context.controller, 1);
    return resolved(context);
};

const activateOneAp: EffectHandler = (context) => {
    ap(context.controller, 1);
    return resolved(context);
};

const sidelineTopDeck: EffectHandler = (context) => {
    const card = context.controller.deck[context.controller.deck.length - 1];
    if (card) move(card, card.location, context.controller.sideline, "top");
    return resolved(context);
};

const optionalDrawOne: EffectHandler = (context) => {
    if (context.choice.option === undefined) {
        return {
            effectId: context.effect.effectId,
            timing: context.effect.timing,
            status: "requiresChoice",
            message: "Draw 1 card?",
            choices: [
                { id: "yes", label: "Yes" },
                { id: "no", label: "No" }
            ]
        };
    }

    if (context.choice.option === "yes") draw(context.controller, 1);
    if (context.choice.option === "yes" || context.choice.option === "no") return resolved(context);

    return {
        effectId: context.effect.effectId,
        timing: context.effect.timing,
        status: "invalidChoice",
        message: "Choose yes or no."
    };
};

const minus1000BPOnPlay: EffectHandler = (context) => chooseTargets(
    context,
    [...context.opponent.frontLine, ...context.opponent.energyLine].filter(
        (card) => card.card.type === "Character" && card.bp >= 1500
    ),
    0,
    1,
    "Choose up to 1 opposing character with at least 1500 BP to give -1000 BP.",
    (targets) => {
        for (const target of targets) modify(target, "bp", -1000, "thisTurn");
    }
);

const drawAndSideline: EffectHandler = (context) => {
    if (context.choice.targetInstanceIds === undefined) {
        draw(context.controller, 1);
    }

    return chooseTargets(
        context,
        context.controller.hand,
        1,
        1,
        "Choose 1 card from your hand to place in the Outside Area.",
        (targets) => {
            for (const target of targets) {
                move(target, target.location, context.controller.sideline, "top");
            }
        }
    );
};

export const effectHandlers: Partial<Record<CardEffectId, EffectHandler>> = {
    drawOnPlay: drawOne,
    drawOnSideline: drawOne,
    drawOnAttack: drawOne,
    domainExpansion: activateOneAp,
    sidelineTopDeckOnPlay: sidelineTopDeck,
    optionalSidelineTopDeckOnAttack: sidelineTopDeck,
    drawOnPlayIfNanami: optionalDrawOne,
    drawAndSidelineOnPlay: drawAndSideline,
    drawAndSidelineOnAttack: drawAndSideline,
    minus1000BPOnPlay
};

function describeEffect(effect: CardEffect, index: number): { id: string; label: string } {
    return {
        id: String(index),
        label: effect.effectId.replace(/([A-Z])/g, " $1").replace(/^./, (first) => first.toUpperCase())
    };
}

export function resolveCardEffects(
    game: GameState,
    controllerId: PlayerId,
    source: CardInstance,
    timing: CardEffectTiming,
    choice: EffectChoice = {},
    startIndex = 0
): EffectResolution[] {
    const { controller, opponent } = getPlayers(game, controllerId);
    const effects = (source.card.effects ?? []).filter(
        (effect) => effect.timing === timing && effectEnabled(source, effect)
    );

    const orderMatch = choice.stage?.match(/^order-effects:(.*)$/);
    if (effects.length > 1 && !choice.stage) {
        return [{
            effectId: effects[0].effectId,
            timing,
            status: "requiresChoice",
            message: `Choose the first ${source.card.name} ability to resolve.`,
            choices: effects.map(describeEffect),
            minimumTargets: 1,
            maximumTargets: 1,
            effectIndex: 0,
            resumeStage: `order-effects:${effects.map((_effect, index) => index).join(",")}`
        }];
    }

    if (orderMatch) {
        const remaining = orderMatch[1].split(",").filter(Boolean).map(Number);
        const selectedIndex = Number(choice.option ?? choice.options?.[0]);

        if (!Number.isInteger(selectedIndex) || !remaining.includes(selectedIndex)) {
            return [{
                effectId: effects[0]?.effectId ?? "drawOnPlay",
                timing,
                status: "invalidChoice",
                message: "Choose one available ability."
            }];
        }

        const results = resolveOneEffect(game, controllerId, controller, opponent, source, effects[selectedIndex], choice, selectedIndex);
        const last = results[results.length - 1];
        const stillNeedsInput = last?.status === "requiresChoice" || last?.status === "requiresTarget";
        if (stillNeedsInput) {
            return results.map((result) => ({
                ...result,
                resumeStage: result.resumeStage ?? `continue-ordered:${selectedIndex}:${remaining.filter((index) => index !== selectedIndex).join(",")}`
            }));
        }

        const nextRemaining = remaining.filter((index) => index !== selectedIndex);
        if (nextRemaining.length === 0) return results;
        return [...results, {
            effectId: effects[nextRemaining[0]].effectId,
            timing,
            status: "requiresChoice",
            message: `Choose the next ${source.card.name} ability to resolve.`,
            choices: nextRemaining.map((index) => describeEffect(effects[index], index)),
            effectIndex: nextRemaining[0],
            resumeStage: `order-effects:${nextRemaining.join(",")}`
        }];
    }

    const results: EffectResolution[] = [];
    for (let index = startIndex; index < effects.length; index++) {
        const effect = effects[index];
        const result = resolveOneEffect(game, controllerId, controller, opponent, source, effect, index === startIndex ? choice : {}, index);
        results.push(...result);
        const last = result[result.length - 1];
        if (last?.status !== "resolved") return results;
    }

    return results;
}

function resolveOneEffect(
    game: GameState,
    controllerId: PlayerId,
    controller: PlayerState,
    opponent: PlayerState,
    source: CardInstance,
    effect: CardEffect,
    choice: EffectChoice,
    effectIndex: number
): EffectResolution[] {
    const handler = effectHandlers[effect.effectId] ?? notImplemented(effect.effectId);
    const result = handler({
        game,
        controllerId,
        controller,
        opponent,
        source,
        effect,
        choice
    });

    return [{ ...result, effectIndex }];
}

import {
    Modifier
} from "../../shared/src/card.js";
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

export function nameMatches(cardName: string, expectedName: string): boolean {
    return cardName.toLowerCase().includes(expectedName.toLowerCase());
}

export function hasCharacter(player: PlayerState, name: string): boolean {
    return [...player.frontLine, ...player.energyLine].some((card) =>
        card.card.type === "Character" &&
        nameMatches(card.card.name, name)
    );
}

function areaCards(player: PlayerState): CardInstance[] {
    return [...player.frontLine, ...player.energyLine, ...player.event];
}

function characterCards(cards: CardInstance[]): CardInstance[] {
    return cards.filter((card) => card.card.type === "Character");
}

function charactersWithMaxBp(cards: CardInstance[], maxBp: number): CardInstance[] {
    return characterCards(cards).filter((card) => card.bp <= maxBp);
}

function charactersWithMinBp(cards: CardInstance[], minBp: number): CardInstance[] {
    return characterCards(cards).filter((card) => card.bp >= minBp);
}

function moveTargets(
    targets: CardInstance[],
    to: CardInstance[],
    position: "top" | "bottom"
): void {
    for (const target of targets) {
        move(target, target.location, to, position);
    }
}

function sidelineTopDeck(player: PlayerState): void {
    const card = player.deck[player.deck.length - 1];
    if (card) move(card, card.location, player.sideline, "top");
}

function fingerCount(player: PlayerState): number {
    return player.sideline.filter((card) =>
        card.card.effects?.some((effect) => effect.effectId === "sukunaFinger") ||
        nameMatches(card.card.name, "Sukuna's Finger")
    ).length;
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

/*
    The updated vision for effect handlers is that each ID in here has a script, that runs
    through a series of the smaller building block functions, like draw, move, modify, etc.
    I don't think all the common building block functions are consolidated into one place, will need
    to sort later - Jonathan

*/
export const effectHandlers: Partial<Record<CardEffectId, EffectHandler>> = {
    gain1000BPIfSukunaFingerOnYourTurn: (context) => {
        if (context.game.activePlayer === context.controllerId && fingerCount(context.controller) >= 1) {
            modify(context.source, "bp", 1000, "yourTurn");
        }

        return resolved(context);
    },
    impactIfTwoSukunaFingersOnYourTurn: (context) => {
        if (context.game.activePlayer === context.controllerId && fingerCount(context.controller) >= 2) {
            context.source.card.numericModifiers.set(Modifier.Impact, 1);
        }

        return resolved(context);
    },
    drawOnPlay: (context) => {
        draw(context.controller, 1);
        return resolved(context);
    },
    drawOnSideline: (context) => {
        draw(context.controller, 1);
        return resolved(context);
    },
    drawOnAttack: (context) => {
        draw(context.controller, 1);
        return resolved(context);
    },
    drawTwoAndSidelineOnPlay: (context) => {
        if (context.choice.targetInstanceIds === undefined) {
            draw(context.controller, 2);
        }

        return chooseTargets(
            context,
            context.controller.hand,
            1,
            1,
            "Choose 1 card from your hand to place in the Outside Area.",
            (targets) => moveTargets(targets, context.controller.sideline, "top")
        );
    },
    playSetToActive: (context) => {
        state(context.source, "active");
        return resolved(context);
    },
    domainExpansion: (context) => {
        ap(context.controller, 2);
        return resolved(context);
    },
    sidelineTopDeckOnPlay: (context) => {
        sidelineTopDeck(context.controller);
        return resolved(context);
    },
    optionalSidelineTopDeckOnAttack: (context) => {
        sidelineTopDeck(context.controller);
        return resolved(context);
    },
    drawOnPlayIfNanami: (context) => {
        if (hasCharacter(context.controller, "Nanami")) {
            draw(context.controller, 1);
        }

        return resolved(context);
    },
    drawAndSidelineOnPlay: (context) => {
        if (context.choice.targetInstanceIds === undefined) {
            draw(context.controller, 1);
        }

        return chooseTargets(
            context,
            context.controller.hand,
            1,
            1,
            "Choose 1 card from your hand to place in the Outside Area.",
            (targets) => moveTargets(targets, context.controller.sideline, "top")
        );
    },
    drawAndSidelineOnAttack: (context) => {
        if (context.choice.targetInstanceIds === undefined) {
            draw(context.controller, 1);
        }

        return chooseTargets(
            context,
            context.controller.hand,
            1,
            1,
            "Choose 1 card from your hand to place in the Outside Area.",
            (targets) => moveTargets(targets, context.controller.sideline, "top")
        );
    },
    minus1000BPOnPlay: (context) => chooseTargets(
        context,
        charactersWithMinBp(areaCards(context.opponent), 1500),
        0,
        1,
        "Choose up to 1 opposing character with at least 1500 BP to give -1000 BP.",
        (targets) => {
            for (const target of targets) {
                modify(target, "bp", -1000, "thisTurn");
            }
        }
    ),
    bounceOnPlay: (context) => {
        const candidates = areaCards(context.controller).filter(
            (card) =>
                card.instanceId !== context.source.instanceId &&
                card.card.type === "Character" &&
                card.energyRequired <= 1
        );

        if (context.choice.targetInstanceIds === undefined && candidates.length === 0) {
            move(context.source, context.source.location, context.controller.hand, "top");
            return resolved(context);
        }

        return chooseTargets(
            context,
            candidates,
            0,
            1,
            "Choose up to 1 other character on your area with required energy 1 or less to return to hand.",
            (targets) => {
                if (targets.length === 0) {
                    move(context.source, context.source.location, context.controller.hand, "top");
                } else {
                    moveTargets(targets, context.controller.hand, "top");
                }
            }
        );
    },
    bounce4000BPOnPlay: (context) => chooseTargets(
        context,
        charactersWithMaxBp(context.opponent.frontLine, 4000),
        0,
        1,
        "Choose up to 1 opposing Front Line character with 4000 BP or less to return to hand.",
        (targets) => moveTargets(targets, context.opponent.hand, "top")
    ),
    bounce3500BPOrSidelineOnPlay: (context) => {
        const fingers = fingerCount(context.controller);
        if (fingers === 0) return resolved(context);

        return chooseTargets(
            context,
            charactersWithMaxBp(context.opponent.frontLine, 3500),
            0,
            1,
            "Choose up to 1 opposing Front Line character with 3500 BP or less.",
            (targets) => moveTargets(
                targets,
                fingers >= 3 ? context.opponent.sideline : context.opponent.hand,
                "top"
            )
        );
    },
    bounce3000BPOnPlay: (context) => chooseTargets(
        context,
        charactersWithMaxBp(areaCards(context.opponent), 3000),
        0,
        1,
        "Choose up to 1 opposing character with 3000 BP or less to return to hand.",
        (targets) => moveTargets(targets, context.opponent.hand, "top")
    ),
    freezeOnPlay: (context) => chooseTargets(
        context,
        characterCards(context.opponent.frontLine),
        1,
        1,
        "Choose 1 opposing Front Line character to rest and freeze.",
        (targets) => {
            for (const target of targets) {
                state(target, "resting");
                state(target, "frozen");
            }
        }
    ),
    sukunaBounceCards: (context) => {
        const fingers = fingerCount(context.controller);
        if (fingers === 0) return resolved(context);

        return chooseTargets(
            context,
            charactersWithMaxBp(context.opponent.frontLine, 3500),
            0,
            1,
            "Choose up to 1 opposing Front Line character with 3500 BP or less.",
            (targets) => moveTargets(
                targets,
                fingers >= 3 ? context.opponent.sideline : context.opponent.hand,
                "top"
            )
        );
    },
    bottomDeckFieldOnPlay: (context) => chooseTargets(
        context,
        areaCards(context.opponent).filter((card) => card.card.type === "Field"),
        0,
        1,
        "Choose up to 1 opposing Field card to place on the bottom of its owner's deck.",
        (targets) => moveTargets(targets, context.opponent.deck, "bottom")
    ),
    discardSevenSidelinedCardsOnPlay: (context) => chooseTargets(
        context,
        context.controller.sideline,
        7,
        7,
        "Choose 7 cards from your Outside Area to remove from the game.",
        (targets) => {
            moveTargets(targets, context.controller.removal, "top");
            draw(context.controller, 3);
        }
    ),
    recoverNonFinalOrSpecialEventOnPlay: (context) => chooseTargets(
        context,
        context.controller.sideline.filter(
            (card) =>
                card.card.type === "Event" &&
                card.card.trigger !== "final" &&
                card.card.trigger !== "special"
        ),
        0,
        1,
        "Choose up to 1 non-Special, non-Final Event from your Outside Area to add to hand.",
        (targets) => moveTargets(targets, context.controller.hand, "top")
    )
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

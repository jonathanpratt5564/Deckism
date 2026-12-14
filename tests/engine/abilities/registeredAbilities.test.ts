// npm test -- tests/engine/abilities/registeredAbilities.test.ts
// - Exercises every non-AP card's registered timings, including life triggers, playable main abilities,
//   sideline abilities, and cards with no timing.
// - Runs each card from either player's seat with regular and low deck counts, accepting and skipping optional
//   effects.
// - Resumes bottom ordering, grouped and bounded target choices, and option prompts until the queue is empty,
//   with fewer than 100 responses.
// - Preserves the original prompt across cloning and retains unique card instance IDs after resolution.
// - Verifies continuous effects remain stable on repeated refreshes before and after switching the active
//   player.

import { describe, expect, it } from "vitest";
import { cards, cardsById } from "../../../shared/src/cards/index";
import type { Card, CardInstance } from "../../../shared/src/card";
import type { EffectChoice, PlayerId } from "../../../shared/src/effectTypes";
import type { AbilityTiming } from "../../../shared/src/abilityTypes";
import { createGame } from "../../../engine/src/game";
import {
    activateAbility,
    allInstances,
    canActivateAbility,
    findInstance,
    matchesCardFilter,
    moveWithEffects,
    refreshContinuousEffects,
    resolveAbilityQueue,
    resolveCardEffects,
    resolveLifeTrigger,
    resumeAbilityResolution,
    runtime,
} from "../../../engine/src/effectResolver";

let sequence = 0;
function instance(definition: Card): CardInstance {
    return {
        instanceId: `audit-${sequence++}`,
        card: structuredClone(definition),
        active: true,
        faceUp: true,
        frozen: false,
        raided: true,
        bp: definition.baseBp ?? 0,
        apCost: definition.baseAp ?? 0,
        energyRequired: definition.baseEnergyRequired ?? 0,
        energyGeneration: definition.baseEnergyGeneration ?? 0,
        statModifiers: [],
        location: [],
    };
}
function put(pile: CardInstance[], card: CardInstance) {
    pile.push(card);
    card.location = pile;
    return card;
}
function fixture(definition: Card, controllerId: PlayerId, lowDeck: boolean) {
    const game = createGame([], []),
        opponentId = controllerId === "player1" ? "player2" : "player1";
    game.activePlayer = controllerId;
    game.firstPlayer = controllerId;
    game.secondPlayer = opponentId;
    game.gamePhase = "mainFirstPlayer";
    game.turn = 5;
    game.round = 3;
    for (const id of [controllerId, opponentId] as const) {
        const player = game[id];
        for (const number of ["038", "043", "056"])
            put(player.frontLine, instance(cardsById[`JJK-1-${number}`]));
        for (const number of ["036", "037", "061"])
            put(player.energyLine, instance(cardsById[`JJK-1-${number}`]));
        for (const number of ["038", "063", "067", "065"])
            put(player.hand, instance(cardsById[`JJK-1-${number}`]));
        for (const number of ["063", "063", "063", "063", "063", "065", "067", "043"])
            put(player.sideline, instance(cardsById[`JJK-1-${number}`]));
        for (let i = 0; i < (lowDeck ? 10 : 25); i++)
            put(
                player.deck,
                instance(
                    cardsById[
                        ["JJK-1-063", "JJK-1-061", "JJK-1-043", "JJK-1-065", "JJK-1-050"][i % 5]
                    ],
                ),
            );
        for (let i = 0; i < 3; i++) {
            put(player.life, instance(cardsById["JJK-1-035"]));
            put(player.ap, instance(cardsById["JJK-1-AP01"]));
        }
        runtime(game).playedEvents.push({ side: id, turn: game.turn });
        runtime(game).history.push({
            key: "handToSideline",
            side: id,
            caused: id,
            turn: game.turn,
        });
    }
    const source = put(
        definition.type === "Event" ? game[controllerId].event : game[controllerId].frontLine,
        instance(definition),
    );
    refreshContinuousEffects(game);
    return { game, source, controllerId };
}
function finish(context: ReturnType<typeof fixture>, takeOptional: boolean) {
    const { game } = context;
    for (let responses = 0; runtime(game).pending; responses++) {
        expect(responses).toBeLessThan(100);
        const prompt = runtime(game).pending!,
            execution = runtime(game).queue[0];
        const choice: EffectChoice = {};
        if (prompt.arrange)
            choice[prompt.topOnly ? "topInstanceIds" : "bottomInstanceIds"] = [...(prompt.targetInstanceIds ?? [])].reverse();
        else if (prompt.status === "requiresTarget") {
            const step = execution?.steps[0];
            if (step?.do === "pairedRemoval" && takeOptional) {
                const options = (prompt.targetInstanceIds ?? []).map(id => findInstance(game, id));
                const character = options.find(card => card.card.type === "Character");
                const event = options.find(card => card.card.type === "Event");
                choice.targetInstanceIds = character && event ? [character.instanceId, event.instanceId] : [];
            } else if (step?.do === "select" && step.groups) {
                const ids: string[] = [];
                for (const filter of step.groups) {
                    const id = prompt.targetInstanceIds!.find(
                        (id) =>
                            !ids.includes(id) &&
                            matchesCardFilter(findInstance(game, id), filter, {
                                ...context,
                                execution,
                            }),
                    );
                    if (id) ids.push(id);
                }
                choice.targetInstanceIds = ids;
            } else
                choice.targetInstanceIds = prompt.targetInstanceIds?.slice(
                    0,
                    takeOptional ? prompt.maximumTargets : prompt.minimumTargets,
                );
        } else if (prompt.minimumTargets !== undefined)
            choice.options = prompt.choices
                ?.slice(0, prompt.minimumTargets)
                .map((choice) => choice.id);
        else
            choice.option = prompt.choices?.some((choice) => choice.id === "yes")
                ? takeOptional
                    ? "yes"
                    : "no"
                : prompt.choices?.[0].id;
        const before = structuredClone(game);
        resumeAbilityResolution(game, prompt.choiceController!, choice);
        // The original prompt is immutable across a structured-clone request boundary.
        expect(before.effects?.pending).toEqual(prompt);
    }
    expect(runtime(game).queue).toHaveLength(0);
    const instances = allInstances(game);
    expect(new Set(instances.map((card) => card.instanceId)).size).toBe(instances.length);
    const first = instances.map((card) => [
        card.bp,
        card.energyRequired,
        card.energyGeneration,
        card.effectiveKeywords,
    ]);
    refreshContinuousEffects(game);
    expect(
        instances.map((card) => [
            card.bp,
            card.energyRequired,
            card.energyGeneration,
            card.effectiveKeywords,
        ]),
    ).toEqual(first);
    const originalActive = game.activePlayer;
    game.activePlayer = originalActive === "player1" ? "player2" : "player1";
    refreshContinuousEffects(game);
    const otherTurn = instances.map((card) => [
        card.bp,
        card.energyRequired,
        card.energyGeneration,
        card.effectiveKeywords,
    ]);
    refreshContinuousEffects(game);
    expect(
        instances.map((card) => [
            card.bp,
            card.energyRequired,
            card.energyGeneration,
            card.effectiveKeywords,
        ]),
    ).toEqual(otherTurn);
    game.activePlayer = originalActive;
    refreshContinuousEffects(game);
}

describe("registered ability timings", () => {
    for (const definition of cards.filter((card) => card.type !== "AP")) {
        for (const takeOptional of [false, true])
            it(`${definition.id}: all timings, ${takeOptional ? "take" : "skip"} optional effects`, () => {
                for (const controllerId of ["player1", "player2"] as const)
                    for (const lowDeck of [false, true]) {
                        const timings = new Set<AbilityTiming>(
                            (definition.abilities ?? []).flatMap((ability) =>
                                ability.timing ? [ability.timing] : [],
                            ),
                        );
                        if (definition.trigger) timings.add("trigger");
                        if (!timings.size) {
                            const context = fixture(definition, controllerId, lowDeck);
                            finish(context, takeOptional);
                        }
                        for (const timing of timings) {
                            const context = fixture(definition, controllerId, lowDeck),
                                { game, source } = context;
                            if (timing === "trigger")
                                resolveLifeTrigger(game, controllerId, source);
                            else if (timing === "main") {
                                for (
                                    let index = 0;
                                    index < (source.card.abilities?.length ?? 0);
                                    index++
                                )
                                    if (
                                        source.card.abilities![index].timing === "main" &&
                                        canActivateAbility(source, index, context)
                                    ) {
                                        activateAbility(game, controllerId, source, index);
                                        finish(context, takeOptional);
                                    }
                            } else if (timing === "whenSidelined") {
                                moveWithEffects(
                                    source,
                                    game[controllerId].sideline,
                                    "top",
                                    context,
                                );
                                resolveAbilityQueue(game);
                            } else resolveCardEffects(game, controllerId, source, timing);
                            finish(context, takeOptional);
                        }
                    }
            });
    }
});

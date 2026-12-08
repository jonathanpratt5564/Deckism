// npm test -- tests/engine/abilities/abilityResolver.test.ts
// - Offers one move choice for a raid life trigger before its on-play draw.
// - Checks Nanami's raid-only sideline ability before clearing raid state for raided and non-raided characters.
// - Resumes both acceptance and refusal of the raid move before checking front-line entry abilities.
// - Suppresses the raid move when the target is already on the front line or the front line is full.
// - Keeps ungated abilities on a raid card available during a normal play.
// - Gates printed raid-box abilities on every registered card with raid.
// - Resumes a cloned draw/discard resolution without drawing or paying twice.
// - Keeps the pending prompt after an invalid response.
// - Enforces opponent-controlled discard through the action processor.
// - Does not offer or partially pay an unaffordable optional exact cost.
// - Pays a main cost once and tracks once-per-turn usage.
// - Recomputes continuous effects without stacking and never mutates card keywords.
// - Expires turn buffs at end of turn and attack restrictions at the controller's next start.
// - Consumes freeze on exactly one activation attempt.
// - Resolves nested selected targets, groups, and saved selections.
// - Orders modes, pauses for the opponent, and continues later modes.
// - Looks privately, picks once, and arranges all remaining cards on bottom.
// - Supports a top/bottom split with the first card nearest the top.
// - Records caused history and queues when-sidelined abilities.
// - Lets the controller order simultaneous abilities without sharing the order choice with steps.
// - Runs shared life triggers and cleans up the revealed card.
// - Plays an event through the server action path and cleans up after its choice.
// - Implements raid stacking and on-play abilities through the action path.
// - Evaluates values from counts and conditions.
// - All current card definitions use supported ability data.
// - Lets the defender block and resolves Impact through life triggers.
// - Honors Nullify Impact and Double Block.
// - Waits for each life trigger before applying the next damage.
// - Sidelines zero-BP characters and resolves their abilities.
// - Resolves end-of-main delayed abilities before advancing.
// - Plays a field to the energy line and allows its main ability.
// - Runs a raid life trigger and its on-play steps without losing the source.
// - Interprets every registered card using legal automatic responses.
// - Adds granted Impact after a continuous Impact value.
// - Does not reactivate a continuous plays-active card on refresh.
// - Handles an impossible selection group without leaving the game stuck.
// - Keeps selections addressable by their saved name.
// - Allows the opponent to decide top or bottom after a target is selected.
// - Resumes a requested phase transition automatically after its final choice.
// - Resolves Snipe as a battle against the chosen character without a blocking choice.
// - Preserves the identities of underlying raid cards when the stack leaves the area.
// - Looking at zero cards does not inspect the entire deck.
// - Does not repeat a search when fewer than five cards remain.
// - Rejects Sukuna's Finger before paying AP when neither payment is possible.
// - Does not offer an unpaid Yuji option when only life can be paid.
// - Requires the active-Yuji payment when no life can be paid.

import { describe, expect, it } from "vitest";
import type { Ability, Step } from "../../../shared/src/abilityTypes";
import type { Card, CardInstance } from "../../../shared/src/card";
import { Modifier } from "../../../shared/src/card";
import { cards } from "../../../shared/src/cards/index";
import { createGame } from "../../../engine/src/game";
import { processGameAction } from "../../../engine/src/actionProcessor";
import { state } from "../../../engine/src/gameActions";
import {
    activateAbility,
    canActivateAbility,
    evaluateCondition,
    evaluateValue,
    expireTimedEffects,
    moveWithEffects,
    refreshContinuousEffects,
    resolveAbilityQueue,
    resolveCardEffects,
    resolveLifeTrigger,
    resumeAbilityResolution,
    runtime,
} from "../../../engine/src/effectResolver";

function card(id: string, abilities: Ability[] = [], extra: Partial<Card> = {}): CardInstance {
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
function put(pile: CardInstance[], ...instances: CardInstance[]) {
    for (const instance of instances) {
        pile.push(instance);
        instance.location = pile;
    }
}
function game() {
    const game = createGame([], []);
    game.activePlayer = "player1";
    game.firstPlayer = "player1";
    game.secondPlayer = "player2";
    game.gamePhase = "mainFirstPlayer";
    return game;
}
function source(steps: Step[]) {
    const g = game(),
        s = card("source", [{ timing: "onPlay", steps }]);
    put(g.player1.frontLine, s);
    return { g, s };
}

describe("ability interpreter", () => {
    it("offers one move choice for a raid life trigger before its on-play draw", () => {
        const g = game(),
            base = card("base", [], { name: "Yuji Itadori" }),
            raider = card("raider", [{ requiresRaid: true, timing: "onPlay", steps: [{ do: "draw", n: 1 }] }], {
                trigger: "raid", raid: true, raidTarget: "Yuji Itadori",
            });
        put(g.player1.energyLine, base);
        put(g.player1.life, raider);
        put(g.player1.deck, card("drawn"));
        resolveLifeTrigger(g, "player1", raider);
        resumeAbilityResolution(g, "player1", { targetInstanceIds: ["base"] });
        expect(runtime(g).pending?.message).toBe("Move to the front line?");
        expect(g.player1.hand).toHaveLength(0);
        resumeAbilityResolution(g, "player1", { option: "yes" });
        expect(raider.location).toBe(g.player1.frontLine);
        expect(g.player1.hand.map((card) => card.instanceId)).toEqual(["drawn"]);
        expect(runtime(g).pending).toBeUndefined();
    });
    it.each([true, false])("checks Nanami's raid-only sideline ability before clearing raid state (%s)", (raided) => {
        const g = game(),
            definition = cards.find((card) => card.id === "JJK-1-054")!,
            source = card("nanami", structuredClone(definition.abilities), structuredClone(definition));
        source.raided = raided;
        put(g.player1.frontLine, source);
        put(g.player1.deck, card("a"), card("b"));
        moveWithEffects(source, g.player1.sideline, "top", { game: g, source, controllerId: "player1" });
        resolveAbilityQueue(g);
        expect(source.raided).toBe(false);
        expect(!!runtime(g).pending).toBe(raided);
    });
    it.each(["yes", "no"])("resumes the raid move choice with %s before checking front-line entry abilities", (option) => {
        const g = game(),
            base = card("base", [], { name: "Yuji Itadori" }),
            raider = card("raider", [{
                requiresRaid: true,
                timing: "onPlay",
                condition: { condition: "selfIn", zone: "frontLine" },
                steps: [{ do: "draw", n: 1 }],
            }], { raid: true, raidTarget: "Yuji Itadori" });
        put(g.player1.energyLine, base);
        put(g.player1.hand, raider);
        put(g.player1.deck, card("drawn"));
        expect(processGameAction(g, "player1", {
            type: "playCard", instanceId: "raider", raidTargetId: "base",
        }).ok).toBe(true);
        const cloned = structuredClone(g);
        expect(() => resumeAbilityResolution(cloned, "player2", { option })).toThrow();
        resumeAbilityResolution(cloned, "player1", { option });
        const result = [...cloned.player1.frontLine, ...cloned.player1.energyLine]
            .find((card) => card.instanceId === "raider")!;
        expect(result.location).toBe(option === "yes" ? cloned.player1.frontLine : cloned.player1.energyLine);
        expect(cloned.player1.hand).toHaveLength(option === "yes" ? 1 : 0);
        expect(runtime(cloned).pending).toBeUndefined();
    });
    it.each(["frontLine", "full"])("does not offer a raid move when the target is on %s", (setup) => {
        const g = game(),
            base = card("base", [], { name: "Yuji Itadori" }),
            raider = card("raider", [{ timing: "onPlay", steps: [{ do: "draw", n: 1 }] }],
                { raid: true, raidTarget: "Yuji Itadori" });
        put(setup === "frontLine" ? g.player1.frontLine : g.player1.energyLine, base);
        if (setup === "full")
            for (let i = 0; i < 4; i++) put(g.player1.frontLine, card(`front-${i}`));
        put(g.player1.hand, raider);
        put(g.player1.deck, card("drawn"));
        expect(processGameAction(g, "player1", {
            type: "playCard", instanceId: "raider", raidTargetId: "base",
        }).ok).toBe(true);
        expect(runtime(g).pending).toBeUndefined();
        expect(g.player1.hand[0].instanceId).toBe("drawn");
    });
    it("keeps ungated abilities on a raid card available during a normal play", () => {
        const g = game(),
            source = card("raider", [
                { requiresRaid: true, timing: "onPlay", steps: [{ do: "draw", n: 2 }] },
                { timing: "onPlay", steps: [{ do: "draw", n: 1 }] },
                { requiresRaid: true, mods: [{ mod: "bp", target: { ref: "self" }, n: 1000 }] },
                { requiresRaid: true, timing: "main", steps: [{ do: "draw", n: 1 }] },
            ], { raid: true, raidTarget: "Yuji Itadori" });
        put(g.player1.hand, source);
        put(g.player1.deck, card("a"), card("b"), card("c"));
        expect(processGameAction(g, "player1", {
            type: "playCard", instanceId: "raider", line: "frontLine",
        }).ok).toBe(true);
        refreshContinuousEffects(g);
        expect(g.player1.hand).toHaveLength(1);
        expect(source.bp).toBe(3000);
        expect(source.active).toBe(false);
        expect(runtime(g).pending).toBeUndefined();
        expect(canActivateAbility(source, 3, { game: g, source, controllerId: "player1" })).toBe(false);
    });
    it.each(cards.filter((definition) => definition.raid))("gates printed raid-box abilities on $id", (definition) => {
        const g = game(),
            source = card("printed-raider", structuredClone(definition.abilities), {
                ...structuredClone(definition), baseAp: 0, baseEnergyRequired: 0,
            });
        put(g.player1.hand, source);
        put(g.player2.frontLine, card("opponent"));
        put(g.player1.deck, card("a"), card("b"), card("c"));
        for (let i = 0; i < 4; i++)
            put(g.player1.sideline, card(`finger-${i}`, [], { name: "Sukuna's Finger" }));
        expect(definition.abilities?.every((ability) => ability.requiresRaid)).toBe(true);
        expect(processGameAction(g, "player1", {
            type: "playCard", instanceId: source.instanceId, line: "frontLine",
        }).ok).toBe(true);
        refreshContinuousEffects(g);
        expect(runtime(g).pending).toBeUndefined();
        expect(runtime(g).queue).toHaveLength(0);
        expect(g.player1.hand).toHaveLength(0);
        expect(g.player1.deck).toHaveLength(3);
        expect(source.bp).toBe(definition.baseBp);
        expect(source.effectiveKeywords).toEqual({});
        for (let index = 0; index < source.card.abilities!.length; index++)
            expect(canActivateAbility(source, index, { game: g, source, controllerId: "player1" })).toBe(false);
    });
    it("resumes a cloned draw/discard resolution without drawing or paying twice", () => {
        const { g, s } = source([
            { do: "draw", n: 2 },
            { do: "fromHand", min: 1, max: 1, to: "sideline" },
            { do: "draw", n: 1 },
        ]);
        put(g.player1.deck, card("a"), card("b"), card("c"), card("d"));
        resolveCardEffects(g, "player1", s, "onPlay");
        const cloned = structuredClone(g);
        expect(cloned.player1.hand).toHaveLength(2);
        expect(() =>
            resumeAbilityResolution(cloned, "player2", { targetInstanceIds: ["d"] }),
        ).toThrow();
        resumeAbilityResolution(cloned, "player1", { targetInstanceIds: ["d"] });
        expect(cloned.player1.hand.map((c) => c.instanceId)).toEqual(["c", "b"]);
        expect(cloned.player1.deck).toHaveLength(1);
        expect(cloned.player1.sideline[0].instanceId).toBe("d");
        expect(runtime(cloned).pending).toBeUndefined();
    });
    it("keeps the pending prompt after an invalid response", () => {
        const { g, s } = source([
            {
                do: "select",
                side: "opponent",
                zones: ["frontLine"],
                min: 0,
                max: 1,
                prompt: "Choose",
                filter: { bp: { max: 4000 } },
            },
        ]);
        put(g.player2.frontLine, card("target"));
        resolveCardEffects(g, "player1", s, "onPlay");
        expect(() =>
            resumeAbilityResolution(g, "player1", { targetInstanceIds: ["missing"] }),
        ).toThrow();
        expect(runtime(g).pending?.targetInstanceIds).toEqual(["target"]);
    });
    it("enforces opponent-controlled discard through the action processor", () => {
        const { g, s } = source([
            { do: "fromHand", side: "opponent", min: 1, max: 1, to: "sideline" },
        ]);
        put(g.player2.hand, card("secret"));
        resolveCardEffects(g, "player1", s, "onPlay");
        expect(
            processGameAction(structuredClone(g), "player1", {
                type: "resolveEffect",
                choice: { targetInstanceIds: ["secret"] },
            }).ok,
        ).toBe(false);
        expect(
            processGameAction(g, "player2", {
                type: "resolveEffect",
                choice: { targetInstanceIds: ["secret"] },
            }).ok,
        ).toBe(true);
        expect(g.player2.sideline).toHaveLength(1);
    });
    it("does not offer or partially pay an unaffordable optional exact cost", () => {
        const { g, s } = source([
            {
                do: "may",
                prompt: "Pay seven?",
                cost: [
                    {
                        do: "recover",
                        from: "sideline",
                        min: 7,
                        max: 7,
                        to: "removal",
                        exact: true,
                        prompt: "Choose seven",
                    },
                ],
                then: [{ do: "draw", n: 3 }],
            },
        ]);
        put(g.player1.sideline, card("only"));
        expect(resolveCardEffects(g, "player1", s, "onPlay")[0].status).toBe("resolved");
        expect(g.player1.sideline).toHaveLength(1);
        expect(g.player1.removal).toHaveLength(0);
    });
    it("pays a main cost once and tracks once-per-turn usage", () => {
        const g = game(),
            s = card("main", [
                {
                    timing: "main",
                    oncePerTurn: true,
                    costs: [{ cost: "restSelf" }],
                    steps: [
                        {
                            do: "select",
                            side: "self",
                            zones: ["frontLine"],
                            min: 0,
                            max: 1,
                            prompt: "Choose",
                        },
                    ],
                },
            ]);
        put(g.player1.frontLine, s);
        activateAbility(g, "player1", s, 0);
        expect(s.active).toBe(false);
        resumeAbilityResolution(g, "player1", { targetInstanceIds: [] });
        expect(() => activateAbility(g, "player1", s, 0)).toThrow();
        expireTimedEffects(g, "start");
        s.active = true;
        expect(() => activateAbility(g, "player1", s, 0)).not.toThrow();
    });
    it("recomputes continuous effects without stacking and never mutates card keywords", () => {
        const g = game(),
            s = card("buff", [
                {
                    turn: "self",
                    condition: { condition: "deck", side: "self", op: "<=", n: 15 },
                    mods: [
                        { mod: "bp", target: { ref: "self" }, n: 1000 },
                        { mod: "keyword", target: { ref: "self" }, k: "impact", v: 1 },
                    ],
                },
            ]);
        put(g.player1.frontLine, s);
        refreshContinuousEffects(g);
        refreshContinuousEffects(g);
        expect(s.bp).toBe(4000);
        expect(s.effectiveKeywords?.impact).toBe(1);
        expect(s.card.numericModifiers.has(Modifier.Impact)).toBe(false);
        g.activePlayer = "player2";
        refreshContinuousEffects(g);
        expect(s.bp).toBe(3000);
        expect(s.effectiveKeywords?.impact).toBeUndefined();
    });
    it("expires turn buffs at end of turn and attack restrictions at the controller's next start", () => {
        const { g, s } = source([
            {
                do: "act",
                target: { ref: "self" },
                action: { action: "bp", n: 1000, duration: "turn" },
            },
            {
                do: "act",
                target: { ref: "self" },
                action: {
                    action: "grant",
                    mods: [{ mod: "cannotAttack" }],
                    duration: "untilNextTurn",
                },
            },
        ]);
        resolveCardEffects(g, "player1", s, "onPlay");
        expect(s.bp).toBe(4000);
        expect(s.cannotAttack).toBe(true);
        expireTimedEffects(g, "end");
        expect(s.bp).toBe(3000);
        expect(s.cannotAttack).toBe(true);
        g.activePlayer = "player2";
        expireTimedEffects(g, "start");
        expect(s.cannotAttack).toBe(true);
        g.activePlayer = "player1";
        expireTimedEffects(g, "start");
        expect(s.cannotAttack).toBe(false);
    });
    it("consumes freeze on exactly one activation attempt", () => {
        const s = card("frozen");
        s.active = false;
        s.frozen = true;
        state(s, "active");
        expect(s.active).toBe(false);
        expect(s.frozen).toBe(false);
        state(s, "active");
        expect(s.active).toBe(true);
    });
    it("resolves nested selected targets, groups, and saved selections", () => {
        const { g, s } = source([
            {
                do: "select",
                side: "self",
                zones: ["area"],
                groups: [{ onLine: "frontLine", other: true }, { onLine: "energyLine" }],
                min: 2,
                max: 2,
                prompt: "Pair",
                saveAs: "pair",
            },
            { do: "act", target: { ref: "selected" }, action: { action: "swapChosenPair" } },
        ]);
        const a = card("a"),
            b = card("b");
        put(g.player1.frontLine, a);
        put(g.player1.energyLine, b);
        resolveCardEffects(g, "player1", s, "onPlay");
        expect(() =>
            resumeAbilityResolution(g, "player1", { targetInstanceIds: ["source", "b"] }),
        ).toThrow();
        resumeAbilityResolution(g, "player1", { targetInstanceIds: ["a", "b"] });
        expect(a.location).toBe(g.player1.energyLine);
        expect(b.location).toBe(g.player1.frontLine);
    });
    it("orders modes, pauses for the opponent, and continues later modes", () => {
        const { g, s } = source([
            {
                do: "modes",
                count: 2,
                modes: [
                    {
                        label: "Discard",
                        steps: [
                            { do: "fromHand", side: "opponent", min: 1, max: 1, to: "sideline" },
                        ],
                    },
                    { label: "Draw", steps: [{ do: "draw", n: 1 }] },
                ],
            },
        ]);
        put(g.player1.deck, card("drawn"));
        put(g.player2.hand, card("discarded"));
        resolveCardEffects(g, "player1", s, "onPlay");
        expect(() => resumeAbilityResolution(g, "player1", { options: ["0", "0"] })).toThrow();
        resumeAbilityResolution(g, "player1", { options: ["0", "1"] });
        expect(runtime(g).pending?.choiceController).toBe("player2");
        resumeAbilityResolution(g, "player2", { targetInstanceIds: ["discarded"] });
        expect(g.player1.hand[0].instanceId).toBe("drawn");
    });
    it("looks privately, picks once, and arranges all remaining cards on bottom", () => {
        const { g, s } = source([
            {
                do: "look",
                n: 3,
                pick: { filter: { names: ["keep"] }, max: 1, to: "hand" },
                rest: "arrange",
            },
        ]);
        put(g.player1.deck, card("bottom"), card("a"), card("keep"), card("b"));
        resolveCardEffects(g, "player1", s, "onPlay");
        expect(runtime(g).pending?.choiceCards?.map((c) => c.instanceId)).toEqual([
            "b",
            "keep",
            "a",
        ]);
        expect(runtime(g).pending?.targetInstanceIds).toEqual(["keep"]);
        resumeAbilityResolution(g, "player1", { targetInstanceIds: ["keep"] });
        expect(runtime(g).pending?.arrange).toBe(true);
        expect(() =>
            resumeAbilityResolution(g, "player1", { bottomInstanceIds: ["a", "a"] }),
        ).toThrow();
        resumeAbilityResolution(g, "player1", { bottomInstanceIds: ["b", "a"] });
        expect(g.player1.hand.map((c) => c.instanceId)).toEqual(["keep"]);
        expect(g.player1.deck.map((c) => c.instanceId)).toEqual(["a", "b", "bottom"]);
    });
    it("supports a top/bottom split with the first card nearest the top", () => {
        const { g, s } = source([{ do: "look", n: 3, rest: "arrange" }]);
        put(g.player1.deck, card("a"), card("b"), card("c"));
        resolveCardEffects(g, "player1", s, "onPlay");
        resumeAbilityResolution(g, "player1", {
            topInstanceIds: ["b", "c"],
            bottomInstanceIds: ["a"],
        });
        expect(g.player1.deck.map((c) => c.instanceId)).toEqual(["a", "c", "b"]);
    });
    it("records caused history and queues when-sidelined abilities", () => {
        const { g, s } = source([
            { do: "mill", n: 1 },
            {
                do: "act",
                target: { ref: "all", side: "opponent", zones: ["frontLine"] },
                action: { action: "sideline" },
            },
        ]);
        put(g.player1.deck, card("milled"));
        const target = card("target", [{ timing: "whenSidelined", steps: [{ do: "draw", n: 1 }] }]);
        put(g.player2.frontLine, target);
        put(g.player2.deck, card("reward"));
        resolveCardEffects(g, "player1", s, "onPlay");
        expect(
            evaluateCondition(
                {
                    condition: "history",
                    key: "deckToSideline",
                    side: "self",
                    caused: "self",
                    op: "==",
                    n: 1,
                },
                { game: g, source: s, controllerId: "player1" },
            ),
        ).toBe(true);
        expect(g.player2.hand[0].instanceId).toBe("reward");
    });
    it("lets the controller order simultaneous abilities without sharing the order choice with steps", () => {
        const g = game(),
            s = card("source", [
                { timing: "onPlay", steps: [{ do: "draw", n: 1 }] },
                {
                    timing: "onPlay",
                    steps: [{ do: "may", prompt: "Draw?", then: [{ do: "draw", n: 1 }] }],
                },
            ]);
        put(g.player1.frontLine, s);
        put(g.player1.deck, card("a"), card("b"));
        resolveCardEffects(g, "player1", s, "onPlay");
        resumeAbilityResolution(g, "player1", { option: "1" });
        expect(runtime(g).pending?.message).toBe("Draw?");
        resumeAbilityResolution(g, "player1", { option: "no" });
        expect(g.player1.hand).toHaveLength(1);
    });
    it("runs shared life triggers and cleans up the revealed card", () => {
        const g = game(),
            trigger = card("trigger", [], { trigger: "draw" });
        put(g.player1.life, trigger);
        put(g.player1.deck, card("drawn"));
        resolveLifeTrigger(g, "player1", trigger);
        expect(g.player1.hand[0].instanceId).toBe("drawn");
        expect(g.player1.sideline[0]).toBe(trigger);
    });
    it("plays an event through the server action path and cleans up after its choice", () => {
        const g = game(),
            event = card(
                "event",
                [
                    {
                        timing: "onPlay",
                        steps: [
                            {
                                do: "select",
                                side: "opponent",
                                zones: ["frontLine"],
                                min: 0,
                                max: 1,
                                prompt: "Choose",
                            },
                            {
                                do: "act",
                                target: { ref: "selected" },
                                action: { action: "toHand" },
                            },
                        ],
                    },
                ],
                { type: "Event" },
            );
        put(g.player1.hand, event);
        put(g.player2.frontLine, card("target"));
        expect(processGameAction(g, "player1", { type: "playCard", instanceId: "event" }).ok).toBe(
            true,
        );
        expect(g.player1.event).toHaveLength(1);
        resumeAbilityResolution(g, "player1", { targetInstanceIds: ["target"] });
        expect(g.player1.event).toHaveLength(0);
        expect(g.player1.sideline[0]).toBe(event);
    });
    it("implements raid stacking and on-play abilities through the action path", () => {
        const g = game(),
            base = card("base", [], { name: "Yuji Itadori" }),
            raider = card("raider", [{ timing: "onPlay", steps: [{ do: "draw", n: 1 }] }], {
                raid: true,
                raidTarget: "Yuji Itadori",
            });
        put(g.player1.energyLine, base);
        put(g.player1.hand, raider);
        put(g.player1.deck, card("drawn"));
        expect(
            processGameAction(g, "player1", {
                type: "playCard",
                instanceId: "raider",
                raidTargetId: "base",
            }).ok,
        ).toBe(true);
        expect(raider.raided).toBe(true);
        expect(raider.active).toBe(true);
        expect(raider.cardStack?.[0].name).toBe("Yuji Itadori");
        expect(runtime(g).pending?.message).toBe("Move to the front line?");
        expect(g.player1.hand).toHaveLength(0);
        resumeAbilityResolution(g, "player1", { option: "yes" });
        expect(raider.location).toBe(g.player1.frontLine);
        expect(g.player1.hand[0].instanceId).toBe("drawn");
    });
    it("evaluates values from counts and conditions", () => {
        const { g, s } = source([]);
        put(g.player1.sideline, card("finger", [], { name: "Sukuna's Finger" }));
        expect(
            evaluateValue(
                {
                    count: {
                        side: "self",
                        zones: ["sideline"],
                        filter: { names: ["Sukuna's Finger"] },
                    },
                    times: 2,
                    plus: 1,
                },
                { game: g, source: s, controllerId: "player1" },
            ),
        ).toBe(3);
    });
    it("all current card definitions use supported ability data", () => {
        expect(cards.length).toBeGreaterThan(50);
        for (const definition of cards) {
            expect(definition).not.toHaveProperty("effects");
            expect(definition.abilities ?? []).toBeInstanceOf(Array);
        }
    });
});

// Combat and phase transitions must wait for choices created by abilities.
describe("ability integration", () => {
    it("deals life damage immediately when the only blocker is resting", () => {
        const g = game();
        const attacker = card("attacker");
        const restingCharacter = card("resting");
        restingCharacter.active = false;
        put(g.player1.frontLine, attacker);
        put(g.player2.frontLine, restingCharacter);
        put(g.player2.life, card("remaining"), card("revealed", [], { trigger: "get" }));
        g.gamePhase = "attackFirstPlayer";

        processGameAction(g, "player1", { type: "attack", instanceId: "attacker" });

        expect(runtime(g).pending).toBeUndefined();
        expect(g.player2.life).toHaveLength(1);
        expect(g.player2.hand[0].instanceId).toBe("revealed");
    });
    it("lets the defender block and resolves Impact through life triggers", () => {
        const g = game(),
            attacker = card("attacker", [], { numericModifiers: new Map([[Modifier.Impact, 1]]) }),
            blocker = card("blocker");
        put(g.player1.frontLine, attacker);
        put(g.player2.frontLine, blocker);
        put(g.player2.life, card("life", [], { trigger: "get" }));
        g.gamePhase = "attackFirstPlayer";
        expect(processGameAction(g, "player1", { type: "attack", instanceId: "attacker" }).ok).toBe(
            true,
        );
        expect(runtime(g).pending?.choiceController).toBe("player2");
        expect(processGameAction(structuredClone(g), "player1", { type: "advancePhase" }).ok).toBe(
            false,
        );
        expect(
            processGameAction(g, "player2", {
                type: "resolveEffect",
                choice: { targetInstanceIds: ["blocker"] },
            }).ok,
        ).toBe(true);
        expect(g.player2.sideline).toContain(blocker);
        expect(g.player2.hand[0].instanceId).toBe("life");
        expect(runtime(g).combat).toBeUndefined();
    });
    it("honors Nullify Impact and Double Block", () => {
        const g = game(),
            attacker = card("attacker", [], {
                baseBp: 5000,
                numericModifiers: new Map([[Modifier.Impact, 1]]),
            }),
            blocker = card("blocker", [], {
                baseBp: 6000,
                booleanModifiers: new Set([Modifier.DoubleBlock, Modifier.NullifyImpact]),
            });
        put(g.player1.frontLine, attacker);
        put(g.player2.frontLine, blocker);
        put(g.player2.life, card("life"));
        g.gamePhase = "attackFirstPlayer";
        for (let i = 0; i < 2; i++) {
            attacker.active = true;
            processGameAction(g, "player1", { type: "attack", instanceId: "attacker" });
            processGameAction(g, "player2", {
                type: "resolveEffect",
                choice: { targetInstanceIds: ["blocker"] },
            });
            expect(blocker.active).toBe(i === 0);
        }
        expect(g.player2.life).toHaveLength(1);
    });
    it("waits for each life trigger before applying the next damage", () => {
        const g = game(),
            attacker = card("attacker", [], { numericModifiers: new Map([[Modifier.Damage, 2]]) });
        put(g.player1.frontLine, attacker);
        put(g.player2.frontLine, card("target"));
        put(
            g.player2.life,
            card("first", [], { trigger: "get" }),
            card("second", [], { trigger: "active" }),
        );
        g.gamePhase = "attackFirstPlayer";
        processGameAction(g, "player1", { type: "attack", instanceId: "attacker" });
        processGameAction(g, "player2", {
            type: "resolveEffect",
            choice: { targetInstanceIds: [] },
        });
        expect(g.player2.life).toHaveLength(1);
        expect(runtime(g).pending?.message).toBe("Choose a character");
        processGameAction(g, "player2", {
            type: "resolveEffect",
            choice: { targetInstanceIds: ["target"] },
        });
        expect(g.player2.life).toHaveLength(0);
        expect(g.player2.hand[0].instanceId).toBe("first");
    });
    it("sidelines zero-BP characters and resolves their abilities", () => {
        const { g, s } = source([
            {
                do: "act",
                target: { ref: "all", side: "opponent", zones: ["frontLine"] },
                action: { action: "bp", n: -4000, duration: "turn" },
            },
        ]);
        put(
            g.player2.frontLine,
            card("target", [{ timing: "whenSidelined", steps: [{ do: "draw", n: 1 }] }]),
        );
        put(g.player2.deck, card("drawn"));
        resolveCardEffects(g, "player1", s, "onPlay");
        expect(g.player2.frontLine).toHaveLength(0);
        expect(g.player2.hand[0].instanceId).toBe("drawn");
    });
    it("resolves end-of-main delayed abilities before advancing", () => {
        const { g, s } = source([
            { do: "act", target: { ref: "self" }, action: { action: "sidelineAtEndOfMain" } },
        ]);
        s.card.abilities!.push({
            timing: "whenSidelined",
            steps: [{ do: "may", prompt: "Draw?", then: [{ do: "draw", n: 1 }] }],
        });
        resolveCardEffects(g, "player1", s, "onPlay");
        expect(processGameAction(g, "player1", { type: "advancePhase" }).ok).toBe(true);
        expect(g.gamePhase).toBe("mainFirstPlayer");
        expect(runtime(g).pending?.message).toBe("Draw?");
        resumeAbilityResolution(g, "player1", { option: "no" });
        processGameAction(g, "player1", { type: "advancePhase" });
        expect(g.gamePhase).toBe("endFirstPlayer");
    });
    it("plays a field to the energy line and allows its main ability", () => {
        const g = game(),
            field = card(
                "field",
                [
                    {
                        timing: "onPlay",
                        steps: [
                            { do: "act", target: { ref: "self" }, action: { action: "activate" } },
                        ],
                    },
                    {
                        timing: "main",
                        costs: [{ cost: "restSelf" }],
                        steps: [{ do: "draw", n: 1 }],
                    },
                ],
                { type: "Field" },
            );
        put(g.player1.hand, field);
        put(g.player1.deck, card("drawn"));
        expect(processGameAction(g, "player1", { type: "playCard", instanceId: "field" }).ok).toBe(
            true,
        );
        expect(field.location).toBe(g.player1.energyLine);
        expect(field.active).toBe(true);
        expect(
            processGameAction(g, "player1", {
                type: "activateAbility",
                instanceId: "field",
                abilityIndex: 1,
            }).ok,
        ).toBe(true);
        expect(g.player1.hand[0].instanceId).toBe("drawn");
    });
    it("runs a raid life trigger and its on-play steps without losing the source", () => {
        const g = game(),
            base = card("base", [], { name: "Yuji Itadori" }),
            raider = card("raider", [{ timing: "onPlay", steps: [{ do: "draw", n: 1 }] }], {
                trigger: "raid",
                raid: true,
                raidTarget: "Yuji Itadori",
            });
        put(g.player1.frontLine, base);
        put(g.player1.life, raider);
        put(g.player1.deck, card("drawn"));
        resolveLifeTrigger(g, "player1", raider);
        resumeAbilityResolution(g, "player1", { targetInstanceIds: ["base"] });
        expect(raider.location).toBe(g.player1.frontLine);
        expect(g.player1.hand[0].instanceId).toBe("drawn");
    });
    it("interprets every registered card using legal automatic responses", () => {
        for (const definition of cards.filter((card) => card.type !== "AP")) {
            const g = game(),
                s = card("source", definition.abilities, definition);
            put(definition.type === "Event" ? g.player1.event : g.player1.frontLine, s);
            put(
                g.player1.energyLine,
                card("energy", [], { name: "Yuji Itadori", baseEnergyGeneration: 10 }),
            );
            put(g.player1.frontLine, card("nanami", [], { name: "Kento Nanami" }));
            put(g.player2.frontLine, card("opponent"));
            put(g.player2.hand, card("opponent-hand"));
            put(g.player1.deck, ...Array.from({ length: 10 }, (_, i) => card(`deck-${i}`)));
            put(g.player1.hand, card("hand"));
            put(
                g.player1.sideline,
                ...Array.from({ length: 8 }, (_, i) =>
                    card(`sideline-${i}`, [], { name: "Sukuna's Finger" }),
                ),
            );
            resolveCardEffects(g, "player1", s, "onPlay");
            for (let count = 0; runtime(g).pending; count++) {
                expect(count, definition.id).toBeLessThan(30);
                const prompt = runtime(g).pending!;
                const choice = prompt.arrange
                    ? { bottomInstanceIds: prompt.targetInstanceIds }
                    : prompt.status === "requiresTarget"
                      ? {
                            targetInstanceIds: prompt.targetInstanceIds?.slice(
                                0,
                                prompt.minimumTargets ?? 0,
                            ),
                        }
                      : prompt.minimumTargets !== undefined
                        ? {
                              options: prompt.choices
                                  ?.slice(0, prompt.minimumTargets)
                                  .map((c) => c.id),
                          }
                        : { option: prompt.choices?.[0].id };
                expect(
                    () => resumeAbilityResolution(g, prompt.choiceController!, choice),
                    definition.id,
                ).not.toThrow();
            }
        }
    });
});

describe("modifier and choice edge cases", () => {
    it("adds granted Impact after a continuous Impact value", () => {
        const { g, s } = source([
            {
                do: "act",
                target: { ref: "self" },
                action: { action: "keyword", k: "impact", v: 1, duration: "turn", add: true },
            },
        ]);
        s.card.abilities!.push({
            mods: [{ mod: "keyword", target: { ref: "self" }, k: "impact", v: 1 }],
        });
        resolveCardEffects(g, "player1", s, "onPlay");
        refreshContinuousEffects(g);
        expect(s.effectiveKeywords?.impact).toBe(2);
    });
    it("does not reactivate a continuous plays-active card on refresh", () => {
        const g = game(),
            s = card("source", [{ mods: [{ mod: "playsActive" }] }]);
        put(g.player1.hand, s);
        processGameAction(g, "player1", {
            type: "playCharacter",
            instanceId: "source",
            line: "frontLine",
        });
        expect(s.active).toBe(true);
        s.active = false;
        refreshContinuousEffects(g);
        expect(s.active).toBe(false);
    });
    it("handles an impossible selection group without leaving the game stuck", () => {
        const { g, s } = source([
            {
                do: "select",
                side: "self",
                zones: ["area"],
                min: 2,
                max: 2,
                groups: [{ onLine: "frontLine", other: true }, { onLine: "energyLine" }],
                prompt: "Choose a pair",
            },
            { do: "act", target: { ref: "selected" }, action: { action: "swapChosenPair" } },
        ]);
        expect(resolveCardEffects(g, "player1", s, "onPlay")[0].status).toBe("resolved");
        expect(runtime(g).pending).toBeUndefined();
    });
    it("keeps selections addressable by their saved name", () => {
        const { g, s } = source([
            {
                do: "select",
                side: "self",
                zones: ["frontLine"],
                min: 1,
                max: 1,
                prompt: "Choose",
                saveAs: "first",
            },
            {
                do: "select",
                side: "opponent",
                zones: ["frontLine"],
                min: 1,
                max: 1,
                prompt: "Choose again",
            },
            {
                do: "act",
                target: { ref: "saved", key: "first" },
                action: { action: "bp", n: 500, duration: "turn" },
            },
        ]);
        const opponent = card("opponent");
        put(g.player2.frontLine, opponent);
        resolveCardEffects(g, "player1", s, "onPlay");
        resumeAbilityResolution(g, "player1", { targetInstanceIds: ["source"] });
        resumeAbilityResolution(g, "player1", { targetInstanceIds: ["opponent"] });
        expect(s.bp).toBe(3500);
        expect(opponent.bp).toBe(3000);
    });
    it("allows the opponent to decide top or bottom after a target is selected", () => {
        const { g, s } = source([
            {
                do: "select",
                side: "opponent",
                zones: ["frontLine"],
                min: 1,
                max: 1,
                prompt: "Choose",
            },
            { do: "topOrBottom", chooser: "opponent" },
        ]);
        const target = card("target");
        put(g.player2.frontLine, target);
        put(g.player2.deck, card("deck"));
        resolveCardEffects(g, "player1", s, "onPlay");
        resumeAbilityResolution(g, "player1", { targetInstanceIds: ["target"] });
        expect(runtime(g).pending?.choiceController).toBe("player2");
        resumeAbilityResolution(g, "player2", { option: "bottom" });
        expect(g.player2.deck[0]).toBe(target);
    });
    it("resumes a requested phase transition automatically after its final choice", () => {
        const { g, s } = source([
            { do: "act", target: { ref: "self" }, action: { action: "sidelineAtEndOfMain" } },
        ]);
        s.card.abilities!.push({
            timing: "whenSidelined",
            steps: [{ do: "may", prompt: "Draw?", then: [{ do: "draw", n: 1 }] }],
        });
        resolveCardEffects(g, "player1", s, "onPlay");
        processGameAction(g, "player1", { type: "advancePhase" });
        processGameAction(g, "player1", { type: "resolveEffect", choice: { option: "no" } });
        expect(g.gamePhase).toBe("endFirstPlayer");
    });
    it("resolves Snipe as a battle against the chosen character without a blocking choice", () => {
        const g = game(),
            attacker = card("attacker", [], { booleanModifiers: new Set([Modifier.Snipe]) }),
            stronger = card("stronger", [], { baseBp: 6000 });
        put(g.player1.frontLine, attacker);
        put(g.player2.frontLine, stronger);
        g.gamePhase = "attackFirstPlayer";
        expect(
            processGameAction(g, "player1", {
                type: "attack",
                instanceId: "attacker",
                targetInstanceId: "stronger",
            }).ok,
        ).toBe(true);
        expect(g.player2.frontLine).toContain(stronger);
        expect(runtime(g).pending).toBeUndefined();
    });
    it("preserves the identities of underlying raid cards when the stack leaves the area", () => {
        const g = game(),
            base = card("base", [], { name: "Yuji Itadori" }),
            raider = card(
                "raider",
                [
                    {
                        timing: "onPlay",
                        steps: [
                            { do: "act", target: { ref: "self" }, action: { action: "toHand" } },
                        ],
                    },
                ],
                { raid: true, raidTarget: "Yuji Itadori" },
            );
        put(g.player1.energyLine, base);
        put(g.player1.hand, raider);
        processGameAction(g, "player1", {
            type: "playCard",
            instanceId: "raider",
            raidTargetId: "base",
        });
        resumeAbilityResolution(g, "player1", { option: "no" });
        expect(g.player1.sideline[0]).toBe(base);
        expect(g.player1.hand[0]).toBe(raider);
    });
});

describe("search and event payment regressions", () => {
    it("looking at zero cards does not inspect the entire deck", () => {
        const { g, s } = source([
            { do: "look", n: 0, pick: { max: 1, to: "hand" }, rest: "arrange" },
        ]);
        put(g.player1.deck, card("secret"));
        expect(resolveCardEffects(g, "player1", s, "onPlay")[0].status).toBe("resolved");
        expect(runtime(g).pending).toBeUndefined();
        expect(g.player1.hand).toHaveLength(0);
    });
    it("does not repeat a search when fewer than five cards remain", () => {
        const { g, s } = source([
            { do: "look", n: 5, pick: { max: 1, to: "hand" }, rest: "sideline" },
        ]);
        put(g.player1.deck, card("a"), card("b"));
        resolveCardEffects(g, "player1", s, "onPlay");
        expect(runtime(g).pending?.choiceCards).toHaveLength(2);
        resumeAbilityResolution(g, "player1", { targetInstanceIds: ["a"] });
        expect(g.player1.hand[0].instanceId).toBe("a");
        expect(g.player1.sideline[0].instanceId).toBe("b");
        expect(runtime(g).pending).toBeUndefined();
    });
    it("rejects Sukuna's Finger before paying AP when neither payment is possible", () => {
        const g = game(),
            definition = cards.find((card) => card.id === "JJK-1-063")!;
        const event = card("finger", definition.abilities, definition);
        put(g.player1.hand, event);
        put(g.player1.energyLine, card("energy"));
        put(g.player1.ap, card("ap", [], { type: "AP" }));
        const result = processGameAction(g, "player1", {
            type: "playCard",
            instanceId: event.instanceId,
        });
        expect(result.ok).toBe(false);
        expect(g.player1.hand).toContain(event);
        expect(g.player1.ap[0].active).toBe(true);
    });
    it("does not offer an unpaid Yuji option when only life can be paid", () => {
        const g = game(),
            definition = cards.find((card) => card.id === "JJK-1-063")!;
        const event = card("finger", definition.abilities, definition);
        put(g.player1.hand, event);
        put(g.player1.energyLine, card("energy"));
        put(g.player1.ap, card("ap", [], { type: "AP" }));
        put(g.player1.life, card("life"));
        put(g.player1.deck, card("drawn"));
        expect(
            processGameAction(g, "player1", { type: "playCard", instanceId: event.instanceId }).ok,
        ).toBe(true);
        expect(runtime(g).pending?.choices?.map((choice) => choice.id)).toEqual(["0"]);
        const rejected = processGameAction(structuredClone(g), "player1", {
            type: "resolveEffect",
            choice: { options: ["1"] },
        });
        expect(rejected.ok).toBe(false);
        expect(
            processGameAction(g, "player1", { type: "resolveEffect", choice: { options: ["0"] } })
                .ok,
        ).toBe(true);
        expect(g.player1.life).toHaveLength(0);
        expect(g.player1.hand[0].instanceId).toBe("drawn");
        expect(g.player1.ap[0].active).toBe(true);
    });
});

it("requires the active-Yuji payment when no life can be paid", () => {
    const g = game(),
        definition = cards.find((card) => card.id === "JJK-1-063")!;
    const event = card("finger", definition.abilities, definition),
        yuji = card("yuji", [], { name: "Yuji Itadori" });
    put(g.player1.hand, event);
    put(g.player1.energyLine, card("energy"));
    put(g.player1.frontLine, yuji);
    put(g.player1.ap, card("ap", [], { type: "AP" }));
    put(g.player1.deck, card("drawn"));
    expect(
        processGameAction(g, "player1", { type: "playCard", instanceId: event.instanceId }).ok,
    ).toBe(true);
    expect(runtime(g).pending?.choices?.map((choice) => choice.id)).toEqual(["1"]);
    resumeAbilityResolution(g, "player1", { options: ["1"] });
    expect(yuji.active).toBe(true);
    expect(g.player1.hand).toHaveLength(0);
    resumeAbilityResolution(g, "player1", { targetInstanceIds: ["yuji"] });
    expect(yuji.active).toBe(false);
    expect(g.player1.hand[0].instanceId).toBe("drawn");
});

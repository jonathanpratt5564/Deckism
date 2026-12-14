// npm test -- tests/engine/abilities/tokyoGhoul.test.ts

import { describe, expect, it } from "vitest";
import { cards } from "../../../shared/src/cards/index";
import { processGameAction } from "../../../engine/src/actionProcessor";
import {
    activateAbility, availableAbilities, canActivateAbility, moveWithEffects, playPrice,
    refreshContinuousEffects, resolveCardEffects, resumeAbilityResolution, runtime,
} from "../../../engine/src/effectResolver";
import { card, game, put } from "./abilityFixture";

describe("Tokyo Ghoul printed effects", () => {
    function printed(number: number) {
        const id = `TKG-1-${String(number).padStart(3, "0")}`;
        const definition = cards.find(definition => definition.id === id)!;
        expect(definition.implemented).toBe(true);
        return card(id, definition.abilities, definition);
    }

    it("registers every numbered TKG card and supplies a base BP for every character", () => {
        const numbered = cards.filter(card => /^TKG-1-\d{3}$/.test(card.id));
        expect(numbered).toHaveLength(113);
        for (const card of numbered) {
            expect(card.implemented, card.id).toBe(true);
            if (card.type === "Character") expect(card.baseBp, card.id).toBeTypeOf("number");
        }
    });

    it("offers Ghoul Restaurant only when Shu and two sideline cards are available", () => {
        const g = game(), restaurant = printed(60), first = printed(1), second = printed(2);
        const available = () => canActivateAbility(restaurant, 1, { game: g, controllerId: "player1", source: restaurant });
        put(g.player1.energyLine, restaurant);
        put(g.player1.frontLine, printed(49));
        expect(available()).toBe(false);
        put(g.player1.sideline, first);
        expect(available()).toBe(false);
        put(g.player1.sideline, second);
        expect(available()).toBe(true);
        put(g.player1.deck, printed(3), printed(4));
        activateAbility(g, "player1", restaurant, 1);
        resumeAbilityResolution(g, "player1", { targetInstanceIds: [first.instanceId, second.instanceId] });
        expect(g.player1.removal).toHaveLength(2);
        expect(g.player1.hand).toHaveLength(1);
        resumeAbilityResolution(g, "player1", { targetInstanceIds: [g.player1.hand[0].instanceId] });
        expect(g.player1.sideline).toHaveLength(1);
        expect(runtime(g).pending).toBeFalsy();
    });

    it("TKG-1-043 and 044 attach face down; 101 and 102 read the stack", () => {
        for (const number of [43, 44]) {
            const g = game(), rize = printed(number), ken = printed(number === 43 ? 101 : 102);
            ken.raided = true;
            put(g.player1.frontLine, ken);
            put(g.player1.sideline, rize);
            if (number === 43) resolveCardEffects(g, "player1", rize, "whenSidelined");
            else expect(processGameAction(g, "player1", { type: "activateAbility", instanceId: rize.instanceId, abilityIndex: 0 }).ok).toBe(true);
            resumeAbilityResolution(g, "player1", { targetInstanceIds: [ken.instanceId] });
            expect(ken.stackedInstances?.[0]).toBe(rize);
            expect(rize.faceUp).toBe(false);
            expect(g.player1.sideline).toHaveLength(0);
            expect(ken.effectiveKeywords?.nullifyImpact).toBe(true);
            if (number === 43) expect(ken.bp).toBe(ken.card.baseBp! + 1000);
            else {
                ken.active = false;
                activateAbility(g, "player1", ken, 2);
                expect(ken.active).toBe(true);
            }
            moveWithEffects(ken, g.player1.sideline, "top", { game: g, source: ken, controllerId: "player1" });
            expect(g.player1.sideline).toContain(rize);
            expect(rize.faceUp).toBe(true);
        }
    });

    it("TKG-1-026 copies an AP main, pays by discard and gains both buffs", () => {
        const g = game(), saiko = printed(26), donor = printed(25), payment = card("payment");
        put(g.player1.frontLine, saiko, donor);
        put(g.player1.hand, payment);
        activateAbility(g, "player1", saiko, 1);
        resumeAbilityResolution(g, "player1", { targetInstanceIds: [donor.instanceId] });
        expect(availableAbilities(saiko, g.turn)).toHaveLength(3);
        activateAbility(g, "player1", saiko, 2);
        resumeAbilityResolution(g, "player1", { option: "0" });
        resumeAbilityResolution(g, "player1", { targetInstanceIds: [payment.instanceId] });
        expect(g.player1.sideline).toContain(payment);
        expect(saiko.bp).toBe(saiko.card.baseBp! + 5000);
        expect(availableAbilities(saiko, g.turn + 1)).toHaveLength(2);
    });

    it("TKG-1-018 shares its limit across copies and waives a teammate's AP", () => {
        const g = game(), akira = printed(18), other = printed(18), ally = printed(25);
        other.instanceId += "-other";
        put(g.player1.energyLine, akira, other);
        put(g.player1.frontLine, ally);
        activateAbility(g, "player1", akira, 1);
        resumeAbilityResolution(g, "player1", { targetInstanceIds: [ally.instanceId] });
        expect(canActivateAbility(other, 1, { game: g, controllerId: "player1", source: other })).toBe(false);
        activateAbility(g, "player1", ally, 0);
        expect(ally.bp).toBe(ally.card.baseBp! + 3000);
    });

    it("TKG-1-042 gives the opponent the seven-card payment choice before removal", () => {
        const g = game(), raider = printed(42), target = card("victim");
        raider.raided = true;
        put(g.player1.frontLine, raider);
        put(g.player2.frontLine, target);
        for (let i = 0; i < 7; i++) put(g.player2.sideline, card("cost" + i));
        resolveCardEffects(g, "player1", raider, "whenAttacking");
        expect(runtime(g).pending?.choiceController).toBe("player2");
        expect(() => resumeAbilityResolution(g, "player2", { targetInstanceIds: ["cost0"] })).toThrow();
        expect(g.player2.removal).toHaveLength(0);
        resumeAbilityResolution(g, "player2", { option: "skip" });
        resumeAbilityResolution(g, "player1", { targetInstanceIds: ["victim"] });
        expect(g.player2.sideline).toContain(target);
    });

    it("TKG-1-052 removes equal pairs and debuffs the originally selected character", () => {
        const g = game(), shu = printed(52), target = card("victim", [], { baseBp: 5000 });
        shu.raided = true;
        put(g.player1.frontLine, shu);
        put(g.player2.frontLine, target);
        put(g.player1.sideline, card("character"), card("event", [], { type: "Event" }));
        resolveCardEffects(g, "player1", shu, "onPlay");
        resumeAbilityResolution(g, "player1", { targetInstanceIds: ["victim"] });
        expect(() => resumeAbilityResolution(g, "player1", { targetInstanceIds: ["event"] })).toThrow();
        resumeAbilityResolution(g, "player1", { targetInstanceIds: ["character", "event"] });
        expect(g.player1.removal).toHaveLength(2);
        expect(target.bp).toBe(3000);
    });

    it("TKG-1-016 locks normal hand plays and TKG-1-111 can still deploy from hand", () => {
        const g = game(), haise = printed(16), second = printed(111), ally = printed(25);
        haise.raided = second.raided = true;
        haise.playedTurn = g.turn;
        put(g.player1.frontLine, haise, second);
        put(g.player1.hand, ally);
        const ap = card("AP"); ap.active = false;
        put(g.player1.ap, ap);
        activateAbility(g, "player1", haise, 1);
        expect(ap.active).toBe(true);
        expect(processGameAction(g, "player1", { type: "playCard", instanceId: ally.instanceId, line: "frontLine" }).ok).toBe(false);
        activateAbility(g, "player1", second, 1);
        resumeAbilityResolution(g, "player1", { targetInstanceIds: [ally.instanceId] });
        resumeAbilityResolution(g, "player1", { option: "1" });
        expect(g.player1.energyLine).toContain(ally);
        expect(ally.active).toBe(false);
    });

    it.each([29, 99])("TKG event %i discounts its AP with its named ally", number => {
        const g = game(), source = printed(number);
        put(g.player1.hand, source);
        put(g.player1.frontLine, printed(number === 29 ? 2 : 101));
        refreshContinuousEffects(g);
        expect(source.apCost).toBe(source.card.baseAp! - 1);
    });

    it("TKG-1-063 discounts the next qualifying Kaneki and 089 discounts only raid", () => {
        const g = game(), event = printed(63), ken = printed(42), juzo = printed(89);
        put(g.player1.hand, ken, juzo);
        put(g.player1.event, event);
        resolveCardEffects(g, "player1", event, "onPlay");
        for (let i = 0; i < 8; i++) put(i < 4 ? g.player1.frontLine : g.player1.energyLine, card("ccg" + i, [], { traits: ["CCG"] }));
        refreshContinuousEffects(g);
        expect(playPrice(g, "player1", ken, false).ap).toBe(ken.card.baseAp! - 1);
        expect(playPrice(g, "player1", juzo, false).ap).toBe(juzo.card.baseAp);
        expect(playPrice(g, "player1", juzo, true).ap).toBe(juzo.card.baseAp! - 1);
    });

    it("TKG-1-004 charges for opposing selection before resolving the effect", () => {
        const g = game(), arima = printed(4), event = printed(109), payment = card("payment");
        arima.raided = true;
        put(g.player2.frontLine, arima);
        put(g.player1.frontLine, printed(46));
        put(g.player1.hand, payment);
        put(g.player1.event, event);
        resolveCardEffects(g, "player2", arima, "onPlay");
        resolveCardEffects(g, "player1", event, "onPlay");
        resumeAbilityResolution(g, "player1", { targetInstanceIds: [arima.instanceId] });
        expect(g.player2.frontLine).toContain(arima);
        resumeAbilityResolution(g, "player1", { targetInstanceIds: [payment.instanceId] });
        expect(g.player2.sideline).toContain(arima);
        expect(g.player1.sideline).toContain(payment);
    });

    it("TKG-1-021 can clear a full line and move without swapping", () => {
        const g = game(), ginshi = printed(21);
        put(g.player1.frontLine, ginshi);
        put(g.player1.ap, card("AP"));
        for (let i = 0; i < 4; i++) put(g.player1.energyLine, card("ally" + i));
        activateAbility(g, "player1", ginshi, 1);
        resumeAbilityResolution(g, "player1", { option: "skip" });
        resumeAbilityResolution(g, "player1", { targetInstanceIds: ["ally1"] });
        expect(g.player1.removal[0].instanceId).toBe("ally1");
        expect(g.player1.energyLine).toContain(ginshi);
        expect(g.player1.energyLine).toHaveLength(4);
    });

    it("TKG-1-030 uses generated energy to deploy Hanbei; 075 uses the low-life limit", () => {
        for (const number of [30, 75]) {
            const g = game(), source = printed(number), ally = printed(number === 30 ? 1 : 25);
            ally.card.baseEnergyRequired = 3;
            ally.card.color = number === 30 ? "Yellow" : "Red";
            put(g.player1.energyLine, card("generator", [], { baseEnergyGeneration: 3 }));
            put(number === 30 ? g.player1.sideline : g.player1.hand, ally);
            source.raided = true;
            put(number === 30 ? g.player1.event : g.player1.sideline, source);
            refreshContinuousEffects(g);
            resolveCardEffects(g, "player1", source, number === 30 ? "onPlay" : "whenSidelined");
            if (number === 30) resumeAbilityResolution(g, "player1", { option: "0" });
            resumeAbilityResolution(g, "player1", { targetInstanceIds: [ally.instanceId] });
            resumeAbilityResolution(g, "player1", { option: "0" });
            expect(g.player1.frontLine).toContain(ally);
            expect(ally.active).toBe(false);
        }
    });

    it.each([34, 37])("TKG card %i sidelines first and orders only the remaining cards", number => {
        const g = game(), source = printed(number), keep = printed(42);
        put(g.player1.frontLine, source);
        put(g.player1.deck, card("bottom"), keep, card("mill"), card("top"));
        resolveCardEffects(g, "player1", source, "onPlay");
        resumeAbilityResolution(g, "player1", { targetInstanceIds: ["mill"] });
        if (number === 37) resumeAbilityResolution(g, "player1", { targetInstanceIds: [keep.instanceId] });
        const ids = runtime(g).pending!.targetInstanceIds!;
        resumeAbilityResolution(g, "player1", { [number === 34 ? "topInstanceIds" : "bottomInstanceIds"]: ids });
        expect(g.player1.sideline.map(c => c.instanceId)).toContain("mill");
        if (number === 37) {
            expect(g.player1.hand).toContain(keep);
            resumeAbilityResolution(g, "player1", { targetInstanceIds: [keep.instanceId] });
        } else expect(g.player1.deck.at(-1)?.instanceId).toBe(ids[0]);
    });

    it("TKG-1-041 forces the first block, TKG-1-078 buffs before battle, and 027 draws on a CCG win", () => {
        const g = game(), ken = printed(41), defender = printed(78), headquarters = printed(27);
        ken.card.traits = ["CCG"];
        put(g.player1.frontLine, ken);
        put(g.player1.energyLine, headquarters);
        put(g.player1.deck, card("prize"));
        put(g.player2.frontLine, defender);
        put(g.player2.life, card("life"));
        resolveCardEffects(g, "player1", ken, "onPlay");
        const order = runtime(g).pending;
        if (order) resumeAbilityResolution(g, "player1", { option: order.choices![0].id });
        g.gamePhase = "attackFirstPlayer";
        expect(processGameAction(g, "player1", { type: "attack", instanceId: ken.instanceId }).ok).toBe(true);
        expect(runtime(g).pending?.minimumTargets).toBe(1);
        expect(() => resumeAbilityResolution(g, "player2", { option: "skip" })).toThrow();
        resumeAbilityResolution(g, "player2", { targetInstanceIds: [defender.instanceId] });
        expect(g.player2.sideline).toContain(defender);
        expect(ken.active).toBe(true);
        expect(g.player1.hand[0].instanceId).toBe("prize");
    });

    it.each([47, 104])("TKG card %i gains Double Attack after resting Ken Kaneki", number => {
        const g = game(), source = printed(number), ken = printed(69);
        source.raided = true;
        put(g.player1.frontLine, source, ken);
        put(g.player2.life, card("life1"), card("life2"), card("life3"));
        activateAbility(g, "player1", source, 1);
        resumeAbilityResolution(g, "player1", { targetInstanceIds: [ken.instanceId] });
        expect(ken.active).toBe(false);
        g.gamePhase = "attackFirstPlayer";
        for (const first of [true, false]) {
            expect(processGameAction(g, "player1", { type: "attack", instanceId: source.instanceId }).ok).toBe(true);
            expect(source.active).toBe(first);
        }
    });

    it("TKG-1-051 removes two other copies to return itself to hand", () => {
        const g = game(), shu = printed(51);
        put(g.player1.sideline, shu, card("one", [], { name: shu.card.name }), card("two", [], { name: shu.card.name }));
        resolveCardEffects(g, "player1", shu, "whenSidelined");
        resumeAbilityResolution(g, "player1", { option: "yes" });
        expect(runtime(g).pending?.targetInstanceIds).toEqual(["one", "two"]);
        resumeAbilityResolution(g, "player1", { targetInstanceIds: ["one", "two"] });
        expect(g.player1.hand).toContain(shu);
        expect(g.player1.removal).toHaveLength(2);
    });

    it("TKG-1-064 allows only one use of the named event per turn", () => {
        const g = game(), first = printed(64), second = printed(64);
        second.instanceId += "-other";
        for (const event of [first, second]) { event.card.baseAp = 0; event.card.baseEnergyRequired = 0; }
        put(g.player1.hand, first, second);
        put(g.player1.deck, card("draw"));
        expect(processGameAction(g, "player1", { type: "playCard", instanceId: first.instanceId }).ok).toBe(true);
        expect(processGameAction(g, "player1", { type: "playCard", instanceId: second.instanceId }).ok).toBe(false);
        expect(g.player1.hand).toContain(second);
    });

    it("TKG-1-066 restricts the target when the face-down discount pays for the event", () => {
        const g = game(), event = printed(66), target = card("under"), plain = card("plain");
        const base = card("base"); base.faceUp = false;
        target.stackedInstances = [base];
        event.card.baseAp = 0;
        put(g.player1.energyLine, card("energy", [], { baseEnergyGeneration: event.card.baseEnergyRequired! - 2 }));
        put(g.player1.hand, event);
        put(g.player2.frontLine, target, plain);
        expect(processGameAction(g, "player1", { type: "playCard", instanceId: event.instanceId }).ok).toBe(true);
        expect(runtime(g).pending?.targetInstanceIds).toEqual(["under"]);
        resumeAbilityResolution(g, "player1", { targetInstanceIds: ["under"] });
        expect(g.player2.sideline).toContain(target);
    });

    it.each([70, 71, 79])("TKG card %i takes life into hand without triggering it", number => {
        const g = game(), source = printed(number), life = printed(1);
        put(g.player1.life, life);
        source.raided = true;
        put(number === 79 ? g.player1.sideline : g.player1.frontLine, source);
        if (number === 70) activateAbility(g, "player1", source, 0);
        else {
            resolveCardEffects(g, "player1", source, number === 71 ? "opponentAttackEnd" : "whenSidelined");
            resumeAbilityResolution(g, "player1", { option: number === 71 ? "0" : "1" });
            if (number === 79) resumeAbilityResolution(g, "player1", { option: "0" });
        }
        expect(g.player1.hand).toContain(life);
        expect(g.player1.life).toHaveLength(0);
        expect(runtime(g).pending).toBeUndefined();
        if (number === 70) expect(source.bp).toBe(source.card.baseBp! + 1000);
        if (number === 79) expect(g.player1.frontLine).toContain(source);
    });

    it("TKG-1-095 and 094 discard as a cost and remember who rested Kotaro Amon", () => {
        const g = game(), site = printed(95), officer = printed(94), amon = printed(82);
        put(g.player1.energyLine, site, officer);
        put(g.player1.frontLine, amon);
        put(g.player1.hand, card("first"), card("second"));
        activateAbility(g, "player1", site, 1);
        resumeAbilityResolution(g, "player1", { targetInstanceIds: ["first"] });
        resumeAbilityResolution(g, "player1", { targetInstanceIds: [amon.instanceId] });
        expect(amon.bp).toBe(amon.card.baseBp! + 1500);
        activateAbility(g, "player1", amon, 1);
        resumeAbilityResolution(g, "player1", { option: "skip" });
        activateAbility(g, "player1", officer, 1);
        resumeAbilityResolution(g, "player1", { targetInstanceIds: ["second"] });
        resumeAbilityResolution(g, "player1", { targetInstanceIds: [amon.instanceId] });
        expect(amon.active).toBe(true);
        expect(g.player1.sideline).toHaveLength(2);
    });

    it("TKG-1-071 receives its end-of-attack choice even when the attacker has no characters", () => {
        const g = game(), ken = printed(71);
        ken.raided = true;
        put(g.player2.frontLine, ken);
        put(g.player2.life, card("life"));
        expect(processGameAction(g, "player1", { type: "advancePhase" }).ok).toBe(true);
        expect(g.gamePhase).toBe("attackFirstPlayer");
        expect(processGameAction(g, "player1", { type: "advancePhase" }).ok).toBe(true);
        expect(runtime(g).pending?.choiceController).toBe("player2");
        expect(processGameAction(g, "player2", { type: "resolveEffect", choice: { option: "0" } }).ok).toBe(true);
        expect(g.gamePhase).toBe("endFirstPlayer");
        expect(g.player2.hand[0].instanceId).toBe("life");
    });

    it("TKG-1-021 can use Step to move from front to energy during movement", () => {
        const g = game(), ginshi = printed(21);
        g.gamePhase = "moveFirstPlayer";
        put(g.player1.frontLine, ginshi);
        expect(processGameAction(g, "player1", { type: "moveToEnergy", instanceId: ginshi.instanceId }).ok).toBe(true);
        expect(g.player1.energyLine).toContain(ginshi);
    });

    it("TKG-1-025 spends one face-up AP, gains 3000 BP, and cannot repeat", () => {
        const g = game(), source = printed(25), ap = card("AP");
        put(g.player1.frontLine, source);
        put(g.player1.ap, ap);
        const context = { game: g, source, controllerId: "player1" as const };
        ap.faceUp = false;
        expect(canActivateAbility(source, 0, context)).toBe(false);
        ap.faceUp = true;
        activateAbility(g, "player1", source, 0);
        expect(ap.active).toBe(false);
        expect(source.bp).toBe(source.card.baseBp! + 3000);
        expect(canActivateAbility(source, 0, context)).toBe(false);
    });

    it("TKG-1-040 counts distinct required energy values in the sideline", () => {
        const g = game(), source = printed(40);
        put(g.player1.frontLine, source);
        for (const [i, energy] of [0, 1, 2, 3, 3].entries())
            put(g.player1.sideline, card(String(i), [], { baseEnergyRequired: energy }));
        refreshContinuousEffects(g);
        expect(source.effectiveKeywords?.damage).not.toBe(2);
        put(g.player1.sideline, card("fifth energy value", [], { baseEnergyRequired: 4 }));
        refreshContinuousEffects(g);
        expect(source.effectiveKeywords?.damage).toBe(2);
    });

    it("TKG-1-003 keeps generating energy after the opponent's last character is sidelined", () => {
        const g = game(), source = printed(3), target = card("target");
        put(g.player1.energyLine, source);
        put(g.player2.frontLine, target);
        moveWithEffects(target, g.player2.sideline, "top", { game: g, controllerId: "player1", source });
        refreshContinuousEffects(g);
        expect(source.energyGeneration).toBe(source.card.baseEnergyGeneration! + 1);
        g.turn++;
        refreshContinuousEffects(g);
        expect(source.energyGeneration).toBe(source.card.baseEnergyGeneration);
    });
});

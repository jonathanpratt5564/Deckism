import { describe, expect, it } from "vitest";
import { cards, cardsById, isCardPlayable } from "../../../shared/src/cards/index";
import { getCardCopyLimit } from "../../../shared/src/deck";
import type { CardInstance } from "../../../shared/src/card";
import type { EffectChoice } from "../../../shared/src/effectTypes";
import { activateAbility, moveWithEffects, queueTriggeredAbilities, refreshContinuousEffects,
    resolveCardEffects, resolveAbilityQueue, resumeAbilityResolution, runtime } from "../../../engine/src/effectResolver";
import { processGameAction } from "../../../engine/src/actionProcessor";
import { getLegalGameActions } from "../../../engine/src/legalActions";
import { raid } from "../../../engine/src/gameActions";
import { card, game, put } from "./abilityFixture";

type Game = ReturnType<typeof game>;
function sl(n: number, id?: string) {
    const c = cardsById["SLG-1-" + String(n).padStart(3, "0")];
    return card(id ?? c.id, c.abilities, c);
}
function onPlay(g: Game, source: CardInstance) {
    put(source.card.type === "Event" ? g.player1.event : g.player1.frontLine, source);
    refreshContinuousEffects(g);
    resolveCardEffects(g, "player1", source, "onPlay");
}
function main(g: Game, source: CardInstance, index = 0) {
    refreshContinuousEffects(g);
    activateAbility(g, "player1", source, index);
}
function pick(g: Game, ...targets: CardInstance[]) {
    resumeAbilityResolution(g, "player1", { targetInstanceIds: targets.map(c => c.instanceId) });
}
function choose(g: Game, option: string) {
    resumeAbilityResolution(g, "player1", { option });
}
function under(host: CardInstance, ...hidden: CardInstance[]) {
    hidden.forEach(c => { c.faceUp = false; c.location = []; });
    host.stackedInstances = [...(host.stackedInstances ?? []), ...hidden];
    host.cardStack = host.stackedInstances.map(c => c.card);
}
function fill(n: number) {
    return Array.from({ length: n }, (_, i) => card("filler" + i));
}

describe("Solo Leveling", () => {
    it("registers all cards, printed statistics, triggers and exceptional copy limits", () => {
        const set = cards.filter(c => c.id.startsWith("SLG-"));
        expect(set).toHaveLength(93);
        expect(set.filter(c => c.type === "AP")).toHaveLength(13);
        for (const c of set) {
            expect(isCardPlayable(c), c.id).toBe(true);
            if (c.type === "Character") expect(c.baseBp, c.id).toBeGreaterThan(0);
            if (c.trigger) expect(c.abilities?.some(a => a.timing === "trigger"), c.id).toBe(true);
            if (c.abilityText && !c.booleanModifiers.size && !c.numericModifiers.size)
                expect(c.abilities?.some(a => a.timing !== "trigger"), c.id).toBe(true);
        }
        expect(getCardCopyLimit("SLG-1-030")).toBe(12);
        expect(getCardCopyLimit("SLG-1-035")).toBe(2);
        expect(getCardCopyLimit("SLG-1-029")).toBe(4);
    });

    it.each([0, 4, 5, 9, 10, 19, 20, 21])("snapshots Jinwoo's attack at %i sideline cards", n => {
        const g = game(), jin = sl(21);
        put(g.player1.sideline, ...fill(n));
        put(g.player1.frontLine, jin);
        refreshContinuousEffects(g);
        resolveCardEffects(g, "player1", jin, "whenAttacking");
        const expected = 4000 + Math.floor(n / 5) * 500;
        expect(jin.bp).toBe(expected);
        expect(!!jin.effectiveKeywords?.impact).toBe(n >= 20);
        put(g.player1.sideline, card("later"));
        refreshContinuousEffects(g);
        expect(jin.bp).toBe(expected);
    });

    it.each([3, 4])("checks Cha's energy at %i after recovery by Jinwoo", n => {
        const g = game(), jin = sl(21), cha = sl(11);
        put(g.player1.frontLine, jin);
        put(g.player1.energyLine, card("energy", [], { baseEnergyGeneration: n }));
        put(g.player1.sideline, cha, ...fill(20));
        refreshContinuousEffects(g);
        resolveCardEffects(g, "player1", jin, "whenAttacksAndWins");
        pick(g, cha);
        if (n < 4) {
            expect(g.player1.hand).toContain(cha);
            expect(runtime(g).pending).toBeUndefined();
        } else {
            choose(g, "yes");
            choose(g, "frontLine");
            choose(g, "no");
            expect(g.player1.frontLine).toContain(cha);
            expect(cha.active).toBe(true);
        }
    });

    it("plays a recovered Cha resting for an event and triggers Woo's BP change", () => {
        const g = game(), woo = sl(4), cha = sl(11);
        put(g.player1.frontLine, woo);
        put(g.player1.energyLine, card("gen", [], { baseEnergyGeneration: 4 }));
        put(g.player1.sideline, cha);
        put(g.player1.deck, sl(2));
        onPlay(g, sl(37));
        pick(g, cha);
        choose(g, "yes");
        choose(g, "energyLine");
        choose(g, "no");
        expect(g.player1.energyLine).toContain(cha);
        expect(cha.active).toBe(false);
        expect(woo.bp).toBe(4000);
    });

    it("keeps Park on the energy line after recovery", () => {
        const g = game(), park = sl(14);
        put(g.player1.sideline, park);
        put(g.player1.deck, sl(2), sl(3));
        onPlay(g, sl(37));
        pick(g, park);
        choose(g, "yes");
        expect(g.player1.energyLine).toContain(park);
        expect(park.active).toBe(false);
        expect(g.player1.sideline.map(c => c.card.id)).toContain("SLG-1-002");
        g.gamePhase = "moveFirstPlayer";
        expect(getLegalGameActions(g, "player1").moves).not.toContain(park.instanceId);
    });

    it("recovers Jinwoo from the sideline only for a Shadow Army discard", () => {
        const g = game(), jin = sl(19), shadow = sl(30);
        put(g.player1.sideline, jin);
        put(g.player1.hand, sl(5));
        expect(() => main(g, jin)).toThrow();
        put(g.player1.hand, shadow);
        main(g, jin);
        expect(runtime(g).pending?.targetInstanceIds).toEqual([shadow.instanceId]);
        pick(g, shadow);
        expect(g.player1.hand).toContain(jin);
        expect(g.player1.sideline).toEqual([shadow]);
    });

    it("discounts Jinwoo outside the field and sideline only", () => {
        const g = game(), hand = sl(22, "hand"), bin = sl(22, "bin"), deck = sl(22, "deck");
        put(g.player1.hand, hand);
        put(g.player1.deck, deck);
        put(g.player1.sideline, bin);
        put(g.player1.frontLine, sl(28), sl(30));
        put(g.player1.energyLine, sl(35));
        refreshContinuousEffects(g);
        expect([hand.energyRequired, deck.energyRequired, bin.energyRequired]).toEqual([9, 9, 12]);
    });

    it("tracks Kaisel support modes by name across copies", () => {
        const g = game(), first = sl(29), second = sl(29, "second"), attacker = sl(30);
        put(g.player1.frontLine, first, second, attacker);
        runtime(g).combat = { stage: "effects", attackerId: attacker.instanceId, controllerId: "player1",
            defenderId: "player2", damageRemaining: 0 };
        const support = (source: CardInstance) => {
            queueTriggeredAbilities(g, "player1", source, "allyAttacking", attacker);
            resolveAbilityQueue(g);
        };
        support(first);
        choose(g, "0");
        put(g.player2.life, sl(16), sl(17));
        pick(g, attacker);
        expect(first.active).toBe(false);
        expect(attacker.effectiveKeywords?.cannotBeBlockedBy4000).toBe(true);
        support(second);
        expect(runtime(g).pending?.choices?.map(c => c.id)).toEqual(["1", "skip"]);
        choose(g, "skip");
        expect(second.active).toBe(true);
    });

    it("plays two resting Shadows on separate lines without duplicating cards", () => {
        const g = game(), a = sl(30), b = sl(30, "other");
        put(g.player1.sideline, a, b);
        onPlay(g, sl(39));
        choose(g, "1");
        pick(g, a, b);
        choose(g, "frontLine");
        choose(g, "energyLine");
        expect(g.player1.frontLine).toContain(a);
        expect(g.player1.energyLine).toContain(b);
        expect([a.active, b.active]).toEqual([false, false]);
        expect(g.player1.sideline.map(c => c.card.id)).toEqual(["SLG-1-039"]);
    });

    it("uses Elixir from the sideline, pays AP and removes the event", () => {
        const g = game(), castle = sl(34), elixir = sl(37), cost = sl(15);
        put(g.player1.energyLine, castle, card("energy", [], { baseEnergyGeneration: 4 }));
        put(g.player1.sideline, elixir, ...fill(19));
        put(g.player1.hand, cost);
        put(g.player1.deck, sl(2));
        put(g.player1.ap, card("ap", [], { type: "AP" }));
        main(g, castle, 2);
        pick(g, cost);
        pick(g, elixir);
        pick(g, cost);
        expect(g.player1.removal).toContain(elixir);
        expect(g.player1.hand).toHaveLength(2);
        expect(g.player1.ap[0].active).toBe(false);
    });

    it("Jinah stores the deck top under the selected Jinwoo and increases direct damage", () => {
        const g = game(), jin = sl(45), jinah = sl(44), top = sl(50);
        put(g.player1.frontLine, jinah, jin);
        put(g.player1.deck, top);
        main(g, jinah, 1);
        pick(g, jin);
        choose(g, "yes");
        expect(jin.stackedInstances).toEqual([top]);
        expect(top.faceUp).toBe(false);
        expect(jin.effectiveKeywords?.damage).toBe(2);
    });

    it("spends a face-down card from a different host for Daily Quest", () => {
        const g = game(), quest = sl(75), ally = sl(45), hidden = sl(3), cost = sl(50), jin = sl(15);
        put(g.player1.frontLine, ally);
        put(g.player1.energyLine, quest);
        put(g.player1.hand, cost);
        put(g.player1.sideline, jin);
        under(ally, hidden);
        main(g, quest, 1);
        pick(g, cost);
        pick(g, hidden);
        pick(g, jin);
        expect(ally.stackedInstances).toBeUndefined();
        expect(g.player1.hand).toEqual([jin]);
        expect(g.player1.sideline).toEqual([cost, hidden]);
    });

    it.each([47, 48])("replaces Raid %i at attack phase end and resolves the new on-play", n => {
        const g = game(), base = sl(45), old = sl(n), next = sl(n+1), site = sl(75), target = sl(10);
        put(g.player1.frontLine, base);
        put(g.player1.energyLine, site);
        put(g.player2.frontLine, target);
        put(g.player1.hand, old);
        put(g.player1.deck, sl(30), sl(31), sl(32));
        raid(g, "player1", old, base);
        put(g.player1.hand, next);
        old.active = false;
        const hidden = fill(n-45);
        under(old, hidden[0]);
        under(site, ...hidden.slice(1));
        g.gamePhase = "attackFirstPlayer";
        const reply = (choice: EffectChoice) => {
            const result = processGameAction(g, "player1", { type: "resolveEffect", choice });
            expect(result.ok, result.error).toBe(true);
        };
        expect(processGameAction(g,"player1",{ type:"advancePhase" }).ok).toBe(true);
        reply({ option: "yes" });
        expect(runtime(g).pending?.targetInstanceIds).not.toContain(base.instanceId);
        reply({ targetInstanceIds: hidden.map(c => c.instanceId) });
        expect(g.player1.frontLine[0]).toBe(base);
        expect(base.active).toBe(false);
        reply({ targetInstanceIds: [next.instanceId] });
        if (n === 48) reply({ targetInstanceIds: [target.instanceId] });
        expect(g.player1.frontLine[0]).toBe(next);
        expect(next.stackedInstances).toEqual([base]);
        expect(next.active).toBe(true);
        expect(g.player1.sideline).toContain(old);
        expect(g.gamePhase.startsWith("attack")).toBe(false);
        if (n === 48) expect(g.player2.sideline).toContain(target);
        else expect(g.player1.deck.length).toBe(1);
    });

    it("preserves the base and leftover hidden cards when declining the next Raid", () => {
        const g = game(), base = sl(45), host = sl(47), extras = fill(3);
        put(g.player1.frontLine, base);
        put(g.player1.hand, host, sl(48));
        put(g.player1.deck, sl(2));
        raid(g,"player1",host,base);
        under(host,...extras);
        host.active = false;
        resolveCardEffects(g,"player1",host,"attackPhaseEnd");
        choose(g,"yes");
        pick(g,extras[0],extras[2]);
        pick(g);
        expect(g.player1.frontLine[0]).toBe(base);
        expect(base.active).toBe(false);
        expect(base.stackedInstances).toEqual([extras[1]]);
        expect(g.player1.sideline).toEqual([extras[0],extras[2],host]);
    });

    it("prevents leveling without enough face-down cards", () => {
        const g = game(), base = sl(45), host = sl(48);
        put(g.player1.frontLine, base);
        put(g.player1.hand, host);
        raid(g,"player1",host,base);
        under(host,...fill(2));
        resolveCardEffects(g,"player1",host,"attackPhaseEnd");
        expect(runtime(g).pending).toBeUndefined();
        expect(g.player1.frontLine[0]).toBe(host);
    });

    it("does not count the discard cost toward the Castle's twenty-card threshold", () => {
        const g = game(), castle = sl(34);
        put(g.player1.energyLine, castle);
        put(g.player1.sideline, sl(37), ...fill(18));
        put(g.player1.hand, sl(15));
        expect(() => main(g, castle, 2)).toThrow();
        expect(castle.active).toBe(true);
    });

    it("allows Lee to Raid with the card discarded to pay her cost", () => {
        const g = game(), base = sl(45), next = sl(47);
        put(g.player1.frontLine, base);
        put(g.player1.hand, next);
        put(g.player1.ap, card("ap", [], { type: "AP" }));
        put(g.player1.deck, sl(15));
        onPlay(g, sl(51));
        choose(g, "1");
        choose(g, "yes");
        pick(g, next);
        pick(g, next);
        pick(g, base);
        expect(next.stackedInstances).toEqual([base]);
        expect(next.active).toBe(true);
        expect(g.player1.hand[0].card.id).toBe("SLG-1-015");
        expect(g.player1.ap[0].active).toBe(false);
    });

    it("puts a chosen hand card underneath after drawing on attack", () => {
        const g = game(), host = sl(49), chosen = sl(58), drawn = sl(57);
        put(g.player1.frontLine, host);
        put(g.player1.hand, chosen);
        put(g.player1.deck, drawn);
        refreshContinuousEffects(g);
        resolveCardEffects(g, "player1", host, "whenAttacking");
        pick(g, chosen);
        expect(host.bp).toBe(4500);
        expect(host.stackedInstances).toEqual([chosen]);
        expect(chosen.faceUp).toBe(false);
        expect(g.player1.hand).toEqual([drawn]);
        expect(g.player1.sideline).toHaveLength(0);
    });

    it("applies Cha's ready to frozen characters only and consumes the freeze", () => {
        const g = game(), cha = sl(58), other = sl(57), cost = sl(56);
        put(g.player1.frontLine, cha, other);
        put(g.player1.hand, cost);
        other.active = cha.active = false;
        other.frozen = true;
        resolveCardEffects(g, "player1", cha, "whenAttacking");
        choose(g, "yes");
        pick(g, cost);
        expect(runtime(g).pending?.targetInstanceIds).toEqual([other.instanceId]);
        pick(g, other);
        expect(cha.active).toBe(true);
        expect(other.active).toBe(false);
        expect(other.frozen).toBe(false);
    });

    it.each([4, 5])("counts Monarch's Domain as a Shadow for the %i-card bonus", n => {
        const g = game(), site = sl(35), ally = sl(30);
        put(g.player1.energyLine, site, sl(31));
        put(g.player1.frontLine, ally, sl(27));
        if (n === 5) put(g.player1.frontLine, sl(28));
        main(g, site, 1);
        expect(ally.bp).toBe(n === 5 ? 2500 : 2000);
    });

    it("forces a block on later attacks too", () => {
        const g = game(), jin = sl(21), blocker = sl(23);
        put(g.player2.frontLine, blocker);
        onPlay(g, jin);
        jin.attacksThisTurn = 1;
        g.gamePhase = "attackFirstPlayer";
        expect(processGameAction(g,"player1",{type:"attack",instanceId:jin.instanceId}).ok).toBe(true);
        resolveAbilityQueue(g);
        expect(runtime(g).pending?.minimumTargets).toBe(1);
        expect(runtime(g).pending?.optional).toBe(false);
    });

    it("does not allow a Shadow Army site to be played by Shadow Exchange", () => {
        const g = game(), soldier = sl(30);
        put(g.player1.sideline, sl(35), soldier);
        onPlay(g, sl(39));
        choose(g, "0");
        expect(runtime(g).pending?.targetInstanceIds).toEqual([soldier.instanceId]);
        pick(g,soldier);
        choose(g,"frontLine");
        expect(soldier.active).toBe(true);
    });

    it("readies a Shadow Army site without treating it as a low-BP character", () => {
        const g = game(), site = sl(35), iron = sl(27), jin = sl(22);
        site.active = false;
        put(g.player1.energyLine, site);
        put(g.player1.frontLine, iron);
        onPlay(g, jin);
        expect(iron.bp).toBe(3000);
        pick(g);
        expect(runtime(g).pending?.targetInstanceIds).toEqual([site.instanceId]);
        pick(g, site);
        expect(site.active).toBe(true);
        expect(jin.effectiveKeywords?.snipe).toBe(true);
    });

    it.each([false, true])("applies the next-turn AP tax to site effects with AP available = %s", available => {
        const g = game(), hunter = sl(65), free = sl(55);
        put(g.player1.frontLine, hunter, free);
        onPlay(g, sl(70));
        pick(g, hunter);
        const site = card("site", [{ timing: "main", steps: [
            { do: "select", side: "opponent", zones: ["frontLine"], min: 0, max: 1, prompt: "Choose" },
        ] }], { type: "Field" });
        put(g.player2.energyLine, site);
        if (available) put(g.player2.ap, card("ap", [], { type: "AP" }));
        g.activePlayer = "player2";
        g.gamePhase = "mainSecondPlayer";
        g.turn++;
        refreshContinuousEffects(g);
        activateAbility(g,"player2",site,0);
        expect(runtime(g).pending?.targetInstanceIds?.includes(hunter.instanceId)).toBe(available);
        if (available) {
            resumeAbilityResolution(g,"player2",{targetInstanceIds:[hunter.instanceId]});
            expect(g.player2.ap[0].active).toBe(false);
        }
    });

    it("triggers Goto only when a non-Japanese Jeju ally is sidelined", () => {
        const g = game(), goto = sl(73), ally = sl(55), hunter = sl(65);
        put(g.player1.frontLine, goto, ally, hunter);
        const lose = (c: CardInstance) => {
            moveWithEffects(c,g.player1.sideline,"top",{game:g,source:c,controllerId:"player1"});
            resolveAbilityQueue(g);
        };
        lose(ally);
        expect(hunter.grantedAbilities?.abilities[0].timing).toBe("whenSidelined");
        lose(hunter);
        expect(g.player1.hand).toContain(hunter);
        expect(goto.grantedAbilities?.abilities).toHaveLength(1);
    });

    it.each([4, 5, 6])("checks Jeju and Japanese Hunter thresholds with %i allies", n => {
        const g = game(), choi = sl(62);
        put(g.player1.frontLine, choi, sl(65), sl(66));
        put(g.player1.energyLine, ...[67,68,69].slice(0,n-3).map(i => sl(i)));
        refreshContinuousEffects(g);
        expect(choi.bp).toBe(n>=5 ? 3000 : 1500);
        expect(g.player1.frontLine[1].card.traits).toContain("Japanese Hunters");
    });

    it("plays Shadow Soldiers from sideline resting with Igris (SLG-1-028)", () => {
        const g = game(), igris = sl(28), soldier = sl(30);
        put(g.player1.frontLine, igris);
        put(g.player1.sideline, soldier);
        onPlay(g, igris);
        pick(g, soldier);
        choose(g, "frontLine");
        expect(g.player1.frontLine).toContain(soldier);
        expect(soldier.active).toBe(false);
        expect(g.player1.sideline).not.toContain(soldier);
    });

    it("plays Shadow Army characters from sideline with Shadow Monarch (SLG-1-039)", () => {
        const g = game(), monarch = sl(39), tank = sl(32), soldier = sl(30);
        put(g.player1.event, monarch);
        put(g.player1.sideline, tank, soldier);
        onPlay(g, monarch);
        choose(g, "1");
        pick(g, tank, soldier);
        choose(g, "frontLine");
        choose(g, "energyLine");
        expect(g.player1.frontLine).toContain(tank);
        expect(g.player1.energyLine).toContain(soldier);
        expect(tank.active).toBe(false);
        expect(soldier.active).toBe(false);
    });

    it("returns Sung Jinwoo (SLG-1-019) from sideline to hand via main ability", () => {
        const g = game(), jin = sl(19), cost = sl(30);
        put(g.player1.sideline, jin);
        put(g.player1.hand, cost);
        main(g, jin, 0);
        pick(g, cost);
        expect(g.player1.hand).toContain(jin);
        expect(g.player1.sideline).toContain(cost);
    });
});

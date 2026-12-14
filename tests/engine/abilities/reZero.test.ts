import { describe, expect, it } from "vitest";
import { cards, cardsById, isCardPlayable } from "../../../shared/src/cards/index";
import { Modifier, type CardInstance } from "../../../shared/src/card";
import { activateAbility, matchesCardFilter, moveWithEffects, playPrice, refreshContinuousEffects,
    resolveAbilityQueue, resolveCardEffects, resumeAbilityResolution, runtime } from "../../../engine/src/effectResolver";
import { getLegalGameActions } from "../../../engine/src/legalActions";
import { processGameAction } from "../../../engine/src/actionProcessor";
import { card, game, put } from "./abilityFixture";

function rez(n: number) {
    const c = cardsById["REZ-1-" + String(n).padStart(3, "0")];
    return card(c.id, c.abilities, c);
}
type Game = ReturnType<typeof game>;
function play(g: Game, source: CardInstance) {
    put(source.card.type === "Event" ? g.player1.event : g.player1.frontLine, source);
    refreshContinuousEffects(g);
    resolveCardEffects(g, "player1", source, "onPlay");
}
function select(g: Game, ...targets: CardInstance[]) {
    resumeAbilityResolution(g, "player1", { targetInstanceIds: targets.map(c => c.instanceId) });
}

describe("Re:Zero", () => {
    it("registers the full catalog with BP, triggers and Raid bases", () => {
        const set = cards.filter(c => c.id.startsWith("REZ-"));
        expect(set).toHaveLength(119);
        expect(set.filter(c => c.type === "AP")).toHaveLength(6);
        for (const c of set) {
            expect(isCardPlayable(c), c.id).toBe(true);
            if (c.type === "Character") expect(c.baseBp, c.id).toBeGreaterThan(0);
            if (c.trigger) expect(c.abilities?.some(a => a.timing === "trigger"), c.id).toBe(true);
            if (c.abilityText?.startsWith("[Raid]")) expect(c.raidTarget, c.id).toBeTruthy();
            if (c.abilityText && !c.booleanModifiers.size)
                expect(c.abilities?.some(a => a.timing !== "trigger"), c.id).toBe(true);
        }
    });

    it.each([3, 4, 5, 6])("counts Puck among %i sidelined events", n => {
        const g = game(), puck = rez(2);
        put(g.player1.frontLine, rez(23));
        put(g.player1.hand, rez(8));
        put(g.player1.sideline, rez(1), ...Array.from({ length: n - 1 }, (_, i) => card("e" + i, [], { type: "Event" })));
        play(g, puck);
        expect(puck.bp).toBe(n >= 4 ? 4000 : 3000);
        expect(!!runtime(g).pending).toBe(n >= 6);
        g.activePlayer = "player2";
        refreshContinuousEffects(g);
        expect(puck.bp).toBe(3000);
    });

    it.each([[0, 3000], [1, 4000], [2, 5000]])("El Minya uses tier %i", (tier, limit) => {
        const g = game();
        if (tier) put(g.player1.frontLine, rez(73));
        if (tier === 2) put(g.player1.energyLine, rez(68));
        const at = card("at", [], { baseBp: limit });
        put(g.player2.frontLine, at, card("over", [], { baseBp: limit + 1 }));
        play(g, rez(96));
        expect(runtime(g).pending?.targetInstanceIds).toEqual(["at"]);
        select(g, at);
        expect(g.player2.sideline).toContain(at);
    });

    it("limits Rem's Snipe even on a direct action", () => {
        const g = game(), rem = rez(20);
        const weak = card("weak", [], { baseBp: 3999 }), strong = card("strong", [], { baseBp: 4000 });
        put(g.player2.frontLine, weak, strong);
        put(g.player1.frontLine, rez(23));
        play(g, rem);
        expect(rem.effectiveKeywords?.impact).toBeFalsy();
        activateAbility(g, "player1", rem, 1);
        g.gamePhase = "attackFirstPlayer";
        expect(getLegalGameActions(g, "player1").attacks.find(a => a.instanceId === rem.instanceId)?.snipeTargetIds).toEqual(["weak"]);
        expect(processGameAction(g, "player1", { type: "attack", instanceId: rem.instanceId, targetInstanceId: strong.instanceId }).ok).toBe(false);
    });

    it.each([[65, true], [64, false], [58, true], [47, false]] as const)("reveals card %i for Mimi", (id, qualifies) => {
        const g = game(), mimi = rez(45), shown = rez(id);
        put(g.player1.frontLine, mimi);
        put(g.player1.hand, shown);
        refreshContinuousEffects(g);
        activateAbility(g, "player1", mimi, 0);
        select(g, shown);
        expect(runtime(g).pending?.revealedCards?.[0].cardId).toBe(shown.card.id);
        resumeAbilityResolution(g, "player1", { option: "continue" });
        expect(g.player1.deck[0]).toBe(shown);
        expect(mimi.bp).toBe(qualifies ? 4000 : 1500);
    });

    it("allows Ricardo's hand activation only with energy and AP", () => {
        const g = game(), ricardo = rez(47);
        put(g.player1.hand, ricardo);
        put(g.player1.frontLine, rez(58));
        put(g.player1.ap, card("ap", [], { type: "AP" }));
        expect(getLegalGameActions(g, "player1").abilities.some(a => a.instanceId === ricardo.instanceId)).toBe(false);
        put(g.player1.energyLine, card("gen", [], { baseEnergyGeneration: 3 }));
        expect(getLegalGameActions(g, "player1").abilities.some(a => a.instanceId === ricardo.instanceId)).toBe(true);
        expect(processGameAction(g, "player1", { type: "activateAbility", instanceId: ricardo.instanceId, abilityIndex: 0 }).ok).toBe(true);
        resumeAbilityResolution(g, "player1", { option: "1000" });
        expect(runtime(g).pending?.choices).toHaveLength(2);
        expect(g.player1.ap[0].active).toBe(false);
    });

    it("plays Beatrice from deck and resolves her effect-play bonus", () => {
        const g = game(), beako = rez(112), event = rez(97);
        put(g.player1.energyLine, card("gen", [], { baseEnergyGeneration: 6 }));
        put(g.player1.deck, beako);
        play(g, event);
        select(g);
        resumeAbilityResolution(g, "player1", { topInstanceIds: [beako.instanceId], bottomInstanceIds: [] });
        resumeAbilityResolution(g, "player1", { option: "play" });
        resumeAbilityResolution(g, "player1", { option: "frontLine" });
        expect(g.player1.frontLine).toContain(beako);
        expect(beako.playedFromHand).toBe(false);
        expect(beako.active).toBe(true);
        expect(beako.bp).toBe(4000);
        expect(g.player1.deck).toHaveLength(0);
    });

    it("counts both aliases and applies Emilia's discount only to cheap events", () => {
        const g = game(), duo = rez(111), event = rez(32), other = rez(23);
        put(g.player1.hand, event, other);
        play(g, rez(27));
        for (const name of ["Crusch Karsten", "Ferris"])
            expect(matchesCardFilter(duo, { names: [name] }, { game: g, controllerId: "player1", source: other })).toBe(true);
        expect(playPrice(g, "player1", event, false).ap).toBe(0);
        expect(playPrice(g, "player1", other, false).ap).toBe(1);
    });

    it("does not redirect non-ability sidelining", () => {
        const g = game(), target = rez(68), enemy = rez(18);
        put(g.player1.frontLine, target);
        play(g, rez(74));
        select(g, target);
        put(g.player2.frontLine, enemy);
        moveWithEffects(target, g.player1.sideline, "top", { game: g, controllerId: "player2", source: enemy });
        expect(g.player1.sideline).toContain(target);
    });

    it("offers only Subaru's former Raid base when the stack leaves play", () => {
        const g = game(), host = rez(40), base = rez(38);
        host.raided = true;
        host.stackedInstances = [base];
        put(g.player1.frontLine, host);
        put(g.player1.sideline, rez(37));
        moveWithEffects(host, g.player1.sideline, "top", { game: g, controllerId: "player1", source: host });
        resolveAbilityQueue(g);
        expect(runtime(g).pending?.targetInstanceIds).toEqual([base.instanceId]);
        select(g, base);
        resumeAbilityResolution(g, "player1", { option: "frontLine" });
        expect(g.player1.frontLine).toContain(base);
        expect(base.active).toBe(false);
        expect(g.player1.sideline).not.toContain(base);
    });

    it("brings Subaru back only once with the discarded card face down", () => {
        const g = game(), host = rez(101), cost = rez(8);
        put(g.player1.frontLine, host, rez(23));
        put(g.player1.hand, cost, rez(10));
        const sideline = () => {
            moveWithEffects(host, g.player1.sideline, "top", { game: g, controllerId: "player1", source: host });
            resolveAbilityQueue(g);
        };
        sideline();
        resumeAbilityResolution(g, "player1", { option: "yes" });
        select(g, cost);
        expect(host.stackedInstances).toEqual([cost]);
        expect(cost.faceUp).toBe(false);
        expect(host.bp).toBe(4000);
        sideline();
        expect(runtime(g).pending).toBeUndefined();
        expect(g.player1.sideline).toContain(cost);
    });

    it.each(["yes", "no"])("resolves Ram's replacement choice %s", option => {
        const g = game(), ram = rez(11), rem = rez(13), kill = rez(31);
        g.activePlayer = "player2";
        put(g.player1.frontLine, ram, rem);
        put(g.player2.event, kill);
        refreshContinuousEffects(g);
        resolveCardEffects(g, "player2", kill, "onPlay");
        resumeAbilityResolution(g, "player2", { targetInstanceIds: [rem.instanceId] });
        expect(runtime(g).pending?.choiceController).toBe("player1");
        resumeAbilityResolution(g, "player1", { option });
        expect(g.player1.sideline).toEqual([option === "yes" ? ram : rem]);
    });

    it("redirects an opposing removal effect to Subaru's hand", () => {
        const g = game(), target = rez(68), enemy = rez(31);
        put(g.player1.frontLine, target);
        play(g, rez(74));
        select(g, target);
        put(g.player2.event, enemy);
        resolveCardEffects(g, "player2", enemy, "onPlay");
        resumeAbilityResolution(g, "player2", { targetInstanceIds: [target.instanceId] });
        expect(g.player1.hand).toContain(target);
        expect(g.player1.sideline).not.toContain(target);
    });

    it("locks Beatrice's target after moving it to the energy line", () => {
        const g = game(), beako = rez(77), target = rez(8);
        beako.playedFromAbilityTurn = g.turn;
        beako.playedFromAbilitySourceType = "Event";
        put(g.player2.frontLine, target);
        play(g, beako);
        select(g, target);
        expect(g.player2.energyLine).toContain(target);
        expect(target.effectiveKeywords?.cannotMove).toBe(true);
        g.activePlayer = "player2";
        g.gamePhase = "moveSecondPlayer";
        expect(getLegalGameActions(g, "player2").moves).not.toContain(target.instanceId);
        expect(processGameAction(g, "player2", { type: "moveToFront", instanceId: target.instanceId }).ok).toBe(false);
    });

    it("applies Emilia's discount only after resting for an allied ability", () => {
        const g = game(), emilia = rez(85), next = rez(90);
        put(g.player1.frontLine, emilia);
        put(g.player1.deck, rez(69), rez(70));
        expect(getLegalGameActions(g, "player1").abilities).toEqual([]);
        play(g, rez(98));
        select(g, g.player1.hand[0]);
        put(g.player1.hand, next);
        select(g, emilia);
        activateAbility(g, "player1", emilia, 0);
        expect(playPrice(g, "player1", next, false).energy).toBe(next.energyRequired - 1);
        g.turn++;
        expect(playPrice(g, "player1", next, false).energy).toBe(next.energyRequired);
    });

    it.each(["energyLine", "frontLine", "raid"])("plays Subaru from the sideline using %s", option => {
        const g = game(), rem = rez(52), raider = rez(40), base = rez(37), ally = rez(41);
        put(g.player1.frontLine, base, ally);
        put(g.player1.energyLine, card("gen", [], { baseEnergyGeneration: 5 }));
        put(g.player1.sideline, raider);
        put(g.player1.deck, rez(23));
        play(g, rem);
        resumeAbilityResolution(g, "player1", { option: "1" });
        select(g, ally);
        select(g, raider);
        expect(runtime(g).pending?.choices?.map(c => c.id)).toEqual(["frontLine", "energyLine", "raid"]);
        resumeAbilityResolution(g, "player1", { option });
        if (option === "raid") select(g, base);
        expect(raider.location).toBe(option === "energyLine" ? g.player1.energyLine : g.player1.frontLine);
        expect(raider.active).toBe(option === "raid");
        expect(raider.playedFromHand).toBe(false);
        expect(raider.playedFromSidelineTurn).toBe(g.turn);
        expect(g.player1.hand).toHaveLength(2);
        expect(runtime(g).pending).toBeUndefined();
    });

    it.each([0, 1, 2, 3])("scales Rem's removal with %i zero-energy blue Subaru cards", n => {
        const g = game();
        for (let i = 0; i < n; i++) put(g.player1.energyLine, { ...rez(37), instanceId: "zero-" + i });
        put(g.player1.frontLine, rez(68), rez(40));
        const max = 1000 + n * 1000;
        put(g.player2.frontLine, card("equal", [], { baseBp: max }), card("over", [], { baseBp: max + 1 }));
        play(g, rez(51));
        expect(runtime(g).pending?.targetInstanceIds).toEqual(["equal"]);
    });

    it("keeps an ineligible revealed card out of play", () => {
        const g = game(), beako = rez(78);
        put(g.player1.deck, beako);
        play(g, rez(97));
        select(g);
        resumeAbilityResolution(g, "player1", { topInstanceIds: [beako.instanceId], bottomInstanceIds: [] });
        expect(runtime(g).pending?.choices?.map(c => c.id)).toEqual(["hand"]);
        resumeAbilityResolution(g, "player1", { option: "hand" });
        expect(g.player1.hand).toContain(beako);
    });

    it("keeps conditional Impact off the printed card", () => {
        expect(rez(53).card.numericModifiers.get(Modifier.Impact)).toBe(1);
        for (const id of [20, 78, 90, 106]) expect(rez(id).card.numericModifiers.has(Modifier.Impact)).toBe(false);
    });
});

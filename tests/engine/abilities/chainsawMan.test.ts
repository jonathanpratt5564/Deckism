import { describe, expect, it } from "vitest";
import { cards, cardsById, isCardPlayable } from "../../../shared/src/cards/index";
import type { CardInstance } from "../../../shared/src/card";
import {
    resolveLifeTrigger,
    playPrice,
    activateAbility,
    canActivateAbility,
    moveWithEffects,
    refreshContinuousEffects,
    resolveCardEffects,
    resolveAbilityQueue,
    resumeAbilityResolution,
    runtime,
    matchesCardFilter,
    notifyLineMove,
} from "../../../engine/src/effectResolver";
import { play, raid } from "../../../engine/src/gameActions";
import { processGameAction } from "../../../engine/src/actionProcessor";
import { card, game, put } from "./abilityFixture";

type Game = ReturnType<typeof game>;
function cs(n: number, id?: string) {
    const def = cardsById["CSM-1-" + String(n).padStart(3, "0")];
    return card(id ?? def.id, def.abilities, def);
}
const ctx = (g: Game, source: CardInstance) => ({ game: g, source, controllerId: "player1" as const });
function enter(g: Game, c: CardInstance) {
    put(c.card.type === "Event" ? g.player1.event : g.player1.frontLine, c);
    refreshContinuousEffects(g);
    resolveCardEffects(g, "player1", c, "onPlay");
}
function pick(g: Game, ...targets: CardInstance[]) {
    resumeAbilityResolution(g, "player1", { targetInstanceIds: targets.map((c) => c.instanceId) });
}
function choose(g: Game, option: string) {
    resumeAbilityResolution(g, "player1", { option });
}
function under(host: CardInstance, c: CardInstance) {
    c.faceUp = false;
    host.stackedInstances = [c];
    host.cardStack = [c.card];
}
describe("Chainsaw Man", () => {
    it("registers both colors, AP cards, all Raid targets and triggers", () => {
        const set = cards.filter((c) => c.id.startsWith("CSM-"));
        expect(set).toHaveLength(92);
        expect(set.filter((c) => c.type === "AP")).toHaveLength(12);
        expect(set.filter((c) => c.raidTarget)).toHaveLength(9);
        for (const c of set) {
            expect(isCardPlayable(c), c.id).toBe(true);
            if (c.trigger)
                expect(
                    c.abilities?.some((a) => a.timing === "trigger"),
                    c.id,
                ).toBe(true);
        }
    });
    it("tracks event uses at play time, including Raid and excluding Makima", () => {
        const g = game(),
            p = g.player1,
            d = cs(5),
            m = cs(22),
            b = cs(3),
            raidCard = cs(24),
            angel = cs(10);
        put(p.hand, d, m, b, raidCard);
        put(p.frontLine, angel);
        for (const c of [d, m, b]) play(c, p.hand, p.frontLine, false, ctx(g, c));
        expect(runtime(g).playedEvents.map((e) => e.name)).toEqual(["Denji"]);
        expect(angel.bp).toBe(4000);
        raid(g, "player1", raidCard, m);
        choose(g, "0");
        expect(runtime(g).playedEvents).toHaveLength(1);
        const bomb = cs(17),
            base = cs(27);
        put(p.hand, bomb);
        put(p.energyLine, base);
        raid(g, "player1", bomb, base);
        expect(runtime(g).playedEvents).toHaveLength(2);
        expect(angel.effectiveKeywords?.cannotBeBlockedBy4000).toBe(true);
    });
    it("applies Makima to sideline recovery and discounts only eligible cards", () => {
        const g = game(),
            p = g.player1,
            d = cs(5),
            m = cs(24),
            special = cs(39),
            f = cs(34),
            other = cs(19);
        put(p.hand, d, special, f, other);
        put(p.sideline, cs(27));
        enter(g, m);
        choose(g, "0");
        expect(matchesCardFilter(p.sideline[0], { types: ["Event"] }, ctx(g, m))).toBe(true);
        expect(playPrice(g, "player1", d, false).ap).toBe(0);
        for (const c of [other, special, f]) expect(playPrice(g, "player1", c, false).ap).toBe(c.card.baseAp);
    });
    it("locks just the second Movie Date choice", () => {
        const g = game(),
            p = g.player1;
        put(p.deck, cs(1), cs(3), cs(4));
        enter(g, cs(37));
        choose(g, "1");
        pick(g, p.hand[0]);
        enter(g, cs(37, "again"));
        expect(runtime(g).pending?.choices?.map((c) => c.id)).toEqual(["0"]);
    });
    it("records Denji sacrifice and lets its owner choose a search", () => {
        const g = game(),
            p = g.player1,
            d = cs(6),
            r = cs(27);
        put(p.frontLine, d, r);
        put(p.deck, cs(1), cs(2), cs(4));
        enter(g, cs(30));
        pick(g, d);
        expect(r.bp).toBe(4000);
        choose(g, "1");
        expect(runtime(g).pending?.choices?.map((c) => c.label)).toContain("Search");
    });
    it.each([false, true])("uses the hidden stack at exit for Chainsaw Man, hidden=%s", (hidden) => {
        const g = game(),
            p = g.player1,
            c = cs(47);
        put(p.frontLine, c);
        if (hidden) under(c, cs(67));
        moveWithEffects(c, p.sideline, "top", ctx(g, c));
        resolveAbilityQueue(g);
        expect(runtime(g).pending?.choices).toHaveLength(hidden ? 2 : 1);
        if (hidden) {
            choose(g, "1");
            expect(p.frontLine[0]).toBe(c);
            expect(c.active).toBe(true);
        }
    });
    it("Pochita revives a red Denji and returns after a Chainsaw Man attack", () => {
        const g = game(),
            p = g.player1,
            d = cs(49),
            po = cs(67),
            c = cs(48);
        put(p.energyLine, po);
        put(p.sideline, d, cs(3));
        put(p.hand, c);
        refreshContinuousEffects(g);
        activateAbility(g, "player1", po, 1);
        expect(runtime(g).pending?.targetInstanceIds).toEqual([d.instanceId]);
        pick(g, d);
        expect(d.stackedInstances?.[0]).toBe(po);
        raid(g, "player1", c, d);
        if (runtime(g).pending) choose(g, "yes");
        c.active = false;
        resolveCardEffects(g, "player1", c, "endAttack");
        pick(g, po);
        choose(g, "yes");
        expect(c.active).toBe(true);
        expect(c.effectiveKeywords?.impact).toBe(1);
        expect(p.energyLine.includes(po)).toBe(true);
        expect(po.active).toBe(false);
        expect(c.stackedInstances?.[0]).toBe(d);
    });
    it.each(["0", "1"])("attaches the actual event exactly once via choice %s", (option) => {
        const g = game(),
            p = g.player1,
            d = cs(49),
            event = cs(76);
        put(option === "0" ? p.sideline : p.frontLine, d);
        enter(g, event);
        choose(g, option);
        pick(g, d);
        expect(d.stackedInstances?.[0]).toBe(event);
        expect(event.faceUp).toBe(false);
        expect(p.event.includes(event) || p.sideline.includes(event)).toBe(false);
    });
    it("spends only a front Aki card and keeps unrelated stacks", () => {
        const g = game(),
            p = g.player1,
            a = cs(54),
            back = cs(55),
            d = cs(49),
            cost = cs(1);
        put(p.frontLine, a, d);
        put(p.energyLine, back);
        under(a, cost);
        under(d, cs(67));
        under(back, cs(43));
        resolveCardEffects(g, "player1", a, "whenAttacking");
        expect(runtime(g).pending?.targetInstanceIds).toEqual([cost.instanceId]);
        pick(g, cost);
        expect(a.bp).toBe(4000);
        expect(p.sideline[0]).toBe(cost);
    });
    it("runs down Aki's three cards, grants Snipe on the last, then sidelines", () => {
        const g = game(),
            p = g.player1,
            a = cs(56);
        put(p.deck, cs(2), cs(3), cs(4));
        put(p.energyLine, cs(63));
        enter(g, a);
        expect(a.stackedInstances).toHaveLength(3);
        for (let i = 0; i < 3; i++) {
            resolveCardEffects(g, "player1", a, "whenAttacking");
            pick(g, a.stackedInstances![0]);
            expect(!!a.effectiveKeywords?.snipe).toBe(i === 2);
        }
        expect(p.hand).toHaveLength(3);
        resolveCardEffects(g, "player1", a, "turnStart");
        expect(p.sideline.includes(a)).toBe(true);
    });
    it.each([0, 500, 4000])("checks Power at %i BP and consumes replacement only once", (bp) => {
        const g = game(),
            p = g.player1,
            target = cs(61),
            ally = cs(47),
            source = cs(80);
        put(p.frontLine, target, ally, cs(48));
        put(g.player2.event, source);
        refreshContinuousEffects(g);
        target.bp = bp;
        const context = { game: g, controllerId: "player2" as const, source };
        moveWithEffects(target, p.sideline, "top", context);
        resolveAbilityQueue(g);
        if (bp) {
            expect(runtime(g).pending?.choiceController).toBe("player1");
            pick(g, ally);
            expect(p.sideline.includes(ally)).toBe(true);
            choose(g, "0");
            moveWithEffects(target, p.sideline, "top", context);
        }
        expect(p.sideline.includes(target)).toBe(true);
    });
    it("lets the defending player replace a battle loss", () => {
        const g = game(),
            attacker = card("big", [], { baseBp: 5000 }),
            target = cs(61),
            ally = cs(56);
        put(g.player1.frontLine, attacker);
        put(g.player2.frontLine, target, ally);
        g.gamePhase = "attackFirstPlayer";
        refreshContinuousEffects(g);
        expect(processGameAction(g, "player1", { type: "attack", instanceId: attacker.instanceId }).ok).toBe(true);
        resolveAbilityQueue(g);
        resumeAbilityResolution(g, "player2", { targetInstanceIds: [target.instanceId] });
        expect(runtime(g).pending?.choiceController).toBe("player2");
        resumeAbilityResolution(g, "player2", { targetInstanceIds: [ally.instanceId] });
        expect(g.player2.sideline.includes(ally)).toBe(true);
        expect(g.player2.frontLine.includes(target)).toBe(true);
    });
    it("limits Aki choices across copies before charging a third discard", () => {
        const g = game(),
            p = g.player1,
            first = cs(55),
            second = cs(55, "second"),
            third = cs(55, "third");
        put(p.frontLine, first, second, third);
        put(p.hand, cs(1), cs(2), cs(3));
        refreshContinuousEffects(g);
        activateAbility(g, "player1", first, 0);
        pick(g, p.hand[0]);
        choose(g, "0");
        pick(g, first);
        activateAbility(g, "player1", second, 0);
        pick(g, p.hand[0]);
        expect(runtime(g).pending?.choices?.map((x) => x.id)).toEqual(["1"]);
        choose(g, "1");
        expect(canActivateAbility(third, 0, ctx(g, third))).toBe(false);
    });
    it("plays Cafe Crossroads on the energy line even with a full energy line", () => {
        const g = game(),
            p = g.player1,
            cafe = cs(33),
            remove = cs(1);
        put(p.energyLine, remove, cs(2), cs(3), cs(4));
        put(p.hand, cafe);
        enter(g, cs(28));
        pick(g, cafe);
        expect(runtime(g).pending?.targetInstanceIds).toContain(remove.instanceId);
        pick(g, remove);
        expect(p.energyLine.includes(cafe)).toBe(true);
        expect(cafe.active).toBe(false);
        expect(p.removal[0]).toBe(remove);
    });
    it("clears a full front for Himeno and excludes Pochita", () => {
        const g = game(),
            p = g.player1,
            h = cs(66),
            d = cs(49),
            remove = cs(41);
        put(p.frontLine, remove, cs(42), cs(43), cs(44));
        put(p.energyLine, h, d, cs(67));
        refreshContinuousEffects(g);
        moveWithEffects(h, p.sideline, "top", ctx(g, h));
        resolveAbilityQueue(g);
        expect(runtime(g).pending?.targetInstanceIds).toEqual([d.instanceId]);
        pick(g, d);
        pick(g, remove);
        expect(p.removal[0]).toBe(remove);
        expect(p.frontLine.includes(d)).toBe(true);
        expect(d.bp).toBe(d.card.baseBp! + 2000);
    });
    it("places what Denji mills under his chosen non-Raided copy", () => {
        const g = game(),
            p = g.player1,
            d = cs(51),
            po = cs(67),
            raidCard = cs(48);
        raidCard.raided = true;
        put(p.frontLine, raidCard);
        put(p.deck, po);
        enter(g, d);
        pick(g, po);
        expect(runtime(g).pending?.targetInstanceIds).toEqual([d.instanceId]);
        pick(g, d);
        pick(g, po);
        expect(d.stackedInstances?.[0]).toBe(po);
    });
    it.each([true, false])("draws the correct amount for a Denji stack, hidden=%s", (hidden) => {
        const g = game(),
            p = g.player1,
            d = cs(48);
        put(p.frontLine, d);
        under(d, cs(49));
        d.stackedInstances![0].faceUp = !hidden;
        put(p.deck, cs(41), cs(42), cs(43), cs(44));
        enter(g, cs(78));
        expect(p.hand).toHaveLength(hidden ? 3 : 2);
    });
    it("shares the turn limit across Denji copies and respects the event minimum", () => {
        const g = game(),
            p = g.player1,
            d = cs(7),
            copy = cs(7, "second");
        put(p.frontLine, d, copy, cs(22));
        d.active = copy.active = false;
        for (const n of [3, 5]) {
            const played = cs(n);
            put(p.hand, played);
            play(played, p.hand, p.energyLine, false, ctx(g, played));
            expect(canActivateAbility(d, 0, ctx(g, d))).toBe(n === 5);
        }
        activateAbility(g, "player1", d, 0);
        expect(d.active).toBe(true);
        expect(canActivateAbility(copy, 0, ctx(g, copy))).toBe(false);
    });
    it("keeps the Movie Date event rule for this turn only", () => {
        const g = game(),
            p = g.player1,
            d = cs(5),
            m = cs(19);
        put(p.frontLine, d, m);
        enter(g, cs(37));
        choose(g, "0");
        pick(g, d);
        const event = () => matchesCardFilter(d, { types: ["Event"] }, ctx(g, m));
        expect(event()).toBe(true);
        expect(matchesCardFilter(m, { types: ["Event"] }, ctx(g, d))).toBe(false);
        g.turn++;
        expect(event()).toBe(false);
    });
    it.each([7, 30])("resolves purple color trigger %i with only eligible characters", (n) => {
        const g = game(),
            p = g.player1,
            trigger = cs(n),
            d = cs(3);
        put(p.life, trigger);
        put(p.sideline, d, cs(16), cs(33), cs(49));
        refreshContinuousEffects(g);
        resolveLifeTrigger(g, "player1", trigger);
        expect(runtime(g).pending?.targetInstanceIds).toEqual([d.instanceId]);
        pick(g, d);
        expect(p.frontLine.includes(d)).toBe(true);
        expect(d.active).toBe(true);
    });
    it.each([65, 67])("checks the red color trigger %i at the 2500 BP boundary", (n) => {
        const g = game(),
            p = g.player2,
            trigger = cs(n),
            target = card("at", [], { baseBp: 2500 });
        put(g.player1.life, trigger);
        put(p.frontLine, target, card("over"));
        put(p.energyLine, cs(1));
        refreshContinuousEffects(g);
        resolveLifeTrigger(g, "player1", trigger);
        expect(runtime(g).pending?.targetInstanceIds).toEqual(["at"]);
        pick(g, target);
        expect(p.sideline.includes(target)).toBe(true);
    });
    it.each([19, 26])("preserves Denji's search result %i through ordering and discard", (n) => {
        const g = game(),
            p = g.player1,
            found = cs(n),
            remaining = card("rest"),
            ally = card("ally"),
            enemy = card("enemy");
        put(p.frontLine, ally);
        put(g.player2.frontLine, enemy);
        put(p.deck, remaining, found);
        enter(g, cs(8));
        pick(g, found);
        resumeAbilityResolution(g, "player1", { bottomInstanceIds: ["rest"] });
        pick(g, found);
        pick(g, n === 19 ? ally : enemy);
        expect(ally.bp).toBe(n === 19 ? 4000 : 3000);
        expect(enemy.bp).toBe(n === 26 ? 2000 : 3000);
    });
    it("lets Power decline a replacement without spending it", () => {
        const g = game(),
            p = g.player1,
            c = cs(61),
            ally = cs(56);
        put(p.frontLine, c, ally);
        refreshContinuousEffects(g);
        moveWithEffects(c, p.sideline, "top", ctx(g, c));
        resolveAbilityQueue(g);
        pick(g);
        expect(p.sideline.includes(c)).toBe(true);
        expect(runtime(g).used).toHaveLength(0);
    });
    for (const option of ["yes", "no"]) {
        it.each([46, 62])(`offers the granted draw on CSM %i and honors ${option}`, (number) => {
            const g = game(), source = cs(number), attacker = number === 46 ? source : cs(49);
            put(g.player1.frontLine, source);
            put(g.player1.deck, cs(3), cs(4));
            if (number === 46) {
                notifyLineMove(source, ctx(g, source));
                resolveAbilityQueue(g);
            } else {
                put(g.player1.frontLine, attacker);
                activateAbility(g, "player1", source, 0);
                pick(g, attacker);
            }
            resolveCardEffects(g, "player1", attacker, number === 46 ? "whenUnblocked" : "whenAttacking");
            expect(runtime(g).pending?.choices?.map(c => c.id)).toEqual(["yes", "no"]);
            expect(g.player1.hand).toHaveLength(0);
            choose(g, option);
            expect(g.player1.hand).toHaveLength(option === "yes" ? 1 : 0);
            expect(runtime(g).pending).toBeFalsy();
        });
    }
    it("checks movement timing for Kobeni", () => {
        const g = game(),
            c = cs(46);
        put(g.player1.frontLine, c);
        notifyLineMove(c, ctx(g, c));
        resolveAbilityQueue(g);
        expect(c.effectiveKeywords?.cannotBeBlockedBy4000).toBe(true);
        expect(c.grantedAbilities?.abilities[0].timing).toBe("whenUnblocked");
    });
});

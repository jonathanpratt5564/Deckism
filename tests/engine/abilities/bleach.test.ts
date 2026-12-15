import { describe, it, expect } from "vitest";
import { cards, cardsById, isCardPlayable } from "../../../shared/src/cards/index";
import type { CardInstance } from "../../../shared/src/card";
import type { Ability } from "../../../shared/src/abilityTypes";
import type { EffectChoice } from "../../../shared/src/effectTypes";
import {
    activateAbility,
    applyCardAction,
    getArmedEffects,
    refreshContinuousEffects,
    resolveCardEffects,
    resolveLifeTrigger,
    resumeAbilityResolution,
    runtime,
    expireTimedEffects,
    canRaidTarget,
    moveWithEffects,
    resolveAbilityQueue,
} from "../../../engine/src/effectResolver";
import { processGameAction } from "../../../engine/src/actionProcessor";
import { raid, state } from "../../../engine/src/gameActions";
import { game, card, put } from "./abilityFixture";
type G = ReturnType<typeof game>;
function bl(n: number | string, id?: string) {
    const key =
        typeof n === "number" ? (n > 200 ? "2-" : "1-") + String(n > 200 ? n - 200 : n).padStart(3, "0") : n;
    const c = cardsById["BLC-" + key];
    return card(id ?? c.id, c.abilities, c);
}
const ctx = (g: G, c: CardInstance) => ({ game: g, source: c, controllerId: "player1" as const });
function fire(g: G, c: CardInstance, t: Ability["timing"] = "onPlay") {
    refreshContinuousEffects(g);
    resolveCardEffects(g, "player1", c, t);
}
function enter(g: G, c: CardInstance) {
    put(
        c.card.type === "Event"
            ? g.player1.event
            : c.card.type === "Field"
              ? g.player1.energyLine
              : g.player1.frontLine,
        c,
    );
    c.playedTurn = g.turn;
    fire(g, c);
}
function playMain(g: G, c: CardInstance, number = 0) {
    refreshContinuousEffects(g);
    const i = c.card.abilities!.map((a, i) => (a.timing === "main" ? i : -1)).filter((i) => i >= 0)[number];
    activateAbility(g, "player1", c, i);
}
function answer(g: G, choice: EffectChoice) {
    const pending = runtime(g).pending;
    expect(pending?.status).toBeDefined();
    const results = resumeAbilityResolution(g, pending!.choiceController ?? "player1", choice);
    expect(
        results.some((r) => r.status === "invalidChoice"),
        pending?.message,
    ).toBe(false);
}
const pick = (g: G, ...cs: CardInstance[]) => answer(g, { targetInstanceIds: cs.map((c) => c.instanceId) });
const choose = (g: G, option: string) => answer(g, { option });
function fill(g: G, n = 6) {
    for (let i = 0; i < n; i++) put(g.player1.deck, card("f" + i));
}

describe("Bleach", () => {
    it("registers every English printing and all 18 Raids", () => {
        const set = cards.filter((c) => c.id.startsWith("BLC-"));
        expect(set).toHaveLength(209);
        expect(set.filter((c) => c.type === "AP")).toHaveLength(16);
        expect(set.filter((c) => c.raid)).toHaveLength(18);
        expect(cardsById["BLC-1-051"]).toBeUndefined();
        for (const c of set) {
            expect(isCardPlayable(c), c.id).toBe(true);
            if (c.type === "Character") expect(c.baseBp, c.id).toBeGreaterThan(0);
            if (c.trigger)
                expect(
                    c.abilities?.some((a) => a.timing === "trigger"),
                    c.id,
                ).toBe(true);
            if (c.abilityText?.includes("[When Played]"))
                expect(
                    c.abilities?.some((a) => a.timing === "onPlay"),
                    c.id,
                ).toBe(true);
        }
        for (const [name, n] of [
            ["Stern Ritters", 36],
            ["Thirteen Court Guard Squads", 80],
            ["Squad Zero", 11],
            ["Bambies", 5],
            ["Zombie", 2],
            ["Kurotsuchi Corpse Unit", 6],
            ["Arrancars", 5],
        ] as const)
            expect(
                set.filter((c) => c.traits?.includes(name)),
                name,
            ).toHaveLength(n);
    });
    it("counts only resting enemy front characters and allows Royd as a universal Raid base", () => {
        const g = game(),
            c = bl(3),
            b = bl(26),
            raidCard = bl(41);
        put(g.player1.frontLine, c, b);
        put(g.player1.hand, raidCard);
        put(g.player2.frontLine, bl(1), bl(2));
        put(g.player2.energyLine, bl(5));
        g.player2.frontLine[0].active = g.player2.energyLine[0].active = false;
        refreshContinuousEffects(g);
        expect(c.bp).toBe(3000);
        expect(canRaidTarget(g, "player1", raidCard, b)).toBe(true);
    });
    it("uncovering Yhwach's target keeps the rested base without a play trigger", () => {
        const g = game(),
            p = g.player2,
            c = bl(53),
            base = bl(232);
        put(p.frontLine, c);
        c.active = false;
        c.raided = true;
        c.stackedInstances = [base];
        c.cardStack = [base.card];
        enter(g, bl(23));
        choose(g, "0");
        pick(g, c);
        expect(p.sideline[0]).toBe(c);
        expect(p.frontLine[0]).toBe(base);
        expect(base.active).toBe(false);
        expect(runtime(g).pending).toBeUndefined();
    });
    it("Yhwach reveals an opposing card and the controller chooses its destination", () => {
        const g = game(),
            c = bl(39);
        put(g.player2.deck, c);
        enter(g, bl(22));
        expect(runtime(g).pending?.publicReveal).toBe(true);
        choose(g, "sideline");
        expect(g.player2.sideline[0]).toBe(c);
    });
    it("uses the number Ichigo actually removed for the BP reduction", () => {
        const g = game(),
            p = g.player1,
            c = bl(41),
            enemy = bl(81);
        put(g.player2.frontLine, enemy);
        fill(g);
        put(p.sideline, bl(1));
        enter(g, c);
        pick(g, ...p.sideline);
        pick(g, enemy);
        expect(enemy.bp).toBe(2500);
        expect(p.removal).toHaveLength(3);
    });
    it.each([2, 3])("Byakuya resolves short payment correctly at %i", (n) => {
        const g = game(),
            c = bl(50),
            p = g.player1;
        put(p.frontLine, c);
        put(p.sideline, ...[bl(1), bl(2), bl(3)].slice(0, n));
        playMain(g, c);
        pick(g, ...p.sideline);
        expect(p.removal).toHaveLength(n);
        expect(!!c.effectiveKeywords?.impact).toBe(n === 3);
    });
    it("Renji may remove fewer than four without getting the benefit", () => {
        const g = game(),
            p = g.player1;
        put(p.sideline, bl(1), bl(2), bl(3));
        put(g.player2.frontLine, bl(81));
        enter(g, bl(47));
        choose(g, "yes");
        pick(g, ...p.sideline);
        expect(p.removal).toHaveLength(3);
        expect(runtime(g).pending).toBeUndefined();
    });
    it.each(["stay", "leave", "raid"])("Soi Fon retreats when the target status is %s", (status) => {
        const g = game(),
            p = g.player1,
            op = g.player2,
            c = bl(55),
            enemy = bl(84);
        put(p.frontLine, c);
        put(p.ap, card("ap"));
        put(op.frontLine, enemy);
        playMain(g, c);
        pick(g, enemy);
        if (status === "leave") moveWithEffects(enemy, op.hand, "top", ctx(g, c));
        if (status === "raid") {
            const top = bl(85);
            put(op.hand, top);
            raid(g, "player2", top, enemy);
            pick(g);
        }
        g.turn++;
        g.activePlayer = "player2";
        expireTimedEffects(g, "start");
        resolveAbilityQueue(g);
        expect(p.energyLine.includes(c)).toBe(true);
        expect(c.active).toBe(false);
        expect(op.sideline.includes(enemy)).toBe(status === "stay");
        if (status === "raid") expect(op.frontLine[0].card.id).toBe("BLC-1-085");
    });
    it.each([true, false])("declares energy before Ichibe reveals two cards, match=%s", (match) => {
        const g = game(),
            p = g.player1,
            target = bl(39);
        put(p.deck, target, bl(66));
        enter(g, bl(60));
        choose(g, match ? "0" : "7");
        expect(runtime(g).pending?.revealedCards).toHaveLength(2);
        pick(g, ...(match ? [target] : []));
        expect(p.hand.length).toBe(+match);
        expect(p.sideline.length).toBe(2 - Number(match));
    });
    it("splits five cards between hand, sideline and ordered deck bottom", () => {
        const g = game(),
            p = g.player1;
        fill(g, 6);
        enter(g, bl(63));
        const [keep, discard] = p.deck.slice(-2);
        pick(g, keep);
        pick(g, discard);
        answer(g, { bottomInstanceIds: ["f1", "f2", "f3"] });
        expect(p.hand[0]).toBe(keep);
        expect(p.sideline.includes(discard)).toBe(true);
        expect(p.deck.at(-1)?.instanceId).toBe("f0");
    });
    it("Toshiro locks both lines through the next opposing attack phase", () => {
        const g = game(),
            p = g.player1,
            op = g.player2,
            e = bl(1),
            back = bl(2);
        put(op.frontLine, e);
        put(op.energyLine, back);
        put(p.frontLine, bl(67), bl(68), bl(69));
        put(p.energyLine, bl(70), bl(71), bl(72));
        enter(g, bl(85));
        pick(g, e);
        for (const c of [e, back]) {
            state(c, "active");
            expect(c.active).toBe(false);
        }
        g.activePlayer = "player2";
        g.gamePhase = "attackSecondPlayer";
        g.turn++;
        expect(processGameAction(g, "player2", { type: "advancePhase" }).ok).toBe(true);
        for (const c of [e, back]) {
            state(c, "active");
            expect(c.active).toBe(true);
        }
    });
    it("Yamamoto removes a defeated character without its sideline draw", () => {
        const g = game(),
            a = bl(92),
            b = bl(240);
        put(g.player1.frontLine, a);
        put(g.player2.frontLine, b);
        put(g.player2.deck, bl(3));
        g.gamePhase = "attackFirstPlayer";
        refreshContinuousEffects(g);
        expect(processGameAction(g, "player1", { type: "attack", instanceId: a.instanceId }).ok).toBe(true);
        resolveAbilityQueue(g);
        pick(g, b);
        expect(g.player2.removal.includes(b)).toBe(true);
        expect(g.player2.hand).toHaveLength(0);
    });
    it("resolves discarded Zangetsu after Ichigo's main on the triggering copy", () => {
        const g = game(),
            p = g.player1,
            source = bl(219),
            other = bl(217),
            z = bl(221);
        put(p.frontLine, source, other);
        put(p.hand, z);
        fill(g);
        playMain(g, source);
        pick(g, z);
        expect(source.bp).toBe(5000);
        expect(p.hand).toHaveLength(1);
        choose(g, "yes");
        expect(source.effectiveKeywords?.cannotBeBlockedBy3000).toBe(true);
        expect(other.effectiveKeywords?.cannotBeBlockedBy3000).toBeUndefined();
    });
    it.each([213, 246, 247])("triggers discard %i only from blue Ichigo", (n) => {
        const g = game(),
            p = g.player1,
            c = bl(217),
            d = bl(n),
            other = bl(23);
        put(p.frontLine, c);
        put(p.hand, d, other);
        fill(g);
        playMain(g, c);
        pick(g, d);
        if (n === 213) {
            pick(g, c);
            expect(c.effectiveKeywords?.cannotBeChosenByTrigger).toBe(true);
        }
        if (n === 246) {
            choose(g, "yes");
            pick(g, other);
            expect(p.deck[0]).toBe(other);
            expect(c.effectiveKeywords?.doubleAttack).toBe(true);
        }
        if (n === 247) expect(p.hand).toHaveLength(2);
    });
    it("Rukia releases the opposing character on leaving the front line", () => {
        const g = game(),
            c = bl(234),
            e = bl(1);
        put(g.player1.frontLine, bl(81));
        put(g.player2.frontLine, e);
        enter(g, c);
        pick(g, e);
        state(e, "active");
        expect(e.active).toBe(false);
        moveWithEffects(c, g.player1.energyLine, "top", ctx(g, c));
        state(e, "active");
        expect(e.active).toBe(true);
    });
    it("Mayuri snapshots the buffed sacrifice BP before it leaves play", () => {
        const g = game(),
            c = bl(237),
            victim = bl(243),
            enemy = bl(81);
        put(g.player1.frontLine, victim);
        put(g.player2.frontLine, enemy);
        fill(g);
        applyCardAction([victim], { action: "bp", duration: "turn", n: 1000 }, ctx(g, victim));
        enter(g, c);
        pick(g, victim);
        pick(g, enemy);
        expect(g.player2.sideline.includes(enemy)).toBe(true);
        expect(g.player1.hand).toHaveLength(1);
    });
    it.each([0, 1, 3])("Shatatsu Karagara scales removal and draw by %i", (n) => {
        const g = game(),
            p = g.player1,
            c = bl(261),
            enemy = card("enemy", [], { baseBp: 3000 + n * 1000 });
        put(p.hand, bl(56), bl(57), bl(58));
        put(g.player2.frontLine, enemy);
        fill(g);
        enter(g, c);
        pick(g, ...p.hand.slice(0, n));
        pick(g, enemy);
        expect(p.removal).toHaveLength(n);
        expect(p.hand).toHaveLength(3);
        expect(p.deck).toHaveLength(6 - n);
    });
    it("counts distinct Squad Zero names once", () => {
        const g = game(),
            p = g.player1,
            c = bl(251);
        put(p.frontLine, c);
        put(p.removal, bl(56), bl(255));
        refreshContinuousEffects(g);
        expect(c.effectiveKeywords?.damage).toBeUndefined();
        put(p.removal, bl(57), bl(58), bl(59));
        refreshContinuousEffects(g);
        expect(c.effectiveKeywords?.damage).toBe(2);
        expect(c.effectiveKeywords?.impact).toBe(1);
    });
    it("Sajin resists enemy rest and bounce and uncovers at turn start", () => {
        const g = game(),
            p = g.player1,
            c = bl(265),
            base = bl(78),
            enemy = bl(3);
        put(p.frontLine, base);
        put(p.hand, c);
        put(g.player2.frontLine, enemy);
        raid(g, "player1", c, base);
        const context = { game: g, controllerId: "player2" as const, source: enemy };
        applyCardAction([c], { action: "rest" }, context);
        applyCardAction([c], { action: "toHand" }, context);
        expect(p.frontLine.includes(c) && c.active).toBe(true);
        fire(g, c, "turnStart");
        expect(p.frontLine[0]).toBe(base);
    });
    it.each([true, false])("Kenpachi can replace a removal with discard=%s", (use) => {
        const g = game(),
            p = g.player1,
            c = bl(267),
            base = bl(80),
            cost = bl(1),
            enemy = bl(3);
        put(p.frontLine, base);
        put(p.hand, c, cost);
        put(g.player2.frontLine, enemy);
        raid(g, "player1", c, base);
        expect(c.bp).toBe(5000);
        expect(c.effectiveKeywords?.damage).toBe(2);
        c.battleSidelinedTurn = g.turn;
        moveWithEffects(c, p.sideline, "top", { game: g, controllerId: "player2", source: enemy });
        resolveAbilityQueue(g);
        pick(g, ...(use ? [cost] : []));
        expect(p.frontLine.includes(base)).toBe(use);
        expect(p.hand.includes(cost)).toBe(!use);
    });
    it("Shinji offers only pairs with equal low BP", () => {
        const g = game(),
            op = g.player2,
            a = bl(1),
            b = bl(1, "copy");
        put(op.frontLine, a, b, bl(21));
        enter(g, bl(270));
        choose(g, "1");
        expect(runtime(g).pending?.targetInstanceIds).toEqual([a.instanceId, b.instanceId]);
        expect(runtime(g).pending?.selectionRules?.sameBp).toEqual({ [a.instanceId]: a.bp, [b.instanceId]: b.bp });
        pick(g, a, b);
        expect(op.sideline).toHaveLength(2);
    });
    it("Jushiro trades the hidden card for temporary energy", () => {
        const g = game(),
            c = bl("3-011"),
            hidden = bl(39);
        put(g.player1.deck, hidden);
        enter(g, c);
        choose(g, "yes");
        expect(c.energyGeneration).toBe(c.card.baseEnergyGeneration! + 1);
        playMain(g, c);
        pick(g, hidden);
        expect(c.energyGeneration).toBe(c.card.baseEnergyGeneration! + 2);
        expect(g.player1.sideline[0]).toBe(hidden);
    });
    it("deploys two Corpse Units, clearing the second slot on a full front", () => {
        const g = game(),
            p = g.player1,
            out = bl(1),
            sac = bl(241),
            first = bl(240),
            second = bl(242);
        put(p.frontLine, sac, out, bl(2), bl(3));
        put(p.sideline, first, second);
        fill(g);
        enter(g, bl(245));
        pick(g, sac);
        pick(g, first, second);
        choose(g, "frontLine");
        choose(g, "frontLine");
        pick(g, out);
        expect(p.removal[0]).toBe(out);
        expect(p.frontLine.includes(first) && p.frontLine.includes(second)).toBe(true);
        expect(first.active && second.active).toBe(true);
        expect(p.hand).toHaveLength(1);
    });
    it("plays a Zombie after Giselle sacrifices a non-Zombie", () => {
        const g = game(),
            p = g.player1,
            c = bl(209),
            sac = bl(2),
            z = bl(206);
        put(p.frontLine, c, sac);
        put(p.sideline, z);
        fill(g);
        playMain(g, c);
        pick(g, sac);
        pick(g, z);
        choose(g, "energyLine");
        expect(p.energyLine[0]).toBe(z);
        expect(p.hand).toHaveLength(1);
        expect(z.active).toBe(true);
    });
    it("does not activate a blue discard trigger from Uryu", () => {
        const g = game(),
            p = g.player1,
            c = bl(34),
            d = bl(247);
        put(p.hand, d);
        fill(g);
        enter(g, c);
        pick(g, d);
        expect(p.deck).toHaveLength(5);
        expect(p.hand).toHaveLength(1);
    });
    it("does not let milling a Corpse Unit trigger its draw", () => {
        const g = game(),
            p = g.player1,
            c = bl(240);
        put(p.deck, bl(1), bl(2), c);
        enter(g, bl(36));
        expect(p.sideline.includes(c)).toBe(true);
        expect(p.hand).toHaveLength(0);
    });
    it("Kenpachi with a zero-energy base cannot replace removal", () => {
        const g = game(),
            p = g.player1,
            base = bl(266),
            top = bl(267),
            op = bl(3);
        put(p.frontLine, base);
        put(p.hand, top, bl(1));
        put(g.player2.frontLine, op);
        raid(g, "player1", top, base);
        expect(top.bp).toBe(4000);
        top.battleSidelinedTurn = g.turn;
        moveWithEffects(top, p.sideline, "top", { game: g, controllerId: "player2", source: op });
        expect(p.sideline.includes(top)).toBe(true);
        expect(p.sideline.includes(base)).toBe(true);
    });
    it("Ichibe must remove a hand card only on a successful attack declaration and pickup", () => {
        const g = game(),
            p = g.player1,
            c = bl(260),
            target = bl(39);
        put(p.frontLine, c);
        put(p.deck, target);
        fire(g, c, "whenAttacking");
        choose(g, "0");
        pick(g, target);
        pick(g, target);
        expect(p.removal[0]).toBe(target);
        expect(p.hand).toHaveLength(0);
    });
    it("allows a declined Squad Zero pickup at the Royal Palace", () => {
        const g = game(),
            p = g.player1,
            c = bl(61),
            target = bl(56);
        put(p.energyLine, c);
        put(p.deck, target);
        playMain(g, c);
        expect(runtime(g).pending?.choices?.map((x) => x.id)).toContain("hand");
        choose(g, "top");
        expect(p.deck[0]).toBe(target);
        expect(p.hand).toHaveLength(0);
    });
    it("Senjumaru counts two removed copies, regardless of name", () => {
        const g = game(),
            p = g.player1,
            c = bl(257),
            z = bl(56),
            z2 = bl(56, "copy"),
            enemy = bl(81);
        put(p.hand, z, z2);
        put(g.player2.frontLine, enemy);
        enter(g, c);
        pick(g, z, z2);
        pick(g, enemy);
        expect(g.player2.sideline[0]).toBe(enemy);
        expect(p.removal).toHaveLength(2);
    });
    it.each([3, 40, 84, 214])("resolves color trigger %i", (n) => {
        const g = game(),
            tr = bl(n),
            c = bl(n === 40 ? 39 : n === 84 ? 67 : 1);
        put(g.player1.life, tr);
        put(n === 40 ? g.player1.sideline : n === 84 ? g.player1.hand : g.player2.frontLine, c);
        refreshContinuousEffects(g);
        resolveLifeTrigger(g, "player1", tr);
        pick(g, c);
        if (n === 84) choose(g, "energyLine");
        if (n === 3) expect(!c.active && c.frozen).toBe(true);
        if (n === 40) expect(g.player1.frontLine[0]).toBe(c);
        if (n === 84) expect(g.player1.energyLine[0]).toBe(c);
        if (n === 214) expect(g.player2.hand[0]).toBe(c);
    });
    it.each(["1-029", "1-066", "1-100", "2-049"])("auto-activates 2 rested AP cards without prompting for Final event BLC-%s", (suffix) => {
        const g = game();
        const ap1 = card("ap1", [], { type: "AP" });
        const ap2 = card("ap2", [], { type: "AP" });
        const ap3 = card("ap3", [], { type: "AP" });
        ap1.active = false;
        ap2.active = false;
        ap3.active = false;
        put(g.player1.ap, ap1, ap2, ap3);
        enter(g, bl(suffix));
        expect(runtime(g).pending).toBeUndefined();
        expect([ap1, ap2, ap3].filter((a) => a.active)).toHaveLength(2);
    });
    it("clears Toshiro's holdThroughAttack when an empty attack phase is skipped and surfaces lock status", () => {
        const g = game();
        g.round = 2;
        g.turn = 3;
        const target = bl(1);
        put(g.player2.frontLine, target);
        for (let i = 0; i < 6; i++) {
            put(g.player1.deck, bl(1, `d1-${i}`));
            put(g.player2.deck, bl(1, `d2-${i}`));
        }
        for (let i = 0; i < 3; i++) {
            put(g.player1.ap, card(`ap1-${i}`, [], { type: "AP" }));
            put(g.player2.ap, card(`ap2-${i}`, [], { type: "AP" }));
        }
        enter(g, bl(85));
        pick(g, target);
        expect(target.active).toBe(false);
        expect(target.heldThroughAttack).toBe(true);
        expect(getArmedEffects(g, "player2", target)).toContain(
            "Frozen: stays resting until end of owner's next attack phase",
        );

        while (g.gamePhase !== "mainSecondPlayer") {
            expect(processGameAction(g, g.activePlayer, { type: "advancePhase" }).ok).toBe(true);
        }
        expect(target.active).toBe(false);
        expect(target.heldThroughAttack).toBe(true);

        // No active attackers: mainSecondPlayer skips straight to endSecondPlayer.
        expect(processGameAction(g, "player2", { type: "advancePhase" }).ok).toBe(true);
        expect(g.gamePhase).toBe("endSecondPlayer");
        expect(target.heldThroughAttack).toBeUndefined();

        expect(processGameAction(g, "player2", { type: "advancePhase" }).ok).toBe(true);
        expect(g.activePlayer).toBe("player1");
        expect(target.active).toBe(true);
    });
    it("does not apply Toshiro's holdThroughAttack or stayStuck to an active Sajin (resistRestAndBounce)", () => {
        const g = game();
        const sajin = bl(265);
        put(g.player2.frontLine, sajin);
        enter(g, bl(85));
        pick(g, sajin);
        expect(sajin.active).toBe(true);
        expect(sajin.heldThroughAttack).toBeUndefined();

        enter(g, bl(96));
        pick(g, sajin);
        expect(sajin.active).toBe(true);
        expect(sajin.frozen).toBe(false);
    });
    it("consumes overlapping frozen flags when holdThroughAttack blocks Start Phase ready", () => {
        const g = game();
        g.round = 2;
        g.turn = 3;
        const target = bl(1);
        target.active = false;
        target.frozen = true;
        put(g.player2.frontLine, target);
        for (let i = 0; i < 6; i++) {
            put(g.player1.deck, bl(1, `d1-${i}`));
            put(g.player2.deck, bl(1, `d2-${i}`));
        }
        for (let i = 0; i < 3; i++) {
            put(g.player1.ap, card(`ap1-${i}`, [], { type: "AP" }));
            put(g.player2.ap, card(`ap2-${i}`, [], { type: "AP" }));
        }
        enter(g, bl(85));
        pick(g, target);
        while (g.gamePhase !== "mainSecondPlayer") {
            expect(processGameAction(g, g.activePlayer, { type: "advancePhase" }).ok).toBe(true);
        }
        expect(target.active).toBe(false);
        expect(target.frozen).toBe(false);
        expect(target.heldThroughAttack).toBe(true);

        while (g.activePlayer !== "player1") {
            expect(processGameAction(g, g.activePlayer, { type: "advancePhase" }).ok).toBe(true);
        }
        expect(target.active).toBe(true);
        expect(target.heldThroughAttack).toBeUndefined();
    });
});

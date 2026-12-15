import { describe, it, expect } from "vitest";
import { cards, cardsById, isCardPlayable } from "../../../shared/src/cards/index";
import type { CardInstance } from "../../../shared/src/card";
import type { Ability } from "../../../shared/src/abilityTypes";
import type { EffectChoice } from "../../../shared/src/effectTypes";
import {
    activateAbility,
    canActivateAbility,
    applyCardAction,
    availableAbilities,
    refreshContinuousEffects,
    resolveCardEffects,
    resolveLifeTrigger,
    resumeAbilityResolution,
    runtime,
    expireTimedEffects,
    canRaidTarget,
} from "../../../engine/src/effectResolver";
import { raid } from "../../../engine/src/gameActions";
import { game, card, put } from "./abilityFixture";
type G = ReturnType<typeof game>;
function sl(n: number | string, id?: string) {
    const key =
        typeof n === "number" ? (n > 200 ? "2-" : "1-") + String(n > 200 ? n - 200 : n).padStart(3, "0") : n;
    const c = cardsById["TSK-" + key];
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
describe("That Time I Got Reincarnated as a Slime", () => {
    it("registers every set, promo, Raid, trigger, printed BP and affinity", () => {
        const set = cards.filter((c) => c.id.startsWith("TSK-"));
        expect(set).toHaveLength(201);
        expect(set.filter((c) => c.type === "AP")).toHaveLength(13);
        expect(set.filter((c) => c.raid)).toHaveLength(21);
        for (const [trait, n] of [
            ["Kijin", 36],
            ["Team Reborn", 7],
            ["Demon Lord", 39],
        ] as const)
            expect(set.filter((c) => c.traits?.includes(trait))).toHaveLength(n);
        for (const c of set) {
            expect(isCardPlayable(c), c.id).toBe(true);
            if (c.type === "Character") expect(c.baseBp, c.id).toBeGreaterThan(0);
            if (c.trigger)
                expect(
                    c.abilities?.some((a) => a.timing === "trigger"),
                    c.id,
                ).toBe(true);
            if (
                c.abilityText?.includes("[When Played]") &&
                !["TSK-2-003", "TSK-2-029", "TSK-2-032"].includes(c.id)
            )
                expect(
                    c.abilities?.some((a) => a.timing === "onPlay"),
                    c.id,
                ).toBe(true);
        }
    });
    it("counts Soei twice for Kijin thresholds but only boosts him once", () => {
        const g = game(),
            p = g.player1,
            soei = sl(208),
            shuna = sl(207),
            beni = sl(210),
            k = sl(14);
        put(p.frontLine, soei, shuna);
        put(p.hand, k);
        fill(g);
        enter(g, beni);
        expect(p.hand).toHaveLength(2);
        expect(soei.bp).toBe(soei.card.baseBp! + 500);
        fire(g, shuna);
        expect(runtime(g).pending?.targetInstanceIds).toContain(k.instanceId);
    });
    it.each([4500, 5000, 6500, 7000])("checks conditional Diablo keywords at %i BP", (n) => {
        const g = game(),
            d = sl(6);
        enter(g, d);
        applyCardAction([d], { action: "bp", n: n - d.bp, duration: "turn" }, ctx(g, d));
        refreshContinuousEffects(g);
        expect(!!d.effectiveKeywords?.impact).toBe(n >= 5000);
        expect(!!d.effectiveKeywords?.snipe).toBe(n >= 7000);
    });
    it("stacks Soei block changes at each declaration", () => {
        const g = game(),
            s = sl(21),
            enemy = sl(27);
        put(g.player1.frontLine, s);
        put(g.player2.frontLine, enemy);
        fire(g, s, "whenBlocking");
        expect(s.bp).toBe(2500);
        enemy.raided = true;
        runtime(g).combat = {
            attackerId: enemy.instanceId,
            controllerId: "player2",
            defenderId: "player1",
            damageRemaining: 0,
            stage: "effects",
        };
        fire(g, s, "whenBlocking");
        expect(s.bp).toBe(3500);
    });
    it("removes printed effects and all attachments, preserves granted effects and triggers, restores next turn", () => {
        const g = game(),
            s = sl(42),
            base = sl(41),
            hidden = sl(1);
        put(g.player1.frontLine, s);
        hidden.faceUp = false;
        s.stackedInstances = [base, hidden];
        s.cardStack = [base.card, hidden.card];
        s.raided = true;
        applyCardAction([s], { action: "keyword", k: "doubleBlock", v: true, duration: "turn" }, ctx(g, s));
        enter(g, sl(63));
        expect(s.bp).toBe(3000);
        pick(g, s);
        expect(s.bp).toBe(4000);
        expect(s.raided).toBe(false);
        expect(s.effectiveKeywords?.doubleBlock).toBe(true);
        expect(g.player1.sideline.includes(base) && g.player1.sideline.includes(hidden)).toBe(true);
        expect(availableAbilities(s, g.turn).some((a) => a.timing === "whenSidelined")).toBe(false);
        const tr = sl(43);
        put(g.player1.energyLine, tr);
        applyCardAction([tr], { action: "loseBaseAbilities" }, ctx(g, s));
        expect(availableAbilities(tr, g.turn).some((a) => a.timing === "trigger")).toBe(true);
        g.activePlayer = "player2";
        expireTimedEffects(g, "start");
        expect(s.bp).toBe(4000);
        g.activePlayer = "player1";
        expireTimedEffects(g, "start");
        expect(s.bp).toBe(3000);
    });
    it("leaves a blanked Raid in place for Rimuru's draw", () => {
        const g = game(),
            p = g.player1,
            r = sl(218),
            c = sl(56);
        put(p.frontLine, r, c);
        c.raided = true;
        fill(g);
        playMain(g, r);
        pick(g, c);
        expect(c.raided).toBe(true);
        expect(p.hand).toHaveLength(1);
        expect(c.baseAbilitiesLostUntil).toBe("player1");
    });
    it.each([1, 2])("removes up to two events and checks exact payment %i", (n) => {
        const g = game(),
            c = sl(59),
            events = [sl(64), sl(65)].slice(0, n);
        put(g.player1.frontLine, c);
        put(g.player1.sideline, ...events);
        playMain(g, c, 1);
        pick(g, ...events);
        expect(g.player1.removal).toHaveLength(n);
        expect(!!c.effectiveKeywords?.cannotBeBlockedBy4000).toBe(n === 2);
    });
    it("stores and recovers the actual Sealed Cave card", () => {
        const g = game(),
            cave = sl(108),
            s = sl(42);
        put(g.player1.deck, s);
        enter(g, cave);
        pick(g, s);
        expect(cave.stackedInstances?.[0]).toBe(s);
        expect(s.faceUp).toBe(false);
        playMain(g, cave);
        expect(g.player1.hand[0]).toBe(s);
        expect(g.player1.sideline[0]).toBe(cave);
    });
    it.each([2, 9])("allows either transformed Gobta Raid name %i", (n) => {
        const g = game(),
            source = sl(227),
            base = sl(n);
        put(g.player1.hand, source);
        put(g.player1.frontLine, base);
        expect(canRaidTarget(g, "player1", source, base)).toBe(true);
    });
    it("Hinata becomes a face-up base, replays entry, and detaches on attack", () => {
        const g = game(),
            p = g.player1,
            base = sl(232),
            h = sl(234);
        put(p.frontLine, h);
        put(p.energyLine, base);
        fill(g);
        h.active = false;
        playMain(g, base);
        pick(g, h);
        expect(h.active && h.raided && base.faceUp).toBe(true);
        expect(p.hand).toHaveLength(1);
        expect(h.effectiveKeywords?.cannotBeChosenByTrigger).toBe(true);
        fire(g, h, "whenAttacking");
        choose(g, "yes");
        expect(h.raided).toBe(false);
        expect(p.sideline.includes(base)).toBe(true);
        expect(h.effectiveKeywords?.impact).toBe(1);
    });
    it("resolves every purple choice in order and spends Answer only once", () => {
        const g = game(),
            p = g.player1,
            r = sl(241),
            first = sl(230),
            second = sl(230, "copy"),
            enemy = sl(2);
        put(p.frontLine, r);
        put(g.player2.frontLine, enemy);
        fill(g);
        enter(g, sl(257));
        first.active = false;
        enter(g, first);
        choose(g, "all");
        expect(p.hand).toHaveLength(2);
        pick(g, p.hand[0]);
        expect(runtime(g).pending?.choiceController).toBe("player2");
        pick(g, enemy);
        expect(g.player2.sideline.includes(enemy)).toBe(true);
        expect(first.active).toBe(true);
        enter(g, second);
        expect(runtime(g).pending?.choices?.map((c) => c.id)).not.toContain("all");
    });
    it("Rimuru enables all modes on repeated purple attacks", () => {
        const g = game(),
            p = g.player1,
            r = sl(244),
            c = sl(239),
            cost = sl(1);
        put(p.frontLine, r, c, sl(2));
        put(p.hand, cost);
        playMain(g, r);
        pick(g, cost);
        for (let i = 1; i <= 2; i++) {
            fire(g, c, "whenAttacking");
            choose(g, "all");
            expect(c.bp).toBe(c.card.baseBp! + i * 1000);
        }
    });
    it("Soka deploys for both sides without triggering either entry effect", () => {
        const g = game(),
            soka = sl(229),
            own = sl(241),
            enemy = sl(11);
        put(g.player1.energyLine, soka);
        put(g.player1.hand, own);
        put(g.player2.hand, enemy);
        fill(g);
        put(g.player2.deck, card("deck"));
        playMain(g, soka);
        pick(g, own);
        choose(g, "energyLine");
        expect(runtime(g).pending?.choiceController).toBe("player2");
        pick(g, enemy);
        expect(g.player1.energyLine.includes(own)).toBe(true);
        expect(g.player2.frontLine.includes(enemy)).toBe(true);
        expect(g.player1.deck).toHaveLength(6);
        expect(g.player2.deck).toHaveLength(1);
        expect(runtime(g).pending).toBeUndefined();
    });
    it("Veldora can discard instead of being sidelined on its own turn", () => {
        const g = game(),
            v = sl(225),
            cost = sl(41);
        put(g.player1.frontLine, v);
        put(g.player1.hand, cost);
        const source = card("effect", [
            {
                timing: "onPlay",
                steps: [
                    {
                        do: "act",
                        target: { ref: "all", side: "self", zones: ["frontLine"] },
                        action: { action: "sideline" },
                    },
                ],
            },
        ]);
        put(g.player1.energyLine, source);
        fire(g, source);
        pick(g, cost);
        expect(g.player1.frontLine.includes(v)).toBe(true);
        expect(g.player1.sideline.includes(cost)).toBe(true);
    });
    it("uncovering Milim keeps the rested base without entry abilities", () => {
        const g = game(),
            p = g.player1,
            base = sl(264),
            top = sl(266);
        put(p.frontLine, base);
        put(p.hand, top);
        fill(g);
        raid(g, "player1", top, base);
        top.active = false;
        applyCardAction([top], { action: "toHand" }, ctx(g, top));
        expect(p.hand).toHaveLength(0);
        g.activePlayer = "player2";
        g.turn++;
        expireTimedEffects(g, "start");
        fire(g, top, "opponentAttackEnd");
        expect(p.frontLine[0]).toBe(base);
        expect(base.active).toBe(false);
        expect(p.sideline.includes(top)).toBe(true);
        expect(runtime(g).pending).toBeUndefined();
    });
    it("plays an Invitation Raid from the deck and orders the rest", () => {
        const g = game(),
            p = g.player1,
            base = sl(70),
            c = sl(71),
            one = sl(1),
            two = sl(2);
        put(p.frontLine, base);
        put(p.deck, one, two, c);
        enter(g, sl(99));
        pick(g, c);
        choose(g, "raid");
        pick(g, base);
        answer(g, { bottomInstanceIds: [one.instanceId, two.instanceId] });
        expect(c.raided).toBe(true);
        expect(c.effectiveKeywords?.mustBlockEach).toBe(true);
        expect(p.deck).toHaveLength(2);
        expect(p.deck.includes(c)).toBe(false);
    });
    it("unlocks Meeting when an ability plays a character, then locks other copies", () => {
        const g = game(),
            p = g.player1,
            m = sl(272),
            copy = sl(272, "copy"),
            target = sl(74);
        put(p.energyLine, m, copy);
        put(p.hand, target);
        fill(g);
        expect(canActivateAbility(m, 1, ctx(g, m))).toBe(false);
        enter(g, sl(88));
        pick(g, target);
        choose(g, "frontLine");
        expect(target.active).toBe(true);
        playMain(g, m);
        expect(p.hand).toHaveLength(1);
        expect(canActivateAbility(copy, 1, ctx(g, copy))).toBe(false);
    });
    it("recognizes a life-trigger Raid as a Veldora ability play", () => {
        const g = game(),
            p = g.player1,
            c = sl(71),
            base = sl(70);
        put(p.frontLine, base);
        put(p.life, c);
        put(p.energyLine, card("generator", [], { baseEnergyGeneration: 4 }));
        refreshContinuousEffects(g);
        resolveLifeTrigger(g, "player1", c);
        pick(g, base);
        expect(c.raided).toBe(true);
        expect(c.bp).toBe(5000);
        expect(c.effectiveKeywords?.mustBlockEach).toBe(true);
    });
    it("permits a full-line replacement when deploying Ramiris's character", () => {
        const g = game(),
            p = g.player1,
            incoming = sl(74),
            out = sl(2);
        put(p.frontLine, out, sl(3), sl(4));
        put(p.hand, incoming);
        enter(g, sl(88));
        pick(g, incoming);
        choose(g, "frontLine");
        pick(g, out);
        expect(p.frontLine.includes(incoming)).toBe(true);
        expect(p.removal.includes(out)).toBe(true);
        expect(incoming.active).toBe(true);
    });
    it("activates a sideline Hinata and then replays her with Luminus", () => {
        const g = game(),
            p = g.player1,
            h = sl(232),
            l = sl(247);
        put(p.frontLine, h);
        enter(g, l);
        pick(g, h);
        pick(g, h);
        choose(g, "energyLine");
        expect(p.energyLine.includes(h)).toBe(true);
        expect(h.active).toBe(false);
        expect(p.sideline.includes(h)).toBe(false);
    });
    it("Soei plays the bottom Raid base and leaves the next one attached", () => {
        const g = game(),
            p = g.player1,
            s = sl(60),
            a = sl(59),
            b = sl(221);
        s.raided = true;
        s.stackedInstances = [a, b];
        s.cardStack = [a.card, b.card];
        put(p.frontLine, s);
        put(p.sideline, sl(62), sl(63), sl(64), sl(65));
        playMain(g, s);
        choose(g, "energyLine");
        expect(p.energyLine[0]).toBe(a);
        expect(a.active).toBe(true);
        expect(s.stackedInstances?.[0]).toBe(b);
        expect(s.raided).toBe(true);
    });
    it("keeps a Shion draw optional when blocked", () => {
        const g = game(),
            s = sl(251);
        put(g.player1.frontLine, s, sl(241));
        fill(g);
        playMain(g, s);
        choose(g, "0");
        fire(g, s, "whenBlocked");
        choose(g, "no");
        expect(g.player1.hand).toHaveLength(0);
    });
    it("promo Rimuru can use both boosts on another character", () => {
        const g = game(),
            c = sl("P-001"),
            ally = sl(2),
            cost = sl(3);
        put(g.player1.frontLine, ally);
        put(g.player1.hand, cost);
        enter(g, c);
        pick(g, ally);
        playMain(g, c);
        pick(g, cost);
        pick(g, ally);
        expect(ally.bp).toBe(ally.card.baseBp! + 2000);
    });
    it("promo Shizu mills before the sideline threshold check", () => {
        const g = game(),
            p = g.player1,
            c = sl("P-002");
        put(p.frontLine, c);
        put(p.hand, sl(1));
        put(p.sideline, sl(85), sl(6));
        put(p.deck, sl(42), sl(56));
        fire(g, c, "whenAttacking");
        choose(g, "2");
        expect(p.sideline).toHaveLength(4);
        expect(runtime(g).pending).toBeUndefined();
    });
    it("promo Milim chooses between front and extra energy", () => {
        const g = game(),
            c = sl("P-003");
        enter(g, c);
        choose(g, "1");
        expect(c.effectiveKeywords?.frontEnergy).toBe(true);
    });
    it("promo Rimuru discounts only in an empty field and loses BP only in play", () => {
        const g = game(),
            p = g.player1,
            c = sl("P-004");
        put(p.hand, c);
        refreshContinuousEffects(g);
        expect(c.energyRequired).toBe(Math.max(0, c.card.baseEnergyRequired! - 2));
        expect(c.bp).toBe(4000);
        p.hand.pop();
        enter(g, c);
        expect(c.bp).toBe(2000);
    });
    it("promo Shion recovers a Team Reborn character", () => {
        const g = game(),
            c = sl("P-005"),
            target = sl(249);
        put(g.player1.sideline, target);
        enter(g, c);
        choose(g, "0");
        pick(g, target);
        expect(g.player1.hand[0]).toBe(target);
    });
    it("promo Milim requires distinct names and keeps her protection until next turn", () => {
        const g = game(),
            p = g.player1,
            c = sl("P-006");
        put(p.frontLine, sl(83), sl(75));
        enter(g, c);
        expect(!!c.effectiveKeywords?.frontEnergy).toBe(false);
        put(p.energyLine, sl(86));
        refreshContinuousEffects(g);
        expect(c.effectiveKeywords?.frontEnergy).toBe(true);
        applyCardAction([c], { action: "sideline" }, ctx(g, c));
        expect(p.frontLine.includes(c)).toBe(true);
        expireTimedEffects(g, "start");
        expect(!!c.effectiveKeywords?.sideliningImmune).toBe(false);
    });
    it("Sealed Cave pays its cost even with no stored card", () => {
        const g = game(),
            cave = sl(108);
        put(g.player1.energyLine, cave);
        playMain(g, cave);
        expect(g.player1.sideline[0]).toBe(cave);
        expect(g.player1.hand).toHaveLength(0);
    });
    it("Soei charges character targeting but not event targeting", () => {
        const g = game(),
            soei = sl(208),
            cost = sl(1),
            source = sl(43);
        put(g.player2.frontLine, soei);
        put(g.player1.hand, cost);
        enter(g, source);
        pick(g, soei);
        pick(g, cost);
        expect(g.player2.hand.includes(soei)).toBe(true);
        expect(g.player1.sideline.includes(cost)).toBe(true);
        const enemy = sl(208, "other");
        put(g.player2.frontLine, enemy);
        enter(g, sl(66));
        pick(g, enemy);
        expect(enemy.active).toBe(false);
    });
    it("Master Chef resolves suppression before a sideline and prevents the printed draw", () => {
        const g = game(),
            s = sl(102);
        put(g.player1.frontLine, sl(252));
        put(g.player2.frontLine, s);
        put(g.player2.deck, sl(1), sl(2));
        enter(g, sl(257));
        enter(g, sl(258));
        pick(g, s);
        choose(g, "all");
        expect(g.player2.sideline.includes(s)).toBe(true);
        expect(g.player2.hand).toHaveLength(0);
    });
    it("Master Chef without Answer leaves the printed draw intact when choosing only sideline", () => {
        const g = game(),
            s = sl(102);
        put(g.player1.frontLine, sl(252));
        put(g.player2.frontLine, s);
        put(g.player2.deck, sl(1), sl(2));
        enter(g, sl(258));
        pick(g, s);
        choose(g, "1");
        expect(g.player2.hand).toHaveLength(2);
    });
    it.each([5, 55, 70, 232])("resolves color trigger %i", (n) => {
        const g = game(),
            tr = sl(n),
            target = n === 70 ? sl(86) : n === 232 ? sl(241) : sl(2);
        put(g.player1.life, tr);
        put(n === 70 ? g.player1.hand : n === 232 ? g.player1.sideline : g.player2.frontLine, target);
        refreshContinuousEffects(g);
        resolveLifeTrigger(g, "player1", tr);
        pick(g, target);
        if (n === 70) choose(g, "energyLine");
        if (n === 5) expect(!target.active && target.frozen).toBe(true);
        if (n === 55) expect(g.player2.hand[0]).toBe(target);
        if (n === 70) expect(g.player1.energyLine[0]).toBe(target);
        if (n === 232) expect(g.player1.frontLine[0]).toBe(target);
    });
    it.each(["1-030", "1-062", "1-096", "2-056"])("auto-activates 2 rested AP cards without prompting for Final event TSK-%s", (suffix) => {
        const g = game();
        const ap1 = card("ap1", [], { type: "AP" });
        const ap2 = card("ap2", [], { type: "AP" });
        const ap3 = card("ap3", [], { type: "AP" });
        ap1.active = false;
        ap2.active = false;
        ap3.active = false;
        put(g.player1.ap, ap1, ap2, ap3);
        enter(g, sl(suffix));
        expect(runtime(g).pending).toBeUndefined();
        expect([ap1, ap2, ap3].filter((a) => a.active)).toHaveLength(2);
    });
});

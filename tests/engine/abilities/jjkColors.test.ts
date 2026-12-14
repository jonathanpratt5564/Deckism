import { describe, expect, it } from "vitest";
import { cards, cardsById, isCardPlayable } from "../../../shared/src/cards";
import { getCardCopyLimit } from "../../../shared/src/deck";
import { processGameAction } from "../../../engine/src/actionProcessor";
import { getLegalGameActions } from "../../../engine/src/legalActions";
import {
    activateAbility,
    availableAbilities,
    canActivateAbility,
    allInstances, expireTimedEffects,
    moveWithEffects,
    refreshContinuousEffects,
    resolveAbilityQueue,
    resolveCardEffects,
    resolveLifeTrigger,
    resumeAbilityResolution,
    runtime,
    totalEnergy,
} from "../../../engine/src/effectResolver";
import { endTurn } from "../../../engine/src/gameActions";
import { card, game, put } from "./abilityFixture";
import type { GameState } from "../../../shared/src/gameTypes";
import type { EffectChoice } from "../../../shared/src/effectTypes";
import type { AbilityTiming } from "../../../shared/src/abilityTypes";

const numbered = cards.filter((c) => /^JJK-\d-\d{3}$/.test(c.id));
let serial = 0;
function printed(id: string) {
    const definition = structuredClone(cardsById["JJK-" + id]);
    return card(definition.id + "-" + serial++, definition.abilities, definition);
}
function setup(
    id: string,
    zone: "frontLine" | "energyLine" | "event" | "hand" | "sideline" | "life" = "frontLine",
) {
    const g = game(),
        s = printed(id),
        player = g.player1,
        opponent = g.player2;
    put(player[zone], s);
    refreshContinuousEffects(g);
    const choose = (choice: EffectChoice) =>
        resumeAbilityResolution(g, runtime(g).pending!.choiceController!, choice);
    const pick = (...targets: ReturnType<typeof card>[]) =>
        choose({ targetInstanceIds: targets.map((c) => c.instanceId) });
    const run = (timing: AbilityTiming = "onPlay") => resolveCardEffects(g, "player1", s, timing);
    const main = (index = 0) => {
        refreshContinuousEffects(g);
        return activateAbility(g, "player1", s, index);
    };
    const legal = (index = 0) =>
        canActivateAbility(s, index, { game: g, controllerId: "player1", source: s });
    return { g, s, player, opponent, choose, pick, run, main, legal };
}
// Submit genuine match actions after cloning, as the match service does between requests.
function finishMinimum(g: GameState) {
    for (let i = 0; runtime(g).pending; i++) {
        expect(i).toBeLessThan(80);
        const prompt = runtime(g).pending!;
        const choice: EffectChoice = {};
        if (prompt.arrange) choice[prompt.topOnly ? "topInstanceIds" : "bottomInstanceIds"] = prompt.targetInstanceIds;
        else if (prompt.status === "requiresTarget") choice.targetInstanceIds = prompt.targetInstanceIds?.slice(0,prompt.minimumTargets ?? 0);
        else if (prompt.minimumTargets !== undefined) choice.options = prompt.choices?.slice(0,prompt.minimumTargets).map(option=>option.id);
        else choice.option = prompt.choices?.find(option=>option.id === "no")?.id ?? prompt.choices?.[0].id;
        const next = structuredClone(g);
        const result = processGameAction(next,prompt.choiceController!,{type:"resolveEffect",choice});
        expect(result.ok, result.ok ? "" : result.error).toBe(true);
        g = next;
    }
    expect(runtime(g).queue).toHaveLength(0);
    return g;
}

describe("JJK printed effects", () => {
    it("registers every printed number and its stats, affinities, trigger and abilities", () => {
        expect(numbered).toHaveLength(193);
        for (const [color, expected] of Object.entries({ Yellow: 51, Blue: 57, Purple: 48, Red: 37 })) {
            expect(numbered.filter((c) => c.color === color)).toHaveLength(expected);
        }
        for (const c of numbered) {
            expect(isCardPlayable(c), c.id).toBe(true);
            if (c.type === "Character") expect(c.baseBp, c.id).toBeTypeOf("number");
            if (c.abilityText && c.abilityText !== "-")
                expect(
                    !!(
                        c.abilities?.length ||
                        c.numericModifiers.size ||
                        c.booleanModifiers.size ||
                        c.aliases?.length
                    ),
                    c.id,
                ).toBe(true);
            if (c.triggerText?.startsWith("[")) expect(c.trigger, c.id).toBeTruthy();
        }
        expect(cards.filter((c) => c.id.startsWith("JJK-") && c.type === "AP").every(isCardPlayable)).toBe(
            true,
        );
        expect(getCardCopyLimit("JJK-3-072")).toBe(3);
    });

    it.each(numbered)(
        "$id is legal from either seat with sufficient resources and blocked outside main",
        (definition) => {
            for (const seat of ["player1", "player2"] as const) {
                const g = game(),
                    s = printed(definition.id.slice(4)),
                    player = g[seat];
                g.activePlayer = seat;
                g.gamePhase = seat === "player1" ? "mainFirstPlayer" : "mainSecondPlayer";
                put(player.hand, s);
                put(player.energyLine, card("generator", [], { baseEnergyGeneration: 20 }));
                put(player.ap, card("a"), card("b"), card("c"));
                for (let i = 0; i < 4; i++) put(player.sideline, printed("1-063"));
                put(player.life, card("life"), card("life2"));
                const eligible = getLegalGameActions(g, seat).plays.some(
                    (p) => p.instanceId === s.instanceId,
                );
                expect(eligible, s.card.id).toBe(true);
                // Try a wrong-phase action first. Rejection must leave the card and AP untouched.
                g.gamePhase = seat === "player1" ? "attackFirstPlayer" : "attackSecondPlayer";
                expect(getLegalGameActions(g, seat).plays).toHaveLength(0);
                const action = {type:"playCard" as const,instanceId:s.instanceId,line: s.card.type==="Field" ? "energyLine" as const : "frontLine" as const};
                expect(processGameAction(g,seat,action).ok).toBe(false);
                expect(player.hand).toContain(s);
                expect(player.ap.every(ap=>ap.active)).toBe(true);
                g.gamePhase = seat === "player1" ? "mainFirstPlayer" : "mainSecondPlayer";
                if (seat === "player2") put(player.deck,printed("1-024"));
                const before = allInstances(g).length;
                const played = processGameAction(g,seat,action);
                expect(played.ok, played.ok ? "" : played.error).toBe(true);
                const after = finishMinimum(g);
                const ids = allInstances(after).map(card=>card.instanceId);
                expect(new Set(ids).size).toBe(before);
                const refreshesAp = s.card.id === "JJK-1-063";
                expect(after[seat].ap.filter(ap=>!ap.active)).toHaveLength(
                    refreshesAp ? 0 : s.card.baseAp ?? 0,
                );
                if(s.card.type==="Event") expect(after[seat].sideline.some(card=>card.instanceId===s.instanceId)).toBe(true);
            }
        },
    );

    it("Domain Expansion pays its cost, then activates up to two AP cards", () => {
        const g = game(),
            domain = printed("1-067"),
            player = g.player1;
        put(player.hand, domain);
        put(player.energyLine, card("generator", [], { baseEnergyGeneration: 3 }));
        const apCards = [
            card("ap1", [], { type: "AP" }),
            card("ap2", [], { type: "AP" }),
            card("ap3", [], { type: "AP" }),
        ];
        apCards[1].active = false;
        apCards[2].active = false;
        put(player.ap, ...apCards);

        const result = processGameAction(g, "player1", {
            type: "playCard",
            instanceId: domain.instanceId,
        });

        expect(result.ok, result.ok ? "" : result.error).toBe(true);
        expect(runtime(g).pending?.maximumTargets).toBe(2);
        resumeAbilityResolution(g, "player1", { targetInstanceIds: ["ap2", "ap3"] });
        expect(player.ap.filter(ap => ap.active)).toHaveLength(2);
        expect(player.ap.filter(ap => !ap.active)).toHaveLength(1);
        expect(player.sideline).toContain(domain);
    });

    it("simultaneous deployment clears old slots first and lets either entry resolve first", () => {
        const { g, player, run, pick, choose } = setup("3-072", "event");
        const a = printed("3-055"),
            b = printed("3-055");
        const old = [0, 1, 2, 3].map((i) => card("old" + i));
        put(player.frontLine, ...old);
        put(player.hand, a, b);
        put(player.deck, card("one"), card("two"), card("three"));
        run();
        pick(a, b);
        choose({ option: "frontLine" });
        choose({ option: "frontLine" });
        expect(runtime(g).pending?.targetInstanceIds).toEqual(old.map((c) => c.instanceId));
        expect(runtime(g).pending?.minimumTargets).toBe(2);
        expect(player.hand).toContain(a);
        expect(player.hand).toContain(b);
        pick(old[0], old[1]);
        expect(player.frontLine).toEqual([old[2], old[3], a, b]);
        expect(runtime(g).pending?.choices?.map((c) => c.id)).toEqual([
            a.instanceId + ":0",
            b.instanceId + ":0",
        ]);
        choose({ option: b.instanceId + ":0" });
        expect(runtime(g).pending?.sourceInstanceId).toBe(b.instanceId);
        pick(player.hand[0]);
        pick(player.hand[0]);
        expect(runtime(g).pending).toBeUndefined();
    });

    it.each(["1-008", "1-017"])("%s keeps the above-Raid ability on normal play", (id) => {
        const { g, s, player, run } = setup(id);
        put(player.ap, card("ap"));
        run();
        expect(runtime(g).pending).toBeUndefined();
        if (id === "1-017") {
            expect(s.effectiveKeywords?.step).toBe(true);
            expect(s.effectiveKeywords?.impact).toBeUndefined();
            s.raided = true;
            refreshContinuousEffects(g);
            expect(s.effectiveKeywords?.impact).toBe(1);
            expect(s.bp).toBe(4000);
        } else {
            activateAbility(g, "player1", s, 0);
            expect(s.effectiveKeywords?.damage).toBe(2);
        }
    });
    it.each([0, 1])("yellow search only discards after keeping a legal card (%i)", (keep) => {
        const { run, player, choose, pick, g } = setup("2-001");
        const good = printed("1-009"),
            bad = printed("1-023");
        put(player.deck, bad, good);
        run();
        expect(runtime(g).pending?.targetInstanceIds).toEqual([good.instanceId]);
        pick(...(keep ? [good] : []));
        choose({ bottomInstanceIds: keep ? [bad.instanceId] : [good.instanceId, bad.instanceId] });
        if (keep) pick(good);
        expect(player.sideline.length).toBe(keep);
        expect(player.deck.length).toBe(2 - keep);
    });
    it("never loses the last looked-at card when placing it on top or sidelining it", () => {
        for (const option of ["top", "sideline"]) {
            const { player, run, pick, choose, g } = setup("2-005");
            const dog = printed("1-024");
            put(player.deck, dog);
            run();
            pick(dog);
            choose({ option });
            expect(player[option === "top" ? "deck" : "sideline"]).toContain(dog);
            expect(runtime(g).pending).toBeUndefined();
        }
    });
    it("a field and a character react once to the named ally's attack and main ability", () => {
        const { g, player, s, pick, main } = setup("1-027", "energyLine");
        const megumi = printed("3-007"),
            dog = printed("1-024");
        put(player.frontLine, megumi, dog);
        put(player.ap, card("ap"));
        put(g.player2.life, card("life"), card("life2"));
        main();
        expect(megumi.bp).toBe(megumi.card.baseBp! + 1000);
        expect(dog.bp).toBe(dog.card.baseBp! + 1000);
        dog.active = false;
        g.gamePhase = "attackFirstPlayer";
        expect(processGameAction(g, "player1", { type: "attack", instanceId: megumi.instanceId }).ok).toBe(
            true,
        );
        pick(dog);
        expect(dog.active).toBe(true);
        expect(runtime(g).used).toContain(s.instanceId + ":1");
    });
    it.each([false, true])("site readiness lock expires when its source leaves (remove=%s)", (remove) => {
        const { s, g, run, pick, player, opponent } = setup("1-028", "energyLine");
        const target = card("target");
        put(opponent.frontLine, target);
        run();
        pick(target);
        if (remove)
            moveWithEffects(s, player.sideline, "top", { game: g, source: s, controllerId: "player1" });
        endTurn(opponent, g);
        expect(target.active).toBe(remove);
    });
    it.each([false, true])("enforces Gojo's targeting AP at selection (AP=%s)", (canPay) => {
        const { g, opponent, player, run, pick } = setup("1-029", "event");
        const gojo = printed("1-011");
        put(opponent.frontLine, gojo);
        const ap = card("ap");
        ap.active = canPay;
        put(player.ap, ap);
        refreshContinuousEffects(g);
        run();
        if (canPay) pick(gojo);
        expect(opponent.removal.includes(gojo)).toBe(canPay);
        expect(ap.active).toBe(false);
    });
    it("discounts the next non-Gojo only and spends the discount on a successful play", () => {
        const { g, player, run } = setup("1-012");
        const ally = printed("1-001"),
            gojo = printed("1-009");
        put(player.hand, ally, gojo);
        run();
        let plays = getLegalGameActions(g, "player1").plays;
        expect(plays.some((p) => p.instanceId === ally.instanceId)).toBe(true);
        expect(plays.some((p) => p.instanceId === gojo.instanceId)).toBe(false);
        expect(
            processGameAction(g, "player1", {
                type: "playCard",
                instanceId: ally.instanceId,
                line: "energyLine",
            }).ok,
        ).toBe(true);
        expect(g.effects?.nextNonGojoDiscount?.player1).toBeUndefined();
    });
    it.each(["frontLine", "energyLine"] as const)(
        "deploys a Shikigami active from sideline onto %s",
        (line) => {
            const { player, run, pick, choose } = setup("1-021");
            const dog = printed("1-024");
            put(player.sideline, dog);
            run();
            pick(dog);
            choose({ option: line === "frontLine" ? "0" : "1" });
            expect(player[line]).toContain(dog);
            expect(dog.active).toBe(true);
        },
    );
    it.each(["Character", "Field"] as const)(
        "opponent clears a full line, drawing only after removing a site (%s)",
        (type) => {
            const { g, s, opponent, player, run, pick } = setup("3-012", "event");
            const target = card("target"),
                clear = card("clear", [], { type });
            put(opponent.energyLine, target);
            put(opponent.frontLine, clear, card("1"), card("2"), card("3"));
            put(player.deck, card("draw"));
            run();
            pick(target);
            expect(runtime(g).pending?.choiceController).toBe("player2");
            pick(clear);
            expect(opponent.frontLine).toContain(target);
            expect(opponent.removal).toContain(clear);
            expect(player.hand.length).toBe(type === "Field" ? 1 : 0);
            expect(player.sideline).toContain(s);
        },
    );
    it("front-line generation pays for both ordinary plays and five-energy mains", () => {
        const { g, s, player, main, legal } = setup("3-065");
        const elephant = printed("3-009");
        put(player.frontLine, elephant);
        put(player.energyLine, card("4", [], { baseEnergyGeneration: 4 }));
        refreshContinuousEffects(g);
        expect(totalEnergy(player)).toBe(5);
        expect(legal()).toBe(true);
        moveWithEffects(elephant, player.hand, "top", { game: g, source: s, controllerId: "player1" });
        expect(legal()).toBe(false);
        expect(() => main()).toThrow();
    });
    it("Rabbit Stampede only reacts to returning from the field", () => {
        const { g, player, s, pick } = setup("3-008");
        const dog = printed("1-024");
        dog.active = false;
        put(player.energyLine, dog);
        moveWithEffects(s, player.hand, "top", { game: g, source: s, controllerId: "player1" });
        resolveAbilityQueue(g);
        pick(dog);
        expect(dog.active).toBe(true);
    });
    it("Kokichi's alias qualifies for raid and Ultra Cannon", () => {
        const { g, player, opponent, run, pick } = setup("3-036", "event");
        const alias = printed("3-029"),
            raider = printed("3-027"),
            victim = card("victim", [], { baseBp: 5000 });
        put(player.frontLine, alias);
        put(player.hand, raider);
        put(player.ap, card("ap"), card("ap2"));
        put(player.energyLine, card("gen", [], { baseEnergyGeneration: 10 }));
        put(opponent.frontLine, victim);
        expect(
            getLegalGameActions(g, "player1").plays.find((x) => x.instanceId === raider.instanceId)
                ?.raidTargetIds,
        ).toContain(alias.instanceId);
        run();
        pick(victim);
        expect(opponent.sideline).toContain(victim);
    });
    it("Goodwill Event can raid a recovered Kyoto character from hand", () => {
        const { player, run, pick, choose } = setup("1-096", "event");
        const base = printed("1-079"),
            raider = printed("1-081");
        put(player.frontLine, base);
        put(player.sideline, raider);
        put(player.energyLine, card("energy", [], { baseEnergyGeneration: 10 }));
        run();
        pick(raider);
        pick(raider);
        choose({ option: "2" });
        pick(base);
        expect(raider.stackedInstances).toContain(base);
        expect(raider.raided).toBe(true);
        expect(raider.active).toBe(true);
    });
    it("Boogie Woogie gives the opponent the deploy choice and suppresses entry draw", () => {
        const { g, opponent, run, pick } = setup("1-098", "event");
        const target = card("victim"),
            miwa = printed("1-083");
        put(opponent.frontLine, target);
        put(opponent.hand, miwa);
        run();
        pick(target);
        expect(runtime(g).pending?.choiceController).toBe("player2");
        pick(miwa);
        expect(opponent.frontLine).toContain(miwa);
        expect(miwa.active).toBe(false);
        expect(opponent.deck).toContain(target);
    });
    it("enforces Miwa's required block and scales the BP loss by other allies on her line", () => {
        const { s: miwa, g, player, opponent } = setup("1-084");
        const attacker = card("attacker", [], { baseBp: 5500 });
        put(player.frontLine, printed("1-079"), card("ordinary"));
        put(opponent.frontLine, attacker);
        put(player.life, card("life"));
        g.activePlayer = "player2";
        g.gamePhase = "attackSecondPlayer";
        expect(processGameAction(g, "player2", { type: "attack", instanceId: attacker.instanceId }).ok).toBe(
            true,
        );
        expect(runtime(g).pending?.targetInstanceIds).toEqual([miwa.instanceId]);
        expect(() => resumeAbilityResolution(g, "player1", { option: "skip" })).toThrow();
        resumeAbilityResolution(g, "player1", { targetInstanceIds: [miwa.instanceId] });
        resumeAbilityResolution(g, "player1", { targetInstanceIds: [attacker.instanceId] });
        expect(attacker.bp).toBe(4500);
    });
    it("rejects repeated names and partial payment for Mahito's two sacrifices", () => {
        const { s, g, player, run, pick } = setup("3-035");
        s.raided = true;
        const one = printed("1-079"),
            two = printed("1-080"),
            third = printed("1-088");
        put(player.frontLine, one, two, third);
        put(player.deck, card("draw1"), card("draw2"));
        run();
        expect(() => pick(one)).toThrow();
        expect(() => pick(one, two)).toThrow();
        expect(player.sideline).toHaveLength(0);
        pick(one, third);
        expect(player.sideline).toHaveLength(2);
        expect(player.hand).toHaveLength(2);
        expect(runtime(g).pending).toBeUndefined();
    });
    it("Geto copies both removed mains and loses them on the next turn", () => {
        const { s, g, player, main, pick } = setup("3-039");
        const one = printed("3-064"),
            two = printed("3-065");
        put(player.sideline, one, two);
        put(player.energyLine, card("gen", [], { baseEnergyGeneration: 5 }));
        main();
        pick(one, two);
        expect(player.removal).toHaveLength(2);
        expect(availableAbilities(s, g.turn)).toHaveLength(3);
        expect(availableAbilities(s, g.turn + 1)).toHaveLength(1);
    });
    it.each([1, 2, 3, 4])("Yuji's gain tiers with %i strong opponents", (n) => {
        const { s, opponent, main } = setup("3-042");
        for (let i = 0; i < n; i++) put(opponent.frontLine, card("enemy" + i, [], { baseBp: 4000 }));
        opponent.frontLine.forEach((c) => (c.bp = 4000));
        main();
        expect(s.bp).toBe(s.card.baseBp! + (n >= 2 ? 1000 : 0));
        expect(s.effectiveKeywords?.impact).toBe(n >= 4 ? 1 : undefined);
    });
    it.each([3500, 4000, 4500])("Kusakabe's protection checks the source BP (%i)", (bp) => {
        const { g, s, opponent, run } = setup("1-086");
        s.card.baseBp = bp;
        const protectedCard = printed("3-050");
        put(opponent.frontLine, protectedCard);
        refreshContinuousEffects(g);
        run();
        expect(runtime(g).pending?.targetInstanceIds?.includes(protectedCard.instanceId) ?? false).toBe(
            bp < 4000,
        );
    });
    it("Nobara compares base BP or required energy against the actual discarded Sorcerer", () => {
        const { g, s, player, opponent, run, pick } = setup("3-049");
        s.raided = true;
        const payment = printed("3-050"),
            same = card("same", [], { baseBp: payment.card.baseBp, baseEnergyRequired: 10 }),
            other = card("wrong", [], { baseBp: 6000, baseEnergyRequired: 12 });
        put(player.deck, payment);
        put(opponent.frontLine, same, other);
        refreshContinuousEffects(g);
        run();
        pick(payment);
        expect(runtime(g).pending?.targetInstanceIds).toEqual([same.instanceId]);
        pick(same);
        expect(player.sideline).toContain(payment);
    });
    it("Hanami's deferred BP applies only during the opponent's next turn", () => {
        const { s, g, player, main, choose } = setup("3-066");
        put(player.energyLine, card("energy", [], { baseEnergyGeneration: 5 }));
        main();
        choose({ option: "1" });
        expect(s.bp).toBe(s.card.baseBp);
        g.activePlayer = "player2";
        g.turn++;
        expireTimedEffects(g, "start");
        expect(s.bp).toBe(s.card.baseBp! + 1000);
        g.activePlayer = "player1";
        g.turn++;
        expireTimedEffects(g, "start");
        expect(s.bp).toBe(s.card.baseBp);
    });
    it.each([2, 3, 4])("red Non-Existent Memories applies thresholds to %i distinct names", (n) => {
        const { player, run, pick } = setup("3-071", "event");
        const team = ["3-060", "3-058", "3-059", "3-040"].map(printed);
        put(player.frontLine, ...team);
        put(player.deck, card("draw"));
        run();
        team.forEach((c, i) => pick(...(i < n ? [c] : [])));
        expect(team[0].effectiveKeywords?.impact).toBe(1);
        expect(player.hand.length).toBe(n >= 3 ? 1 : 0);
        team.forEach((c, i) => expect(c.bp).toBe(c.card.baseBp! + (i < n ? 1000 : 0)));
    });
    it.each([0, 1, 2])("Mini Mechamaru draws first and deploys %i eligible cards", (n) => {
        const { g, player, run, pick, choose } = setup("3-072", "event");
        const units = [printed("3-040"), printed("3-044")];
        put(player.hand, ...units);
        put(player.deck, card("draw"));
        run();
        pick(...units.slice(0, n));
        for (let i = 0; i < n; i++) choose({ option: "energyLine" });
        expect(player.energyLine.length).toBe(n);
        expect(player.energyLine.every((c) => !c.active)).toBe(true);
        expect(runtime(g).pending).toBeUndefined();
    });
    it.each([
        ["1-011", "freeze"],
        ["1-039", "bounce"],
        ["1-080", "deploy"],
        ["3-042", "sideline"],
    ])("%s uses its printed color trigger", (id, effect) => {
        const { g, s, opponent, player, pick } = setup(id, "life");
        const target = card("target", [], { baseBp: 2000 });
        put(opponent.frontLine, target);
        const ally = printed("1-073");
        put(player.sideline, ally);
        refreshContinuousEffects(g);
        resolveLifeTrigger(g, "player1", s);
        pick(effect === "deploy" ? ally : target);
        if (effect === "freeze") {
            expect(target.active).toBe(false);
            expect(target.frozen).toBe(true);
        }
        if (effect === "bounce") expect(opponent.hand).toContain(target);
        if (effect === "deploy") {
            expect(player.frontLine).toContain(ally);
            expect(ally.active).toBe(true);
        }
        if (effect === "sideline") expect(opponent.sideline).toContain(target);
    });
});

// npm test -- tests/engine/abilities/sakamotoDays.test.ts

import { describe, expect, it } from "vitest";
import { cards, cardsById } from "../../../shared/src/cards/index";
import { activateAbility, applyCardAction, evaluateCondition, canRaidTarget, moveWithEffects, refreshContinuousEffects, resolveCardEffects, resolveLifeTrigger, resumeAbilityResolution, runtime } from "../../../engine/src/effectResolver";
import { processGameAction } from "../../../engine/src/actionProcessor";
import { getLegalGameActions } from "../../../engine/src/legalActions";
import { card, game, put } from "./abilityFixture";

describe("Sakamoto Days card effects", () => {
    function printed(id: string) {
        const definition = cardsById[id];
        expect(definition, id).toBeDefined();
        return card(id, definition.abilities, definition);
    }

    it("registers the complete Sakamoto Days catalog with playable scripts", () => {
        const smdCards = cards.filter(({ id }) => id.startsWith("SMD-"));
        expect(smdCards).toHaveLength(93);
        expect(smdCards.every(({ implemented }) => implemented === true)).toBe(true);
        expect(cardsById["SMD-1-071"].raidOnly).toBe(true);
        expect(cardsById["SMD-1-071"].raidTargetFilter).toEqual({
            colors: ["Purple"],
            energy: { max: 4 },
            types: ["Character"],
        });
        expect(cardsById["SMD-1-035"].traits).toContain("Sakamoto's");
        expect(cardsById["SMD-1-073"].traits).toContain("LABO");
        for (const definition of smdCards) {
            const number = Number(definition.id.split("-").pop());
            const expected = number === 35 || (number >= 13 && number <= 31)
                ? ["Sakamoto's"]
                : (number >= 11 && number <= 12) || (number >= 42 && number <= 62)
                    ? ["The Order"]
                    : (number >= 32 && number <= 33) || (number >= 63 && number <= 73) || number === 80
                        ? ["LABO"]
                        : [];
            expect(definition.traits ?? [], definition.id).toEqual(expected);
        }
    });

    it("moves an opponent's character into life face up", () => {
        const g = game();
        const heisuke = printed("SMD-1-007");
        const target = card("target", [], { type: "Character", baseBp: 3000 });
        put(g.player1.frontLine, heisuke);
        put(g.player2.frontLine, target);

        resolveCardEffects(g, "player1", heisuke, "onPlay");
        resumeAbilityResolution(g, "player1", { targetInstanceIds: [target.instanceId] });

        expect(g.player2.life).toContain(target);
        expect(target.faceUp).toBe(true);
    });

    it("protects the raided Sakamoto from sidelining and BP reduction", () => {
        const g = game();
        const taro = printed("SMD-1-025");
        taro.raided = true;
        put(g.player1.frontLine, taro);

        resolveCardEffects(g, "player1", taro, "onPlay");
        resumeAbilityResolution(g, "player1", { targetInstanceIds: [taro.instanceId] });
        refreshContinuousEffects(g);
        const bpBefore = taro.bp;

        applyCardAction([taro], { action: "bp", n: -1000, duration: "turn" }, {
            game: g,
            source: taro,
            controllerId: "player1",
        });
        moveWithEffects(taro, g.player1.sideline, "top", {
            game: g,
            source: taro,
            controllerId: "player1",
        });

        expect(taro.bp).toBe(bpBefore);
        expect(g.player1.frontLine).toContain(taro);
    });

    it("tracks only the formal extra draw for Sakamoto Days conditions", () => {
        const g = game();
        const drawCard = printed("SMD-1-009");
        const gatedCard = printed("SMD-1-056");
        const top = card("top");
        top.faceUp = false;
        put(g.player1.frontLine, drawCard);
        put(g.player1.deck, top);

        resolveCardEffects(g, "player1", drawCard, "onPlay");

        expect(g.player1.hand).toContain(top);
        expect(evaluateCondition(gatedCard.card.playCondition!, {
            game: g,
            source: gatedCard,
            controllerId: "player1",
        })).toBe(false);
        const actionPoint = card("AP", [], { type: "AP" });
        const extraTop = card("extra-top");
        extraTop.faceUp = false;
        put(g.player1.ap, actionPoint);
        put(g.player1.deck, extraTop);
        g.gamePhase = "drawFirstPlayer";
        g.apDrawAvailable = true;
        const extraDraw = processGameAction(g, "player1", { type: "apDraw" });
        expect(extraDraw.ok).toBe(true);
        expect(evaluateCondition(gatedCard.card.playCondition!, {
            game: g,
            source: gatedCard,
            controllerId: "player1",
        })).toBe(true);
        expect(evaluateCondition(gatedCard.card.playCondition!, {
            game: game(),
            source: gatedCard,
            controllerId: "player1",
        })).toBe(false);
    });

    it("allows Shin to skip his optional attack mode", () => {
        const g = game();
        const shin = printed("SMD-1-015");
        const allies = [
            card("sakamoto-ally-1", [], { traits: ["Sakamoto's"] }),
            card("sakamoto-ally-2", [], { traits: ["Sakamoto's"] }),
        ];
        put(g.player1.frontLine, shin, ...allies);

        const prompt = resolveCardEffects(g, "player1", shin, "whenAttacking");
        expect(prompt[0].choices).toHaveLength(3);
        resumeAbilityResolution(g, "player1", { option: "2" });

        expect(shin.bp).toBe(shin.card.baseBp);
        expect(g.player1.hand).toHaveLength(0);
    });

    it("offers and performs Osaragi's free extra draw without resting AP", () => {
        const g = game();
        const osaragi = printed("SMD-1-045");
        const top = card("top");
        top.faceUp = false;
        put(g.player1.frontLine, osaragi);
        put(g.player1.deck, top);
        g.gamePhase = "drawFirstPlayer";
        g.apDrawAvailable = true;

        expect(getLegalGameActions(g, "player1").apDraw).toBe(true);
        const result = processGameAction(g, "player1", { type: "apDraw" });

        expect(result.ok).toBe(true);
        expect(g.player1.hand).toContain(top);
        expect(g.player1.ap).toHaveLength(0);
        expect(runtime(g).extraDraws).toContainEqual({
            side: "player1",
            turn: g.turn,
            count: 1,
        });
    });

    it("plays from the top of the deck and clears its raid base after attacking", () => {
        const g = game();
        const sakamotoRaid = printed("SMD-1-026");
        const base = printed("SMD-1-021");
        base.location = [];
        base.faceUp = false;
        sakamotoRaid.raided = true;
        sakamotoRaid.stackedInstances = [base];
        sakamotoRaid.cardStack = [base.card];
        const unplayable = card("unplayable");
        const playable = printed("SMD-1-001");
        put(g.player1.frontLine, sakamotoRaid);
        put(g.player1.deck, unplayable, playable);

        resolveCardEffects(g, "player1", sakamotoRaid, "onPlay");
        resumeAbilityResolution(g, "player1", { targetInstanceIds: [playable.instanceId] });

        expect(g.player1.frontLine).toContain(playable);
        expect(g.player1.deck).toContain(unplayable);
        resolveCardEffects(g, "player1", sakamotoRaid, "attackPhaseEnd");
        expect(g.player1.sideline).toContain(base);
        expect(sakamotoRaid.raided).toBe(false);
    });

    it("allows Sakamoto's Site cards in the Raid's deck search", () => {
        const g = game();
        const sakamotoRaid = printed("SMD-1-026");
        const base = printed("SMD-1-021");
        const site = printed("SMD-1-035");
        sakamotoRaid.raided = true;
        sakamotoRaid.stackedInstances = [base];
        sakamotoRaid.cardStack = [base.card];
        const unplayable = card("unplayable");
        put(g.player1.frontLine, sakamotoRaid);
        put(g.player1.deck, unplayable, site);

        const prompt = resolveCardEffects(g, "player1", sakamotoRaid, "onPlay");
        expect(prompt[0]).toMatchObject({
            status: "requiresTarget",
            targetInstanceIds: [site.instanceId],
        });
        resumeAbilityResolution(g, "player1", { targetInstanceIds: [site.instanceId] });

        expect(g.player1.energyLine).toContain(site);
    });

    it("grants Lu Shaotang's bonus without a discard at six unique Sakamoto's affinities", () => {
        const g = game();
        const lu = printed("SMD-1-031");
        const allies = Array.from({ length: 5 }, (_, index) =>
            card("sakamoto-ally-" + index, [], { traits: ["Sakamoto's"] }),
        );
        put(g.player1.frontLine, lu, ...allies.slice(0, 3));
        put(g.player1.energyLine, ...allies.slice(3));

        activateAbility(g, "player1", lu, 0);

        expect(lu.bp).toBe(4000);
        expect(lu.effectiveKeywords?.doubleAttack).toBe(true);
        expect(g.player1.hand).toHaveLength(0);
    });

    it("reveals all cards in the opponent's hand before choosing one for Shin's Raid", () => {
        const g = game();
        const shin = printed("SMD-1-017");
        shin.raided = true;
        const first = card("opponent-first");
        const second = card("opponent-second");
        put(g.player1.frontLine, shin);
        put(g.player2.hand, first, second);

        const reveal = resolveCardEffects(g, "player1", shin, "onPlay");
        expect(reveal[0]).toMatchObject({
            status: "requiresChoice",
            revealedCards: [
                { instanceId: first.instanceId, cardId: first.card.id },
                { instanceId: second.instanceId, cardId: second.card.id },
            ],
        });
        const choose = resumeAbilityResolution(g, "player1", { option: "continue" });
        expect(choose[0]).toMatchObject({
            status: "requiresTarget",
            targetInstanceIds: [first.instanceId, second.instanceId],
        });
        resumeAbilityResolution(g, "player1", { targetInstanceIds: [second.instanceId] });

        expect(g.player2.deck[g.player2.deck.length - 1]).toBe(second);
        expect(second.faceUp).toBe(true);
    });

    it("reveals the opponent's hand after Psychic Ability draws two cards", () => {
        const g = game();
        const event = printed("SMD-1-037");
        const draw1 = card("draw-1");
        const draw2 = card("draw-2");
        const opponentCard = card("opponent-card");
        put(g.player1.event, event);
        put(g.player1.deck, draw1, draw2);
        put(g.player2.hand, opponentCard);

        const result = resolveCardEffects(g, "player1", event, "onPlay");

        expect(result[0]).toMatchObject({
            status: "requiresChoice",
            revealedCards: [{ instanceId: opponentCard.instanceId, cardId: opponentCard.card.id }],
        });
        expect(g.player1.hand).toEqual([draw2, draw1]);
        resumeAbilityResolution(g, "player1", { option: "continue" });
    });

    it("lets Sakamoto Family Motto draw any amount up to four", () => {
        const g = game();
        const event = printed("SMD-1-036");
        event.playedTurn = g.turn;
        const deck = Array.from({ length: 4 }, (_, index) => card("draw-" + index));
        put(g.player1.event, event);
        put(g.player1.deck, ...deck);

        const prompt = resolveCardEffects(g, "player1", event, "attackPhaseEnd");
        expect(prompt[0]).toMatchObject({
            status: "requiresChoice",
            choices: expect.arrayContaining([expect.objectContaining({ id: "2" })]),
        });
        resumeAbilityResolution(g, "player1", { option: "2" });

        expect(g.player1.hand).toHaveLength(2);
        expect(g.player1.deck).toHaveLength(2);
    });

    it("automatically activates the first two rested AP cards without prompting", () => {
        const g = game();
        const event = printed("SMD-1-039");
        const ap1 = card("ap-1", [], { type: "AP", color: null });
        const ap2 = card("ap-2", [], { type: "AP", color: null });
        const ap3 = card("ap-3", [], { type: "AP", color: null });
        ap1.active = false;
        ap2.active = true;
        ap3.active = false;
        put(g.player1.event, event);
        put(g.player1.ap, ap1, ap2, ap3);

        const prompt = resolveCardEffects(g, "player1", event, "onPlay");
        expect(prompt[0]).toMatchObject({ status: "resolved" });
        expect(ap1.active).toBe(true);
        expect(ap2.active).toBe(true);
        expect(ap3.active).toBe(true);
    });

    it("lets Sakamoto choose only a front-line character with a Trigger", () => {
        const g = game();
        const taro = printed("SMD-1-050");
        const triggerCharacter = card("draw-trigger", [], { trigger: "draw" });
        const ordinaryCharacter = card("ordinary-character");
        const payment = card("payment");
        put(g.player1.frontLine, taro, triggerCharacter, ordinaryCharacter);
        put(g.player1.hand, payment);

        const may = resolveCardEffects(g, "player1", taro, "onPlay");
        expect(may[0].status).toBe("requiresChoice");
        const cost = resumeAbilityResolution(g, "player1", { option: "yes" });
        expect(cost[0].status).toBe("requiresTarget");
        const target = resumeAbilityResolution(g, "player1", {
            targetInstanceIds: [payment.instanceId],
        });
        expect(target[0]).toMatchObject({
            status: "requiresTarget",
            targetInstanceIds: [taro.instanceId, triggerCharacter.instanceId],
        });
    });

    it("automatically activates Shishiba's resting APs without prompting", () => {
        const g = game();
        const shishiba = printed("SMD-1-055");
        shishiba.raided = true;
        const ap1 = card("ap-1", [], { type: "AP", color: null });
        const ap2 = card("ap-2", [], { type: "AP", color: null });
        ap1.active = false;
        ap2.active = false;
        put(g.player1.frontLine, shishiba);
        put(g.player1.ap, ap1, ap2);
        runtime(g).extraDraws = [{ side: "player1", turn: g.turn, count: 1 }];

        const prompt = resolveCardEffects(g, "player1", shishiba, "onPlay");
        expect(prompt[0]).toMatchObject({ status: "resolved" });

        expect(ap1.active).toBe(true);
        expect(ap2.active).toBe(true);
    });

    it("offers Raid for a character played from hand and excludes its attacker as a Raid base", () => {
        const g = game();
        const attacker = printed("SMD-1-068");
        attacker.card.name = "Raid base";
        const raidBase = card("raid-base", [], { name: "Raid base" });
        const raider = card("raider", [], {
            color: "Purple",
            traits: ["LABO"],
            baseAp: 1,
            raid: true,
            raidTarget: "Raid base",
        });
        put(g.player1.frontLine, attacker, raidBase);
        put(g.player1.hand, raider);

        const selection = resolveCardEffects(g, "player1", attacker, "whenAttacking");
        expect(selection[0].status).toBe("requiresTarget");
        const raidOption = resumeAbilityResolution(g, "player1", {
            targetInstanceIds: [raider.instanceId],
        });
        expect(raidOption[0]).toMatchObject({
            status: "requiresChoice",
            choices: expect.arrayContaining([expect.objectContaining({ id: "raid" })]),
        });
        const target = resumeAbilityResolution(g, "player1", { option: "raid" });
        expect(target[0]).toMatchObject({
            status: "requiresTarget",
            targetInstanceIds: [raidBase.instanceId],
        });
        resumeAbilityResolution(g, "player1", {
            targetInstanceIds: [raidBase.instanceId],
        });

        expect(g.player1.frontLine).toContain(raider);
        expect(raider.raided).toBe(true);
        expect(raider.stackedInstances).toContain(raidBase);
        expect(raider.stackedInstances).not.toContain(attacker);
    });

    it("allows a character with Raid to be played normally instead", () => {
        const g = game();
        const attacker = printed("SMD-1-068");
        const raidBase = card("raid-base", [], { name: "Raid base" });
        const raider = card("raider", [], {
            color: "Purple",
            traits: ["LABO"],
            baseAp: 1,
            raid: true,
            raidTarget: "Raid base",
        });
        put(g.player1.frontLine, attacker, raidBase);
        put(g.player1.hand, raider);

        resolveCardEffects(g, "player1", attacker, "whenAttacking");
        resumeAbilityResolution(g, "player1", {
            targetInstanceIds: [raider.instanceId],
        });
        resumeAbilityResolution(g, "player1", { option: "normal" });

        expect(g.player1.frontLine).toContain(raider);
        expect(raider.raided).not.toBe(true);
        expect(raider.playedFromHand).toBe(true);
    });

    it("applies the end-of-attack draw unless an opposing front-line character was sidelined", () => {
        const g = game();
        const event = printed("SMD-1-036");
        event.playedTurn = g.turn;
        put(g.player1.event, event);
        const topCards = Array.from({ length: 4 }, (_, index) => card("draw-" + index));
        topCards.forEach(instance => { instance.faceUp = false; });
        put(g.player1.deck, ...topCards);

        resolveCardEffects(g, "player1", event, "attackPhaseEnd");
        resumeAbilityResolution(g, "player1", { option: "4" });

        expect(g.player1.hand).toHaveLength(4);
    });

    it("does not suppress the end-of-attack draw when an opposing energy-line character was sidelined", () => {
        const g = game();
        const event = printed("SMD-1-036");
        event.playedTurn = g.turn;
        const energyCharacter = card("energy-character", [], { type: "Character" });
        put(g.player1.event, event);
        put(g.player2.energyLine, energyCharacter);
        moveWithEffects(energyCharacter, g.player2.sideline, "top", {
            game: g,
            source: event,
            controllerId: "player1",
        });

        const prompt = resolveCardEffects(g, "player1", event, "attackPhaseEnd");

        expect(prompt[0]).toMatchObject({ status: "requiresChoice" });
    });

    it("suppresses the end-of-attack draw when an opposing front-line character was sidelined", () => {
        const g = game();
        const event = printed("SMD-1-036");
        event.playedTurn = g.turn;
        const frontCharacter = card("front-character", [], { type: "Character" });
        put(g.player1.event, event);
        put(g.player2.frontLine, frontCharacter);
        moveWithEffects(frontCharacter, g.player2.sideline, "top", {
            game: g,
            source: event,
            controllerId: "player1",
        });

        const prompt = resolveCardEffects(g, "player1", event, "attackPhaseEnd");

        expect(prompt).toEqual([]);
        expect(g.player1.hand).toHaveLength(0);
    });

    it("uses the filtered Raid target for Invisibility Suit", () => {
        const g = game();
        const suit = printed("SMD-1-071");
        const purple = printed("SMD-1-058");
        const yellow = printed("SMD-1-001");
        put(g.player1.hand, suit);
        put(g.player1.frontLine, purple, yellow);
        refreshContinuousEffects(g);

        expect(canRaidTarget(g, "player1", suit, purple)).toBe(true);
        expect(canRaidTarget(g, "player1", suit, yellow)).toBe(false);
    });

    it("resolves an activated Get Trigger as a nested ability", () => {
        const g = game();
        const taro = printed("SMD-1-050");
        const heisuke = printed("SMD-1-004");
        const discard = card("discard");
        put(g.player1.frontLine, taro, heisuke);
        put(g.player1.hand, discard);

        resolveCardEffects(g, "player1", taro, "onPlay");
        resumeAbilityResolution(g, "player1", { option: "yes" });
        resumeAbilityResolution(g, "player1", { targetInstanceIds: [discard.instanceId] });
        resumeAbilityResolution(g, "player1", { targetInstanceIds: [heisuke.instanceId] });

        expect(g.player1.hand).toContain(heisuke);
        expect(g.player1.sideline).toContain(discard);
    });

    it("allows a Raid Trigger, but not a regular Raid, onto Nagumo", () => {
        const g = game();
        const shishibaRaid = printed("SMD-1-055");
        const nagumo = printed("SMD-1-058");
        const energy = card("energy", [], { baseEnergyGeneration: 5 });
        put(g.player1.life, shishibaRaid);
        put(g.player1.frontLine, nagumo);
        put(g.player1.energyLine, energy);
        refreshContinuousEffects(g);

        expect(canRaidTarget(g, "player1", shishibaRaid, nagumo)).toBe(false);
        resolveLifeTrigger(g, "player1", shishibaRaid);
        resumeAbilityResolution(g, "player1", { targetInstanceIds: [nagumo.instanceId] });

        expect(shishibaRaid.raided).toBe(true);
        expect(g.player1.frontLine).toContain(shishibaRaid);
    });

    it("allows a yellow Raid Trigger to Raid onto purple Nagumo", () => {
        const g = game();
        const sakamotoRaid = printed("SMD-1-025");
        const nagumo = printed("SMD-1-058");
        const energy = card("energy", [], { baseEnergyGeneration: 5 });
        put(g.player1.life, sakamotoRaid);
        put(g.player1.frontLine, nagumo);
        put(g.player1.energyLine, energy);

        resolveLifeTrigger(g, "player1", sakamotoRaid);
        resumeAbilityResolution(g, "player1", { targetInstanceIds: [nagumo.instanceId] });

        expect(sakamotoRaid.raided).toBe(true);
        expect(g.player1.frontLine).toContain(sakamotoRaid);
        expect(sakamotoRaid.stackedInstances).toContain(nagumo);
    });

    it("does not offer Nagumo's Raid Trigger mode without an eligible trigger card", () => {
        const g = game();
        const nagumoRaid = printed("SMD-1-061");
        nagumoRaid.raided = true;
        const base = card("nagumo-base", [], { name: "Nagumo" });
        nagumoRaid.stackedInstances = [base];
        put(g.player1.frontLine, nagumoRaid);

        const prompt = resolveCardEffects(g, "player1", nagumoRaid, "onPlay");

        expect(prompt[0]).toMatchObject({
            status: "requiresChoice",
            choices: [{ id: "0", label: "Activate a purple Color Trigger" }],
        });
        expect(nagumoRaid.stackedInstances).toEqual([base]);
    });

    it("sidelines Nagumo's Raid base before activating a selected Raid Trigger", () => {
        const g = game();
        const nagumoRaid = printed("SMD-1-061");
        nagumoRaid.raided = true;
        const base = card("nagumo-base", [], { name: "Nagumo" });
        const raidTrigger = card("purple-raid-trigger", [{
            timing: "trigger",
            steps: [{ do: "draw", n: 1 }],
        }], {
            color: "Purple",
            trigger: "raid",
        });
        const top = card("top");
        put(g.player1.frontLine, nagumoRaid);
        nagumoRaid.stackedInstances = [base];
        nagumoRaid.cardStack = [base.card];
        put(g.player1.sideline, raidTrigger);
        put(g.player1.deck, top);

        const modes = resolveCardEffects(g, "player1", nagumoRaid, "onPlay");
        expect(modes[0].choices).toEqual(expect.arrayContaining([
            expect.objectContaining({ id: "1" }),
        ]));
        const target = resumeAbilityResolution(g, "player1", { option: "1" });
        expect(target[0]).toMatchObject({
            status: "requiresTarget",
            targetInstanceIds: [raidTrigger.instanceId],
        });
        resumeAbilityResolution(g, "player1", {
            targetInstanceIds: [raidTrigger.instanceId],
        });

        expect(g.player1.sideline).toContain(base);
        expect(g.player1.hand).toContain(top);
        expect(runtime(g).activatedTriggers).toContainEqual({
            side: "player1",
            turn: g.turn,
        });
    });

    it("locks only the opponent's next energy-to-front movement", () => {
        const g = game();
        const event = printed("SMD-1-080");
        const energy = card("opponent-energy");
        const stepCharacter = printed("SMD-1-023");
        put(g.player1.event, event);
        put(g.player2.energyLine, energy);
        put(g.player2.frontLine, stepCharacter);
        resolveCardEffects(g, "player1", event, "onPlay");

        g.turn = 2;
        g.gamePhase = "moveSecondPlayer";
        g.activePlayer = "player2";
        const blocked = processGameAction(g, "player2", {
            type: "moveToFront",
            instanceId: energy.instanceId,
        });
        const allowed = processGameAction(g, "player2", {
            type: "moveToEnergy",
            instanceId: stepCharacter.instanceId,
        });

        expect(runtime(g).restrictedMoves?.[0]).toMatchObject({
            playerId: "player2",
            turn: 2,
            direction: "toFront",
        });
        expect(blocked.ok).toBe(false);
        expect(allowed.ok).toBe(true);
    });

    it("restores verified baseBp values for every SMD character with +/- printed BP", () => {
        const expected: Record<string, number> = {
            "SMD-1-003": 3500,
            "SMD-1-015": 3000,
            "SMD-1-022": 2000,
            "SMD-1-026": 4000,
            "SMD-1-028": 1000,
            "SMD-1-031": 2000,
            "SMD-1-044": 3000,
            "SMD-1-046": 4000,
            "SMD-1-048": 3000,
            "SMD-1-064": 2000,
            "SMD-1-066": 3000,
            "SMD-1-067": 2000,
        };
        for (const [id, bp] of Object.entries(expected)) {
            expect(cardsById[id]?.baseBp, id).toBe(bp);
        }
        const missing = cards.filter((c) => c.id.startsWith("SMD-") && c.type === "Character" && !(c.baseBp && c.baseBp > 0));
        expect(missing.map((c) => c.id)).toEqual([]);
    });
});

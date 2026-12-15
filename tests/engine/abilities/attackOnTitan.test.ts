import { describe, expect, it } from "vitest";
import { Modifier } from "../../../shared/src/card";
import { cards, cardsById } from "../../../shared/src/cards/index";
import { frontLineCapacity, canPlaceOnFrontLine } from "../../../engine/src/boardRules";
import {
    evaluateCondition,
    matchesCardFilter,
    playPrice,
    refreshContinuousEffects,
    resolveLifeTrigger,
    resolveAbilityQueue,
    resolveCardEffects,
    resumeAbilityResolution,
    runtime,
    totalEnergy,
} from "../../../engine/src/effectResolver";
import { processGameAction } from "../../../engine/src/actionProcessor";
import { getLegalGameActions } from "../../../engine/src/legalActions";
import { card, game, put } from "./abilityFixture";

function printed(id: string) {
    const definition = cardsById[id];
    expect(definition, id).toBeDefined();
    return card(id, definition.abilities, definition);
}

describe("Attack on Titan card support", () => {
    it("registers both sets, promo prints, traits, and playable scripts", () => {
        const aotCards = cards.filter(({ id }) => id.startsWith("AOT-"));
        expect(aotCards).toHaveLength(199);
        expect(aotCards.every(({ implemented }) => implemented === true)).toBe(true);
        expect(cardsById["AOT-1-048"].traits).toContain("Pure Titan");
        expect(cardsById["AOT-2-022"].raid).toBe(true);
        expect(cardsById["AOT-2-059"].aliases).toEqual([
            "Reiner Braun",
            "Bertholdt Hoover",
            "Annie Leonhart",
        ]);
        expect(cardsById["AOT-2-067"].raidOnly).toBe(true);
    });

    it("uses custom AoT Color triggers instead of the shared bounce trigger", () => {
        const colorAbility = cardsById["AOT-2-008"].abilities?.find(
            ability => ability.timing === "trigger",
        );
        expect(colorAbility?.steps).toMatchObject([
            { do: "select", side: "opponent", zones: ["frontLine"] },
            { do: "act", action: { action: "rest" } },
            { do: "act", action: { action: "stayStuck" } },
        ]);
        expect(cardsById["AOT-1-009"].abilities?.some(
            ability => ability.timing === "trigger" &&
                ability.steps?.some(step => step.do === "act" && step.action.action === "toHand"),
        )).toBe(true);
    });

    it("suppresses Active life triggers for damage dealt by Mikasa", () => {
        const g = game();
        const mikasa = printed("AOT-1-025");
        const lifeCard = card("active-life", [], {
            type: "Character",
            trigger: "active",
            triggerText: "[Active] Ready one character.",
        });
        put(g.player1.frontLine, mikasa);
        put(g.player2.life, lifeCard);
        refreshContinuousEffects(g);
        runtime(g).combat = {
            attackerId: mikasa.instanceId,
            controllerId: "player1",
            defenderId: "player2",
            stage: "damage",
            damageRemaining: 1,
        };

        resolveLifeTrigger(g, "player2", lifeCard, false);

        expect(g.player2.sideline).toContain(lifeCard);
        expect(runtime(g).queue).toHaveLength(0);
    });

    it("applies front-line reduction and the Colossal Titan energy-line restriction", () => {
        const g = game();
        const colossal = printed("AOT-1-113");
        put(g.player1.frontLine, colossal);
        expect(frontLineCapacity(g.player1)).toBe(3);

        for (let index = 0; index < 3; index++)
            put(g.player1.frontLine, card(`ally-${index}`));
        expect(canPlaceOnFrontLine(g.player1, printed("AOT-1-001"))).toBe(false);

        const playGame = game();
        const fromHand = printed("AOT-1-113");
        const activeAp = card("active-ap", [], { type: "AP" });
        put(playGame.player1.hand, fromHand);
        put(playGame.player1.ap, activeAp);
        put(playGame.player1.energyLine, card("energy", [], {
            type: "Character",
            baseEnergyGeneration: 10,
        }));
        const play = getLegalGameActions(playGame, "player1").plays.find(
            action => action.instanceId === fromHand.instanceId,
        );
        expect(play?.lines).toEqual(["frontLine"]);
        expect(matchesCardFilter(colossal, { types: ["Character"] }, {
            game: g,
            source: colossal,
            controllerId: "player1",
        })).toBe(true);
    });

    it("counts front-line Hoover as energy when its printed keyword is active", () => {
        const g = game();
        const hoover = printed("AOT-1-056");
        hoover.energyGeneration = hoover.card.baseEnergyGeneration ?? 0;
        put(g.player1.frontLine, hoover);
        refreshContinuousEffects(g);
        expect(hoover.effectiveKeywords?.frontEnergy).toBe(true);
        expect(totalEnergy(g.player1)).toBe(1);
    });

    it("attaches up to three eligible field and sideline characters under Jaw Titan", () => {
        const g = game();
        const jaw = printed("AOT-2-017");
        const fieldCard = card("field-ally", [], {
            name: "Field ally",
            baseEnergyRequired: 2,
        });
        fieldCard.energyRequired = 2;
        const sidelineCard = card("sideline-ally", [], {
            name: "Sideline ally",
            baseEnergyRequired: 3,
        });
        sidelineCard.energyRequired = 3;
        const tooExpensive = card("expensive-ally", [], {
            name: "Expensive ally",
            baseEnergyRequired: 4,
        });
        tooExpensive.energyRequired = 4;
        const rumbling = card("rumbling-ally", [], {
            name: "Rumbling ally",
            baseEnergyRequired: 2,
            traits: ["Rumbling"],
        });
        rumbling.energyRequired = 2;
        put(g.player1.frontLine, jaw, fieldCard);
        put(g.player1.sideline, sidelineCard, tooExpensive, rumbling);

        resolveCardEffects(g, "player1", jaw, "onPlay");
        resolveAbilityQueue(g);

        expect(runtime(g).pending?.targetInstanceIds).toEqual([
            fieldCard.instanceId,
            sidelineCard.instanceId,
        ]);
        resumeAbilityResolution(g, "player1", {
            targetInstanceIds: [fieldCard.instanceId, sidelineCard.instanceId],
        });

        expect(jaw.stackedInstances).toEqual([fieldCard, sidelineCard]);
        expect(jaw.cardStack).toEqual([fieldCard.card, sidelineCard.card]);
        expect(fieldCard.location).toEqual([]);
        expect(sidelineCard.location).toEqual([]);
        expect(fieldCard.faceUp).toBe(false);
        expect(sidelineCard.faceUp).toBe(false);
        expect(g.player1.sideline).toContain(tooExpensive);
        expect(g.player1.sideline).toContain(rumbling);
    });

    it("enforces Ymir and Rumbling play conditions before play", () => {
        const g = game();
        const ymir = printed("AOT-2-031");
        const rumbling = printed("AOT-2-034");
        const other1 = card("other-1");
        const other2 = card("other-2");
        put(g.player1.hand, rumbling, other1, other2);
        put(g.player1.frontLine, printed("AOT-2-020"), printed("AOT-2-023"));
        const conditionContext = {
            game: g,
            source: ymir,
            controllerId: "player1" as const,
        };

        expect(evaluateCondition(ymir.card.playCondition!, conditionContext)).toBe(true);
        expect(evaluateCondition(rumbling.card.playCondition!, {
            ...conditionContext,
            source: rumbling,
        })).toBe(true);

        g.player1.hand.splice(g.player1.hand.indexOf(other2), 1);
        expect(evaluateCondition(rumbling.card.playCondition!, {
            ...conditionContext,
            source: rumbling,
        })).toBe(false);
    });

    it("blocks Onyankopon's effect from playing a card name already on the field", () => {
        const g = game();
        const existing = card("existing", [], { name: "Levi" });
        const duplicate = card("duplicate", [], { name: "Levi" });
        put(g.player1.frontLine, existing);
        const context = {
            game: g,
            source: printed("AOT-2-002"),
            controllerId: "player1" as const,
        };

        expect(matchesCardFilter(duplicate, { notOnField: true }, context)).toBe(false);
        g.player1.frontLine.splice(g.player1.frontLine.indexOf(existing), 1);
        expect(matchesCardFilter(duplicate, { notOnField: true }, context)).toBe(true);
    });

    it("reduces Armin the Colossal Titan's Raid cost only on Armin's base", () => {
        const g = game();
        const raider = printed("AOT-2-013");
        const base = printed("AOT-2-068");
        const unrelatedBase = card("unrelated", [], { name: "Other character" });
        raider.energyRequired = 9;
        raider.apCost = 1;
        put(g.player1.frontLine, base, unrelatedBase);

        expect(playPrice(g, "player1", raider, true, base).energy).toBe(7);
        expect(playPrice(g, "player1", raider, true, unrelatedBase).energy).toBe(9);
    });

    it("prevents attacks prohibited by Rumbling", () => {
        const g = game();
        const mikasa = printed("AOT-2-008");
        put(g.player1.frontLine, mikasa);
        g.gamePhase = "attackFirstPlayer";
        runtime(g).attackRestrictions = [{
            playerId: "player1",
            turn: g.turn,
            names: ["Eren Jaeger (Doomsday Titan)"],
        }];

        const result = processGameAction(g, "player1", {
            type: "attack",
            instanceId: mikasa.instanceId,
        });

        expect(result.ok).toBe(false);
        expect(result.error).toBe("This character cannot attack this turn.");
        expect(mikasa.attacksThisTurn).toBeUndefined();
    });

    it("queues start-of-attack-phase abilities after the main phase", () => {
        const g = game();
        const petra = printed("AOT-1-006");
        const ap = card("resting-ap", [], { type: "AP" });
        ap.active = false;
        petra.playedTurn = g.turn;
        put(g.player1.frontLine, petra);
        put(g.player1.ap, ap);

        const result = processGameAction(g, "player1", { type: "advancePhase" });

        expect(result.ok).toBe(true);
        expect(g.gamePhase).toBe("attackFirstPlayer");
        expect(ap.active).toBe(true);
    });

    it("tracks AP paid during the attack phase for Eld Gin", () => {
        const g = game();
        const gin = printed("AOT-1-004");
        put(g.player1.frontLine, gin);
        const context = { game: g, source: gin, controllerId: "player1" as const };
        expect(evaluateCondition(gin.card.abilities![0].condition!, context)).toBe(false);
        runtime(g).paidApDuringAttackPhase = [{ side: "player1", turn: g.turn }];
        expect(evaluateCondition(gin.card.abilities![0].condition!, context)).toBe(true);
    });

    it.each([4999, 5000, 7000])("checks Hange's battle result against %i BP", (bp) => {
        const g = game();
        const hange = printed("AOT-2-007");
        hange.card = { ...hange.card, baseBp: 6000, booleanModifiers: new Set([Modifier.Snipe]) };
        const target = card("defender", [], { baseBp: bp });
        put(g.player1.frontLine, hange);
        put(g.player2.frontLine, target);
        g.gamePhase = "attackFirstPlayer";
        refreshContinuousEffects(g);
        expect(hange.playsActive).toBe(true);
        expect(processGameAction(g, "player1", {
            type: "attack", instanceId: hange.instanceId, targetInstanceId: target.instanceId,
        }).ok).toBe(true);
        resolveAbilityQueue(g);
        expect(hange.active).toBe(bp === 5000);
        if (bp === 5000) expect(hange.effectiveKeywords?.snipe).toBeFalsy();
    });

    it("offers and accepts a Snipe target only for Levi's third attack", () => {
        const g = game();
        const levi = printed("AOT-1-011");
        const target = printed("AOT-2-008");
        put(g.player1.frontLine, levi);
        put(g.player2.frontLine, target);
        resolveCardEffects(g, "player1", levi, "onPlay");
        resolveAbilityQueue(g);
        g.gamePhase = "attackFirstPlayer";
        for (const count of [0, 1, 3, 2]) {
            levi.attacksThisTurn = count;
            expect(getLegalGameActions(g, "player1").attacks[0]?.snipeTargetIds)
                .toEqual(count === 2 ? [target.instanceId] : []);
        }
        expect(processGameAction(g, "player1", {
            type: "attack", instanceId: levi.instanceId, targetInstanceId: target.instanceId,
        }).ok).toBe(true);
        expect(levi.attacksThisTurn).toBe(3);
    });

    it("grants Levi Snipe only on his third attack of the turn", () => {
        const g = game();
        const levi = printed("AOT-1-011");
        put(g.player1.frontLine, levi);

        resolveCardEffects(g, "player1", levi, "onPlay");
        resolveAbilityQueue(g);
        expect(levi.effectiveKeywords?.snipe).toBeUndefined();
        const thirdAttackAbility = levi.grantedAbilities?.abilities[0];
        expect(thirdAttackAbility?.condition).toBeDefined();
        levi.attacksThisTurn = 2;
        expect(evaluateCondition(thirdAttackAbility!.condition!, {
            game: g,
            source: levi,
            controllerId: "player1",
        })).toBe(false);
        resolveCardEffects(g, "player1", levi, "whenAttacking");
        resolveAbilityQueue(g);
        expect(levi.effectiveKeywords?.snipe).toBeUndefined();

        levi.attacksThisTurn = 3;
        resolveCardEffects(g, "player1", levi, "whenAttacking");
        resolveAbilityQueue(g);
        expect(levi.effectiveKeywords?.snipe).toBe(true);
    });

    it("restores verified baseBp values for every AOT character with +/- printed BP", () => {
        const expected: Record<string, number> = {
            "AOT-1-004": 1500,
            "AOT-1-008": 2500,
            "AOT-1-009": 3000,
            "AOT-1-010": 4000,
            "AOT-1-011": 4000,
            "AOT-1-013": 3000,
            "AOT-1-021": 2500,
            "AOT-1-024": 3000,
            "AOT-1-036": 3000,
            "AOT-1-038": 4000,
            "AOT-1-047": 2500,
            "AOT-1-059": 3000,
            "AOT-1-081": 3500,
            "AOT-1-082": 3000,
            "AOT-1-086": 3000,
            "AOT-1-088": 3500,
            "AOT-1-091": 3000,
            "AOT-1-093": 4000,
            "AOT-1-106": 3000,
            "AOT-1-111": 3500,
            "AOT-2-005": 2000,
            "AOT-2-006": 2500,
            "AOT-2-007": 4000,
            "AOT-2-009": 4000,
            "AOT-2-019": 4000,
            "AOT-2-027": 2500,
            "AOT-2-041": 3000,
            "AOT-2-042": 4000,
            "AOT-2-046": 2000,
            "AOT-2-050": 2000,
            "AOT-2-056": 4000,
            "AOT-2-060": 4000,
            "AOT-2-072": 4000,
        };
        for (const [id, bp] of Object.entries(expected)) {
            expect(cardsById[id]?.baseBp, id).toBe(bp);
        }
        const missing = cards.filter((c) => c.id.startsWith("AOT-") && c.type === "Character" && !(c.baseBp && c.baseBp > 0));
        expect(missing.map((c) => c.id)).toEqual([]);
    });
});

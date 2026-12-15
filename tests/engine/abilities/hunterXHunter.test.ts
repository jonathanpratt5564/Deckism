// npm test -- tests/engine/abilities/hunterXHunter.test.ts

import { describe, expect, it } from "vitest";
import { cards, cardsById } from "../../../shared/src/cards/index";
import { applyHunterXHunterScript } from "../../../shared/src/cards/hunterXHunter";
import { activateAbility, beginCombat, canActivateAbility, moveWithEffects, refreshContinuousEffects, resolveAbilityQueue, resolveCardEffects, resolveLifeTrigger, resumeAbilityResolution, runtime } from "../../../engine/src/effectResolver";
import { card, game, put } from "./abilityFixture";

describe("Hunter x Hunter card effects", () => {
    function printed(id: string) {
        const definition = cardsById[id];
        expect(definition, id).toBeDefined();
        return card(id, definition.abilities, definition);
    }

    it("registers every HxH card, including generic AP cards", () => {
        const hunterCards = cards.filter(({ id }) => id.startsWith("HTR-"));
        expect(hunterCards).toHaveLength(205);
        for (const definition of hunterCards)
            expect(definition.implemented, definition.id).toBe(true);
        expect(cardsById["HTR-1-058"].traits).toContain("Zoldyck Family");
        expect(cardsById["HTR-1-059"].traits).toContain("Zoldyck Family");
        expect(cardsById["HTR-1-055"].traits).toContain("Zoldyck Family");
        expect(cardsById["HTR-P-002"].baseBp).toBe(3000);
        expect(cardsById["HTR-P-002"].traits).toContain("Zoldyck Family");
        expect(hunterCards.filter(card => card.traits?.includes("Zoldyck Family"))).toHaveLength(30);
        expect(hunterCards.filter(card => card.traits?.includes("Phantom Troupe"))).toHaveLength(23);
        expect(hunterCards.filter(card => card.traits?.includes("The Bomber"))).toHaveLength(8);
        expect(hunterCards.filter(card => card.traits?.includes("Razor Attack Team"))).toHaveLength(19);
        expect(hunterCards.filter(card => card.traits?.includes("Specified Slot"))).toHaveLength(6);
        expect(hunterCards.filter(card => card.traits?.includes("Nen Beast"))).toHaveLength(3);
        const once = structuredClone(cardsById["HTR-1-037"]);
        const abilities = structuredClone(once.abilities);
        const traits = [...(once.traits ?? [])];
        const twice = applyHunterXHunterScript(once);
        expect(twice.abilities).toEqual(abilities);
        expect(twice.traits).toEqual(traits);
    });

    it("activates up to two AP cards with Hunter License", () => {
        const g = game();
        const license = printed("HTR-1-099");
        const ap1 = card("AP 1", [], { type: "AP" });
        const ap2 = card("AP 2", [], { type: "AP" });
        ap1.active = false;
        ap2.active = false;
        put(g.player1.event, license);
        put(g.player1.ap, ap1, ap2);

        const prompt = resolveCardEffects(g, "player1", license, "onPlay");
        expect(prompt[0]).toMatchObject({ status: "resolved" });

        expect(ap1.active).toBe(true);
        expect(ap2.active).toBe(true);
    });

    it("Whale Island gains energy generation while Gon is on the field", () => {
        const g = game();
        const island = printed("HTR-1-108");
        const gon = printed("HTR-1-005");
        put(g.player1.frontLine, island, gon);

        refreshContinuousEffects(g);
        expect(island.energyGeneration).toBe(island.card.baseEnergyGeneration! + 1);

        g.player1.frontLine.splice(g.player1.frontLine.indexOf(gon), 1);
        refreshContinuousEffects(g);
        expect(island.energyGeneration).toBe(island.card.baseEnergyGeneration);
    });

    it("Hisoka's first-attack restriction removes only that blocker from combat choices", () => {
        const g = game();
        const hisoka = printed("HTR-1-042");
        const attacker = card("attacker");
        const restricted = card("restricted");
        const available = card("available");
        attacker.attacksThisTurn = 1;
        put(g.player1.frontLine, hisoka, attacker);
        put(g.player2.frontLine, restricted, available);

        resolveCardEffects(g, "player1", hisoka, "onPlay");
        resumeAbilityResolution(g, "player1", {
            targetInstanceIds: [restricted.instanceId],
        });
        beginCombat(g, "player1", attacker);
        resolveAbilityQueue(g);

        expect(runtime(g).pending?.targetInstanceIds).toEqual([available.instanceId]);
    });

    it("Bisky cannot be blocked by a character at 4000 BP or higher", () => {
        const g = game();
        const bisky = printed("HTR-2-040");
        const largeBlocker = card("large", [], { baseBp: 4000 });
        const smallBlocker = card("small", [], { baseBp: 3000 });
        runtime(g).usedHandTraits = [{
            side: "player1",
            turn: g.turn,
            traits: ["Specified Slot"],
        }];
        bisky.attacksThisTurn = 1;
        put(g.player1.frontLine, bisky);
        put(g.player2.frontLine, largeBlocker, smallBlocker);

        refreshContinuousEffects(g);
        expect(bisky.effectiveKeywords?.cannotBeBlockedBy4000).toBe(true);
        beginCombat(g, "player1", bisky);
        resolveAbilityQueue(g);

        expect(runtime(g).pending?.targetInstanceIds).toEqual([smallBlocker.instanceId]);
    });

    it.each(["yes", "no"] as const)("offers White Goreinu's replacement choice (%s)", choice => {
        const g = game();
        const goreinu = card("Goreinu", [], { name: "Goreinu", baseBp: 3000 });
        const white = printed("HTR-2-026");
        const source = card("sidelining-effect", [{
            timing: "onPlay",
            steps: [
                {
                    do: "select",
                    side: "self",
                    zones: ["frontLine"],
                    filter: { names: ["Goreinu"] },
                    min: 1,
                    max: 1,
                    prompt: "Choose Goreinu",
                },
                {
                    do: "act",
                    target: { ref: "selected" },
                    action: { action: "sideline" },
                },
            ],
        }]);
        put(g.player1.frontLine, goreinu, source);
        put(g.player1.energyLine, white);

        resolveCardEffects(g, "player1", source, "onPlay");
        resumeAbilityResolution(g, "player1", { targetInstanceIds: [goreinu.instanceId] });
        expect(runtime(g).pending?.choiceController).toBe("player1");
        resumeAbilityResolution(g, "player1", { option: choice });

        if (choice === "yes") {
            expect(g.player1.sideline).toContain(white);
            expect(g.player1.energyLine).toContain(goreinu);
        } else {
            expect(g.player1.sideline).toContain(goreinu);
            expect(g.player1.energyLine).toContain(white);
        }
    });

    it("offers White Goreinu's replacement choice after Goreinu loses a battle", () => {
        const g = game();
        const attacker = card("attacker");
        attacker.bp = 5000;
        const goreinu = card("Goreinu", [], { name: "Goreinu", baseBp: 3000 });
        const white = printed("HTR-2-026");
        put(g.player1.frontLine, attacker);
        put(g.player2.frontLine, goreinu);
        put(g.player2.energyLine, white);

        beginCombat(g, "player1", attacker);
        resolveAbilityQueue(g);
        resumeAbilityResolution(g, "player2", {
            targetInstanceIds: [goreinu.instanceId],
        });
        expect(runtime(g).pending?.choiceController).toBe("player2");
        resumeAbilityResolution(g, "player2", { option: "yes" });

        expect(g.player2.sideline).toContain(white);
        expect(g.player2.energyLine).toContain(goreinu);
    });

    it("Killua's promo moves lines only after an opponent character was sidelined", () => {
        const g = game();
        const killua = printed("HTR-P-002");
        const victim = card("victim");
        put(g.player1.frontLine, killua);
        put(g.player2.frontLine, victim);
        moveWithEffects(victim, g.player2.sideline, "top", {
            game: g,
            source: killua,
            controllerId: "player1",
        });

        expect(canActivateAbility(killua, 1, {
            game: g,
            source: killua,
            controllerId: "player1",
        })).toBe(true);
        activateAbility(g, "player1", killua, 1);
        expect(g.player1.energyLine).toContain(killua);
    });

    it("rests without freezing on HTR-2-032 (<3 Razor Attack Team) and freezes on Yellow Color triggers HTR-2-007/HTR-2-015", () => {
        const g = game();
        const ev = printed("HTR-2-032");
        const opp = card("opp", [], { baseBp: 4000 });
        put(g.player1.event, ev);
        put(g.player2.frontLine, opp);
        resolveCardEffects(g, "player1", ev, "onPlay");
        resumeAbilityResolution(g, "player1", { targetInstanceIds: [opp.instanceId] });
        expect(opp.active).toBe(false);
        expect(opp.frozen).toBe(false);

        for (const id of ["HTR-2-007", "HTR-2-015"]) {
            const tg = game();
            const lifeCard = printed(id);
            const target = card("target");
            put(tg.player1.life, lifeCard);
            put(tg.player2.frontLine, target);
            resolveLifeTrigger(tg, "player1", lifeCard);
            resumeAbilityResolution(tg, "player1", { targetInstanceIds: [target.instanceId] });
            expect(target.active, id).toBe(false);
            expect(target.frozen, id).toBe(true);
        }
    });
});

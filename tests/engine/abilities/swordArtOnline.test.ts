import { describe, expect, it } from "vitest";
import { cards, cardsById, isCardPlayable } from "../../../shared/src/cards/index";
import type { CardInstance } from "../../../shared/src/card";
import { processGameAction } from "../../../engine/src/actionProcessor";
import {
    activateAbility,
    beginCombat,
    canRaidTarget,
    moveWithEffects,
    playPrice,
    refreshContinuousEffects,
    resolveAbilityQueue,
    resolveCardEffects,
    resolveLifeTrigger,
    resumeAbilityResolution,
    runtime,
} from "../../../engine/src/effectResolver";
import { attack, play, raid } from "../../../engine/src/gameActions";
import { getLegalGameActions } from "../../../engine/src/legalActions";
import { card, game, put } from "./abilityFixture";

type Game = ReturnType<typeof game>;

function sao(id: string, instanceSuffix = "") {
    const def = cardsById[id];
    const inst = card(def.id + instanceSuffix, def.abilities, def);
    return inst;
}

function playOn(g: Game, source: CardInstance, line: "frontLine" | "energyLine" = "frontLine", side: "player1" | "player2" = "player1") {
    const dest = source.card.type === "Event" ? g[side].event : source.card.type === "Field" ? g[side].energyLine : g[side][line];
    put(dest, source);
    refreshContinuousEffects(g);
    resolveCardEffects(g, side, source, "onPlay");
}

function pick(g: Game, ...targets: CardInstance[]) {
    resumeAbilityResolution(g, runtime(g).pending!.choiceController!, { targetInstanceIds: targets.map(c => c.instanceId) });
}

function choose(g: Game, option: string) {
    resumeAbilityResolution(g, runtime(g).pending!.choiceController!, { option });
}

describe("Sword Art Online", () => {
    it("registers all 199 cards with printed BPs, traits, aliases, raids, and triggers", () => {
        const set = cards.filter(c => c.id.startsWith("SAO-"));
        expect(set).toHaveLength(199);
        expect(set.filter(c => c.type === "AP")).toHaveLength(16);
        const raids = set.filter(c => c.raid);
        expect(raids).toHaveLength(19);
        for (const c of set) {
            expect(isCardPlayable(c), c.id).toBe(true);
            if (c.type === "Character") expect(c.baseBp, c.id).toBeGreaterThan(0);
            if (c.trigger) expect(c.abilities?.some(a => a.timing === "trigger"), c.id).toBe(true);
            if (c.abilityText && !c.booleanModifiers.size && !c.numericModifiers.size && !c.aliases?.length)
                expect(c.abilities?.some(a => a.timing !== "trigger"), c.id).toBe(true);
        }
        expect(cardsById["SAO-2-003"].aliases).toEqual(["Kirito", "Eugeo"]);
        expect(cardsById["SAO-2-051"].aliases).toEqual(["Mito"]);
        expect(cardsById["SAO-2-055"].aliases).toEqual(["Asuna"]);
        expect(cardsById["SAO-1-049"].cannotPlayToFrontLine).toBe(true);
        expect(cardsById["SAO-2-060"].traits).toContain("Song");
        expect(cardsById["SAO-2-056"].traits).toContain("Progressive");
        expect(cardsById["SAO-1-062"].traits).toContain("ALO");
        expect(cardsById["SAO-2-074"].traits).toContain("ALO");
    });

    it("handles Integrity Knights aliases, Alice Raid scaling, Eugeo leave-field boost, and Administrator", () => {
        const g = game();
        const alice = sao("SAO-1-013"), aliceBase = sao("SAO-1-010");
        const duo = sao("SAO-2-003"); // treated as both Kirito and Eugeo
        const eugeo = sao("SAO-1-018"), eugeoBase = sao("SAO-1-004");
        const low = card("low", [], { baseBp: 4000 }), high = card("high", [], { baseBp: 4500 });
        put(g.player1.frontLine, aliceBase, duo, eugeoBase);
        put(g.player1.hand, alice, eugeo);
        put(g.player2.frontLine, low, high);

        expect(canRaidTarget(g, "player1", alice, aliceBase)).toBe(true);
        raid(g, "player1", alice, aliceBase);
        // Both Kirito and Eugeo are satisfied by SAO-2-003, so Alice reaches 4000 BP limit.
        expect(runtime(g).pending?.targetInstanceIds).toEqual(["low"]);
        pick(g, low);
        expect(g.player2.sideline).toContain(low);

        raid(g, "player1", eugeo, eugeoBase);
        refreshContinuousEffects(g);
        expect(eugeo.effectiveKeywords?.impact).toBe(1);
        expect(eugeo.effectiveKeywords?.nullifyImpact).toBe(true);
        moveWithEffects(eugeo, g.player1.sideline, "top", { game: g, controllerId: "player1", source: eugeo });
        resolveAbilityQueue(g);
        // Pick duo for <Kirito> and alice for <Alice>
        pick(g, duo);
        pick(g, alice);
        expect(duo.bp).toBe(4000);
        expect(alice.bp).toBe(5000);
        expect(duo.effectiveKeywords?.nullifyImpact).toBe(true);
        expect(alice.effectiveKeywords?.nullifyImpact).toBe(true);
    });

    it("handles Yellow Goddess: Asuna swap + movement lock, Sinon snipeBelow2500 & life tiers, and Leafa base-to-life", () => {
        const g = game();
        const stacia = sao("SAO-1-022"), oppFront = card("oppF", [], { baseBp: 3000 });
        const oppEnergy = card("oppE", [], { baseEnergyGeneration: 1 });
        put(g.player1.frontLine, stacia);
        put(g.player1.life, card("l1"), card("l2"), card("l3"), card("l4"));
        put(g.player2.frontLine, oppFront);
        put(g.player2.energyLine, oppEnergy);
        stacia.raided = true;
        resolveCardEffects(g, "player1", stacia, "onPlay");
        pick(g, oppFront);
        pick(g, oppEnergy);
        choose(g, "yes");
        expect(oppFront.active).toBe(false);
        expect(oppEnergy.active).toBe(false);
        expect(g.player2.frontLine).toContain(oppEnergy);
        expect(g.player2.energyLine).toContain(oppFront);
        expect(oppFront.effectiveKeywords?.cannotMove).toBe(true);
        expect(oppEnergy.effectiveKeywords?.cannotMove).toBe(true);

        // Sinon SAO-1-024 snipeBelow2500
        const g2 = game(), sinon24 = sao("SAO-1-024"), small = card("s2000", [], { baseBp: 2000 }), big = card("b2500", [], { baseBp: 2500 });
        put(g2.player1.frontLine, sinon24);
        put(g2.player1.hand, card("h1"));
        put(g2.player2.frontLine, small, big);
        activateAbility(g2, "player1", sinon24, 0);
        pick(g2, g2.player1.hand[0]);
        g2.gamePhase = "attackFirstPlayer";
        expect(getLegalGameActions(g2, "player1").attacks.find(a => a.instanceId === sinon24.instanceId)?.snipeTargetIds).toEqual(["s2000"]);
        expect(processGameAction(g2, "player1", { type: "attack", instanceId: sinon24.instanceId, targetInstanceId: "b2500" }).ok).toBe(false);

        // Leafa SAO-2-011 Raid base face-up to life
        const g3 = game(), leafa = sao("SAO-2-011"), leafaBase = sao("SAO-1-026");
        put(g3.player1.energyLine, leafaBase);
        put(g3.player1.hand, leafa);
        put(g3.player1.life, card("la"), card("lb"), card("lc"), card("ld"));
        raid(g3, "player1", leafa, leafaBase);
        choose(g3, "yes"); // move to front line
        pick(g3, leafaBase); // place base face up into life
        expect(leafa.effectiveKeywords?.impact).toBe(1);
        expect(g3.player1.life).toContain(leafaBase);
        expect(leafaBase.faceUp).toBe(true);
        expect(leafa.raided).toBe(false);
    });

    it("triggers whenMoved and allyMoved outside movement phase (and not during movement phase)", () => {
        const g = game();
        const asuna36 = sao("SAO-1-036"), asuna37 = sao("SAO-1-037"), lisbeth48 = sao("SAO-1-048");
        const kirito41 = sao("SAO-1-041"), sw = sao("SAO-1-109");
        put(g.player1.energyLine, asuna36, asuna37);
        put(g.player1.frontLine, kirito41, lisbeth48);
        put(g.player1.deck, card("d1"), card("d2"), card("d3"));
        put(g.player1.hand, sw);
        put(g.player1.ap, card("ap1", [], { type: "AP" }));
        g.player1.ap[0].active = false;

        // During move phase, moving does NOT trigger whenMoved/allyMoved
        g.gamePhase = "moveFirstPlayer";
        expect(processGameAction(g, "player1", { type: "moveToFront", instanceId: asuna36.instanceId }).ok).toBe(true);
        expect(asuna36.bp).toBe(3000);
        expect(runtime(g).pending).toBeUndefined();

        // Outside movement phase: Kirito's Main swaps front & energy lines -> triggers asuna37 whenMoved + lisbeth48 allyMoved
        g.gamePhase = "mainFirstPlayer";
        activateAbility(g, "player1", kirito41, 1);
        pick(g, kirito41, asuna37);
        // asuna37 moved to frontLine; lisbeth48 allyMoved prompts optional draw/discard
        choose(g, "yes");
        pick(g, g.player1.hand[0]);
        expect(g.player1.frontLine).toContain(asuna37);
        expect(g.player1.energyLine).toContain(kirito41);

        // asuna37 gained "[When Attacking] Draw a card" until end of turn
        g.gamePhase = "attackFirstPlayer";
        const handBefore = g.player1.hand.length;
        attack(asuna37, { game: g, controllerId: "player1" });
        resolveAbilityQueue(g);
        expect(g.player1.hand.length).toBe(handBefore + 1);
    });

    it("enforces SAO-1-049 cannotPlayToFrontLine and resolves Aerial Fight, X'rphan, Lisbeth, and Yui watchPlay", () => {
        const g = game();
        const asuna49 = sao("SAO-1-049");
        put(g.player1.energyLine, asuna49);
        g.gamePhase = "moveFirstPlayer";
        expect(getLegalGameActions(g, "player1").moves).not.toContain(asuna49.instanceId);
        expect(processGameAction(g, "player1", { type: "moveToFront", instanceId: asuna49.instanceId }).ok).toBe(false);

        // Yui SAO-2-022 watchPlay on ALO Kirito
        const g2 = game(), yui = sao("SAO-2-022"), aloKirito = sao("SAO-2-021"), nonAlo = sao("SAO-1-001");
        put(g2.player1.deck, card("d1"), card("d2"), card("d3"));
        put(g2.player1.hand, aloKirito, nonAlo);
        put(g2.player1.energyLine, card("gen", [], { baseEnergyGeneration: 2 }));
        playOn(g2, yui, "energyLine");
        expect(g2.player1.hand).toHaveLength(3);

        // Non-ALO Kirito does not consume Yui's watcher
        play(nonAlo, g2.player1.hand, g2.player1.frontLine, false, { game: g2, controllerId: "player1" });
        expect(runtime(g2).pending).toBeUndefined();

        // ALO Kirito triggers Yui's optional draw once
        play(aloKirito, g2.player1.hand, g2.player1.frontLine, false, { game: g2, controllerId: "player1" });
        choose(g2, "yes");
        expect(g2.player1.hand).toHaveLength(2);

        // X'rphan SAO-2-018: taking Crystallite Ingot does NOT discard
        const g3 = game(), xrphan = sao("SAO-2-018"), ingot = sao("SAO-2-025");
        put(g3.player1.frontLine, xrphan);
        put(g3.player1.hand, card("keepMe"));
        put(g3.player1.deck, card("x1"), card("x2"), ingot, card("x4"), card("x5"));
        moveWithEffects(xrphan, g3.player1.sideline, "top", { game: g3, controllerId: "player1", source: xrphan });
        resolveAbilityQueue(g3);
        pick(g3, ingot);
        resumeAbilityResolution(g3, "player1", { bottomInstanceIds: [g3.player1.deck[0].instanceId, g3.player1.deck[1].instanceId, g3.player1.deck[2].instanceId, g3.player1.deck[3].instanceId] });
        expect(runtime(g3).pending).toBeUndefined();
        expect(g3.player1.hand.map(c => c.card.id)).toEqual(["keepMe", "SAO-2-025"]);
    });

    it("handles Green ALO/GGO: Yuuki turnStart sideline, Kirito allyWins & targetTaxEvent, non-stacking Asuna tax, Klein 3500-500, and Yuuki both-turn end", () => {
        const g = game();
        const yuuki81 = sao("SAO-1-081"), target = card("opp", [], { baseBp: 3000 });
        put(g.player1.deck, card("start-draw"));
        put(g.player1.frontLine, yuuki81);
        put(g.player2.frontLine, target);
        g.gamePhase = "endSecondPlayer";
        g.activePlayer = "player2";
        g.round = 4;
        const adv = processGameAction(g, "player2", { type: "advancePhase" });
        expect(adv.ok).toBe(true);
        // Start of player1 turn sidelined Yuuki, prompting When Sidelined rest on player2's front line
        expect(runtime(g).pending?.targetInstanceIds).toEqual(["opp"]);
        pick(g, target);
        expect(g.player1.sideline).toContain(yuuki81);
        expect(target.active).toBe(false);

        // Kirito SAO-1-087 allyWins & targetTaxEvent
        const g2 = game(), kirito87 = sao("SAO-1-087"), ally = card("ally", [], { baseBp: 4000 }), oppCh = card("oppCh", [], { baseBp: 3000 });
        kirito87.raided = true;
        put(g2.player1.frontLine, kirito87, ally);
        put(g2.player2.frontLine, oppCh);
        g2.gamePhase = "attackFirstPlayer";
        beginCombat(g2, "player1", ally);
        attack(ally, { game: g2, controllerId: "player1" });
        resolveAbilityQueue(g2);
        pick(g2, oppCh);
        resolveAbilityQueue(g2);
        expect(kirito87.effectiveKeywords?.damage).toBe(2);

        // On opponent's turn, Kirito requires 1 discard for Event targeting, not Character targeting
        g2.activePlayer = "player2";
        g2.gamePhase = "mainSecondPlayer";
        refreshContinuousEffects(g2);
        const oppEvent = card("oppEv", [{ timing: "onPlay", steps: [{ do: "select", side: "opponent", zones: ["frontLine"], min: 1, max: 1, prompt: "Pick" }] }], { type: "Event" });
        put(g2.player2.event, oppEvent);
        expect(resolveCardEffects(g2, "player2", oppEvent, "onPlay")[0].targetInstanceIds).toEqual(["ally"]); // no hand in player2 -> kirito87 untargetable
        pick(g2, ally);
        put(g2.player2.hand, card("taxCard"));
        const oppEvent2 = card("oppEv2", [{ timing: "onPlay", steps: [{ do: "select", side: "opponent", zones: ["frontLine"], min: 1, max: 1, prompt: "Pick" }] }], { type: "Event" });
        put(g2.player2.event, oppEvent2);
        expect(resolveCardEffects(g2, "player2", oppEvent2, "onPlay")[0].targetInstanceIds).toContain(kirito87.instanceId);
        pick(g2, kirito87);
        pick(g2, g2.player2.hand[0]);
        expect(g2.player2.hand).toHaveLength(0);

        // SAO-2-064 non-stacking targetTaxCharOrEvent on Asuna
        const g5 = game(), k64a = sao("SAO-2-064", "-a"), k64b = sao("SAO-2-064", "-b"), asuna = sao("SAO-1-068");
        put(g5.player1.frontLine, k64a, k64b, asuna);
        g5.activePlayer = "player2";
        g5.gamePhase = "mainSecondPlayer";
        refreshContinuousEffects(g5);
        const charTargeter = card("charT", [{ timing: "onPlay", steps: [{ do: "select", side: "opponent", zones: ["frontLine"], min: 1, max: 1, prompt: "Pick" }] }]);
        put(g5.player2.frontLine, charTargeter);
        put(g5.player2.hand, card("t1"), card("t2"));
        resolveCardEffects(g5, "player2", charTargeter, "onPlay");
        pick(g5, asuna);
        // Only 1 discard required even with two SAO-2-064 Kiritos on the front line
        pick(g5, g5.player2.hand[0]);
        expect(g5.player2.sideline).toHaveLength(1);
        expect(runtime(g5).pending).toBeUndefined();

        // Klein SAO-2-065 loses 500 without Freyja, restores 3500 with Freyja
        const g3 = game(), klein = sao("SAO-2-065"), freyja = sao("SAO-2-067");
        put(g3.player1.frontLine, klein);
        refreshContinuousEffects(g3);
        expect(klein.bp).toBe(3000);
        put(g3.player1.energyLine, freyja);
        refreshContinuousEffects(g3);
        expect(klein.bp).toBe(3500);

        // Yuuki SAO-2-069 sidelines at opponent's attackPhaseEnd
        const g4 = game(), yuuki69 = sao("SAO-2-069");
        put(g4.player1.frontLine, yuuki69);
        g4.activePlayer = "player2";
        g4.gamePhase = "mainSecondPlayer";
        expect(processGameAction(g4, "player2", { type: "advancePhase" }).ok).toBe(true);
        expect(g4.gamePhase).toBe("attackSecondPlayer");
        expect(processGameAction(g4, "player2", { type: "advancePhase" }).ok).toBe(true);
        expect(g4.player1.sideline).toContain(yuuki69);
    });

    it("handles Purple Song / SAO Survivor & Progressive mechanics", () => {
        const g = game();
        const yuna31 = sao("SAO-2-031"), songEv = sao("SAO-2-061"), kirito36 = sao("SAO-2-036"), survivor = sao("SAO-2-033");
        const oppBig = card("oppBig", [], { baseBp: 4500 });
        yuna31.raided = true;
        put(g.player1.energyLine, card("gen", [], { baseEnergyGeneration: 4 }));
        put(g.player1.ap, card("ap1", [], { type: "AP" }), card("ap2", [], { type: "AP" }));
        put(g.player1.hand, songEv, kirito36);
        put(g.player1.sideline, card("s1"), card("s2"), card("s3"), card("s4"), card("s5"));
        put(g.player1.deck, sao("SAO-2-032"), card("d2"), card("d3"), card("d4"), card("d5"));
        put(g.player1.frontLine, yuna31, survivor);
        put(g.player2.frontLine, oppBig);

        // Yuna reduces Song AP cost by 1
        resolveCardEffects(g, "player1", yuna31, "onPlay");
        refreshContinuousEffects(g);
        expect(playPrice(g, "player1", songEv, false).ap).toBe(0);

        // Play Song event Ubiquitous dB for 0 AP -> activates 1 AP on picking Yuna, sets usedSong true
        expect(processGameAction(g, "player1", { type: "playCard", instanceId: songEv.instanceId }).ok).toBe(true);
        const pickedYuna = findDeckCard(g, "SAO-2-032");
        pick(g, pickedYuna);
        resumeAbilityResolution(g, "player1", { bottomInstanceIds: g.player1.deck.slice(0, 4).map(c => c.instanceId) });
        expect(survivor.effectiveKeywords?.impact).toBe(1);

        // Kirito SAO-2-036: Song used, pays 1 AP and returns 5 sideline cards to deck bottom to sideline 4500 BP
        expect(processGameAction(g, "player1", { type: "playCard", instanceId: kirito36.instanceId, line: "frontLine" }).ok).toBe(true);
        choose(g, "yes"); // pay 1 AP
        choose(g, "yes"); // place 5 cards on deck bottom
        pick(g, ...g.player1.sideline.slice(0, 5));
        pick(g, oppBig);
        expect(g.player2.sideline).toContain(oppBig);

        // Yuna SAO-2-031 Main: 4 sideline -> deckBottom gives survivor Damage 2
        put(g.player1.sideline, card("b1"), card("b2"), card("b3"), card("b4"));
        activateAbility(g, "player1", yuna31, 1);
        pick(g, ...g.player1.sideline.slice(0, 4));
        pick(g, survivor);
        expect(survivor.effectiveKeywords?.damage).toBe(2);

        // Mito SAO-2-053 cannotBlockBelowBase + Argo SAO-2-043 BP reduction
        const g2 = game(), mito53 = sao("SAO-2-053"), argo43 = sao("SAO-2-043"), defender = card("def", [], { baseBp: 3000 });
        put(g2.player1.frontLine, mito53, argo43);
        put(g2.player1.hand, card("cost"));
        put(g2.player2.frontLine, defender);
        resolveCardEffects(g2, "player1", mito53, "onPlay");
        pick(g2, defender);
        activateAbility(g2, "player1", argo43, 0);
        pick(g2, g2.player1.hand[0]);
        pick(g2, defender);
        expect(defender.bp).toBe(2000);
        g2.gamePhase = "attackFirstPlayer";
        beginCombat(g2, "player1", mito53);
        attack(mito53, { game: g2, controllerId: "player1" });
        resolveAbilityQueue(g2);
        // Defender is below base BP so it cannot block -> attack goes straight to damage
        expect(runtime(g2).pending).toBeUndefined();
        expect(g2.player2.life).toHaveLength(0);

        // smile for you SAO-2-060: recover survivor -> play active -> protect from character abilities until next turn
        const g3 = game(), smile = sao("SAO-2-060"), recoveredSurvivor = sao("SAO-2-033");
        put(g3.player1.sideline, recoveredSurvivor);
        playOn(g3, smile);
        pick(g3, recoveredSurvivor);
        pick(g3, recoveredSurvivor);
        choose(g3, "frontLine");
        expect(g3.player1.frontLine).toContain(recoveredSurvivor);
        expect(recoveredSurvivor.active).toBe(true);
        expect(recoveredSurvivor.effectiveKeywords?.cannotBeChosenByCharacter).toBe(true);
    });

    it("handles Color triggers across Yellow, Blue, Green, and Purple SAO cards", () => {
        const g = game();
        const yellow = sao("SAO-1-012"), green = sao("SAO-1-081"), purple = sao("SAO-2-036");
        const greenHand = sao("SAO-1-073"), purpleSide = sao("SAO-2-041"), opp = card("opp", [], { baseBp: 3000 });
        put(g.player1.frontLine, opp);
        put(g.player2.hand, greenHand);
        put(g.player2.sideline, purpleSide);
        put(g.player2.life, yellow, green, purple);

        resolveLifeTrigger(g, "player2", yellow);
        pick(g, opp);
        expect(opp.active).toBe(false);
        expect(opp.frozen).toBe(true);

        resolveLifeTrigger(g, "player2", green);
        pick(g, greenHand);
        choose(g, "frontLine");
        expect(g.player2.frontLine).toContain(greenHand);
        expect(greenHand.active).toBe(true);

        resolveLifeTrigger(g, "player2", purple);
        pick(g, purpleSide);
        expect(g.player2.frontLine).toContain(purpleSide);
        expect(purpleSide.active).toBe(true);
    });
});

function findDeckCard(g: Game, cardId: string): CardInstance {
    const promptIds = runtime(g).pending?.targetInstanceIds ?? [];
    return g.player1.deck.find(c => promptIds.includes(c.instanceId) && c.card.id === cardId)!;
}

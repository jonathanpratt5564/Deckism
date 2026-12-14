import { it, expect } from "vitest";
import { cardsById } from "../../../shared/src/cards/index";
import { card, game, put } from "./abilityFixture";
import {
    activateAbility,
    canActivateAbility,
    refreshContinuousEffects,
    resolveCardEffects,
    resolveEndOfMain,
    resumeAbilityResolution,
    runtime,
} from "../../../engine/src/effectResolver";

function printed(id: string) {
    const definition = cardsById[id];
    return card(id, definition.abilities, definition);
}

for (const id of [
    "RNK-1-031",
    "RNK-1-063",
    "RNK-1-065",
    "RNK-1-096",
    "RNK-1-097",
    "HTR-1-062",
    "HTR-2-036",
    "JJK-1-067",
    "AOT-1-030",
    "AOT-1-065",
    "AOT-1-097",
    "AOT-2-033",
    "AOT-2-035",
]) {
    it.each([0, 1, 2])(`${id} allows choosing %i resting AP`, (count) => {
        const g = game(),
            source = printed(id);
        put(g.player1.event, source);
        const ap = ["a", "b", "hidden"].map((name) => card(name, [], { type: "AP" }));
        for (const c of ap) c.active = false;
        ap[2].faceUp = false;
        put(g.player1.ap, ...ap);
        resolveCardEffects(g, "player1", source, "onPlay");
        expect(runtime(g).pending).toMatchObject({
            targetInstanceIds: ["a", "b"],
            minimumTargets: 0,
            maximumTargets: 2,
        });
        const targets = ["b", "a"].slice(0, count);
        resumeAbilityResolution(g, "player1", { targetInstanceIds: targets });
        expect(ap.map((c) => c.active)).toEqual([count === 2, count >= 1, false]);
        expect(runtime(g).pending).toBeFalsy();
    });
}

it("RNK-1-003 generates energy once and leaves at end of main", () => {
    const g = game(),
        s = printed("RNK-1-003");
    put(g.player1.energyLine, s);
    refreshContinuousEffects(g);
    const before = s.energyGeneration;
    activateAbility(g, "player1", s, 0);
    expect(s.active).toBe(false);
    expect(s.energyGeneration).toBe(before + 1);
    resolveEndOfMain(g);
    expect(g.player1.sideline).toContain(s);
});

it("RNK-1-051 checks the opponent's field for blue or red", () => {
    const g = game(),
        s = printed("RNK-1-051"),
        other = card("other");
    put(g.player1.hand, s);
    put(g.player2.energyLine, other);
    for (const color of ["Blue", "Red", "Purple"] as const) {
        other.card.color = color;
        refreshContinuousEffects(g);
        expect(s.energyRequired).toBe(s.card.baseEnergyRequired! - Number(color !== "Purple"));
    }
});

it("HTR-P-003 gains and loses Impact at 5000 friendly BP", () => {
    const g = game(),
        s = printed("HTR-P-003"),
        other = card("other");
    put(g.player1.frontLine, s);
    put(g.player1.energyLine, other);
    put(g.player2.frontLine, card("enemy", [], { baseBp: 6000 }));
    for (const bp of [4500, 5000, 4500]) {
        other.card.baseBp = bp;
        refreshContinuousEffects(g);
        expect(s.effectiveKeywords?.impact ?? 0).toBe(Number(bp >= 5000));
    }
});

it.each(["yes", "no"])("OPM-1-061 makes the mill draw optional (%s)", (option) => {
    const g = game(),
        s = printed("OPM-1-061");
    put(g.player1.sideline, s);
    put(g.player1.deck, card("a"), card("b"));
    resolveCardEffects(g, "player1", s, "milledByOwner");
    expect(runtime(g).pending?.choices?.map((c) => c.id)).toEqual(["yes", "no"]);
    resumeAbilityResolution(g, "player1", { option });
    expect(g.player1.hand).toHaveLength(Number(option === "yes"));
});

it.each([
    ["NIK-1-110", "whenAttacking"],
    ["RNK-1-112", "onPlay"],
    ["YYH-1-031", "onPlay"],
    ["BCV-1-023", "whenBlocked"],
    ["FMA-1-013", "whenAttacking"],
] as const)("%s resolves with no cards in the affected pile", (id, timing) => {
    const g = game(),
        s = printed(id);
    put(s.card.type === "Event" ? g.player1.event : g.player1.frontLine, s);
    resolveCardEffects(g, "player1", s, timing);
    expect(runtime(g).pending).toBeFalsy();
    expect(runtime(g).queue).toHaveLength(0);
});

it.each([
    ["REZ-1-076", "hand", 1],
    ["SAO-2-031", "sideline", 4],
    ["RNK-1-111", "hand", 2],
] as const)("%s requires the full opening payment", (id, zone, count) => {
    const g = game(),
        s = printed(id);
    put(g.player1.frontLine, s, card("ally", [], { name: "Kenshin Himura" }));
    const index = s.card.abilities!.findIndex((a) => a.timing === "main");
    const available = () => canActivateAbility(s, index, { game: g, source: s, controllerId: "player1" });
    for (let i = 0; i < count; i++) {
        expect(available()).toBe(false);
        put(g.player1[zone], card("payment-" + i));
    }
    expect(available()).toBe(true);
});

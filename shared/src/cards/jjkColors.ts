import type { Ability, CardFilter, Condition, CountSpec, Side, Step, Value, ZoneName } from "../abilityTypes";
import type { Card } from "../card";
import * as A from "../abilityShortcuts";
import { jjkMetadata } from "./jjkMetadata";

const character: CardFilter = { types: ["Character"] };
const names = (...names: string[]): CardFilter => ({ names });
const traits = (...traits: string[]): CardFilter => ({ traits });
const shiki = traits("Shikigami"),
    kyoto = traits("Kyoto Jujutsu High"),
    spirit = traits("Cursed Spirit");
const human = traits("Transfigured Human"),
    sorcerer = traits("Jujutsu Sorcerer");
const womb = traits("Cursed Spirit", "Cursed Wombs: Death Paintings");
const gojo = "Satoru Gojo",
    geto = "Suguru Geto",
    megumi = "Megumi Fushiguro",
    garden = "Chimera Shadow Garden";
const count = (filter: CardFilter, zones: ZoneName[] = ["area"], side: Side = "self"): CountSpec => ({
    filter,
    zones,
    side,
});
const has = (filter: CardFilter, zones: ZoneName[] = ["area"], side: Side = "self") =>
    A.countCond(count(filter, zones, side), ">=", 1);
const strong = count({ ...character, bp: { min: 4000 } }, ["frontLine"], "opponent");
const twoStrong = A.countCond(strong, ">=", 2);
const front = A.selfOnFrontLine;
const energyLine: Condition = { condition: "selfIn", zone: "energyLine" };
const fiveEnergy: Condition = { condition: "energyAtLeast", n: 5 };
const selfSidelined: Condition = { condition: "ownSidelined" };
const paid = [{ cost: "payAP" } as const],
    discard = [{ cost: "discard" } as const],
    rest = [A.costs.restSelf];
const main = (steps: Step[], costs: Ability["costs"] = [], condition?: Condition, oncePerTurn = true) =>
    A.mainAbility(costs, steps, { condition, oncePerTurn });
const key = (k: Parameters<typeof A.selfKeyword>[0], v: number | boolean = true) =>
    A.continuous([A.selfKeyword(k, v)]);
const turnKey = (k: Parameters<typeof A.selfKeyword>[0], v: number | boolean = true): Step =>
    A.act(A.SELF, { action: "keyword", k, v, duration: "turn" });
const buff = (n: Value): Step => A.allBpThisTurn(A.SELF, n);
const boostOthers = (n: Value, filter: CardFilter = {}): Step[] => [
    A.ownField({ ...filter, other: true }),
    A.bpThisTurn(n),
];
const activeEnergy = A.continuous([A.energyGen()], { condition: A.selfIsActive });
const temporaryEnergy = main([A.selfEnergyGen, A.selfSidelineAtEndOfMain], rest);
const returnOther = (filter: CardFilter) =>
    A.onPlay([A.ownField({ ...filter, other: true }, 1), A.ifDid([A.bounce], [A.bounceSelf])]);
const cheaper = (condition: Condition, n = 1) =>
    A.continuous([A.costReduction(n)], { zone: "hand", condition });
const cheaperAP = (condition: Condition) =>
    A.continuous([{ mod: "apReduction", n: 1 }], { zone: "hand", condition });
const search = (n: number, filter: CardFilter): Step[] => [
    A.lookAt(n, filter),
    A.ifDid([A.discardFromHand()]),
];
const recover = (filter: CardFilter, min = 0, to: "deck" | "hand" = "hand"): Step => ({
    do: "recover",
    from: "sideline",
    filter,
    min,
    max: 1,
    to,
    prompt: "Choose a card from your sideline",
});
const select = (
    side: Side,
    zones: ZoneName[],
    filter: CardFilter,
    min = 0,
    max = 1,
    saveAs?: string,
): Extract<Step, { do: "select" }> => ({
    do: "select",
    side,
    zones,
    filter,
    min,
    max,
    saveAs,
    prompt: "Choose a matching card",
});
const remove = A.act(A.SELECTED, { action: "toRemoval" });
const kill = (max: Value, min = 0): Step[] => [A.oppFront({ bp: { max } }, min), A.sideline];
const oneAP = { min: 1, max: 1 };
const deploy = (
    zones: ZoneName[],
    filter: CardFilter,
    options: {
        active?: boolean;
        front?: boolean;
        opponent?: boolean;
        suppressEntry?: boolean;
        raid?: boolean;
    } = {},
): Step[] => {
    const side = options.opponent ? "opponent" : "self";
    const lines = options.front ? ["frontLine" as const] : (["frontLine", "energyLine"] as const);
    const modes: Extract<Step, { do: "modes" }>["modes"] = lines.map((line) =>
        A.mode(line === "frontLine" ? "Front line" : "Energy line", [
            { do: "clearSlot", line, side },
            A.act(A.SELECTED, {
                action: "playRested",
                line,
                active: options.active,
                suppressEntry: options.suppressEntry,
            }),
        ]),
    );
    if (options.raid)
        modes.push({
            label: "Raid",
            condition: { condition: "selectedCanRaid" },
            steps: [
                select("self", ["area"], { raidBaseForSaved: "deploy" }, 1),
                { do: "effectRaid", cardKey: "deploy" },
            ],
        });
    return [
        {
            ...select(side, zones, filter, 0, 1, "deploy"),
            chooser: options.opponent ? "opponent" : undefined,
        },
        A.ifDid(modes.length === 1 ? modes[0].steps : [{ do: "modes", count: 1, modes }]),
    ];
};
const shikiThree = { ...shiki, ...character, ap: oneAP, energy: { max: 3 } };
const nonMahito = { ...character, excludeNames: ["Mahito"] };
const sacrifice = (filter: CardFilter, then: Step[], min = 0): Step[] => [
    A.ownField(filter, min),
    A.ifDid([A.sideline, ...then]),
];
const activateAP = A.onPlay([
    A.chooseOne(...[0, 1, 2].map((n) => A.mode(`Activate ${n} AP`, [A.apActivate(n)]))),
]);
const oneAPOptional: Step = A.may("Activate one AP?", [], [A.apActivate()]);
const alliesOnLine = (...n: string[]): Condition =>
    A.and(...n.map((name) => has({ names: [name], sameLine: true })));
const namedGroup = (list: string[], zones: ZoneName[], primary: string): Step[] => {
    const steps: Step[] = [];
    for (const name of list)
        steps.push(
            select(
                "self",
                zones,
                name === "other" ? { ...character, excludeNames: [primary] } : names(name),
                0,
                1,
                name,
            ),
            A.bpThisTurn(1000),
        );
    steps.push(
        A.ifThen({ condition: "savedCount", keys: list, min: 2 }, [
            A.act(
                { ref: "saved", key: primary },
                { action: "keyword", k: "impact", v: 1, add: true, duration: "turn" },
            ),
        ]),
    );
    if (list.length > 2)
        steps.push(
            A.ifThen(
                A.and(
                    { condition: "savedCount", keys: [primary], min: 1 },
                    { condition: "savedCount", keys: list, min: 3 },
                ),
                [A.drawCards()],
            ),
        );
    return steps;
};
const mech = A.or(A.countCond(count({ ...kyoto, other: true }), ">=", 5), A.haveOnArea("Kasumi Miwa"));
const riko = has(names("Riko Amanai"), ["area", "sideline"]);
const yellowSpirit = { ...character, ...spirit, colors: ["Yellow" as const], ap: oneAP, energy: { max: 3 } };
const redBoost: Value = { if: twoStrong, then: 1500, else: 500 };
const scripts: Record<string, Ability[]> = {
    "1-001": [temporaryEnergy],
    "1-002": [key("nullifyImpact")],
    "1-003": [returnOther({ energy: { max: 1 } })],
    "1-004": [A.whenSidelined([A.oppFront(), A.rest])],
    "1-005": [
        key("nullifyImpact"),
        main([A.allBpThisTurn(A.allCards("self", ["frontLine"], character), 1000)], paid),
    ],
    "1-007": [main([A.oppFront({}, 1), A.rest], rest, front, false)],
    "1-008": [
        main([turnKey("damage", 2)], paid),
        ...A.raidAbilities([A.onPlay([A.oppFront(), ...A.freeze])]),
    ],
    "1-009": [cheaper(A.opponentHasColor("Blue", "Purple"))],
    "1-010": [A.onPlay([A.oppField({ types: ["Field"] }), A.toDeckBottom])],
    "1-011": [key("doubleBlock"), A.continuous([A.selfKeyword("targetAP")], { turn: "opponent" })],
    "1-012": [key("impact", 1), A.onPlay([A.drawCards(), { do: "discountNonGojo" }])],
    "1-014": [activeEnergy],
    "1-015": [key("step")],
    "1-016": [key("step")],
    "1-017": [
        key("step"),
        ...A.raidAbilities([key("doubleBlock"), key("impact", 1), A.continuous([A.selfBp(1000)])]),
    ],
    "1-018": [A.onPlay(boostOthers(1000))],
    "1-020": [A.onPlay([A.lookAt(5, shiki)])],
    "1-021": [A.onPlay(deploy(["hand", "sideline"], shikiThree, { active: true }))],
    "1-022": A.raidAbilities([
        A.onPlay([
            A.lookAt(5, { anyOf: [shiki, names(garden)] }),
            ...deploy(["hand"], { ...shikiThree, energy: { max: { availableEnergy: true } } }),
        ]),
    ]),
    "1-024": [A.whenAttacking(boostOthers(500))],
    "1-025": [
        A.continuous([A.selfKeyword("damage", 2)], {
            condition: has(names("Divine Dogs: Black & White"), ["sideline"]),
        }),
    ],
    "1-026": [A.whenAttacking(A.drawThenDiscard())],
    "1-027": [
        main([A.allBpThisTurn(A.allOwnArea(shiki), 1000)], paid),
        {
            timing: "allyAttacking",
            eventSourceName: megumi,
            oncePerTurn: true,
            steps: [A.ownFront(shiki), A.activate],
        },
    ],
    "1-028": [
        A.onPlay([A.oppFront(), A.rest, A.act(A.SELECTED, { action: "lockReady" })]),
        {
            timing: "attackPhaseEnd",
            condition: A.countCond(count(names(gojo), ["frontLine"]), "==", 0),
            steps: [A.sidelineSelf],
        },
    ],
    "1-029": [cheaperAP(A.haveOnArea(gojo)), A.onPlay([A.oppFront({}, 1), remove])],
    "1-030": [
        A.onPlay([
            A.oppFront({ bp: { max: 4000 } }, 1),
            { do: "moveLine", line: "energyLine", side: "opponent" },
        ]),
    ],
    "1-031": [A.onPlay([A.oppFront({ state: "rested" }, 1), A.sideline])],
    "1-032": [
        A.onPlay([
            A.ownFront({ state: "active" }, 1),
            A.rest,
            A.oppFront({}, 1),
            A.rest,
            A.ifThen(A.haveOnArea("Nobara Kugisaki"), [oneAPOptional]),
        ]),
    ],
    "1-033": [
        A.onPlay([
            A.drawCards(),
            A.ifThen(
                A.haveOnArea(megumi),
                deploy(["hand", "sideline"], shikiThree, { front: true, active: true }),
                deploy(["hand", "sideline"], shikiThree, { front: true }),
            ),
        ]),
    ],
    "1-034": [activateAP],
    "1-068": [
        A.onPlay(
            sacrifice({ other: true }, [
                { do: "look", n: 6, pick: { filter: spirit, max: 2, to: "hand" }, rest: "sideline" },
            ]),
        ),
    ],
    "1-069": [
        key("impact", 1),
        A.onPlay(sacrifice({ other: true }, [])),
        main(
            [{ ...select("opponent", ["area"], character, 1), chooser: "opponent" }, A.sideline],
            [],
            A.and(front, selfSidelined),
        ),
    ],
    "1-070": [returnOther({ energy: { max: 1 } })],
    "1-071": [temporaryEnergy],
    "1-072": [
        main(
            [A.oppFront({}, 1), A.bpThisTurn(-1000)],
            [A.costs.restSelf, A.costs.sidelineSelf],
            undefined,
            false,
        ),
    ],
    "1-074": [activeEnergy],
    "1-075": [A.onPlay(search(3, kyoto))],
    "1-077": [A.whenAttacking([A.oppFront(), A.bpThisTurn(-1000)])],
    "1-078": [A.onPlay(boostOthers(1000))],
    "1-080": [
        A.continuous([A.selfBp(500)], { condition: A.haveOnArea("Takada") }),
        main([turnKey("damage", 2)], discard),
    ],
    "1-081": A.raidAbilities([
        key("damage", 2),
        A.onPlay([
            buff(2000),
            A.may(
                "Swap opposing characters?",
                [],
                [
                    {
                        ...select("opponent", ["area"], character, 2, 2),
                        groups: [
                            { ...character, onLine: "frontLine" },
                            { ...character, onLine: "energyLine" },
                        ],
                    },
                    A.swapChosenPair,
                ],
            ),
        ]),
    ]),
    "1-082": [A.onPlay(deploy(["hand"], { ...character, ...kyoto, energy: { max: 2 }, ap: oneAP }))],
    "1-083": [A.onPlay([A.drawCards()])],
    "1-084": [
        key("doubleAttack"),
        key("forcedBlocker"),
        ...(["onPlay", "whenBlocking"] as const).map((timing) => ({
            timing,
            steps: [
                A.oppFront(
                    timing === "whenBlocking" ? { attacking: true } : {},
                    timing === "whenBlocking" ? 1 : 0,
                ),
                A.bpThisTurn({ count: count({ ...kyoto, other: true, sameLine: true }), times: -1000 }),
            ],
        })),
    ],
    "1-085": [
        A.onPlay([A.mayMill(3, [])], { condition: A.haveOnArea("Mahito") }),
        A.whenSidelined(deploy(["hand", "sideline"], names("Junpei Yoshino: Abomination")), {
            condition: A.haveOnArea("Mahito"),
        }),
    ],
    "1-086": [A.onPlay([A.oppFront(), A.bpThisTurn(-1000)])],
    "1-087": A.raidAbilities([A.onPlay(kill(3000))]),
    "1-088": [A.whenSidelined([A.drawCards()])],
    "1-089": [cheaper(A.opponentHasColor("Yellow", "Blue"))],
    "1-090": [key("nullifyImpact")],
    "1-092": [
        main(
            sacrifice(
                nonMahito,
                [
                    A.mayMill(3, []),
                    ...deploy(["hand", "sideline"], { ...human, ...character }, { active: true }),
                ],
                1,
            ),
            [],
            front,
        ),
    ],
    "1-093": A.raidAbilities([
        A.onPlay([
            A.oppFront(),
            A.bpThisTurn(-2500),
            recover({ anyOf: [human, names("Self-Embodiment of Perfection")] }),
        ]),
    ]),
    "1-094": [
        {
            timing: "allyAttacking",
            oncePerTurn: true,
            eventSourceName: "Mahito",
            steps: sacrifice(
                nonMahito,
                deploy(["hand", "sideline"], { ...human, ...character }, { active: true }),
            ),
        },
    ],
    "1-095": [A.onPlay([...kill(2500), A.ifThen(A.haveOnArea("Jogo"), [A.drawCards()])])],
    "1-096": [
        A.onPlay([
            recover({ ...character, ...kyoto }),
            ...deploy(
                ["hand"],
                { ...character, ...kyoto, ap: oneAP, energy: { max: { availableEnergy: true } } },
                { raid: true },
            ),
        ]),
    ],
    "1-097": [A.onPlay(namedGroup(["Aoi Todo", "other"], ["area"], "Aoi Todo"))],
    "1-098": [
        A.onPlay([
            A.oppFront({ bp: { max: 5000 } }, 1),
            A.toDeckBottom,
            ...deploy(
                ["hand"],
                { ...character, energy: { max: 3 } },
                { front: true, opponent: true, suppressEntry: true },
            ),
            A.ifThen(A.haveOnArea("Aoi Todo"), [A.drawCards()]),
        ]),
    ],
    "1-099": [
        A.onPlay([
            select("opponent", ["frontLine"], { ...character, bp: { max: 3000 } }, 1, 1, "victim"),
            A.sideline,
            A.mayMill(3, []),
            A.ifThen(
                A.and(A.haveOnArea("Mahito"), { condition: "savedCount", keys: ["victim"], min: 1 }),
                deploy(["hand", "sideline"], { ...character, ...human }, { active: true }),
            ),
        ]),
    ],
    "1-100": [activateAP],
    "2-001": [A.onPlay(search(4, names(gojo, geto)))],
    "2-002": [
        A.onPlay([recover({ types: ["Event"], colors: ["Yellow"], energy: { max: 2 } })], {
            condition: has({ ...character, state: "rested" }, ["area"], "opponent"),
        }),
    ],
    "2-003": [
        A.continuous(
            [A.selfBp(500), { mod: "bp", target: A.allCards("self", ["frontLine"], names(gojo)), n: 500 }],
            { turn: "self", condition: A.and(front, alliesOnLine(gojo)) },
        ),
        main([turnKey("frontEnergy")], discard),
    ],
    "2-004": [
        A.continuous([A.selfKeyword("damage", 2)], {
            turn: "self",
            condition: A.and(front, alliesOnLine(geto)),
        }),
        A.whenSidelined(search(3, names(gojo, geto, "Shoko Ieiri"))),
    ],
    "2-005": [
        A.onPlay([
            {
                do: "look",
                n: 3,
                pick: {
                    filter: { anyOf: [names(garden), { ...shiki, ...character }] },
                    max: 1,
                    to: "topOrSideline",
                },
                rest: "arrange",
            },
        ]),
    ],
    "2-010": [
        main([
            A.ifThen(
                front,
                [select("self", ["energyLine"], { ...character, ...kyoto }, 1)],
                [A.ownFront(kyoto, 1)],
            ),
            A.act(A.SELECTED, { action: "swapLine" }),
        ]),
    ],
    "2-011": [
        A.continuous([A.energyGen()], { turn: "self", condition: selfSidelined }),
        main(
            sacrifice(
                nonMahito,
                [A.ownField(traits("Cursed Spirit", "Transfigured Human")), A.bpThisTurn(1000)],
                1,
            ),
        ),
    ],
    "3-001": [
        {
            timing: "attackPhaseEnd",
            condition: A.and(energyLine, A.countCond(count(names(gojo, geto), ["frontLine"]), "==", 0)),
            steps: [{ do: "clearSlot", line: "frontLine" }, A.act(A.SELF, { action: "toFrontLine" })],
        },
        main(
            [A.ownField({ ...names(gojo, geto), energy: { max: 5 } }, 1), A.activate],
            [...rest, ...discard],
            energyLine,
        ),
    ],
    "3-002": [A.onPlay(A.drawThenDiscard())],
    "3-003": [A.whenAttacking([A.rearrangeTop(1)])],
    "3-004": [A.onPlay(search(5, names("Riko Amanai", "Okinawa Trip")))],
    "3-005": [
        A.continuous([A.selfBp(1000)], {
            turn: "self",
            condition: A.and(front, A.or(alliesOnLine(gojo), riko)),
        }),
        A.onPlay([A.may("Pay 1 AP?", [{ do: "payAP" }], deploy(["sideline"], yellowSpirit))], {
            condition: { condition: "canPayAP" },
        }),
    ],
    "3-006": [
        A.continuous([A.selfBp(1000), A.selfKeyword("impact", 1)], {
            turn: "self",
            condition: A.and(front, A.or(alliesOnLine(geto), riko)),
        }),
        A.onPlay(
            search(
                3,
                names("Cursed Technique Lapse: Blue", "Cursed Technique Reversal: Red", "Hollow Purple"),
            ),
        ),
    ],
    "3-007": [
        {
            timing: "allyMain",
            eventSourceName: garden,
            oncePerTurn: true,
            steps: [A.allBpThisTurn(A.allOwnArea(names(megumi)), 1000)],
        },
        A.onPlay(kill({ count: count({ anyOf: [shiki, names(garden)] }), times: 1000 })),
    ],
    "3-008": [{ timing: "returnedToHand", steps: [A.ownField(shiki), A.activate] }],
    "3-009": [key("frontEnergy"), returnOther(shiki)],
    "3-010": [A.continuous([A.selfBp(1000)], { turn: "opponent", condition: A.haveOnArea(geto) })],
    "3-011": [
        A.onPlay([
            {
                do: "look",
                n: 5,
                pick: { filter: names(gojo, geto, "Riko Amanai", "Misato Kuroi"), max: 2, to: "hand" },
                rest: "arrange",
            },
        ]),
    ],
    "3-012": [
        A.onPlay([
            select("opponent", ["energyLine"], { ...character, generation: { max: 1 } }, 1),
            { do: "moveLine", line: "frontLine", side: "opponent", drawIfNoCharacterRemoved: true },
        ]),
    ],
    "3-025": [
        A.onPlay(
            deploy(["hand"], { ...spirit, ...character, colors: ["Purple"], ap: oneAP, energy: { max: 2 } }),
        ),
    ],
    "3-026": [
        cheaper({ condition: "totalLifeAtMost", n: 4 }, 2),
        A.entersActive,
        A.continuous([A.selfBp(1000)], { turn: "self" }),
        A.onPlay([turnKey("impact", 1), turnKey("snipe")]),
    ],
    "3-027": A.raidAbilities([
        A.continuous([A.selfKeyword("impact", 1)], { condition: mech }),
        A.onPlay([
            A.chooseOne(
                A.mode("Sideline a character", kill(3500)),
                A.mode("Sideline a site", [A.oppField({ types: ["Field"] }), A.sideline]),
            ),
        ]),
    ]),
    "3-028": [A.onPlay(A.drawThenDiscard())],
    "3-029": [],
    "3-030": [A.onPlay([A.oppFront(), A.bpThisTurn(-1000)], { condition: mech })],
    "3-031": [A.continuous([A.selfBp(1000)], { turn: "self", condition: { condition: "effectSidelined" } })],
    "3-032": [A.whenSidelined([A.mill(2)])],
    "3-033": A.raidAbilities([
        A.whenAttacking([
            A.may(
                "Discard one card?",
                [A.discardFromHand()],
                deploy(
                    ["sideline"],
                    { ...character, colors: ["Purple"], energy: { max: 2 } },
                    { suppressEntry: true },
                ),
            ),
        ]),
    ]),
    "3-034": [key("nullifyImpact")],
    "3-035": A.raidAbilities([
        A.onPlay([
            { ...select("self", ["area"], nonMahito, 0, 2), allOrNone: true, distinctNames: true },
            A.ifDid([A.sideline, A.drawCards(2), A.oppFront(), A.bpThisTurn(-4000)]),
        ]),
    ]),
    "3-036": [
        A.onPlay(
            kill(
                {
                    if: has(names("Ultimate Mechamaru", "Ultimate Mechamaru, Mode: Absolute")),
                    then: 5000,
                    else: 3000,
                },
                1,
            ),
        ),
    ],
    "3-037": [A.onPlay([{ do: "look", n: 2, pick: { filter: womb, max: 2, to: "sideline" }, rest: "top" }])],
    "3-038": [
        A.onPlay([
            { do: "look", n: 3, pick: { filter: womb, max: 1, to: "hand" }, rest: "sideline" },
            A.ifDid([A.discardFromHand()]),
        ]),
    ],
    "3-039": [
        main([
            {
                ...select("self", ["sideline"], { ...spirit, colors: ["Red"], raid: false }, 0, 2),
                distinctNames: true,
            },
            remove,
            A.act(A.SELECTED, { action: "copyMains" }),
        ]),
    ],
    "3-041": [key("step"), key("nullifyImpact")],
    "3-042": [
        main(
            [
                A.ifThen(twoStrong, [buff(1000)]),
                A.ifThen(A.countCond(strong, ">=", 4), [turnKey("impact", 1)]),
            ],
            [],
            front,
        ),
    ],
    "3-043": A.raidAbilities([
        A.whenAttacking(
            [
                A.chooseOne(
                    A.mode("Gain Impact", [turnKey("impact", 1)]),
                    A.mode("Lose 2000 BP to activate", [
                        A.may("Lose 2000 BP?", [], [buff(-2000), A.activateSelf]),
                    ]),
                ),
            ],
            { oncePerTurn: true, condition: A.countCond(count({ ...sorcerer, other: true }), ">=", 3) },
        ),
    ]),
    "3-044": [activeEnergy],
    "3-046": [returnOther({ energy: { max: 1 } })],
    "3-048": [A.onPlay(boostOthers(redBoost, sorcerer))],
    "3-049": A.raidAbilities([
        A.onPlay([
            ...A.drawThenDiscard(),
            A.ifThen({ condition: "selectedMatches", filter: sorcerer }, [
                A.oppFront({ matchesDiscard: true }),
                A.bpThisTurn(-3000),
            ]),
        ]),
        main([A.ownField(sorcerer, 1), A.bpThisTurn(500)], discard),
    ]),
    "3-050": [key("resistStrong")],
    "3-051": [
        A.entersActive,
        key("damage", 2),
        { timing: "opponentAttackEnd", steps: [A.act(A.SELF, { action: "toRemoval" })] },
    ],
    "3-052": [
        key("impact", 1),
        {
            timing: "opponentAttackEnd",
            condition: A.or(twoStrong, has(names(geto), ["frontLine"], "opponent")),
            steps: [
                A.act(A.SELF, { action: "toRemoval" }),
                {
                    do: "look",
                    n: 4,
                    pick: { filter: { ...sorcerer, excludeNames: [gojo] }, max: 2, to: "hand" },
                    rest: "arrange",
                },
            ],
        },
    ],
    "3-053": [A.whenSidelined(search(4, names("Yuji Itadori")))],
    "3-054": [key("nullifyImpact")],
    "3-055": [A.onPlay(A.drawThenDiscard())],
    "3-056": [main([A.ownField({ ...sorcerer, other: true }, 1), A.bpThisTurn(redBoost)], [], front)],
    "3-057": [key("damage", 2), A.continuous([A.selfBp(1000)], { turn: "self" })],
    "3-058": [
        A.whenAttacking([...A.drawThenDiscard(), buff(500)], { condition: alliesOnLine("Choso", "Kechizu") }),
    ],
    "3-059": [
        A.whenAttacking([...A.drawThenDiscard(), buff(500)], { condition: alliesOnLine("Choso", "Eso") }),
    ],
    "3-061": [
        A.onPlay([
            A.chooseOne(...[0, 1, 2].map((n) => A.mode(`Mill ${n}`, [A.mill(n)]))),
            recover(names("Eso", "Kechizu")),
            A.ifDid([A.discardFromHand()]),
        ]),
    ],
    "3-062": A.raidAbilities([
        A.onPlay([A.drawCards(), ...deploy(["hand"], names("Eso", "Kechizu"))]),
        main(
            [
                A.ifThen(alliesOnLine("Eso", "Kechizu"), [
                    A.allBpThisTurn(A.allOwnArea(names("Eso", "Kechizu")), 500),
                ]),
            ],
            [],
            front,
        ),
    ]),
    "3-063": [temporaryEnergy],
    "3-064": [
        main(
            [
                A.chooseOne(
                    A.mode("Gain Damage (2)", [turnKey("damage", 2)]),
                    A.mode("Gain attack ability", [
                        {
                            do: "grantAbility",
                            ability: A.whenAttacking([
                                A.may("Discard two cards?", [A.discardFromHand(2)], kill(2000)),
                            ]),
                        },
                    ]),
                ),
            ],
            [],
            A.and(front, fiveEnergy),
        ),
    ],
    "3-065": [
        main(
            [A.may("Discard to activate?", [A.discardFromHand()], [A.activateSelf])],
            [],
            A.and(front, fiveEnergy),
        ),
    ],
    "3-066": [
        main(
            [
                A.chooseOne(
                    A.mode("Gain 1000 BP this turn", [buff(1000)]),
                    A.mode("Gain 1000 BP next opposing turn", [
                        A.act(A.SELF, { action: "bp", n: 1000, duration: "opponentNextTurn" }),
                    ]),
                ),
            ],
            [],
            A.and(front, fiveEnergy),
        ),
    ],
    "3-067": [
        main(
            [
                A.chooseOne(
                    A.mode("Gain Impact", [turnKey("impact", 1)]),
                    A.mode("Sideline another character", sacrifice(nonMahito, A.drawThenDiscard(2))),
                ),
            ],
            [],
            A.and(front, fiveEnergy),
        ),
    ],
    "3-068": [
        main([A.mill()], rest, undefined, false),
        main(
            [recover({ anyOf: [womb, names(geto)] }, 1, "deck")],
            [...rest, A.costs.sidelineSelf],
            undefined,
            false,
        ),
    ],
    "3-069": [
        cheaperAP(A.haveOnArea("Yuji Itadori")),
        A.onPlay([
            ...kill(5000),
            A.ifThen(twoStrong, [A.ownField({ ...sorcerer, bp: { min: 4000 } }), A.bpThisTurn(2000)]),
        ]),
    ],
    "3-070": [
        cheaperAP(A.or(A.countCond(count(womb, ["frontLine"]), ">=", 2), has(names(geto), ["frontLine"]))),
        A.onPlay([
            A.oppFront({ bp: { max: 5000 } }, 1),
            A.ifThen(
                { condition: "selectedMatches", filter: { bp: { min: 5000, max: 5000 } } },
                [remove, A.may("Draw a card?", [], [A.drawCards()])],
                [remove],
            ),
        ]),
    ],
    "3-071": [A.onPlay(namedGroup(["Choso", "Eso", "Kechizu", "Yuji Itadori"], ["frontLine"], "Choso"))],
    "3-072": [
        cheaper(has(names(gojo), ["removal"]), 3),
        A.onPlay([
            A.drawCards(),
            select("self", ["hand"], { ...sorcerer, colors: ["Red"], ap: oneAP, energy: { max: 3 } }, 0, 2),
            { do: "deployTogether" },
        ]),
    ],
    "3-073": [activateAP],
};

export function applyJjkCard(card: Card): Card {
    if (!card.id.startsWith("JJK-") || card.type === "AP") return card;
    const metadata = jjkMetadata[card.id];
    if (metadata?.traits.length) card.traits = [...new Set([...(card.traits ?? []), ...metadata.traits])];
    if (metadata?.bp) card.baseBp ??= metadata.bp;
    if (card.implemented !== false) return card;
    const number = card.id.slice(4);
    const abilities = scripts[number];
    if (!abilities && card.abilityText) return card;
    card.abilities = [...(abilities ?? [])];
    if (card.trigger === "color") {
        if (card.color === "Yellow") card.abilities.push(A.onTrigger([A.oppFront({}, 1), ...A.freeze]));
        if (card.color === "Purple")
            card.abilities.push(
                A.onTrigger([
                    select(
                        "self",
                        ["sideline"],
                        { ...character, colors: ["Purple"], energy: { max: 2 }, ap: oneAP },
                        1,
                    ),
                    A.ifDid([
                        { do: "clearSlot", line: "frontLine" },
                        A.act(A.SELECTED, { action: "playActiveToFront" }),
                    ]),
                ]),
            );
        if (card.color === "Red") card.abilities.push(A.onTrigger(kill(2500, 1)));
    }
    const raid = card.abilityText?.match(/\[Raid\] <([^>]+)>/);
    if (raid) {
        card.raid = true;
        card.raidTarget = raid[1];
    }
    if (number === "3-012") card.playCondition = { condition: "eventUnused" };
    if (number === "3-029" || number === "3-030") card.aliases = ["Ultimate Mechamaru"];
    card.implemented = true;
    return card;
}

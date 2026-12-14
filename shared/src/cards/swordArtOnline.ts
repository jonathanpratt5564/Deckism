import type {
    Ability,
    CardFilter,
    Condition,
    Cost,
    KeywordName,
    Step,
    TargetRef,
    Value,
} from "../abilityTypes.js";
import { Modifier, type Card } from "../card.js";
import * as A from "../abilityShortcuts.js";
import { SHARED_TRIGGERS } from "../triggers.js";

const {
    SELF,
    SELECTED,
    act,
    activate,
    activateSelf,
    allOwnArea,
    and,
    bounce,
    bounceSelf,
    chooseOne,
    countCond,
    didSomething,
    discardFromHand,
    drawCards,
    drawThenDiscard,
    freeze,
    ifDid,
    ifThen,
    lifeIs,
    mainAbility,
    may,
    mode,
    onPlay,
    or,
    playsActive,
    raidAbilities,
    rest,
    selfBp,
    selfIsActive,
    selfKeyword,
    selfOnFrontLine: front,
    sideline,
    sidelineSelf,
    whenAttacking,
    whenSidelined,
} = A;

const char: CardFilter = { types: ["Character"] };
const kirito = "Kirito";
const asuna = "Asuna";
const alice = "Alice";
const eugeo = "Eugeo";
const yuna = "Yuna";
const yuuki = "Yuuki";
const sinon = "Sinon";
const lisbeth = "Lisbeth";
const silica = "Silica";

const count = (filter: CardFilter, n = 1, zone: "area" | "frontLine" | "sideline" | "hand" = "area"): Condition =>
    countCond({ side: "self", zones: [zone], filter }, ">=", n);
const has = (...names: string[]): Condition => count({ names });
const frontHas = (...names: string[]): Condition => count({ names }, 1, "frontLine");
const handAtLeast = (n: number): Condition => countCond({ side: "self", zones: ["hand"] }, ">=", n);
const usedSong: Condition = { condition: "playedTraitFromHand", trait: "Song" };
const ikFilter: CardFilter = { traits: ["Integrity Knights"] };
const goddessFilter: CardFilter = { traits: ["Goddess"] };
const aloFilter: CardFilter = { traits: ["ALO"] };
const ggoFilter: CardFilter = { traits: ["GGO"] };
const aincradFilter: CardFilter = { traits: ["Aincrad"] };
const survivorFilter: CardFilter = { traits: ["SAO Survivor"] };
const progressiveFilter: CardFilter = { traits: ["Progressive"] };
const songFilter: CardFilter = { traits: ["Song"] };
const rosarioCount = (n: number): Condition =>
    countCond({ side: "self", zones: ["sideline"], filter: { names: [yuuki, "Mother's Rosario"] } }, ">=", n);

const tap: Cost = { cost: "restSelf" };
const drop: Cost = { cost: "discard" };
const main = (steps: Step[], costs: Cost[] = [], extra: Partial<Ability> = {}): Ability =>
    mainAbility(costs, steps, { oncePerTurn: true, ...extra });

const bp = (n: Value, target: TargetRef = SELECTED, duration: "turn" | "untilNextTurn" = "turn"): Step =>
    act(target, { action: "bp", n, duration });
const key = (
    k: KeywordName,
    target: TargetRef = SELF,
    v: number | boolean = k === "impact" ? 1 : k === "damage" ? 2 : true,
    duration: "turn" | "untilNextTurn" = "turn",
    add = false,
): Step => act(target, { action: "keyword", k, v, duration, add });

const own = (filter: CardFilter = {}, min = 0, max = 1, prompt = "Choose a character on your field", saveAs?: string): Step =>
    ({ do: "select", side: "self", zones: ["area"], filter: { ...char, ...filter }, min, max, prompt, saveAs });
const ownFront = (filter: CardFilter = {}, min = 0, max = 1, prompt = "Choose a character on your front line", saveAs?: string): Step =>
    ({ do: "select", side: "self", zones: ["frontLine"], filter: { ...char, ...filter }, min, max, prompt, saveAs });
const oppFront = (filter: CardFilter = {}, min = 0, max = 1, prompt = "Choose a character on your opponent's front line", saveAs?: string): Step =>
    ({ do: "select", side: "opponent", zones: ["frontLine"], filter: { ...char, ...filter }, min, max, prompt, saveAs });
const oppField = (filter: CardFilter = {}, min = 0, max = 1, prompt = "Choose a character on your opponent's field", saveAs?: string): Step =>
    ({ do: "select", side: "opponent", zones: ["area"], filter: { ...char, ...filter }, min, max, prompt, saveAs });

const activeGen: Ability = { condition: selfIsActive, mods: [{ mod: "energyGen", n: 1 }] };
const battery: Ability = main([A.selfEnergyGen, A.selfSidelineAtEndOfMain], [tap]);
const boost = (n: Value, condition?: Condition, turn?: "self" | "opponent"): Ability =>
    ({ turn, condition, mods: [selfBp(n)] });
const cheapChar: CardFilter = { ...char, other: true, energy: { max: 1 } };
const returnOneCheap = onPlay([ifThen(count(cheapChar), [own(cheapChar, 1), bounce], [bounceSelf])]);

const searchAndDiscard = (n: number, filter: CardFilter): Ability =>
    onPlay([{ do: "look", n, pick: { filter, max: 1, to: "hand" }, rest: "arrange" }, ifDid([discardFromHand()])]);
const lookTopTwoKeepOrSideline: Ability =
    onPlay([{ do: "look", n: 2, pick: { max: 2, to: "keepTop" }, rest: "sideline" }]);

const pairLineChars = (other = false): Step => ({
    do: "select",
    side: "self",
    zones: ["area"],
    min: 2,
    max: 2,
    prompt: "Choose one character on your front line and one on your energy line",
    groups: [
        { ...char, ...(other ? { other: true } : {}), onLine: "frontLine" },
        { ...char, ...(other ? { other: true } : {}), onLine: "energyLine" },
    ],
});

const swapLinesAvailable = (other = false): Condition =>
    and(
        countCond({ side: "self", zones: ["frontLine"], filter: { ...char, ...(other ? { other: true } : {}) } }, ">=", 1),
        countCond({ side: "self", zones: ["energyLine"], filter: { ...char, ...(other ? { other: true } : {}) } }, ">=", 1),
    );

const restAndOptionalSwapOpp = (withLockCondition?: Condition): Step[] => {
    const pair: TargetRef = { ref: "savedKeys", keys: ["oppF", "oppE"] };
    return [
        oppFront({}, 0, 1, "Choose up to one character on your opponent's front line", "oppF"),
        {
            do: "select",
            side: "opponent",
            zones: ["energyLine"],
            filter: { ...char, generation: { max: 1 } },
            min: 0,
            max: 1,
            prompt: "Choose up to one character with 1 or less energy generation on your opponent's energy line",
            saveAs: "oppE",
        },
        act(pair, { action: "rest" }),
        ifThen(
            { condition: "and", all: [{ condition: "savedCount", keys: ["oppF"], min: 1 }, { condition: "savedCount", keys: ["oppE"], min: 1 }] },
            [
                may("Swap the chosen characters?", [], [
                    act(pair, { action: "swapChosenPair" }),
                    ...(withLockCondition
                        ? [ifThen(withLockCondition, [act(pair, { action: "keyword", k: "cannotMove", v: true, duration: "untilNextTurn" })])]
                        : []),
                ]),
            ],
        ),
    ];
};

const lifeToHandOptional = (then: Step[]): Step =>
    ifThen(lifeIs(">=", 1), [
        may("Add one card from your life area to your hand?", [{ do: "lifeToHand", n: 1 }], [ifDid(then)]),
    ]);

const scripts: Record<string, Ability[]> = {
    // =========================================================================
    // SAO-1 YELLOW (001-034)
    // =========================================================================
    "SAO-1-002": [
        { mods: [playsActive] },
        { condition: and(frontHas(alice), frontHas(eugeo)), mods: [selfKeyword("doubleAttack")] },
    ],
    "SAO-1-003": [activeGen],
    "SAO-1-004": [onPlay([own({ other: true }), bp(1000)])],
    "SAO-1-005": [searchAndDiscard(4, { names: [kirito, alice] })],
    "SAO-1-006": [returnOneCheap],
    "SAO-1-007": [mainAbility([tap], [own({ other: true }, 1), bp(1000)], { condition: count({ ...char, other: true }) })],
    "SAO-1-008": [battery],
    "SAO-1-009": [searchAndDiscard(3, goddessFilter)],
    "SAO-1-012": [boost(1000, and(has(kirito), has(eugeo)), "self")],
    "SAO-1-013": raidAbilities([
        onPlay([
            oppFront({
                bp: {
                    max: {
                        if: and(frontHas(kirito), frontHas(eugeo)),
                        then: 4000,
                        else: { if: or(frontHas(kirito), frontHas(eugeo)), then: 3000, else: 2000 },
                    },
                },
            }),
            sideline,
        ]),
    ]),
    "SAO-1-014": [boost(1000, undefined, "opponent")],
    "SAO-1-015": [{
        zone: "hand",
        condition: countCond({ side: "opponent", zones: ["area"], filter: { colors: ["Blue", "Green"] } }, ">=", 1),
        mods: [{ mod: "costReduction", n: 1 }],
    }],
    "SAO-1-016": [onPlay(drawThenDiscard())],
    "SAO-1-017": [{
        condition: countCond({ side: "opponent", zones: ["area"], filter: { ...char, bp: { min: 4000 } } }, ">=", 1),
        mods: [selfKeyword("impact", 1)],
    }],
    "SAO-1-018": raidAbilities([
        { mods: [selfKeyword("impact", 1), selfKeyword("nullifyImpact")] },
        whenSidelined([
            ownFront({ names: [kirito] }, 0, 1, "Choose up to one <Kirito> on your front line", "kiritoTarget"),
            ownFront({ names: [alice] }, 0, 1, "Choose up to one <Alice> on your front line", "aliceTarget"),
            bp(1000, { ref: "savedKeys", keys: ["kiritoTarget", "aliceTarget"] }),
            key("nullifyImpact", { ref: "savedKeys", keys: ["kiritoTarget", "aliceTarget"] }),
        ]),
    ]),
    "SAO-1-020": [boost(500, lifeIs("<=", 4))],
    "SAO-1-021": [onPlay([lifeToHandOptional([drawCards()])])],
    "SAO-1-022": raidAbilities([onPlay(restAndOptionalSwapOpp(lifeIs("<=", 4)))]),
    "SAO-1-024": [
        main([key("snipe"), key("snipeBelow2500")], [drop]),
    ],
    "SAO-1-025": raidAbilities([
        onPlay([key("snipe")], { turn: "self", condition: lifeIs("<=", 4) }),
        { turn: "self", condition: lifeIs("<=", 3), mods: [selfBp(500)] },
        { turn: "self", condition: lifeIs("<=", 2), mods: [selfKeyword("impact", 1)] },
    ]),
    "SAO-1-028": [
        onPlay([lifeToHandOptional([
            bp(2000, SELF, "untilNextTurn"),
            key("untargetable", SELF, true, "untilNextTurn"),
        ])]),
    ],
    "SAO-1-029": [
        mainAbility([tap, { cost: "sidelineSelf" }], [drawCards(2)], {
            condition: count({ names: [eugeo], bp: { min: 4000 } }),
        }),
    ],
    "SAO-1-030": [onPlay([oppFront({ bp: { max: { if: has(alice), then: 5000, else: 3000 } } }, 1), sideline])],
    "SAO-1-031": [onPlay([{ do: "look", n: 5, pick: { filter: { names: [kirito, alice, eugeo] }, max: 2, to: "hand" }, rest: "arrange" }])],
    "SAO-1-032": [onPlay([{ do: "apActivate", n: 2, min: 0, choose: true }])],
    "SAO-1-033": [
        onPlay([
            chooseOne(
                mode("Switch opponent characters to resting and optionally swap them", restAndOptionalSwapOpp()),
                mode("Sideline an opponent site with 1 or less energy generation", [
                    {
                        do: "select",
                        side: "opponent",
                        zones: ["area"],
                        filter: { types: ["Field"], generation: { max: 1 } },
                        min: 0,
                        max: 1,
                        prompt: "Choose up to one site with 1 or less energy generation",
                    },
                    sideline,
                ]),
            ),
        ]),
    ],
    "SAO-1-034": [
        onPlay([
            oppFront({ bp: { max: 5000 } }, 1),
            ifThen(lifeIs("<=", 4), [sideline], freeze),
        ]),
    ],

    // =========================================================================
    // SAO-1 BLUE (035-067)
    // =========================================================================
    "SAO-1-036": [{ timing: "whenMoved", oncePerTurn: true, steps: [bp(1000, SELF)] }],
    "SAO-1-037": [
        ...raidAbilities([{ condition: has(kirito), mods: [selfKeyword("impact", 1)] }]),
        {
            timing: "whenMoved",
            turn: "self",
            oncePerTurn: true,
            steps: [{ do: "grantAbility", target: SELF, ability: whenAttacking([drawCards()]) }],
        },
    ],
    "SAO-1-040": [searchAndDiscard(3, aincradFilter)],
    "SAO-1-041": [
        ...raidAbilities([{
            timing: "endAttack",
            condition: front,
            steps: [
                ifThen(
                    countCond({ side: "self", zones: ["energyLine"], filter: { ...char, names: [asuna] } }, ">=", 1),
                    [may("Swap this character with an <Asuna> on your energy line?", [], [
                        { do: "select", side: "self", zones: ["energyLine"], filter: { ...char, names: [asuna] }, min: 1, max: 1, prompt: "Choose an <Asuna> on your energy line" },
                        act(SELECTED, { action: "swapLine" }),
                    ])],
                ),
            ],
        }]),
        main([pairLineChars(false), act(SELECTED, { action: "swapChosenPair" })], [], { condition: swapLinesAvailable(false) }),
    ],
    "SAO-1-042": [onPlay([oppFront({ bp: { max: 3000 } }), rest])],
    "SAO-1-043": [onPlay([{ do: "playFromSideline", filter: { names: ["Pina"] }, line: "field", chooseLine: true, min: 0, max: 1, active: false }])],
    "SAO-1-044": [whenSidelined([bounceSelf])],
    "SAO-1-045": [battery],
    "SAO-1-046": [returnOneCheap],
    "SAO-1-047": [onPlay([own({ other: true }), bp(1000)])],
    "SAO-1-048": [{
        timing: "allyMoved",
        turn: "self",
        oncePerTurn: true,
        steps: [may("Draw a card and discard a card?", [], drawThenDiscard())],
    }],
    "SAO-1-049": [
        onPlay([{
            do: "playFromDeck",
            n: 4,
            filter: { ...char, ...aloFilter, energy: { max: { availableEnergy: true } }, ap: { min: 1, max: 1 } },
            min: 0,
            max: 1,
            line: "frontLine",
            active: true,
            rest: "bottom",
        }]),
    ],
    "SAO-1-050": [{
        zone: "hand",
        condition: countCond({ side: "opponent", zones: ["area"], filter: { colors: ["Yellow", "Green"] } }, ">=", 1),
        mods: [{ mod: "costReduction", n: 1 }],
    }],
    "SAO-1-051": [boost(1000, handAtLeast(5), "self")],
    "SAO-1-052": [activeGen],
    "SAO-1-053": [
        onPlay([{
            do: "playFromHand",
            filter: {
                ...char,
                ...aloFilter,
                colors: ["Blue"],
                ap: { min: 1, max: 1 },
                energy: { max: { if: handAtLeast(5), then: 3, else: 1 } },
            },
            min: 0,
            max: 1,
            line: "frontLine",
            active: false,
        }]),
    ],
    "SAO-1-055": [onPlay(drawThenDiscard())],
    "SAO-1-056": [
        onPlay([
            chooseOne(
                mode("Look at top 2 for a character or site", [
                    { do: "look", n: 2, pick: { filter: { types: ["Character", "Field"] }, max: 1, to: "hand" }, rest: "arrange" },
                ]),
                mode("Play a blue 2 or less cost character resting", [{
                    do: "playFromHand",
                    filter: { ...char, colors: ["Blue"], energy: { max: 2 }, ap: { min: 1, max: 1 } },
                    min: 0,
                    max: 1,
                    line: "field",
                    chooseLine: true,
                    active: false,
                }]),
            ),
        ]),
    ],
    "SAO-1-057": [boost(500, handAtLeast(5), "self")],
    "SAO-1-059": [onPlay([own(), key("cannotBeBlockedBy3000", SELECTED)])],
    "SAO-1-060": [
        { condition: handAtLeast(5), mods: [selfKeyword("cannotBeBlockedBy4000")] },
        main([
            own({ other: true }, 0, 1, "Return another character on your field to your hand"),
            bounce,
            ifDid([own(aloFilter), activate, bp(1000)]),
        ], [], { condition: front }),
    ],
    "SAO-1-061": [onPlay([drawCards()])],
    "SAO-1-062": [
        { mods: [playsActive] },
        mainAbility([tap], [
            own(aloFilter, 1, 1, "Return an [ALO] character to your hand"),
            bounce,
            ifDid([
                {
                    do: "modes",
                    count: 1,
                    modes: [
                        { label: "Your field", condition: count(char), steps: [own()] },
                        { label: "Opponent's field", condition: countCond({ side: "opponent", zones: ["area"], filter: char }, ">=", 1), steps: [oppField()] },
                    ],
                },
                bp(1000),
            ]),
        ], { condition: count({ ...char, ...aloFilter }) }),
    ],
    "SAO-1-063": [onPlay([{ do: "apActivate", n: 2, min: 0, choose: true }])],
    "SAO-1-064": [
        onPlay([
            oppFront({
                bp: {
                    max: {
                        sum: [
                            1000,
                            { count: { side: "self", zones: ["area"], filter: aloFilter }, times: 500 },
                            { count: { side: "self", zones: ["hand"] }, times: 500 },
                        ],
                    },
                },
            }, 1),
            sideline,
        ]),
    ],
    "SAO-1-065": [onPlay([oppFront({ bp: { max: { if: has(kirito), then: 5000, else: 3000 } } }, 1), sideline])],
    "SAO-1-066": [onPlay([{ do: "look", n: 4, pick: { filter: aloFilter, max: 2, to: "hand" }, rest: "arrange" }])],
    "SAO-1-067": [onPlay([ownFront(), bp(2000), drawCards()])],

    // =========================================================================
    // SAO-1 GREEN (068-100)
    // =========================================================================
    "SAO-1-070": [
        { turn: "self", condition: rosarioCount(4), mods: [selfBp(500)] },
        { condition: rosarioCount(6), mods: [selfKeyword("impact", 1)] },
    ],
    "SAO-1-071": raidAbilities([
        whenAttacking([may("Draw a card?", [], [drawCards()])], { condition: rosarioCount(4) }),
        { turn: "self", condition: rosarioCount(6), mods: [selfBp(1000), selfKeyword("damage", 2)] },
        { condition: rosarioCount(8), mods: [selfKeyword("cannotBeBlockedBy3000")] },
    ]),
    "SAO-1-073": [activeGen],
    "SAO-1-075": [lookTopTwoKeepOrSideline],
    "SAO-1-076": [
        onPlay([{
            do: "playFromHand",
            filter: { ...char, ...aloFilter, energy: { max: 2 }, ap: { min: 1, max: 1 } },
            min: 0,
            max: 1,
            line: "field",
            chooseLine: true,
            active: false,
        }]),
    ],
    "SAO-1-077": [searchAndDiscard(3, { ...aloFilter, colors: ["Green"] })],
    "SAO-1-078": [onPlay(drawThenDiscard())],
    "SAO-1-079": [whenSidelined([own(), bp(1000)])],
    "SAO-1-080": [whenAttacking(drawThenDiscard(), { condition: or(has(asuna), has("Siune"), has("Sleeping Knights")) })],
    "SAO-1-081": [
        { mods: [playsActive, selfKeyword("cannotBeBlockedBy2000")] },
        { timing: "turnStart", steps: [sidelineSelf] },
        onPlay([drawCards(2), discardFromHand()]),
        whenSidelined([oppFront(), rest]),
    ],
    "SAO-1-083": [onPlay([{ do: "recover", from: "sideline", to: "hand", filter: { ...aloFilter, colors: ["Green"] }, min: 0, max: 1, prompt: "Add a green [ALO] card from your sideline to your hand" }])],
    "SAO-1-085": [whenAttacking([drawCards()], { condition: { condition: "sourceBp", op: ">=", n: 5000 } })],
    "SAO-1-086": [searchAndDiscard(4, { ...ggoFilter, excludeNames: [kirito] })],
    "SAO-1-087": [
        ...raidAbilities([
            { mods: [selfKeyword("impact", 1)] },
            { timing: "allyWins", eventSourceFilter: { other: true }, steps: [key("damage", SELF, 2)] },
        ]),
        { turn: "opponent", mods: [selfKeyword("targetTaxEvent")] },
        main([own({ other: true }, 1), bp(1000)], [], { condition: count({ ...char, other: true }) }),
    ],
    "SAO-1-089": [onPlay([{ do: "look", n: 1, rest: "arrange" }])],
    "SAO-1-090": [{ condition: { condition: "sourceBp", op: ">=", n: 4000 }, mods: [selfKeyword("impact", 1)] }],
    "SAO-1-091": [
        ...raidAbilities([
            onPlay([key("snipe")]),
        ]),
        { timing: "whenAttacksAndWins", steps: [{ do: "look", n: 2, rest: "arrange" }, own({ other: true }), bp(1000)] },
    ],
    "SAO-1-092": [{
        zone: "hand",
        condition: countCond({ side: "opponent", zones: ["area"], filter: { colors: ["Yellow", "Blue"] } }, ">=", 1),
        mods: [{ mod: "costReduction", n: 1 }],
    }],
    "SAO-1-093": [battery],
    "SAO-1-094": [onPlay([own({ other: true }), bp(1000)])],
    "SAO-1-095": [returnOneCheap],
    "SAO-1-096": [main([act(SELF, { action: "energyGen", n: 2, duration: "turn" })], [drop])],
    "SAO-1-097": [
        onPlay([
            own({}, 1),
            bp(2500),
            { do: "grantAbility", target: SELECTED, ability: { timing: "whenAttacksAndWins", steps: [drawCards()] } },
            ifThen({ condition: "selectedMatches", filter: { names: [sinon] } }, [key("snipe", SELECTED)]),
        ]),
    ],
    "SAO-1-098": [onPlay([{ do: "apActivate", n: 2, min: 0, choose: true }])],
    "SAO-1-099": [
        onPlay([
            ownFront({}, 1),
            bp(2000),
            ifThen(has(kirito), [key("impact", SELECTED, 1, "turn", true)]),
        ]),
    ],
    "SAO-1-100": [
        onPlay([
            oppFront({ bp: { max: 5000 } }, 1),
            ifThen(rosarioCount(3), [sideline], [bounce]),
        ]),
    ],

    // =========================================================================
    // SAO-1 STARTER BLUE (101-109)
    // =========================================================================
    "SAO-1-101": [{ timing: "whenMoved", oncePerTurn: true, steps: [bp(1000, SELF), key("impact")] }],
    "SAO-1-103": [onPlay([own(), { do: "switchLines" }])],
    "SAO-1-104": raidAbilities([
        onPlay([
            ifThen(swapLinesAvailable(true), [
                may("Swap two other characters on your front line and energy line?", [], [
                    pairLineChars(true),
                    act(SELECTED, { action: "swapChosenPair" }),
                ]),
            ]),
            ifThen(has(asuna), [key("doubleAttack")]),
        ]),
    ]),
    "SAO-1-105": [whenSidelined([drawCards()])],
    "SAO-1-107": [onPlay([drawCards(3), discardFromHand()])],
    "SAO-1-108": [
        { mods: [playsActive] },
        mainAbility([tap], [own({}, 1), bp(1000)], { condition: count(char) }),
    ],
    "SAO-1-109": [
        onPlay([
            { do: "apActivate", n: 1, min: 0, choose: true },
            chooseOne(
                mode("Move a character to the other line", [own(), { do: "switchLines" }]),
                mode("Swap a front-line and energy-line character", [
                    ifThen(swapLinesAvailable(false), [
                        may("Swap a character on your front line with one on your energy line?", [], [
                            pairLineChars(false),
                            act(SELECTED, { action: "swapChosenPair" }),
                        ]),
                    ]),
                ]),
            ),
        ]),
    ],

    // =========================================================================
    // SAO-2 YELLOW (001-013)
    // =========================================================================
    "SAO-2-001": [
        onPlay([
            {
                do: "playFromSideline",
                filter: { ...ikFilter, colors: ["Yellow"], energy: { max: 1 } },
                min: 0,
                max: 1,
                line: "field",
                chooseLine: true,
                active: false,
            },
            { do: "look", n: 7, pick: { filter: { names: ["Perfect Weapon Control", "Memory Release Skill"] }, max: 1, to: "hand" }, rest: "arrange" },
        ]),
    ],
    "SAO-2-002": raidAbilities([
        { mods: [selfKeyword("cannotBeBlockedBy2000")] },
        onPlay([
            ifThen(and(frontHas(alice), frontHas(eugeo)), [
                may("Draw two cards without discarding?", [], [drawCards(2)]),
                ifThen({ condition: "not", cond: didSomething }, drawThenDiscard(2)),
            ], drawThenDiscard(2)),
        ]),
    ]),
    "SAO-2-004": [onPlay([activateSelf], { condition: count({ ...ikFilter, other: true }, 4) })],
    "SAO-2-005": [{ condition: count({ ...ikFilter, other: true }, 4), mods: [selfKeyword("impact", 1)] }],
    "SAO-2-006": [{ condition: count({ ...ikFilter, other: true }, 3), mods: [{ mod: "energyGen", n: 1 }] }],
    "SAO-2-007": [onPlay(drawThenDiscard())],
    "SAO-2-008": [boost(1500, count({ ...ikFilter, other: true }, 4), "self")],
    "SAO-2-009": [
        onPlay([
            ifThen(lifeIs("<=", 4), [
                may("Draw a card without discarding?", [], [drawCards()]),
                ifThen({ condition: "not", cond: didSomething }, drawThenDiscard()),
            ], drawThenDiscard()),
        ]),
    ],
    "SAO-2-010": [
        main([
            { do: "lifeToHand", n: 1 },
            ifDid([own({ ...goddessFilter, other: true }), bp(2000), key("impact", SELECTED)]),
        ], [], { condition: and(front, lifeIs(">=", 1)), namedOnce: true }),
    ],
    "SAO-2-011": raidAbilities([
        onPlay([
            ifThen(
                and(
                    lifeIs("<=", 4),
                    count({ ...char, ...goddessFilter }, 1, "frontLine"),
                    countCond({ side: "self", zones: ["frontLine"], filter: { ...char, excludeTraits: ["Goddess"] } }, "==", 0),
                ),
                [key("impact"), { do: "raidBaseToLife" }],
            ),
        ]),
    ]),
    "SAO-2-012": [
        onPlay([
            bp(1000, allOwnArea(ikFilter)),
            ownFront(ikFilter, 1, 1, "Choose an [Integrity Knights] character on your front line"),
            key("impact", SELECTED, 1, "turn", true),
            ifThen(count(ikFilter, 4), [drawCards()]),
        ]),
    ],
    "SAO-2-013": [
        onPlay([
            oppFront({ bp: { max: { count: { side: "self", zones: ["area"], filter: ikFilter }, times: 1000 } } }, 1),
            sideline,
        ]),
    ],

    // =========================================================================
    // SAO-2 BLUE (014-025)
    // =========================================================================
    "SAO-2-014": [{
        timing: "whenMoved",
        turn: "self",
        oncePerTurn: true,
        steps: [{ do: "grantAbility", target: SELF, ability: whenAttacking([drawCards()]) }],
    }],
    "SAO-2-015": [onPlay([own({ other: true }), bp(1000)])],
    "SAO-2-016": [whenSidelined([drawCards()])],
    "SAO-2-017": [lookTopTwoKeepOrSideline],
    "SAO-2-018": [
        whenSidelined([
            {
                do: "look",
                n: 5,
                pick: {
                    filter: { anyOf: [{ names: ["Crystallite Ingot"] }, { names: [kirito, lisbeth], energy: { max: 3 } }] },
                    max: 1,
                    to: "hand",
                },
                rest: "arrange",
            },
            ifThen({ condition: "selectedMatches", filter: char }, [discardFromHand()]),
        ]),
    ],
    "SAO-2-019": [boost(2000, has(silica), "self")],
    "SAO-2-020": [
        onPlay([
            chooseOne(
                mode("Draw and discard", drawThenDiscard()),
                mode("Remove Crystallite Ingot and discard to give Kirito Double Attack", [
                    may("Remove a <Crystallite Ingot> and discard a card?", [
                        { do: "recover", from: "sideline", to: "removal", filter: { names: ["Crystallite Ingot"] }, min: 1, max: 1, exact: true, prompt: "Choose a <Crystallite Ingot> to place in your removal area" },
                        discardFromHand(),
                    ], [
                        own({ names: [kirito], traits: ["Aincrad"] }),
                        key("doubleAttack", SELECTED),
                    ]),
                ]),
            ),
        ]),
    ],
    "SAO-2-021": [main([bp(1500, SELF)], [drop])],
    "SAO-2-022": [
        onPlay([
            drawCards(),
            { do: "watchPlay", filter: { names: [kirito], traits: ["ALO"] }, steps: [may("Draw a card?", [], [drawCards()])] },
        ], { oncePerTurn: true, namedOnce: true }),
    ],
    "SAO-2-023": [searchAndDiscard(3, aloFilter)],
    "SAO-2-024": [
        { zone: "hand", condition: countCond({ side: "self", zones: ["hand"], filter: { other: true } }, ">=", 4), mods: [{ mod: "costReduction", n: 1 }] },
        onPlay([may("Pay 1 AP to return an opposing character?", [{ do: "payAP" }], [oppFront({ bp: { max: 4000 } }), bounce])]),
    ],
    "SAO-2-025": [
        onPlay([
            drawCards(2),
            ifThen(has(lisbeth), drawThenDiscard()),
        ]),
    ],

    // =========================================================================
    // SAO-2 PURPLE (026-062)
    // =========================================================================
    "SAO-2-027": [onPlay([own({ other: true }), bp(1000)])],
    "SAO-2-029": [searchAndDiscard(5, songFilter)],
    "SAO-2-030": [lookTopTwoKeepOrSideline],
    "SAO-2-031": [
        ...raidAbilities([onPlay([{ do: "discountNextCardAp", n: 1, filter: songFilter }])]),
        main([
            { do: "recover", from: "sideline", to: "deckBottom", min: 4, max: 4, exact: true, prompt: "Choose 4 cards from your sideline to place on the bottom of your deck" },
            ifDid([own(survivorFilter), key("damage", SELECTED, 2)]),
        ], [], { condition: countCond({ side: "self", zones: ["sideline"] }, ">=", 4) }),
    ],
    "SAO-2-032": [
        ...raidAbilities([
            onPlay([
                { do: "recover", from: "sideline", to: "hand", filter: songFilter, min: 0, max: 1, prompt: "Add a [Song] affinity card from your sideline to your hand" },
                own({ other: true }),
                bp(1000),
            ]),
        ]),
        mainAbility([tap], [
            bp(1000, allOwnArea({ anyOf: [{ names: [yuna] }, survivorFilter] })),
        ], { condition: usedSong }),
    ],
    "SAO-2-033": [{ turn: "self", condition: usedSong, mods: [selfKeyword("impact", 1)] }],
    "SAO-2-034": [whenAttacking([may("Place the top card of your deck into your sideline?", [{ do: "mill", n: 1 }], [])])],
    "SAO-2-036": [
        onPlay([
            may("Pay 1 AP?", [{ do: "payAP" }], [
                may("Place 5 cards from your sideline on the bottom of your deck for 5000 or less BP?", [
                    { do: "recover", from: "sideline", to: "deckBottom", min: 5, max: 5, exact: true, prompt: "Choose 5 cards from your sideline to place on the bottom of your deck" },
                ], []),
                oppFront({ bp: { max: { if: didSomething, then: 5000, else: 2000 } } }),
                sideline,
            ]),
        ], { condition: usedSong }),
    ],
    "SAO-2-037": [whenSidelined([may("Place the top card of your deck into your sideline?", [{ do: "mill", n: 1 }], [
        may("Place a second card from the top of your deck into your sideline?", [{ do: "mill", n: 1 }], []),
    ])])],
    "SAO-2-038": [onPlay([drawCards()], { condition: usedSong })],
    "SAO-2-039": [boost(1000, usedSong, "self")],
    "SAO-2-040": [onPlay([{ do: "look", n: 1, pick: { max: 1, to: "keepTop" }, rest: "sideline" }])],
    "SAO-2-041": [onPlay([drawCards()])],
    "SAO-2-042": [
        ...raidAbilities([onPlay([bp(1000, SELF), key("impact")])]),
        whenAttacking([
            own({ ...progressiveFilter, excludeNames: [asuna] }),
            activate,
        ], { condition: countCond({ side: "opponent", zones: ["frontLine"], filter: { ...char, belowBase: true } }, ">=", 1) }),
    ],
    "SAO-2-043": [main([oppField({ bp: { min: 1500 } }, 1), bp(-1000)], [drop], {
        condition: and(front, countCond({ side: "opponent", zones: ["area"], filter: { ...char, bp: { min: 1500 } } }, ">=", 1)),
    })],
    "SAO-2-044": [
        searchAndDiscard(3, progressiveFilter),
        main([key("cannotBeBlockedBy4000")], [drop, drop]),
    ],
    "SAO-2-046": [returnOneCheap],
    "SAO-2-048": [activeGen],
    "SAO-2-049": [
        onPlay([{ do: "playFromSideline", filter: { ...char, colors: ["Purple"], names: [asuna], energy: { max: 2 }, ap: { min: 1, max: 1 } }, min: 0, max: 1, line: "field", chooseLine: true, active: false }]),
        main([oppFront({ bp: { min: 1500 } }, 1), bp(-1000)], [], {
            condition: and(front, countCond({ side: "opponent", zones: ["frontLine"], filter: { ...char, bp: { min: 1500 } } }, ">=", 1)),
        }),
    ],
    "SAO-2-050": [battery],
    "SAO-2-052": [main([oppFront({ bp: { min: 1500 } }, 1), bp(-1000)], [], {
        condition: and(front, countCond({ side: "opponent", zones: ["frontLine"], filter: { ...char, bp: { min: 1500 } } }, ">=", 1)),
    })],
    "SAO-2-053": [onPlay([oppField(), key("cannotBlockBelowBase", SELECTED)])],
    "SAO-2-054": [
        ...raidAbilities([
            { mods: [selfKeyword("cannotBeBlockedBy2000")] },
            onPlay([
                chooseOne(
                    mode("Draw a card", [drawCards()]),
                    mode("Play a purple <Asuna> from your hand", [
                        { do: "playFromHand", filter: { ...char, colors: ["Purple"], names: [asuna], energy: { max: 2 }, ap: { min: 1, max: 1 } }, min: 0, max: 1, line: "field", chooseLine: true, active: false },
                    ]),
                ),
            ]),
        ]),
        main([oppFront({ bp: { min: 1500 } }, 1), bp(-1000)], [], {
            condition: and(front, countCond({ side: "opponent", zones: ["frontLine"], filter: { ...char, bp: { min: 1500 } } }, ">=", 1)),
        }),
    ],
    "SAO-2-055": [onPlay(drawThenDiscard())],
    "SAO-2-056": [
        onPlay([
            may("Sideline a character on your field to look at the top 5 cards?", [own({}, 1), sideline], [
                { do: "look", n: 5, pick: { filter: progressiveFilter, max: 2, to: "hand" }, rest: "arrange" },
            ]),
        ]),
    ],
    "SAO-2-057": [onPlay([{ do: "apActivate", n: 2, min: 0, choose: true }])],
    "SAO-2-058": [
        onPlay([
            ownFront({}, 1),
            key("untargetable", SELECTED, true, "untilNextTurn"),
            ifThen({ condition: "selectedMatches", filter: { names: [asuna] } }, [{ do: "apActivate", n: 1, min: 0, choose: true }]),
        ]),
    ],
    "SAO-2-059": [onPlay([oppFront({ bp: { max: { if: has(asuna), then: 5000, else: 3000 } } }, 1), sideline])],
    "SAO-2-060": [
        onPlay([
            { do: "recover", from: "sideline", to: "hand", filter: char, min: 0, max: 1, prompt: "Add a character card from your sideline to your hand" },
            { do: "playFromHand", filter: { ...survivorFilter, colors: ["Purple"], ap: { min: 1, max: 1 } }, min: 0, max: 1, line: "field", chooseLine: true, active: true, saveAs: "played" },
            ifDid([key("cannotBeChosenByCharacter", { ref: "saved", key: "played" }, true, "untilNextTurn")]),
        ]),
    ],
    "SAO-2-061": [
        onPlay([
            { do: "look", n: 5, pick: { min: 1, max: 1, to: "hand" }, rest: "arrange" },
            ifThen(
                { condition: "selectedMatches", filter: { anyOf: [{ ...songFilter, excludeNames: ["Ubiquitous dB"] }, { names: [yuna] }] } },
                [{ do: "apActivate", n: 1, min: 0, choose: true }],
            ),
        ]),
    ],
    "SAO-2-062": [
        onPlay([
            drawCards(2),
            discardFromHand(2),
            ifThen(has(yuna), [{ do: "apActivate", n: 1, min: 0, choose: true }]),
        ]),
    ],

    // =========================================================================
    // SAO-2 GREEN (063-074)
    // =========================================================================
    "SAO-2-063": [onPlay([drawCards()], { condition: rosarioCount(2) })],
    "SAO-2-064": [{
        condition: front,
        mods: [{ mod: "keyword", target: allOwnArea({ names: [asuna] }), k: "targetTaxCharOrEvent", v: true }],
    }],
    "SAO-2-065": [boost(-500, { condition: "not", cond: has("Freyja") })],
    "SAO-2-066": [onPlay([{ do: "look", n: 2, pick: { filter: { ...aloFilter, colors: ["Green"] }, max: 1, to: "sideline" }, rest: "top" }])],
    "SAO-2-067": [onPlay([own({ other: true }), bp(500)])],
    "SAO-2-068": [
        mainAbility([tap, drop, { cost: "sidelineSelf" }], [
            {
                do: "playFromHand",
                filter: { colors: ["Green"], names: [asuna], energy: { max: 3 }, ap: { min: 1, max: 1 } },
                min: 0,
                max: 1,
                line: "field",
                chooseLine: true,
                active: true,
                saveAs: "played",
            },
            ifDid([bp(1000, { ref: "saved", key: "played" })]),
        ]),
    ],
    "SAO-2-069": [
        { timing: "attackPhaseEnd", steps: [sidelineSelf] },
        ...raidAbilities([
            onPlay([oppFront({ bp: { max: 4000 } }), sideline]),
            whenSidelined([{
                do: "playFromHand",
                filter: { colors: ["Green"], names: [asuna], energy: { max: 3 }, ap: { min: 1, max: 1 } },
                min: 0,
                max: 1,
                line: "field",
                chooseLine: true,
                active: false,
            }]),
        ]),
    ],
    "SAO-2-070": [main([key("cannotBeBlockedBy4000")], [drop])],
    "SAO-2-071": [{
        condition: front,
        mods: [{ mod: "handCostReduction", n: 1, filter: { ...ggoFilter, energy: { min: 6 } } }],
    }],
    "SAO-2-072": [onPlay([{ do: "look", n: 1, rest: "arrange" }])],
    "SAO-2-073": [
        ...raidAbilities([
            onPlay([
                drawCards(),
                {
                    do: "playFromHand",
                    filter: { colors: ["Green"], ...ggoFilter, energy: { max: 3 }, ap: { min: 1, max: 1 } },
                    min: 0,
                    max: 1,
                    line: "field",
                    chooseLine: true,
                    active: false,
                },
            ]),
        ]),
        main([
            chooseOne(
                mode("Give another character Impact (1)", [own({ other: true }, 1), key("impact", SELECTED)]),
                mode("Give another character 1000 BP", [own({ other: true }, 1), bp(1000)]),
            ),
        ], [], { condition: and(front, count({ ...char, other: true })) }),
    ],
    "SAO-2-074": [
        onPlay([{ do: "discountNextCardAp", n: 1, filter: { ...aloFilter, originalBp: { min: 3500, max: 3500 } } }]),
    ],
};

const printedBp: Record<string, number> = {
    "SAO-1-012": 3000,
    "SAO-1-014": 2500,
    "SAO-1-020": 2500,
    "SAO-1-025": 3500,
    "SAO-1-028": 4000,
    "SAO-1-036": 3000,
    "SAO-1-051": 2000,
    "SAO-1-057": 3500,
    "SAO-1-060": 3500,
    "SAO-1-070": 3500,
    "SAO-1-071": 4000,
    "SAO-1-101": 4000,
    "SAO-2-008": 1500,
    "SAO-2-019": 2000,
    "SAO-2-021": 1500,
    "SAO-2-032": 3000,
    "SAO-2-039": 2000,
    "SAO-2-042": 4000,
    "SAO-2-065": 3500,
};

const aliasesById: Record<string, string[]> = {
    "SAO-1-010": [alice],
    "SAO-1-011": [alice],
    "SAO-1-012": [alice],
    "SAO-1-013": [alice],
    "SAO-1-018": [eugeo],
    "SAO-2-003": [kirito, eugeo],
    "SAO-2-004": [alice],
    "SAO-2-007": [eugeo],
    "SAO-2-051": ["Mito"],
    "SAO-2-055": [asuna],
};

function rangeIds(prefix: string, start: number, end: number): string[] {
    return Array.from({ length: end - start + 1 }, (_, i) => `${prefix}-${String(start + i).padStart(3, "0")}`);
}

const affinityIds: Record<string, string[]> = {
    "Integrity Knights": [...rangeIds("SAO-1", 10, 18), ...rangeIds("SAO-2", 4, 8)],
    "Goddess": [...rangeIds("SAO-1", 19, 28), ...rangeIds("SAO-2", 9, 11)],
    "ALO": [
        ...rangeIds("SAO-1", 7, 9),
        ...rangeIds("SAO-1", 49, 62),
        ...rangeIds("SAO-1", 68, 83),
        ...rangeIds("SAO-2", 21, 24),
        ...rangeIds("SAO-2", 63, 70),
        "SAO-2-074",
    ],
    "Aincrad": [
        ...rangeIds("SAO-1", 35, 48),
        ...rangeIds("SAO-1", 101, 107),
        ...rangeIds("SAO-2", 14, 17),
        "SAO-2-019",
        "SAO-2-020",
    ],
    "GGO": [...rangeIds("SAO-1", 84, 95), ...rangeIds("SAO-2", 71, 73)],
    "SAO Survivor": rangeIds("SAO-2", 33, 39),
    "Song": ["SAO-2-060", "SAO-2-061", "SAO-2-062"],
    "Progressive": rangeIds("SAO-2", 40, 56),
};

function installPrintedKeywords(card: Card): void {
    const text = card.abilityText ?? "";
    if (/^\[Step\]/m.test(text)) card.booleanModifiers.add(Modifier.Step);
    if (/^\[Double Block\]/m.test(text)) card.booleanModifiers.add(Modifier.DoubleBlock);
    if (!card.raid) {
        if (/^\[Nullify Impact\]/m.test(text)) card.booleanModifiers.add(Modifier.NullifyImpact);
        if (/^\[Damage \(2\)\]/m.test(text)) card.numericModifiers.set(Modifier.Damage, 2);
    }
}

export function applySwordArtOnlineScript(card: Card): Card {
    if (!card.id.startsWith("SAO-")) return card;
    card.implemented = true;
    if (card.type === "AP") return card;

    if (printedBp[card.id] !== undefined) card.baseBp = printedBp[card.id];
    if (aliasesById[card.id]) card.aliases = aliasesById[card.id];
    for (const [trait, ids] of Object.entries(affinityIds)) {
        if (ids.includes(card.id)) card.traits = [...new Set([...(card.traits ?? []), trait])];
    }
    if (card.id === "SAO-1-049") {
        card.cannotPlayToFrontLine = true;
        card.canOnlyMoveToFrontLineByAbility = true;
    }

    const text = card.abilityText ?? "";
    const raid = /^\[Raid\]\s*<([^>]+)>/m.exec(text);
    if (raid) {
        card.raid = true;
        card.raidTarget = raid[1];
        card.raidTargetFilter = { ...char, names: [raid[1]] };
    }
    installPrintedKeywords(card);

    const abilities = [...(scripts[card.id] ?? [])];
    if (card.trigger === "color") {
        if (card.color === "Yellow")
            abilities.push(A.onTrigger([oppFront({}, 1, 1), ...freeze]));
        else if (card.color === "Green")
            abilities.push(A.onTrigger([{
                do: "playFromHand",
                line: "field",
                chooseLine: true,
                filter: { ...char, colors: ["Green"], energy: { max: 2 }, ap: { min: 1, max: 1 } },
                min: 0,
                max: 1,
                active: true,
            }]));
        else if (card.color === "Purple")
            abilities.push(A.onTrigger([{
                do: "playFromSideline",
                line: "frontLine",
                filter: { ...char, colors: ["Purple"], energy: { max: 2 }, ap: { min: 1, max: 1 } },
                min: 0,
                max: 1,
                active: true,
            }]));
        else if (SHARED_TRIGGERS.color)
            abilities.push(SHARED_TRIGGERS.color);
    } else if (card.trigger && SHARED_TRIGGERS[card.trigger]) {
        abilities.push(SHARED_TRIGGERS[card.trigger]!);
    }

    card.abilities = abilities;
    return card;
}

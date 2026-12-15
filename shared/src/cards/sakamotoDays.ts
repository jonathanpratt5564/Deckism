import type { Ability, CardFilter, Condition, Step, TargetRef, Value } from "../abilityTypes.js";
import type { Card } from "../card.js";
import { Modifier } from "../card.js";
import {
    SELF,
    SELECTED,
    act,
    costs,
    countCond,
    drawCards,
    ifDid,
    ifThen,
    mainAbility,
    may,
    onPlay,
    whenAttacking,
} from "../abilityShortcuts.js";

const affinity = (trait: string): CardFilter => ({ traits: [trait] });
const nameOnField = (name: string): Condition =>
    countCond({ side: "self", zones: ["area"], filter: { names: [name] } }, ">=", 1);
const uniqueAffinity = (trait: string, n: number): Condition =>
    countCond(
        { side: "self", zones: ["area"], filter: affinity(trait), distinctNames: true },
        ">=",
        n,
    );
const luHandCost: Value = {
    if: uniqueAffinity("Sakamoto's", 6),
    then: 0,
    else: {
        if: uniqueAffinity("Sakamoto's", 5),
        then: 1,
        else: {
            if: uniqueAffinity("Sakamoto's", 4),
            then: 2,
            else: {
                if: uniqueAffinity("Sakamoto's", 3),
                then: 3,
                else: {
                    if: uniqueAffinity("Sakamoto's", 2),
                    then: 4,
                    else: { if: uniqueAffinity("Sakamoto's", 1), then: 5, else: 6 },
                },
            },
        },
    },
};
const faceUpExists: Condition = {
    condition: "faceUpCards",
    sides: ["self", "opponent"],
    zones: ["deck", "life"],
    op: ">=",
    n: 1,
};
const bp = (target: TargetRef, n: Value, duration: "turn" | "battle" = "turn"): Step =>
    act(target, { action: "bp", n, duration });
const keyword = (target: TargetRef, k: "impact" | "damage" | "doubleAttack" | "snipe", v: number | boolean = true): Step =>
    act(target, { action: "keyword", k, v, duration: "turn" });
const choose = (
    side: "self" | "opponent",
    zones: ("area" | "frontLine" | "sideline" | "hand" | "life" | "deck")[],
    filter: CardFilter,
    min = 0,
    max = 1,
    prompt = "Choose a character",
    saveAs?: string,
): Step => ({ do: "select", side, zones, filter, min, max, prompt, saveAs });
const selectOwnCharacter = (filter: CardFilter = { types: ["Character"] }, min = 0, max = 1, prompt?: string): Step =>
    choose("self", ["area"], filter, min, max, prompt);
const selectOppCharacter = (filter: CardFilter = { types: ["Character"] }, min = 0, max = 1, prompt?: string): Step =>
    choose("opponent", ["frontLine"], filter, min, max, prompt);
const discard = (n: Value = 1): Step => ({
    do: "fromHand",
    min: n,
    max: n,
    to: "sideline",
    exact: true,
    prompt: "Place cards from your hand into your sideline",
});
const look = (
    n: number,
    filter?: CardFilter,
    to: "hand" | "sideline" = "hand",
    max: number = 1,
    rest: "arrange" | "top" = "arrange",
): Step => ({
    do: "look",
    n,
    pick: { filter, max, to },
    rest,
});
const trigger = (steps: Step[]): Ability => ({ timing: "trigger", steps });
const raid = (_base: string, abilities: Ability[] = []): Ability[] => [
    ...abilities.map(ability => ({ ...ability, requiresRaid: true })),
];
const combatTriggerActivated: Condition = { condition: "triggerActivatedThisTurn" };
const extraDraw: Condition = { condition: "performedExtraDraw" };
const cardScripts: Record<string, Ability[]> = {
    "SMD-1-001": [{
        timing: "whenSidelined",
        steps: [selectOwnCharacter({ types: ["Character"], other: true }), bp(SELECTED, 3000)],
    }],
    "SMD-1-002": [mainAbility([costs.restSelf], [
        act(SELF, { action: "energyGen", n: 1, duration: "turn" }),
        act(SELF, { action: "sidelineAtEndOfMain" }),
    ], { oncePerTurn: true })],
    "SMD-1-003": [{
        timing: "whenBlocking",
        condition: { condition: "attackingBaseBp", op: "<=", n: 3000 },
        steps: [bp(SELF, 2000, "battle")],
    }],
    "SMD-1-005": [{
        condition: { condition: "selfState", state: "active" },
        mods: [{ mod: "energyGen", n: 1 }],
    }],
    "SMD-1-006": [mainAbility([costs.restSelf, { cost: "discard" }], [
        { do: "turnUpLife", min: 1, max: 1 },
        ifThen({ condition: "did" }, [
            selectOwnCharacter({ types: ["Character"], other: true }),
            bp(SELECTED, 2000),
        ]),
    ], { oncePerTurn: true })],
    "SMD-1-007": [onPlay([
        selectOppCharacter({ types: ["Character"] }),
        act(SELECTED, { action: "toLife" }),
        act(SELECTED, { action: "faceUp" }),
    ])],
    "SMD-1-008": [
        ...raid("Heisuke Mashimo", [
            onPlay([
                keyword(SELF, "snipe"),
                { do: "turnUpLife", min: 0, max: 1 },
                { do: "turnUpLife", side: "opponent", chooser: "opponent", includeFaceUp: true, min: 1, max: 1 },
            ]),
        ]),
        mainAbility([], [keyword(SELF, "impact", 1)], {
            oncePerTurn: true,
            condition: {
                condition: "faceUpCards",
                sides: ["self", "opponent"],
                zones: ["deck", "life"],
                op: ">=",
                n: 3,
            },
        }),
    ],
    "SMD-1-009": [onPlay([drawCards()])],
    "SMD-1-010": [onPlay([
        ifThen(nameOnField("Lu Shaotang"), [act(SELF, { action: "activate" })]),
    ])],
    "SMD-1-011": [onPlay([drawCards(), discard()])],
    "SMD-1-012": [mainAbility([], [
        selectOwnCharacter({ types: ["Character"], colors: ["Yellow"], raid: false }, 1, 1),
        act(SELECTED, { action: "allowRaid" }),
    ], { oncePerTurn: true, condition: { condition: "selfIn", zone: "frontLine" } })],
    "SMD-1-013": [onPlay([
        { do: "look", n: 1, saveAs: "top", rest: "keep" },
        { do: "topOrBottomSaved", key: "top", turnUpIfTop: true },
    ])],
    "SMD-1-014": [onPlay([
        look(3, { anyOf: [affinity("Sakamoto's"), { names: ["Heisuke Mashimo"] }] }),
        ifDid([discard()]),
    ])],
    "SMD-1-015": [whenAttacking([
        {
            do: "if",
            cond: uniqueAffinity("Sakamoto's", 3),
            then: [{
                do: "modes",
                count: 1,
                modes: [
                    { label: "Draw a card", steps: [drawCards()] },
                    { label: "Gain 1000 BP", steps: [bp(SELF, 1000)] },
                    { label: "Do nothing", steps: [] },
                ],
            }],
        },
    ])],
    "SMD-1-016": [onPlay([{
        do: "modes",
        count: 1,
        modes: [
            {
                label: "Look at the top card of your deck",
                steps: [
                    { do: "look", n: 1, saveAs: "top", rest: "keep" },
                    { do: "topOrBottomSaved", key: "top", turnUpIfTop: true },
                ],
            },
            {
                label: "Reduce the AP cost of the next matching card",
                condition: faceUpExists,
                steps: [{ do: "discountNextCardAp", n: 1, baseAp: 2 }],
            },
        ],
    }])],
    "SMD-1-017": [
        ...raid("Shin Asakura", [
            onPlay([
                { do: "revealHand", side: "opponent" },
                choose("opponent", ["hand"], {}, 0, 1, "Choose a card to place on top of your opponent's deck", "revealed"),
                { do: "moveSaved", key: "revealed", to: "deckTop" },
                act({ ref: "saved", key: "revealed" }, { action: "faceUp" }),
            ]),
        ]),
        mainAbility([], [
            drawCards(),
            { do: "turnUpTop" },
            { do: "if", cond: { condition: "drewFaceDown" }, then: [discard()] },
        ], { oncePerTurn: true, condition: { condition: "selfIn", zone: "frontLine" } }),
    ],
    "SMD-1-018": [onPlay([
        selectOppCharacter({ types: ["Character"] }),
        act(SELECTED, { action: "rest" }),
        act(SELECTED, { action: "stayStuck" }),
        {
            do: "if",
            cond: countCond({ side: "self", zones: ["deck"], filter: { faceUp: true } }, ">=", 1),
            then: [may("Add the face-up top card of your deck to your hand?", [], [
                choose("self", ["deck"], { faceUp: true }, 1, 1, "Choose the face-up top card"),
                act(SELECTED, { action: "toHand" }),
                act(SELF, { action: "activate" }),
                { do: "turnUpTop" },
            ])],
        },
    ])],
    "SMD-1-019": [
        onPlay([{
            do: "if",
            cond: {
                condition: "and",
                all: [
                    { condition: "selfIn", zone: "energyLine" },
                    uniqueAffinity("Sakamoto's", 3),
                ],
            },
            then: [act(SELF, { action: "activate" })],
        }]),
        mainAbility([costs.restSelf], [
            selectOwnCharacter({ types: ["Character"], other: true }, 1, 1),
            bp(SELECTED, 1000),
        ]),
    ],
    "SMD-1-020": [onPlay([
        choose("self", ["area"], { types: ["Character"], energy: { max: 1 }, other: true }, 1, 1),
        ifDid([act(SELECTED, { action: "toHand" })], [act(SELF, { action: "toHand" })]),
    ])],
    "SMD-1-022": [{
        turn: "self",
        condition: uniqueAffinity("Sakamoto's", 3),
        mods: [{ mod: "bp", target: SELF, n: 1000 }],
    }],
    "SMD-1-023": [{
        mods: [{ mod: "keyword", target: SELF, k: "step", v: true }],
    }],
    "SMD-1-024": [
        {
            zone: "hand",
            condition: { condition: "count", spec: { side: "self", zones: ["area"] }, op: "==", n: 0 },
            mods: [{ mod: "costReduction", n: 2 }],
        },
        {
            condition: { condition: "selfIn", zone: "frontLine" },
            mods: [{
                mod: "keyword",
                target: { ref: "all", side: "self", zones: ["area"], filter: { traits: ["Sakamoto's"], excludeNames: ["Taro Sakamoto"] } },
                k: "cannotBeChosenByCharacter",
                v: true,
            }, {
                mod: "keyword",
                target: { ref: "all", side: "self", zones: ["area"], filter: { traits: ["Sakamoto's"], excludeNames: ["Taro Sakamoto"] } },
                k: "cannotBeChosenByEvent",
                v: true,
            }],
        },
    ],
    "SMD-1-025": [
        { mods: [{ mod: "keyword", target: SELF, k: "nullifyImpact", v: true }] },
        ...raid("Taro Sakamoto", [
            onPlay([
                act(SELF, { action: "grant", mods: [
                    { mod: "keyword", target: SELF, k: "sideliningImmune", v: true },
                    { mod: "keyword", target: SELF, k: "bpReductionImmune", v: true },
                ], duration: "untilNextTurn" }),
                selectOwnCharacter({ types: ["Character"] }),
                act(SELECTED, { action: "grant", mods: [
                    { mod: "keyword", target: SELECTED, k: "cannotBeChosenByCharacter", v: true },
                    { mod: "keyword", target: SELECTED, k: "cannotBeChosenByEvent", v: true },
                ], duration: "untilNextTurn" }),
            ]),
        ]),
    ],
    "SMD-1-026": [
        ...raid("Taro Sakamoto", [
            onPlay([
                bp(SELF, 1000),
                keyword(SELF, "impact", 1),
                {
                    do: "playFromDeck",
                    n: 5,
                    filter: {
                        anyOf: [
                            affinity("Sakamoto's"),
                            {
                                types: ["Character"],
                                colors: ["Yellow"],
                                bp: { max: 3500 },
                                ap: { min: 1, max: 1 },
                            },
                        ],
                    },
                    min: 0,
                    max: 1,
                    line: "field",
                    active: true,
                    rest: "bottom",
                },
            ]),
            {
                timing: "attackPhaseEnd",
                turn: "self",
                condition: { condition: "sourceRaided" },
                steps: [{ do: "removeRaidBaseFromSource" }],
            },
        ]),
    ],
    "SMD-1-027": [onPlay([
        selectOwnCharacter({ types: ["Character"], other: true }),
        bp(SELECTED, 1000),
    ])],
    "SMD-1-028": [{
        turn: "self",
        condition: uniqueAffinity("Sakamoto's", 3),
        mods: [{ mod: "bp", target: SELF, n: 2000 }],
    }],
    "SMD-1-029": [{
        mods: [{ mod: "keyword", target: SELF, k: "cannotBeBlockedByRaid", v: true }],
    }],
    "SMD-1-030": [
        {
            turn: "self",
            condition: uniqueAffinity("Sakamoto's", 3),
            mods: [{ mod: "keyword", target: SELF, k: "cannotBeBlockedBy4000", v: true }],
        },
        { timing: "whenUnblocked", steps: [drawCards()] },
    ],
    "SMD-1-031": [mainAbility([], [
        ifThen(uniqueAffinity("Sakamoto's", 6), [
            bp(SELF, 2000),
            keyword(SELF, "doubleAttack"),
        ], [
            discard(luHandCost),
            ifDid([bp(SELF, 2000), keyword(SELF, "doubleAttack")]),
        ]),
    ], {
        oncePerTurn: true,
        namedOnce: true,
        condition: countCond({ side: "self", zones: ["hand"] }, ">=", luHandCost),
    })],
    "SMD-1-032": [onPlay([
        drawCards(),
        { do: "turnUpTop" },
        { do: "if", cond: { condition: "drewFaceDown" }, then: [discard()] },
    ])],
    "SMD-1-033": [
        {
            zone: "hand",
            condition: faceUpExists,
            mods: [{ mod: "apReduction", n: 1 }],
        },
        mainAbility([costs.restSelf], [{
            do: "modes",
            count: 1,
            modes: [
                { label: "Draw and discard", steps: [drawCards(), discard()] },
                { label: "Turn up the top card of your deck", steps: [{ do: "turnUpTop" }] },
            ],
        }]),
    ],
    "SMD-1-034": [{
        timing: "allyWins",
        oncePerTurn: true,
        steps: [drawCards()],
    }],
    "SMD-1-035": [mainAbility([costs.restSelf, { cost: "discard" }], [
        choose("self", ["area"], { types: ["Character"], traits: ["Sakamoto's"], originalBp: { max: 3500 } }, 1, 1),
        act(SELECTED, { action: "activate" }),
    ])],
    "SMD-1-036": [{
        timing: "attackPhaseEnd",
        turn: "self",
        condition: { condition: "and", all: [
            { condition: "playedThisTurn" },
            { condition: "not", cond: { condition: "opposingFrontCharacterSidelined" } },
        ] },
        steps: [{
            do: "modes",
            count: 1,
            modes: [
                { label: "Draw no cards", steps: [] },
                { label: "Draw 1 card", steps: [{ do: "draw", n: 1 }] },
                { label: "Draw 2 cards", steps: [{ do: "draw", n: 2 }] },
                { label: "Draw 3 cards", steps: [{ do: "draw", n: 3 }] },
                { label: "Draw 4 cards", steps: [{ do: "draw", n: 4 }] },
            ],
        }],
    }],
    "SMD-1-037": [onPlay([
        drawCards(2),
        { do: "revealHand", side: "opponent" },
    ])],
    "SMD-1-038": [onPlay([
        selectOppCharacter({
            types: ["Character"],
            bp: { max: { if: nameOnField("Taro Sakamoto"), then: 5000, else: 2000 } },
        }, 1, 1),
        act(SELECTED, { action: "sideline" }),
        ifThen(uniqueAffinity("Sakamoto's", 5), [
            selectOwnCharacter({ types: ["Character"] }),
            bp(SELECTED, 1000),
        ]),
    ])],
    "SMD-1-039": [onPlay([{ do: "apActivate", n: 2 }])],
    "SMD-1-040": [
        { zone: "hand", condition: nameOnField("Shin Asakura"), mods: [{ mod: "apReduction", n: 1 }] },
        onPlay([
            selectOppCharacter({ types: ["Character"], bp: { max: 5000 } }, 1, 1),
            act(SELECTED, { action: "sideline" }),
        ]),
    ],
    "SMD-1-041": [{ mods: [{ mod: "keyword", target: SELF, k: "impact", v: 1 }] }],
    "SMD-1-043": [onPlay([
        choose("self", ["area"], { types: ["Character"], energy: { max: 1 }, other: true }, 1, 1),
        ifDid([act(SELECTED, { action: "toHand" })], [act(SELF, { action: "toHand" })]),
    ])],
    "SMD-1-044": [{
        turn: "self",
        condition: extraDraw,
        mods: [{ mod: "bp", target: SELF, n: 1000 }],
    }],
    "SMD-1-046": [
        ...raid("Osaragi", [
            whenAttacking([
                {
                    do: "if",
                    cond: extraDraw,
                    then: [
                        may("Draw one card?", [], [{ do: "draw", n: 1 }]),
                        { do: "if", cond: { condition: "playedThisTurn" }, then: [
                            bp(SELF, 1000),
                            keyword(SELF, "damage", 2),
                        ] },
                    ],
                },
            ]),
        ]),
        { mods: [{ mod: "keyword", target: SELF, k: "impact", v: 1 }] },
    ],
    "SMD-1-048": [{
        condition: combatTriggerActivated,
        mods: [{ mod: "bp", target: SELF, n: 1000 }],
    }],
    "SMD-1-049": [onPlay([
        { do: "look", n: 3, pick: { max: 1, to: "sideline" }, rest: "top" },
    ])],
    "SMD-1-050": [onPlay([
        may("Place a card from your hand into your sideline to activate a Trigger?", [discard()], [
            choose("self", ["frontLine"], {
                types: ["Character"],
                raid: false,
                triggers: ["draw", "active", "get", "color", "raid", "special", "final"],
            }, 0, 1),
            { do: "activateTrigger", target: SELECTED },
        ]),
    ])],
    "SMD-1-051": [
        ...raid("Taro Sakamoto", [onPlay([drawCards()])]),
        mainAbility([], [
            {
                do: "look",
                n: 5,
                pick: { filter: { colors: ["Purple"], energy: { max: 2 } }, max: 1, to: "sideline" },
                rest: "arrange",
            },
            ifDid([{ do: "activateTrigger", target: SELECTED }]),
        ], { oncePerTurn: true, condition: { condition: "selfIn", zone: "frontLine" } }),
    ],
    "SMD-1-052": [onPlay([drawCards(), discard()])],
    "SMD-1-053": [{
        condition: { condition: "selfState", state: "active" },
        mods: [{ mod: "energyGen", n: 1 }],
    }],
    "SMD-1-054": [mainAbility([costs.restSelf, { cost: "discard" }], [
        act(SELF, { action: "energyGen", n: 1, duration: "turn" }),
    ], { condition: extraDraw, oncePerTurn: true })],
    "SMD-1-055": [
        ...raid("Shishiba", [
            onPlay([{ do: "if", cond: extraDraw, then: [{ do: "apActivate", n: 2 }] }], {
                namedOnce: true,
            }),
        ]),
    ],
    "SMD-1-056": [onPlay([
        act(SELF, { action: "activate" }),
        selectOppCharacter({ types: ["Character", "Field"] }),
        act(SELECTED, { action: "sideline" }),
    ])],
    "SMD-1-057": [{ mods: [{ mod: "keyword", target: SELF, k: "impact", v: 1 }] }],
    "SMD-1-058": [],
    "SMD-1-059": [{
        mods: [{ mod: "keyword", target: SELF, k: "nullifyImpact", v: true }],
    }, {
        turn: "self",
        condition: combatTriggerActivated,
        mods: [{ mod: "keyword", target: SELF, k: "cannotBeBlockedBy4000", v: true }],
    }],
    "SMD-1-060": [trigger([{
        do: "modes",
        count: 1,
        modes: [
            { label: "Add this card to your hand", steps: [act(SELF, { action: "toHand" })] },
            { label: "Draw a card", steps: [drawCards()] },
            { label: "Activate a character and give it 3000 BP", steps: [
                selectOwnCharacter({ types: ["Character"] }, 1, 1),
                act(SELECTED, { action: "activate" }),
                bp(SELECTED, 3000),
            ] },
        ],
    }])],
    "SMD-1-061": [
        ...raid("Nagumo", [
            onPlay([{
                do: "if",
                cond: { condition: "selfIn", zone: "frontLine" },
                then: [
                    {
                        do: "modes",
                        count: 1,
                        modes: [
                            {
                                label: "Activate a purple Color Trigger",
                                steps: [
                                    choose("self", ["sideline"], { types: ["Character"], colors: ["Purple"], triggers: ["color"] }, 0, 1, "Choose a purple Color Trigger"),
                                    ifDid([{ do: "activateTrigger", target: SELECTED, trigger: "color" }]),
                                ],
                            },
                            {
                                label: "Sideline this Raided character's base and activate a Raid Trigger",
                                condition: {
                                    condition: "and",
                                    all: [
                                        { condition: "sourceRaided" },
                                        countCond({
                                            side: "self",
                                            zones: ["sideline"],
                                            filter: {
                                                types: ["Character"],
                                                colors: ["Purple"],
                                                triggers: ["raid"],
                                                excludeNames: ["Nagumo"],
                                            },
                                        }, ">=", 1),
                                    ],
                                },
                                steps: [
                                    { do: "removeRaidBaseFromSource" },
                                    choose("self", ["sideline"], { types: ["Character"], colors: ["Purple"], triggers: ["raid"], excludeNames: ["Nagumo"] }, 1, 1, "Choose a purple Raid Trigger other than Nagumo"),
                                    ifDid([{ do: "activateTrigger", target: SELECTED, trigger: "raid" }]),
                                ],
                            },
                        ],
                    },
                ],
            }]),
        ]),
    ],
    "SMD-1-062": [onPlay([
        look(3, affinity("The Order")),
        ifDid([discard()]),
    ])],
    "SMD-1-063": [
        onPlay([look(3, affinity("LABO")), ifDid([discard()])]),
        whenAttacking([look(3, affinity("LABO")), ifDid([discard()])]),
    ],
    "SMD-1-064": [onPlay([{
        do: "if",
        cond: countCond({ side: "opponent", zones: ["frontLine"], filter: { types: ["Character"], bp: { min: 4000 } } }, ">=", 4),
        then: [drawCards(), act(SELF, { action: "activate" }), act(SELF, { action: "bp", n: 2000, duration: "untilNextTurn" })],
    }])],
    "SMD-1-066": [
        onPlay([
            choose("self", ["area"], affinity("LABO"), 0, 1),
            bp(SELECTED, 1000),
        ]),
        whenAttacking([bp({ ref: "all", side: "self", zones: ["area"], filter: affinity("LABO") }, 1000)]),
    ],
    "SMD-1-067": [whenAttacking([{
        do: "if",
        cond: countCond({ side: "self", zones: ["area"], filter: affinity("LABO") }, ">=", 3),
        then: [bp(SELF, 1000)],
    }])],
    "SMD-1-068": [
        onPlay([drawCards()]),
        whenAttacking([{
            do: "playFromHand",
            filter: { types: ["Character"], colors: ["Purple"], traits: ["LABO"], energy: { max: 4 }, ap: { min: 1, max: 1 } },
            min: 0,
            max: 1,
            line: "field",
            active: true,
            allowRaid: true,
            excludeSourceAsRaidTarget: true,
        }]),
    ],
    "SMD-1-069": [
        ...raid("Natsuki Seba", []),
        mainAbility([], [
                drawCards(),
                {
                    do: "if",
                    cond: {
                        condition: "and",
                        all: [
                            countCond({ side: "self", zones: ["area"], filter: affinity("LABO") }, ">=", 3),
                            { condition: "life", side: "opponent", op: ">=", n: 3 },
                        ],
                    },
                    then: [{ do: "damage", n: 1 }],
                },
            ], { oncePerTurn: true, condition: { condition: "not", cond: { condition: "playedThisTurn" } } }),
        {
            turn: "opponent",
            mods: [{ mod: "keyword", target: SELF, k: "targetAP", v: true }],
        },
    ],
    "SMD-1-070": [{ mods: [{ mod: "keyword", target: SELF, k: "nullifyImpact", v: true }] }],
    "SMD-1-071": [
        { mods: [        { mod: "keyword", target: SELF, k: "cannotBeChosenByCharacter", v: true }, { mod: "keyword", target: SELF, k: "cannotBeChosenByEvent", v: true }] },
    ],
    "SMD-1-072": [mainAbility([costs.restSelf], [
        act(SELF, { action: "energyGen", n: 1, duration: "turn" }),
        act(SELF, { action: "sidelineAtEndOfMain" }),
    ], { oncePerTurn: true })],
    "SMD-1-073": [mainAbility([costs.restSelf, { cost: "discard" }], [
        choose("self", ["area"], affinity("LABO"), 1, 1),
        act(SELECTED, { action: "grant", mods: [{ mod: "keyword", target: SELECTED, k: "cannotBeBlockedBy4000", v: true }], duration: "turn" }),
    ])],
    "SMD-1-074": [onPlay([look(5, affinity("The Order"), "hand", 2)])],
    "SMD-1-075": [onPlay([{ do: "apActivate", n: 2 }])],
    "SMD-1-076": [onPlay([
        drawCards(),
        { do: "if", cond: extraDraw, then: [{ do: "apActivate", n: 1, choose: true }] },
    ], { namedOnce: true })],
    "SMD-1-077": [onPlay([
        selectOppCharacter({
        types: ["Character"],
        bp: { max: { if: { condition: "and", all: [nameOnField("Shishiba"), nameOnField("Osaragi")] }, then: 5000, else: { if: { condition: "or", any: [nameOnField("Shishiba"), nameOnField("Osaragi")] }, then: 4000, else: 3000 } } },
        }, 1, 1),
        act(SELECTED, { action: "sideline" }),
    ])],
    "SMD-1-078": [onPlay([
        selectOppCharacter({ types: ["Character"] }, 1, 1),
        bp(SELECTED, { count: { side: "self", zones: ["area"], filter: affinity("LABO") }, times: -1000 }),
    ])],
    "SMD-1-079": [onPlay([
        selectOppCharacter({ types: ["Character"], bp: { max: 5000 } }, 1, 1),
        {
            do: "if",
            cond: nameOnField("Nagumo"),
            then: [{ do: "topOrBottom" }],
            else: [{ do: "topOrBottom", chooser: "opponent" }],
        },
    ])],
    "SMD-1-080": [onPlay([
        { do: "apActivate", n: 1, choose: true },
        { do: "restrictOpponentMoveToFront" },
    ])],
};

function traitForCard(card: Card): string[] {
    const number = Number(card.id.split("-").pop());
    if (number === 35 || (number >= 13 && number <= 31)) return ["Sakamoto's"];
    if ((number >= 11 && number <= 12) || (number >= 42 && number <= 62)) return ["The Order"];
    if ((number >= 32 && number <= 33) || (number >= 63 && number <= 73) || number === 80) return ["LABO"];
    return [];
}

const BASE_BP_OVERRIDES: Record<string, number> = {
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

export function applySakamotoDaysScript(card: Card): Card {
    if (!card.id.startsWith("SMD-")) return card;
    card.implemented = true;
    if (card.baseBp === undefined && BASE_BP_OVERRIDES[card.id] !== undefined) {
        card.baseBp = BASE_BP_OVERRIDES[card.id];
    }
    card.traits = traitForCard(card);
    card.abilities = cardScripts[card.id] ?? [];
    if (card.id === "SMD-1-003") card.booleanModifiers.add(Modifier.DoubleBlock);
    if (card.id === "SMD-1-021" || card.id === "SMD-1-025" || card.id === "SMD-1-059" || card.id === "SMD-1-070")
        card.booleanModifiers.add(Modifier.NullifyImpact);
    if (card.id === "SMD-1-008" || card.id === "SMD-1-012" || card.id === "SMD-1-025" || card.id === "SMD-1-026" ||
        card.id === "SMD-1-046" || card.id === "SMD-1-051" || card.id === "SMD-1-055" || card.id === "SMD-1-061" ||
        card.id === "SMD-1-069") {
        card.raid = true;
        const base = {
            "SMD-1-008": "Heisuke Mashimo",
            "SMD-1-012": "Nagumo",
            "SMD-1-025": "Taro Sakamoto",
            "SMD-1-026": "Taro Sakamoto",
            "SMD-1-046": "Osaragi",
            "SMD-1-051": "Taro Sakamoto",
            "SMD-1-055": "Shishiba",
            "SMD-1-061": "Nagumo",
            "SMD-1-069": "Natsuki Seba",
        }[card.id];
        if (base) card.raidTarget = base;
    }
    if (card.id === "SMD-1-056")
        card.playCondition = { condition: "performedExtraDraw" };
    if (card.id === "SMD-1-058") card.raidTriggerPermission = true;
    if (card.id === "SMD-1-045") card.providesFreeExtraDraw = true;
    if (card.id === "SMD-1-071") {
        card.raid = true;
        card.raidOnly = true;
        card.raidTargetFilter = { colors: ["Purple"], energy: { max: 4 }, types: ["Character"] };
        card.copyRaidBaseAbilities = true;
    }
    if (card.id === "SMD-1-016" || card.id === "SMD-1-024")
        card.abilities.push(trigger([
            choose("opponent", ["frontLine"], { types: ["Character"] }, 1, 1),
            act(SELECTED, { action: "rest" }),
            act(SELECTED, { action: "stayStuck" }),
        ]));
    if (card.id === "SMD-1-058" || card.id === "SMD-1-045" || card.id === "SMD-1-071")
        card.abilities.push(trigger([{
            do: "playFromSideline",
            filter: { types: ["Character"], colors: ["Purple"], energy: { max: 2 }, ap: { max: 1 } },
            min: 1,
            max: 1,
            line: "frontLine",
            active: true,
        }]));
    if (card.id === "SMD-1-060") card.trigger = "get";
    return card;
}


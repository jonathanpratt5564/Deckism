import { optionalDraw } from "../abilityShortcuts.js";
import type {
    Ability,
    CardFilter,
    Condition,
    CountSpec,
    KeywordName,
    Step,
    TargetRef,
    Value,
} from "../abilityTypes";
import { Modifier, type Card } from "../card";
import {
    SELF,
    SELECTED,
    act,
    allOwnArea,
    continuous,
    costs,
    countCond,
    drawCards,
    ifDid,
    mainAbility,
    may,
    onPlay,
    playsActive,
    recoverFromSideline,
    sideline,
    whenAttacking,
    whenSidelined,
} from "../abilityShortcuts";

const trait = (name: string): CardFilter => ({ traits: [name] });
const inZones = (zones: CountSpec["zones"], filter?: CardFilter, saved?: string): CountSpec => ({
    side: "self",
    zones,
    filter,
    saved,
});
const affinity = (name: string, zones: CountSpec["zones"] = ["area"]) =>
    inZones(zones, trait(name));
const has = (name: string, zones: CountSpec["zones"] = ["area"]): Condition =>
    countCond(inZones(zones, { names: [name] }), ">=", 1);
const num = (spec: CountSpec, times = 1, plus = 0): Value => ({ count: spec, times, plus });
const uniqueAffinity = (name: string, saved?: string) =>
    ({ ...inZones(["area"], trait(name), saved), distinctNames: true });
const ownHand = (
    filter: CardFilter,
    min = 0,
    max = 50,
    saveAs = "revealed",
): Step => ({
    do: "select",
    side: "self",
    zones: ["hand"],
    filter,
    min,
    max,
    prompt: "Reveal cards from your hand",
    saveAs,
});
const select = (
    side: "self" | "opponent",
    zones: CountSpec["zones"],
    filter: CardFilter,
    min: number,
    max = min,
    prompt = "Choose a character",
    saveAs?: string,
): Step => ({ do: "select", side, zones, filter, min, max, prompt, saveAs });
const ownField = (
    filter: CardFilter = { types: ["Character"] },
    min = 0,
    max = 1,
    prompt = "Choose a character",
    saveAs?: string,
): Step => select("self", ["area"], filter, min, max, prompt, saveAs);
const oppField = (
    filter: CardFilter = { types: ["Character"] },
    min = 0,
    max = 1,
    prompt = "Choose an opponent's character",
    saveAs?: string,
): Step => select("opponent", ["area"], filter, min, max, prompt, saveAs);
const oppFront = (
    filter: CardFilter = { types: ["Character"] },
    min = 0,
    max = 1,
    prompt = "Choose an opponent's character",
    saveAs?: string,
): Step => select("opponent", ["frontLine"], filter, min, max, prompt, saveAs);
const bp = (target: TargetRef, n: Value): Step =>
    act(target, { action: "bp", n, duration: "turn" });
const keyword = (
    target: typeof SELF | typeof SELECTED,
    k: KeywordName,
    v: number | boolean = true,
    add = false,
): Step => act(target, { action: "keyword", k, v, duration: "turn", add });
const discard = (n: Value = 1): Step => ({
    do: "fromHand",
    min: n,
    max: n,
    to: "sideline",
    prompt: "Place cards from your hand into your sideline",
});
const activeGen = (_color: "Blue" | "Purple" | "Green" | "Yellow"): Ability =>
    continuous([{ mod: "energyGen", n: 1 }], {
        condition: { condition: "selfState", state: "active" },
    });
const tempGen = (): Ability =>
    mainAbility(
        [costs.restSelf],
        [
            act(SELF, { action: "energyGen", n: 1, duration: "turn" }),
            act(SELF, { action: "sidelineAtEndOfMain" }),
        ],
        { oncePerTurn: true },
    );
const revealTop = (key = "revealed"): Step => ({
    do: "look",
    n: 1,
    rest: "keep",
    saveAs: key,
});
const savedEnergyAtLeast = (key: string, energy: number): Condition =>
    countCond(
        { side: "self", zones: [], saved: key, filter: { energy: { min: energy } } },
        ">=",
        1,
    );
const topOrBottom = (key = "revealed"): Step => ({ do: "topOrBottomSaved", key });
const playRested = (line: "frontLine" | "energyLine"): Step =>
    act(SELECTED, { action: "playRested", line });
const specified = trait("Specified Slot");
const troupe = trait("Phantom Troupe");
const bomber = trait("The Bomber");
const zoldyck = trait("Zoldyck Family");
const nenBeast = trait("Nen Beast");
const razorTeam = trait("Razor Attack Team");
const distinctSpecified = uniqueAffinity("Specified Slot", "revealed");
const distinctSpecifiedOnAreaAndHand: CountSpec = {
    side: "self",
    zones: ["area"],
    filter: specified,
    saved: "revealed",
    distinctNames: true,
};
const distinctTrio = (names: string[], minimum = 1): Condition =>
    countCond(
        { side: "self", zones: ["area"], filter: { names }, distinctNames: true },
        ">=",
        minimum,
    );

const scripts: Record<string, Ability[]> = {
    "HTR-1-001": [onPlay([
        select("opponent", ["area"], { types: ["Field"] }, 0, 1, "Choose an opponent's site"),
        act(SELECTED, { action: "toDeckBottom" }),
    ])],
    "HTR-1-002": [onPlay([
        ownField({ other: true, energy: { max: 1 } }, 0, 1),
        ifDid([act(SELECTED, { action: "toHand" })], [act(SELF, { action: "toHand" })]),
    ])],
    "HTR-1-003": [activeGen("Blue")],
    "HTR-1-004": [mainAbility([costs.restSelf], [revealTop(), topOrBottom()])],
    "HTR-1-005": [onPlay([drawCards(), discard()])],
    "HTR-1-006": [onPlay([{
        do: "look",
        n: 7,
        pick: { filter: specified, max: 1, to: "hand" },
        rest: "arrange",
    }])],
    "HTR-1-007": [mainAbility([], [
        ownHand(specified),
        { do: "if", cond: countCond(distinctSpecified, ">=", 3), then: [drawCards()] },
        { do: "if", cond: countCond(distinctSpecified, ">=", 4), then: [keyword(SELF, "impact", 1)] },
    ], { condition: { condition: "selfIn", zone: "frontLine" }, oncePerTurn: true })],
    "HTR-1-008": [continuous([{ mod: "costReduction", n: 1 }], {
        zone: "hand",
        condition: countCond(
            { side: "opponent", zones: ["area"], filter: { colors: ["Purple", "Green"] } },
            ">=",
            1,
        ),
    })],
    "HTR-1-009": [tempGen()],
    "HTR-1-010": [continuous([{ mod: "bp", target: SELF, n: 1000 }], { turn: "self" })],
    "HTR-1-011": [mainAbility([costs.restSelf, costs.sidelineSelf], [
        recoverFromSideline(specified, "Choose a Specified Slot card"),
    ])],
    "HTR-1-012": [onPlay([
        ownHand(specified),
        oppFront({ types: ["Character"], bp: { max: num(distinctSpecified, 1000) } }, 0),
        sideline,
    ])],
    "HTR-1-014": [whenSidelined([drawCards()])],
    "HTR-1-015": [
        continuous([{ mod: "keyword", target: SELF, k: "damage", v: 2 }], {
            condition: countCond(
                { side: "opponent", zones: ["frontLine"], filter: { types: ["Character"] } },
                ">=",
                2,
            ),
        }),
        whenSidelined([
            select("self", ["energyLine"], { types: ["Character"] }, 0, 1),
            { do: "moveLine", line: "frontLine", side: "self" },
        ]),
    ],
    "HTR-1-016": [
        mainAbility([costs.restSelf], [{ do: "attachTopFaceDown" }]),
        whenSidelined([{
            do: "releaseStack",
            min: 0,
            max: 1,
            prompt: "Choose up to one face-down card under this character to add to your hand",
        }]),
    ],
    "HTR-1-018": [whenAttacking([drawCards(), discard()])],
    "HTR-1-019": [whenAttacking([
        ownHand(specified),
        { do: "if", cond: countCond(distinctSpecified, ">=", 2), then: [drawCards()] },
        { do: "if", cond: countCond(distinctSpecified, ">=", 4), then: [keyword(SELF, "damage", 2)] },
    ], { oncePerTurn: true })],
    "HTR-1-021": [onPlay([revealTop(), topOrBottom()])],
    "HTR-1-022": [onPlay([
        drawCards(),
        may("Place one card from your hand on top of your deck?", [{
            do: "fromHand", min: 1, max: 1, to: "deckTop", prompt: "Choose a card to put on top of your deck",
        }], [
            oppFront({ types: ["Character"], bp: { max: 3000 } }, 0),
            act(SELECTED, { action: "toHand" }),
        ]),
    ])],
    "HTR-1-023": [onPlay([
        revealTop(),
        { do: "if", cond: savedEnergyAtLeast("revealed", 2), then: [
            oppFront({ types: ["Character"], bp: { max: 3000 } }, 0),
            sideline,
        ] },
        topOrBottom(),
    ])],
    "HTR-1-024": [onPlay([
        { do: "look", n: 4, pick: { filter: { anyOf: [bomber, { names: ["Risky Dice"] }] }, max: 1, to: "hand" }, rest: "arrange" },
        ifDid([discard()]),
    ])],
    "HTR-1-025": [mainAbility([costs.restSelf], [
        revealTop(),
        { do: "if", cond: savedEnergyAtLeast("revealed", 2), then: [
            oppFront({ types: ["Character"], bp: { min: 1500 } }, 0),
            bp(SELECTED, -1000),
        ] },
        topOrBottom(),
    ], { condition: { condition: "selfIn", zone: "frontLine" }, oncePerTurn: true })],
    "HTR-1-026": [
        continuous([{ mod: "handLimit", n: 15 }]),
        onPlay([drawCards()]),
    ],
    "HTR-1-027": [
        continuous([playsActive]),
        mainAbility([costs.restSelf], [
            select("self", ["area"], { types: ["Character"] }, 1, 1, "Choose a character", "riskTarget"),
            revealTop(),
            { do: "if", cond: savedEnergyAtLeast("revealed", 2), then: [
                { do: "moveSaved", key: "revealed", to: "hand" },
                bp({ ref: "saved", key: "riskTarget" }, 1000),
            ], else: [act({ ref: "saved", key: "riskTarget" }, { action: "sideline" })] },
        ]),
    ],
    "HTR-1-028": [onPlay([{ do: "removeRaidBase" }, drawCards()])],
    "HTR-1-029": [onPlay([
        select("self", ["sideline"], {
            types: ["Character"],
            ap: { min: 1, max: 1 },
            energy: { max: { availableEnergy: true } },
        }, 1, 1, "Choose a character to play", "breathCard"),
        act({ ref: "saved", key: "breathCard" }, { action: "playRested", line: "frontLine" }),
    ])],
    "HTR-1-030": [onPlay([
        select("self", ["area"], { types: ["Character"], canMoveToFront: true }, 0, 8, "Choose characters to change lines. Pick both characters for a swap."),
        { do: "switchLines" },
        drawCards(),
    ])],
    "HTR-1-031": [onPlay([
        oppFront({
            types: ["Character"],
            bp: { max: { if: has("Gon Freecss"), then: 5000, else: 3000 } },
        }, 1),
        sideline,
    ])],
    "HTR-1-032": [onPlay([{
        do: "select", side: "self", zones: ["ap"], min: 0, max: 2, prompt: "Choose up to two AP cards",
    }, act(SELECTED, { action: "activate" })])],
    "HTR-1-033": [
        continuous([{ mod: "apReduction", n: 1 }], {
            zone: "hand",
            condition: countCond(
                { side: "self", zones: ["area", "hand"], filter: bomber },
                ">=",
                3,
            ),
        }),
        onPlay([oppFront({ bp: { max: 5000 } }, 1), sideline]),
    ],
    "HTR-1-034": [continuous([{ mod: "bp", target: SELF, n: 1500 }], { turn: "self" })],
    "HTR-1-036": [onPlay([
        { do: "look", n: 4, pick: { filter: { ...troupe, excludeNames: ["Chrollo"] }, max: 1, to: "hand" }, rest: "arrange" },
        ifDid([discard()]),
    ])],
    "HTR-1-037": [
        onPlay([
            ownField({ ...troupe, other: true }, 0, 1),
            { do: "activateSelectedOnPlay" },
        ]),
    ],
    "HTR-1-038": [onPlay([drawCards()])],
    "HTR-1-039": [onPlay([
        select("self", ["sideline"], {
            types: ["Character"], energy: { max: 3 }, ap: { min: 1, max: 1 },
            traits: ["Phantom Troupe"], excludeNames: ["Shalnark"],
        }, 0, 1, "Choose a Phantom Troupe character"),
        ifDid([
            act(SELECTED, { action: "playRested", line: "frontLine" }),
            act(SELECTED, { action: "sidelineAtEndOfPhase" }),
        ]),
    ])],
    "HTR-1-040": [onPlay([
        { do: "if", cond: countCond({ side: "self", zones: ["area"], filter: { ...troupe, other: true } }, ">=", 3), then: [
            oppFront({ types: ["Character"] }, 0),
            bp(SELECTED, -1000),
        ] },
    ])],
    "HTR-1-041": [whenSidelined([drawCards()])],
    "HTR-1-042": [onPlay([
        oppField({ types: ["Character"] }, 0),
        keyword(SELECTED, "cannotBlockFirstAttack"),
    ])],
    "HTR-1-043": [onPlay([
        select("opponent", ["energyLine"], { types: ["Character"] }, 0, 1),
        { do: "moveOrSwap", swapIfFull: true },
    ])],
    "HTR-1-044": [onPlay([drawCards(), discard()])],
    "HTR-1-045": [onPlay([
        oppFront({ types: ["Character"] }, 0),
        bp(SELECTED, { if: { condition: "life", side: "self", op: "<=", n: 4 }, then: -3000, else: -2000 }),
    ])],
    "HTR-1-046": [onPlay([
        act({ ref: "all", side: "opponent", zones: ["frontLine"] }, { action: "bp", n: -500, duration: "turn" }),
    ])],
    "HTR-1-047": [onPlay([{
        do: "modes",
        count: 1,
        modes: [
            { label: "Move a character", steps: [ownField({ types: ["Character"] }, 1), { do: "switchLines" }] },
            { label: "Swap characters between lines", steps: [
                { do: "select", side: "self", zones: ["area"], min: 2, max: 2, prompt: "Choose one character from each line", groups: [
                    { types: ["Character"], onLine: "frontLine" },
                    { types: ["Character"], onLine: "energyLine" },
                ] },
                act(SELECTED, { action: "swapChosenPair" }),
            ] },
        ],
    }])],
    "HTR-1-048": [onPlay([
        ownField({ other: true, energy: { max: 1 } }, 0, 1),
        ifDid([act(SELECTED, { action: "toHand" })], [act(SELF, { action: "toHand" })]),
    ])],
    "HTR-1-049": [onPlay([drawCards()])],
    "HTR-1-050": [
        onPlay([
            oppField({ types: ["Character"] }, 0, 1, "Choose an opponent's character", "watched"),
            { do: "watchSidelined", targetKey: "watched", steps: [drawCards(2)] },
        ]),
    ],
    "HTR-1-051": [activeGen("Purple")],
    "HTR-1-052": [whenSidelined([
        { do: "look", n: 3, pick: { filter: zoldyck, max: 1, to: "hand" }, rest: "arrange" },
    ])],
    "HTR-1-053": [],
    "HTR-1-054": [continuous([{ mod: "costReduction", n: 1 }], {
        zone: "hand",
        condition: countCond(
            { side: "opponent", zones: ["area"], filter: { colors: ["Blue", "Green"] } },
            ">=",
            1,
        ),
    })],
    "HTR-1-055": [onPlay([
        oppField({ types: ["Character"] }, 0, 1, "Choose an opponent's character", "watched"),
        { do: "watchSidelined", targetKey: "watched", steps: [
            { do: "recover", from: "sideline", filter: { ...zoldyck, excludeNames: ["Silva"] }, min: 0, max: 1, to: "hand", prompt: "Choose a Zoldyck Family card" },
        ] },
    ])],
    "HTR-1-056": [mainAbility([costs.restSelf], [
        discard(2),
        keyword(SELF, "snipe"),
    ])],
    "HTR-1-057": [mainAbility([costs.restSelf], [
        oppFront({ bp: { max: 4000 } }, 1),
        sideline,
        act(SELF, { action: "toRemoval" }),
    ], { condition: { condition: "selfIn", zone: "frontLine" } })],
    "HTR-1-058": [tempGen()],
    "HTR-1-060": [onPlay([revealTop(), topOrBottom()])],
    "HTR-1-061": [mainAbility([costs.restSelf], [
        ownField({ types: ["Character"], state: "active" }, 1),
        act(SELECTED, { action: "rest" }),
        { do: "if", cond: { condition: "selectedMatches", filter: { bp: { min: 3000 } } }, then: [drawCards()] },
        { do: "if", cond: { condition: "selectedMatches", filter: { bp: { max: 2999 } } }, then: [drawCards(), discard()] },
    ])],
    "HTR-1-062": [onPlay([{ do: "apActivate", n: 2, choose: true }])],
    "HTR-1-063": [onPlay([oppFront({ types: ["Character"] }, 1), bp(SELECTED, -2000)])],
    "HTR-1-064": [onPlay([
        { do: "look", n: 4, pick: { filter: { types: ["Character"], ...troupe }, max: 2, to: "hand" }, rest: "arrange" },
    ])],
    "HTR-1-065": [onPlay([
        oppFront({ types: ["Character"] }, 1),
        bp(SELECTED, -3000),
        { do: "if", cond: has("Chrollo"), then: [
            ownField({ ...troupe, other: true, energy: { max: 3 } }, 0, 1),
            { do: "activateSelectedOnPlay" },
        ] },
    ])],
    "HTR-1-066": [onPlay([
        oppFront({ types: ["Character"], bp: { max: { if: countCond(affinity("Zoldyck Family"), ">=", 3), then: 5000, else: 3000 } } }, 1),
        sideline,
    ])],
    "HTR-1-067": [onPlay([
        { do: "recover", from: "sideline", filter: { types: ["Character"] }, min: 1, max: 1, to: "hand", prompt: "Choose a character from your sideline" },
    ])],
    "HTR-1-068": [continuous([{ mod: "costReduction", n: 1 }], {
        zone: "hand",
        condition: countCond(
            { side: "opponent", zones: ["area"], filter: { colors: ["Blue", "Purple"] } },
            ">=",
            1,
        ),
    })],
    "HTR-1-069": [mainAbility([costs.restSelf], [
        ownField({ types: ["Character"], other: true }, 1),
        bp(SELECTED, 1000),
    ])],
    "HTR-1-070": [onPlay([drawCards()])],
    "HTR-1-072": [continuous([{ mod: "bp", target: SELF, n: 1000 }], {
        condition: countCond({ side: "self", zones: ["area"], filter: { generation: { min: 6 } } }, ">=", 1),
    })],
    "HTR-1-073": [
        continuous([{ mod: "keyword", target: SELF, k: "impact", v: 1 }], {
            condition: countCond({ side: "self", zones: ["area"], filter: { generation: { min: 6 } } }, ">=", 1),
        }),
        onPlay([revealTop(), topOrBottom()]),
        whenAttacking([revealTop(), topOrBottom()]),
    ],
    "HTR-1-074": [
        onPlay([{
            do: "modes",
            count: 1,
            modes: [
                { label: "Rest an opponent's character", steps: [oppFront({}, 0), act(SELECTED, { action: "rest" })] },
                { label: "Gain Snipe", steps: [keyword(SELF, "snipe")] },
            ],
        }]),
    ],
    "HTR-1-076": [onPlay([
        { do: "look", n: 5, pick: { filter: { names: ["Killua Zoldyck", "Kurapika", "Leorio"], energy: { max: 4 } }, max: 1, to: "hand" }, rest: "arrange" },
        ifDid([discard()]),
    ])],
    "HTR-1-077": [onPlay([
        { do: "if", cond: { condition: "selfIn", zone: "frontLine" }, then: [
            oppFront({ types: ["Character"], bp: { max: num({ side: "self", zones: ["frontLine"], filter: { types: ["Character"], other: true } }, 1000) } }, 0),
            sideline,
        ] },
    ])],
    "HTR-1-078": [
        onPlay([ownField({ types: ["Character"] }, 0, 2), bp(SELECTED, 1000)]),
        whenAttacking([ownField({ types: ["Character"] }, 0, 2), bp(SELECTED, 1000)]),
    ],
    "HTR-1-079": [tempGen()],
    "HTR-1-080": [
        { timing: "whenAttacksAndLoses", steps: [act(SELF, { action: "sideline" })] },
        { timing: "attackPhaseEnd", turn: "self", condition: { condition: "and", all: [
            { condition: "selfIn", zone: "frontLine" },
            { condition: "selfState", state: "active" },
        ] }, steps: [act(SELF, { action: "sideline" })] },
    ],
    "HTR-1-081": [onPlay([drawCards(), discard()])],
    "HTR-1-082": [continuous([{ mod: "energyGen", n: 1 }], { condition: { condition: "selfIn", zone: "frontLine" } })],
    "HTR-1-083": [onPlay([
        oppField({ types: ["Character"], bp: { min: 1500 } }, 0),
        bp(SELECTED, -1000),
    ])],
    "HTR-1-084": [onPlay([
        { do: "look", n: 4, pick: { filter: { types: ["Character"] }, max: 1, to: "hand" }, rest: "arrange" },
    ])],
    "HTR-1-085": [activeGen("Green")],
    "HTR-1-086": [],
    "HTR-1-087": [whenAttacking([{
        do: "modes",
        count: 1,
        modes: [
            { label: "Gain 1000 BP", steps: [bp(SELF, 1000)] },
            { label: "Gain Damage (2)", steps: [keyword(SELF, "damage", 2)] },
        ],
    }])],
    "HTR-1-089": [whenSidelined([drawCards()])],
    "HTR-1-090": [onPlay([
        ownField({ other: true, energy: { max: 1 } }, 0, 1),
        ifDid([act(SELECTED, { action: "toHand" })], [act(SELF, { action: "toHand" })]),
    ])],
    "HTR-1-091": [onPlay([
        { do: "recover", from: "sideline", filter: { colors: ["Green"], types: ["Character"] }, min: 0, max: 1, to: "hand", prompt: "Choose a green character" },
    ])],
    "HTR-1-092": [
        { timing: "whenUnblocked", oncePerTurn: true, steps: [drawCards()] },
        mainAbility([{ cost: "payAP" }], [bp(SELF, 1500), keyword(SELF, "impact", 1)], { oncePerTurn: true }),
    ],
    "HTR-1-093": [
        { timing: "allyWins", oncePerTurn: true, steps: [drawCards()] },
        mainAbility([{ cost: "payAP" }], [keyword(SELF, "mustBlock")], { oncePerTurn: true }),
    ],
    "HTR-1-094": [
        continuous([{ mod: "bp", target: SELF, n: 0 }]),
        mainAbility([], [{ do: "if", cond: countCond({ side: "self", zones: ["area"], filter: { names: ["Killua Zoldyck"], bp: { min: 4000 } } }, ">=", 1), then: [act(SELF, { action: "activate" })] }], { oncePerTurn: true }),
        mainAbility([costs.restSelf], [
            oppField({ types: ["Character"], bp: { min: 1500 } }, 0),
            bp(SELECTED, -1000),
        ]),
    ],
    "HTR-1-095": [{ timing: "allyWins", oncePerTurn: true, steps: [drawCards()] }],
    "HTR-1-096": [onPlay([
        ownField({ types: ["Character"] }, 1, 1, "Choose a character to empower", "watched"),
        bp({ ref: "saved", key: "watched" }, 3000),
        { do: "watchSidelined", targetKey: "watched", steps: [drawCards()] },
        { do: "if", cond: { condition: "selectedMatches", filter: { names: ["Kurapika"] } }, then: [keyword({ ref: "saved", key: "watched" }, "snipe")] },
    ])],
    "HTR-1-097": [onPlay([
        oppFront({ types: ["Character"], bp: { max: { maxBp: { side: "self", zones: ["area"], filter: { types: ["Character"] } } } } }, 1),
        { do: "if", cond: has("Gon Freecss"), then: [sideline], else: [act(SELECTED, { action: "toHand" })] },
    ])],
    "HTR-1-099": [onPlay([
        select("self", ["ap"], {}, 0, 2, "Choose up to two AP cards"),
        act(SELECTED, { action: "activate" }),
    ])],
    "HTR-1-098": [onPlay([
        select("opponent", ["frontLine"], { types: ["Character"] }, 1, 1, "Choose an opponent's front line character", "frontTarget"),
        select("opponent", ["energyLine"], { types: ["Character"] }, 1, 1, "Choose an opponent's energy line character", "energyTarget"),
        {
            do: "modes", count: 1, chooser: "opponent",
            modes: [
                { label: "Sideline the front line character", steps: [act({ ref: "saved", key: "frontTarget" }, { action: "sideline" })] },
                { label: "Sideline the energy line character", steps: [act({ ref: "saved", key: "energyTarget" }, { action: "sideline" })] },
                { label: "Decline", steps: [drawCards(), { do: "apActivate", n: 1 }] },
            ],
        },
    ])],
    "HTR-1-100": [onPlay([
        { do: "look", n: 2, rest: "arrange" },
        drawCards(2),
    ])],
    "HTR-1-101": [continuous([{ mod: "keyword", target: SELF, k: "impact", v: 1 }], {
        condition: countCond({ side: "self", zones: ["area"], filter: { other: true, bp: { min: 4000 } } }, ">=", 1),
    })],
    "HTR-1-102": [
        onPlay([act(allOwnArea(), { action: "bp", n: 1000, duration: "turn" })]),
    ],
    "HTR-1-104": [onPlay([
        ownField({ types: ["Character"], other: true }, 0),
        bp(SELECTED, 1000),
    ])],
    "HTR-1-106": [onPlay([
        oppFront({ types: ["Character"], bp: { max: { maxBp: { side: "self", zones: ["area"], filter: { types: ["Character"], other: true } } } } }, 0),
        sideline,
    ])],
    "HTR-1-108": [continuous([{ mod: "energyGen", n: 1 }], {
        condition: has("Gon Freecss"),
    })],
    "HTR-1-109": [onPlay([
        { do: "look", n: 5, pick: { filter: { types: ["Character"] }, max: 1, to: "hand" }, rest: "arrange" },
        { do: "if", cond: { condition: "selectedMatches", filter: { names: ["Gon Freecss"] } }, then: [drawCards()] },
    ])],
    "HTR-2-001": [onPlay([{
        do: "modes",
        count: 1,
        modes: [
            { label: "Remove two cards from your opponent's sideline",
                condition: countCond({ side: "opponent", zones: ["sideline"] }, ">=", 2),
                steps: [
                    { do: "recover", from: "sideline", side: "opponent", min: 2, max: 2, exact: true, to: "removal", prompt: "Choose two cards from your sideline to remove" },
                ],
            },
            { label: "Sideline an opponent's site", steps: [
                oppField({ types: ["Field"], generation: { max: 1 } }, 0, 1),
                sideline,
                { do: "draw", side: "opponent", n: 1 },
            ] },
        ],
    }])],
    "HTR-2-002": [tempGen()],
    "HTR-2-003": [activeGen("Yellow")],
    "HTR-2-004": [onPlay([
        ownField({ other: true, energy: { max: 1 } }, 0, 1),
        ifDid([act(SELECTED, { action: "toHand" })], [act(SELF, { action: "toHand" })]),
    ])],
    "HTR-2-005": [continuous([{ mod: "bp", target: SELF, n: 1000 }], {
        turn: "self",
        condition: countCond({ side: "self", zones: ["area"], filter: nenBeast, includeFaceDownUnder: true }, ">=", 2),
    })],
    "HTR-2-006": [mainAbility([costs.restSelf], [
        may("Sideline a Nen Beast card?", [], [
            ownField(nenBeast, 1),
            sideline,
            drawCards(),
            bp(SELF, 1000),
        ]),
    ], { condition: { condition: "selfIn", zone: "frontLine" }, oncePerTurn: true })],
    "HTR-2-007": [
        { timing: "whenBlocking", condition: { condition: "attackingCharacterHasImpact" }, steps: [bp(SELF, 2000)] },
        onPlay([
            may("Sideline a Nen Beast card?", [], [
                ownField(nenBeast, 1),
                sideline,
                oppFront({ types: ["Character"] }, 0),
                act(SELECTED, { action: "rest" }),
                act(SELECTED, { action: "stayStuck" }),
                { do: "apActivate", n: 1 },
            ]),
        ]),
    ],
    "HTR-2-008": [
        onPlay([
            oppFront({ types: ["Character"], bp: { max: num(inZones(["frontLine", "sideline"], nenBeast, undefined), 1000) } }, 0),
            sideline,
        ]),
    ],
    "HTR-2-009": [
        continuous([{ mod: "bp", target: SELF, n: num({ side: "self", zones: [], sourceStack: true }, 1000) }], { turn: "self" }),
        onPlay([
            select("self", ["sideline"], nenBeast, 0, 1, "Choose a Nen Beast card"),
            act(SELECTED, { action: "attachFaceDownToTarget" }),
        ]),
    ],
    "HTR-2-010": [
        continuous([{ mod: "bp", target: SELF, n: num({ side: "self", zones: [], sourceStack: true }, 1000) }], { turn: "self" }),
        onPlay([
            { do: "look", n: 5, pick: { filter: { anyOf: [nenBeast, { names: ["Dodgeball Court"] }] }, max: 1, to: "hand" }, rest: "arrange" },
            ifDid([discard()]),
        ]),
    ],
    "HTR-2-011": [
        continuous([{ mod: "bp", target: SELF, n: num({ side: "self", zones: [], sourceStack: true }, 1000) }], { turn: "self" }),
        whenSidelined([may("Attach this card under another Nen Beast?", [], [
            ownField({ ...nenBeast, other: true }, 1),
            act(SELECTED, { action: "attachSource" }),
        ])]),
    ],
    "HTR-2-012": [onPlay([
        { do: "look", n: 3, pick: { filter: razorTeam, max: 1, to: "hand" }, rest: "arrange" },
        ifDid([discard()]),
    ])],
    "HTR-2-013": [onPlay([
        { do: "look", n: 7, pick: { filter: { names: ["White Goreinu", "Black Goreinu"] }, max: 2, distinctNames: true, to: "hand" }, rest: "arrange" },
        select("self", ["hand"], { names: ["White Goreinu", "Black Goreinu"] }, 0, 2, "Choose Goreinu cards to play"),
        { do: "modes", count: 1, modes: [
            { label: "Play to front line", steps: [playRested("frontLine")] },
            { label: "Play to energy line", steps: [playRested("energyLine")] },
        ] },
    ])],
    "HTR-2-015": [whenAttacking([keyword(SELF, "impact", 1)], {
        condition: countCond({ side: "self", zones: ["area"], filter: { names: ["Killua Zoldyck"], sameLine: true } }, ">=", 1),
    })],
    "HTR-2-016": [
        continuous([{ mod: "bp", target: SELF, n: 2000 }], {
            turn: "opponent",
            condition: { condition: "and", all: [
                { condition: "selfIn", zone: "frontLine" },
                countCond({ side: "self", zones: ["area"], filter: { names: ["Killua Zoldyck", "Hisoka"], sameLine: true }, distinctNames: true }, ">=", 2),
            ] },
        }),
        whenAttacking([
            bp(SELF, 1000),
            keyword(SELF, "impact", 1),
        ], { condition: countCond({ side: "self", zones: ["area"], filter: { names: ["Killua Zoldyck"], sameLine: true } }, ">=", 1) }),
    ],
    "HTR-2-017": [onPlay([ownField({ types: ["Character"], other: true }, 0), bp(SELECTED, 1000)])],
    "HTR-2-018": [
        onPlay([act(allOwnArea(), { action: "bp", n: 500, duration: "turn" })]),
        mainAbility([{ cost: "payAP" }], [act(allOwnArea(), { action: "bp", n: 500, duration: "turn" })], { oncePerTurn: true }),
    ],
    "HTR-2-020": [],
    "HTR-2-021": [
        onPlay([drawCards()]),
        mainAbility([costs.restSelf, costs.sidelineSelf], [drawCards()]),
    ],
    "HTR-2-022": [continuous([{ mod: "bp", target: SELF, n: 1000 }], {
        condition: { condition: "and", all: [has("Gon Freecss"), has("Killua Zoldyck")] },
    })],
    "HTR-2-023": [{ timing: "allyLosesBattle", oncePerTurn: true, steps: [may("Switch Hisoka to active?", [], [act(SELF, { action: "activate" })])] }],
    "HTR-2-024": [continuous([{
        mod: "keyword",
        target: { ref: "all", side: "self", zones: ["area"], filter: { names: ["Gon Freecss", "Killua Zoldyck", "Hisoka"] } },
        k: "cannotBeChosenByCharacter",
        v: true,
    }, {
        mod: "keyword",
        target: { ref: "all", side: "self", zones: ["area"], filter: { names: ["Gon Freecss", "Killua Zoldyck", "Hisoka"] } },
        k: "cannotBeChosenByEvent",
        v: true,
    }], { condition: { condition: "selfIn", zone: "frontLine" }, turn: "opponent" })],
    "HTR-2-025": [onPlay([
        oppFront({ types: ["Character"] }, 0),
        { do: "moveOrSwap", chooser: "opponent" },
    ])],
    "HTR-2-026": [],
    "HTR-2-027": [onPlay([drawCards(), discard()])],
    "HTR-2-029": [mainAbility([costs.restSelf], [
        ownField({ names: ["Gon Freecss"], types: ["Character"] }, 1),
        { do: "if", cond: { condition: "playedThisTurn" }, then: [keyword(SELECTED, "snipe")], else: [keyword(SELECTED, "damage", 1, true)] },
    ], { condition: { condition: "selfIn", zone: "frontLine" }, oncePerTurn: true })],
    "HTR-2-030": [
        continuous([playsActive]),
        mainAbility([costs.restSelf], [
            select("self", ["sideline"], nenBeast, 1, 1, "Choose a Nen Beast from your sideline", "attachCard"),
            ownField(nenBeast, 1, 1, "Choose a Nen Beast to attach under", "attachHost"),
            { do: "attachSavedFaceDown", cardKey: "attachCard", targetKey: "attachHost" },
        ]),
        mainAbility([costs.restSelf, { cost: "discard" }, { cost: "payAP" }], [
            select("self", ["sideline"], nenBeast, 1, 1, "Choose a Nen Beast to play"),
            playRested("frontLine"),
        ]),
    ],
    "HTR-2-031": [onPlay([
        { do: "if", cond: has("Gon Freecss"), then: [ownField({ types: ["Character"] }, 0), bp(SELECTED, 2000)] },
        { do: "if", cond: has("Killua Zoldyck"), then: [drawCards()] },
        { do: "if", cond: has("Hisoka"), then: [{ do: "apActivate", n: 1 }] },
    ])],
    "HTR-2-032": [onPlay([
        oppFront({ types: ["Character"], bp: { max: 5000 } }, 1, 1, "Choose a character to rest or sideline", "chosen"),
        { do: "if", cond: countCond(affinity("Razor Attack Team"), ">=", 3), then: [
            act({ ref: "saved", key: "chosen" }, { action: "sideline" }),
        ], else: [act({ ref: "saved", key: "chosen" }, { action: "stayStuck" })] },
        { do: "if", cond: has("Hisoka", ["frontLine"]), then: [{ do: "suppressOpponentBlockEffects" }] },
    ])],
    "HTR-2-033": [onPlay([
        ownField({ types: ["Character"] }, 1, 1, "Choose a character to return", "returned"),
        act({ ref: "saved", key: "returned" }, { action: "toHand" }),
        { do: "apActivate", n: 1 },
        { do: "if", cond: countCond({ side: "self", zones: [], saved: "returned", filter: { names: ["Tsezguerra"] } }, ">=", 1), then: [drawCards()] },
    ])],
    "HTR-2-034": [onPlay([
        oppFront({ types: ["Character"], bp: { max: { if: has("Razor"), then: 5000, else: 3000 } } }, 1),
        sideline,
    ])],
    "HTR-2-035": [onPlay([
        select("self", ["sideline"], { traits: ["Razor Attack Team"], types: ["Character"] }, 0, 1, "Choose a Razor Attack Team character"),
        ifDid([act(SELECTED, { action: "playRested", line: "frontLine" })]),
    ])],
    "HTR-2-036": [onPlay([{ do: "apActivate", n: 2, choose: true }])],
    "HTR-2-037": [onPlay([
        { do: "look", n: 5, pick: { filter: { anyOf: [{ names: ["Razor"] }, nenBeast] }, max: 2, distinctNames: true, to: "hand" }, rest: "arrange" },
    ])],
    "HTR-2-038": [
        onPlay([{ do: "discountSpecifiedSlot" }]),
        whenSidelined([recoverFromSideline(specified, "Choose a Specified Slot card")]),
    ],
    "HTR-2-039": [{ timing: "whenBlocking", steps: [bp(SELF, 3000)] }],
    "HTR-2-040": [continuous([{ mod: "bp", target: SELF, n: 1000 }, { mod: "keyword", target: SELF, k: "cannotBeBlockedBy4000", v: true }], {
        turn: "self",
        condition: { condition: "playedTraitFromHand", trait: "Specified Slot" },
    })],
    "HTR-2-041": [continuous([{ mod: "keyword", target: SELF, k: "cannotBeChosenByCharacter", v: true }])],
    "HTR-2-042": [whenSidelined([
        { do: "look", n: 7, pick: { filter: { types: ["Field"] }, max: 1, to: "hand" }, rest: "arrange" },
    ])],
    "HTR-2-043": [mainAbility([], [
        ownField({ types: ["Character"], other: true }, 1),
        act(SELECTED, { action: "activate" }),
    ], { condition: { condition: "and", all: [
        { condition: "selfIn", zone: "frontLine" },
        { condition: "playedTraitFromHand", trait: "Specified Slot" },
    ] }, oncePerTurn: true })],
    "HTR-2-044": [onPlay([{ do: "look", n: 2, rest: "arrange" }])],
    "HTR-2-045": [onPlay([revealTop(), topOrBottom()])],
    "HTR-2-046": [onPlay([{ do: "redirectRiskyDice" }])],
    "HTR-2-047": [onPlay([
        may("Place one card from your hand into removal?", [{
            do: "fromHand", min: 1, max: 1, to: "removal", prompt: "Choose a card to remove",
        }], [
            drawCards(),
            select("self", ["sideline"], { types: ["Character", "Field"], traits: ["Specified Slot"], energy: { max: { availableEnergy: true } } }, 1, 1, "Choose a Specified Slot card"),
            act(SELECTED, { action: "playRested", line: "energyLine", active: true }),
        ]),
    ])],
    "HTR-2-048": [onPlay([
        ownField({ types: ["Character"] }, 1),
        act(SELECTED, { action: "toHand" }),
        drawCards(2),
    ])],
    "HTR-2-049": [
        onPlay([drawCards()]),
        mainAbility([], [
            ownField({ names: ["Bisky"], state: "active" }, 1),
            act(SELECTED, { action: "rest" }),
            act(SELF, { action: "toHand" }),
        ]),
    ],
    "HTR-2-050": [onPlay([
        { do: "look", n: 4, pick: { filter: troupe, max: 1, to: "hand" }, rest: "arrange" },
        ifDid([discard()]),
        { do: "if", cond: { condition: "selectedMatches", filter: { ...troupe, energy: { max: 3 }, excludeNames: ["Chrollo"] } }, then: [{ do: "activateSelectedOnPlay" }] },
    ])],
    "HTR-2-051": [onPlay([
        ownHand(troupe, 1, 1, "revealed"),
        { do: "recover", from: "sideline", filter: { sameNameAsSaved: "revealed" }, min: 0, max: 1, to: "deck", prompt: "Choose a card with the revealed name" },
    ])],
    "HTR-2-052": [activeGen("Purple")],
    "HTR-2-053": [
        continuous([{ mod: "keyword", target: { ref: "all", side: "self", zones: ["area"], filter: { other: true } }, k: "cannotBeChosenByEvent", v: true }], {
            condition: { condition: "selfIn", zone: "frontLine" },
        }),
        whenSidelined([oppFront({ types: ["Character"] }, 0), bp(SELECTED, -1000)]),
    ],
    "HTR-2-054": [onPlay([
        { do: "if", cond: countCond({ side: "opponent", zones: ["hand"] }, ">=", 3), then: [
            { do: "fromHand", side: "opponent", min: 1, max: 1, to: "sideline", prompt: "Place one card from your hand into your sideline" },
        ] },
    ])],
    "HTR-2-055": [onPlay([
        { do: "if", cond: countCond({ side: "self", zones: ["area"], filter: { ...zoldyck, other: true } }, ">=", 3), then: [
            oppFront({ types: ["Character"] }, 0),
            bp(SELECTED, 1000),
            keyword(SELECTED, "mustBlock"),
        ] },
    ])],
    "HTR-2-056": [onPlay([
        ownField({ other: true, energy: { max: 1 } }, 0, 1),
        ifDid([act(SELECTED, { action: "toHand" })], [act(SELF, { action: "toHand" })]),
    ])],
    "HTR-2-058": [onPlay([oppFront({ types: ["Character"] }, 0), bp(SELECTED, -1000)])],
    "HTR-2-059": [
        continuous([{ mod: "bp", target: SELF, n: 500 }], { turn: "self" }),
        mainAbility([], [
            oppField({ types: ["Character"] }, 1, 1, "Choose an opponent's character", "watched"),
            { do: "watchSidelined", targetKey: "watched", steps: [keyword(SELF, "impact", 1)] },
        ], { condition: { condition: "selfIn", zone: "frontLine" }, oncePerTurn: true }),
    ],
    "HTR-2-060": [onPlay([
        { do: "look", n: 4, pick: { filter: zoldyck, max: 2, distinctNames: true, to: "hand" }, rest: "arrange" },
    ])],
    "HTR-2-061": [onPlay([
        drawCards(2),
        discard(),
        { do: "if", cond: countCond({ side: "self", zones: ["sideline"], filter: { names: ["Uvogin"] } }, ">=", 1), then: [
            act({ ref: "all", side: "opponent", zones: ["frontLine"] }, { action: "bp", n: -1000, duration: "turn" }),
        ] },
    ])],
    "HTR-2-062": [mainAbility([costs.restSelf], [
        discard(),
        ownField({ types: ["Character"], other: true }, 1),
        bp(SELECTED, 1000),
    ], { condition: { condition: "selfIn", zone: "frontLine" }, oncePerTurn: true })],
    "HTR-2-063": [onPlay([
        { do: "if", cond: { condition: "and", all: [
            { condition: "playedFromHand" },
            { condition: "canPayAP" },
        ] }, then: [
            may("Pay 1 AP to play another Kastro?", [{ do: "payAP" }], [
                select("self", ["sideline"], { names: ["Kastro"], types: ["Character"] }, 0, 1, "Choose Kastro"),
                ifDid([act(SELECTED, { action: "playActiveToFront" })]),
            ]),
        ] },
    ])],
    "HTR-2-065": [
        onPlay([
            { do: "if", cond: distinctTrio(["Gon Freecss", "Killua Zoldyck", "Leorio"]), then: [
                oppFront({ types: ["Character"], bp: { max: 2500 } }, 0),
                act(SELECTED, { action: "rest" }),
            ] },
        ]),
        whenAttacking([
            { do: "if", cond: distinctTrio(["Gon Freecss", "Killua Zoldyck", "Leorio"], 2), then: [drawCards(), discard()] },
        ]),
    ],
    "HTR-2-066": [
        continuous([{ mod: "bp", target: SELF, n: 1000 }], { turn: "self", condition: distinctTrio(["Killua Zoldyck", "Kurapika", "Leorio"]) }),
        continuous([{ mod: "keyword", target: SELF, k: "impact", v: 1 }], { condition: distinctTrio(["Killua Zoldyck", "Kurapika", "Leorio"], 2) }),
        onPlay([{ do: "if", cond: { condition: "and", all: [
            distinctTrio(["Killua Zoldyck", "Kurapika", "Leorio"], 3),
            { condition: "canPayAP" },
        ] }, then: [
            may("Pay 1 AP to switch this character to active?", [{ do: "payAP" }], [act(SELF, { action: "activate" })]),
        ] }]),
    ],
    "HTR-2-067": [onPlay([
        oppField({ types: ["Character"], bp: { min: 1500 } }, 0),
        bp(SELECTED, -1000),
    ])],
    "HTR-2-068": [{ timing: "whenBpIncreased", turn: "self", oncePerTurn: true, steps: [bp(SELF, 1000)] }],
    "HTR-2-069": [continuous([
        { mod: "keyword", target: SELF, k: "doubleBlock", v: true },
        { mod: "keyword", target: SELF, k: "nullifyImpact", v: true },
    ], { condition: countCond({ side: "self", zones: ["area"], filter: { generation: { min: 6 } } }, ">=", 1) })],
    "HTR-2-070": [
        continuous([{ mod: "energyGen", n: 1 }], { condition: distinctTrio(["Gon Freecss", "Killua Zoldyck", "Kurapika"]) }),
        continuous([{ mod: "bp", target: SELF, n: 1000 }], { turn: "self", condition: distinctTrio(["Gon Freecss", "Killua Zoldyck", "Kurapika"], 3) }),
    ],
    "HTR-2-072": [
        continuous([{ mod: "keyword", target: SELF, k: "step", v: true }], { condition: distinctTrio(["Gon Freecss", "Kurapika", "Leorio"], 2) }),
        onPlay([act(SELF, { action: "activate" })], { condition: distinctTrio(["Gon Freecss", "Kurapika", "Leorio"], 3) }),
    ],
    "HTR-2-073": [onPlay([
        act(allOwnArea(), { action: "bp", n: 1000, duration: "turn" }),
        { do: "fromHand", min: 0, max: 50, to: "sideline", prompt: "Place any number of cards from your hand into your sideline" },
        { do: "if", cond: { condition: "did" }, then: [
            act(allOwnArea(), { action: "bp", n: num({ side: "self", zones: [], saved: "discard" }, 500), duration: "turn" }),
        ] },
    ])],
    "HTR-2-074": [mainAbility([], [
        ownField({ types: ["Character"], other: true }, 1),
        act(SELECTED, { action: "swapLine" }),
        bp(SELF, 2000),
    ], { condition: has("Gon Freecss", ["frontLine"]), oncePerTurn: true })],
    "HTR-2-075": [
        onPlay([drawCards(), discard()]),
        whenAttacking([
            ownHand(specified),
            bp(SELF, num(distinctSpecified, 500)),
        ]),
    ],
    "HTR-2-076": [onPlay([
        oppField({ types: ["Character"] }, 0, 1, "Choose an opponent's character", "watched"),
        { do: "watchSidelined", targetKey: "watched", steps: [drawCards()] },
    ], { condition: { condition: "sourceRaided" } })],
    "HTR-2-077": [
        mainAbility([], [
            discard(),
            keyword(SELF, "frontEnergy"),
        ], { oncePerTurn: true }),
        whenAttacking([optionalDraw()], { condition: { condition: "energyAtLeast", n: 6 } }),
    ],
    "HTR-P-001": [whenAttacking([
        ownHand(specified),
        { do: "if", cond: countCond(distinctSpecifiedOnAreaAndHand, ">=", 4), then: [
            ownField({ types: ["Character"] }, 0, 1),
            keyword(SELECTED, "impact", 1, true),
        ] },
    ])],
    "HTR-P-003": [continuous([{ mod: "keyword", target: SELF, k: "impact", v: 1 }], {
        condition: countCond({ side: "self", zones: ["area"], filter: { types: ["Character"], bp: { min: 5000 } } }, ">=", 1),
    })],
    "HTR-P-002": [
        whenAttacking([
            { do: "if", cond: { condition: "opposingCharacterSidelined" }, then: [bp(SELF, 1000)] },
        ]),
        mainAbility([], [
            act(SELF, { action: "swapLine" }),
        ], {
            oncePerTurn: true,
            condition: { condition: "opposingCharacterSidelined" },
        }),
    ],
};

const affinityIds: Record<string, string[]> = {
    "Specified Slot": ["HTR-1-016", "HTR-1-026", "HTR-1-027", "HTR-1-028", "HTR-1-029", "HTR-2-049"],
    "The Bomber": ["HTR-1-020", "HTR-1-021", "HTR-1-022", "HTR-1-023", "HTR-1-024", "HTR-1-025", "HTR-2-044", "HTR-2-045"],
    "Phantom Troupe": [
        ...Array.from({ length: 14 }, (_, index) => `HTR-1-${String(index + 35).padStart(3, "0")}`),
        "HTR-1-064", "HTR-1-065", "HTR-1-067",
        "HTR-2-050", "HTR-2-051", "HTR-2-052", "HTR-2-053", "HTR-2-054", "HTR-2-061",
    ],
    "Nen Beast": ["HTR-2-009", "HTR-2-010", "HTR-2-011"],
    "Razor Attack Team": [
        ...Array.from({ length: 9 }, (_, index) => `HTR-2-${String(index + 5).padStart(3, "0")}`),
        ...Array.from({ length: 6 }, (_, index) => `HTR-2-${String(index + 17).padStart(3, "0")}`),
        "HTR-2-022", "HTR-2-025", "HTR-2-026", "HTR-2-030", "HTR-2-039",
    ],
    "Zoldyck Family": [
        "HTR-1-017", "HTR-1-018", "HTR-1-019",
        ...Array.from({ length: 9 }, (_, index) => `HTR-1-${String(index + 49).padStart(3, "0")}`),
        "HTR-1-060", "HTR-1-058", "HTR-1-059",
        "HTR-2-027", "HTR-2-028", "HTR-2-029",
        "HTR-2-055", "HTR-2-056", "HTR-2-057", "HTR-2-058", "HTR-2-059",
        "HTR-2-043", "HTR-2-060", "HTR-2-071", "HTR-2-072", "HTR-2-074", "HTR-2-076",
        "HTR-P-002",
    ],
};

const missingBp: Record<string, number> = {
    "HTR-1-010": 3000, "HTR-1-034": 3500, "HTR-1-072": 3000, "HTR-1-078": 4000,
    "HTR-1-087": 4000, "HTR-1-092": 3500, "HTR-1-102": 4000,
    "HTR-2-005": 2000, "HTR-2-006": 3500, "HTR-2-007": 4000, "HTR-2-009": 3000,
    "HTR-2-010": 2500, "HTR-2-011": 1500, "HTR-2-016": 4000, "HTR-2-018": 4000,
    "HTR-2-022": 3000, "HTR-2-039": 3000, "HTR-2-040": 2000, "HTR-2-059": 3500,
    "HTR-2-066": 4000, "HTR-2-068": 2000, "HTR-2-070": 3000, "HTR-2-074": 2000,
    "HTR-2-075": 2500, "HTR-P-002": 3000,
};

const staticKeywords: Record<string, { key: KeywordName; value: number | boolean }[]> = {
    "HTR-1-037": [{ key: "impact", value: 1 }],
    "HTR-1-050": [{ key: "damage", value: 2 }],
    "HTR-1-074": [{ key: "impact", value: 1 }],
    "HTR-1-102": [{ key: "impact", value: 1 }],
    "HTR-2-008": [{ key: "nullifyImpact", value: true }],
    "HTR-1-013": [{ key: "nullifyImpact", value: true }],
    "HTR-1-034": [{ key: "damage", value: 2 }],
    "HTR-1-043": [{ key: "impact", value: 1 }],
    "HTR-1-059": [{ key: "nullifyImpact", value: true }],
    "HTR-1-080": [{ key: "impact", value: 1 }],
    "HTR-1-088": [{ key: "nullifyImpact", value: true }],
    "HTR-1-107": [{ key: "impact", value: 1 }, { key: "damage", value: 2 }],
    "HTR-2-006": [{ key: "nullifyImpact", value: true }],
    "HTR-2-028": [{ key: "step", value: true }],
    "HTR-2-029": [{ key: "step", value: true }],
    "HTR-2-071": [{ key: "step", value: true }],

};

function setKeyword(card: Card, keyword: KeywordName, value: number | boolean): void {
    if (keyword === "impact" || keyword === "damage")
        card.numericModifiers.set(keyword === "impact" ? Modifier.Impact : Modifier.Damage, Number(value));
    else
        card.booleanModifiers.add(keyword as never);
}

export function applyHunterXHunterScript(card: Card): Card {
    if (!card.id.startsWith("HTR-")) return card;
    for (const [name, ids] of Object.entries(affinityIds))
        if (ids.includes(card.id) && !card.traits?.includes(name))
            card.traits = [...(card.traits ?? []), name];
    if (card.baseBp === undefined && missingBp[card.id] !== undefined)
        card.baseBp = missingBp[card.id];
    const raid = card.abilityText?.match(/\[Raid\]\s*<([^>]+)>/);
    if (raid) {
        card.raid = true;
        card.raidTarget = raid[1];
    }
    if (card.id === "HTR-1-053") card.aliases = ["Illumi"];
    if (card.id === "HTR-2-044") card.aliases = ["Genthru"];
    if (card.id === "HTR-2-045") card.deckEnergyRequired = 2;
    if (card.id === "HTR-1-094") card.bpReductionImmune = true;
    if (card.id === "HTR-2-035")
        card.playCondition = countCond(
            { side: "self", zones: ["sideline"], filter: { names: ["Back"] } },
            "==",
            0,
        );
    if (card.id === "HTR-2-047")
        card.playCondition = countCond(
            { side: "self", zones: ["energyLine"] },
            "<",
            4,
        );
    for (const keyword of staticKeywords[card.id] ?? [])
        setKeyword(card, keyword.key, keyword.value);
    if (card.id === "HTR-1-086") setKeyword(card, "step", true);
    if (card.id === "HTR-2-020") setKeyword(card, "step", true);
    if (card.id === "HTR-2-011") {
        card.implemented = true;
    }
    card.abilities = [...(scripts[card.id] ?? [])];
    card.implemented = true;
    return card;
}


import { optionalDraw } from "../abilityShortcuts.js";
import type { Ability, CardFilter, Condition, Step, TargetRef, Value } from "../abilityTypes.js";
import type { Card } from "../card.js";
import * as A from "../abilityShortcuts.js";

const SELF: TargetRef = { ref: "self" };
const SELECTED: TargetRef = { ref: "selected" };
const name = (...names: string[]): CardFilter => ({ names });
const trait = (...traits: string[]): CardFilter => ({ traits });
const character: CardFilter = { types: ["Character"] };
const own = (filter: CardFilter = character, min = 0, max = 1): Step =>
    A.ownField(filter, min, max, "Choose a character on your field");
const opposing = (filter: CardFilter = character, min = 0, max = 1): Step =>
    A.oppFront(filter, min, max, "Choose a character on your opponent's front line");
const bp = (target: TargetRef, n: Value, duration: "turn" | "battle" = "turn"): Step =>
    A.act(target, { action: "bp", n, duration });
const keyword = (target: TargetRef, k: "impact" | "nullifyImpact" | "damage" | "snipe" | "doubleAttack" | "attackFromEnergy" | "moveLoserToEnergy" | "mustBlock", v: number | boolean = true): Step =>
    A.act(target, { action: "keyword", k, v, duration: "turn" });
const discard = (n: Value = 1): Step => ({
    do: "fromHand", min: n, max: n, to: "sideline", exact: true,
    prompt: "Place cards from your hand into your sideline",
});
const drawDiscard: Step[] = [A.drawCards(), discard()];
const onPlay = (steps: Step[]): Ability => A.onPlay(steps);
const main = (steps: Step[], costs: Ability["costs"] = [], condition?: Condition, oncePerTurn = false): Ability =>
    A.mainAbility(costs, steps, { condition, oncePerTurn });
const has = (filter: CardFilter, side: "self" | "opponent" = "self", zones: ("area" | "frontLine" | "energyLine" | "sideline")[] = ["area"]): Condition =>
    A.countCond({ side, zones, filter }, ">=", 1);
const hasName = (n: string, side: "self" | "opponent" = "self", zones: ("area" | "frontLine" | "energyLine" | "sideline")[] = ["area"]): Condition =>
    has(name(n), side, zones);
const noCards: Condition = A.countCond({ side: "self", zones: ["area"] }, "==", 0);
const topLook = (n: number, filter: CardFilter, to: "hand" | "sideline" = "hand", rest: "top" | "arrange" = "arrange"): Step => ({
    do: "look", n, pick: { filter, min: 0, max: 1, to }, rest, saveAs: "look",
});
const bounceOther = (filter: CardFilter): Step[] => [
    own({ ...filter, other: true }, 0, 1),
    { do: "if", cond: { condition: "did" }, then: [A.bounce], else: [A.bounceSelf] },
];
const restCost: NonNullable<Ability["costs"]> = [{ cost: "restSelf" }];
const sidelineCost: NonNullable<Ability["costs"]> = [{ cost: "discard" }];
const scripts: Record<string, Ability[]> = {
    "001": [onPlay([topLook(7, name("Sakabato: Shinuchi"))])],
    "002": [],
    "003": [main([A.selfEnergyGen, A.selfSidelineAtEndOfMain], restCost, undefined, true)],
    "004": [onPlay(bounceOther({ types: ["Character"], energy: { max: 1 } }))],
    "005": [onPlay([
        { do: "modes", count: 1, modes: [
            { label: "Sideline a character with 2000 or less BP", steps: [opposing({ types: ["Character"], bp: { max: 2000 } }, 1), A.sideline] },
            { label: "Sideline an Oniwaban Group card, draw, and sideline a 4000 BP character", condition: A.countCond({ side: "self", zones: ["area"], filter: trait("Oniwaban Group") }, ">=", 1), steps: [
                { do: "may", prompt: "Sideline an [Oniwaban Group] card?", then: [
                    own({ ...trait("Oniwaban Group"), other: true }, 1),
                    A.sideline,
                    A.drawCards(),
                    opposing({ types: ["Character"], bp: { max: 4000 } }, 0),
                    A.sideline,
                ] },
            ] },
        ] },
    ])],
    "006": [onPlay([own(name("Kenshin Himura"), 0), bp(SELECTED, 1000)])],
    "007": [{
        turn: "self",
        condition: { condition: "playedEventNamed", names: ["Kuzuryuusen", "Will to Live"] },
        mods: [{ mod: "keyword", target: SELF, k: "impact", v: 1 }],
    }],
    "008": [
        onPlay([{ do: "recover", from: "sideline", filter: { types: ["Event"] }, min: 0, max: 1, to: "hand", prompt: "Choose an event from your sideline" }]),
        main([own({ types: ["Character"], other: true }), bp(SELECTED, 1000)]),
    ],
    "009": [
        { mods: [{ mod: "keyword", target: SELF, k: "nullifyImpact", v: true }] },
        onPlay([{ do: "look", n: 2, pick: { max: 2, to: "topOrSideline" }, rest: "top" }]),
    ],
    "010": [main([
        { do: "select", side: "self", zones: ["sideline"], filter: name("Will to Live"), min: 1, max: 1, saveAs: "willToLive", prompt: "Choose Will to Live from your sideline" },
        { do: "if", cond: { condition: "did" }, then: [
            { do: "moveSaved", key: "willToLive", to: "deckBottom" },
            { do: "act", target: SELF, action: { action: "toFrontLine" } },
            bp(SELF, 1000),
        ] },
    ], [], { condition: "selfIn", zone: "energyLine" })],
    "011": [
        { timing: "whenAttacking", condition: A.countCond({ side: "self", zones: ["hand"] }, "<=", 3), steps: [A.drawCards()] },
        main([bp(SELF, 1000)], [], hasName("Will to Live", "self", ["sideline"]), true),
        { condition: { condition: "sourceBp", op: ">=", n: 6000 }, mods: [{ mod: "keyword", target: SELF, k: "doubleAttack", v: true }] },
    ],
    "012": [{
        zone: "hand",
        condition: A.countCond({ side: "opponent", zones: ["area"], filter: { colors: ["Purple", "Red"] } }, ">=", 1),
        mods: [{ mod: "costReduction", n: 1 }],
    }],
    "013": [],
    "014": [onPlay(drawDiscard)],
    "015": [{ turn: "self", mods: [{ mod: "bp", target: SELF, n: 1000 }] }],
    "016": [{ timing: "onPlay", condition: { condition: "playedFromAbility" }, steps: [A.drawCards()] }],
    "017": [onPlay([
        { do: "may", prompt: "Rest an active [Oniwaban Group] on your front line?", then: [
            own({ ...trait("Oniwaban Group"), onLine: "frontLine", state: "active", other: true }, 1),
            A.rest,
            A.act(SELF, { action: "activate" }),
        ] },
    ])],
    "018": [
        onPlay([bp(SELF, 1000)]),
        main([{ do: "playRaidBase", line: "field", active: true, cannotAttack: true, sidelineIfActiveAtAttackPhaseEnd: true }]),
    ],
    "019": [
        main([bp(SELF, 1000)], sidelineCost, undefined, true),
        { timing: "whenSidelined", steps: [{
            do: "may",
            prompt: "Place a card from your hand into your sideline to play an Aoshi from your sideline rested?",
            then: [
                discard(),
                { do: "playFromSideline", filter: { names: ["Aoshi Shinomori"], colors: ["Blue"], energy: { max: 2 } }, min: 0, max: 1, line: "field", active: false },
            ],
        }] },
    ],
    "020": [{ timing: "whenSidelined", condition: hasName("Aoshi Shinomori"), steps: [A.drawCards()] }],
    "021": [onPlay([
        topLook(3, { anyOf: [name("Megumi Takani"), trait("Oniwaban Group")] }),
        { do: "if", cond: { condition: "did" }, then: [discard()] },
    ])],
    "022": [{ mods: [{ mod: "keyword", target: SELF, k: "nullifyImpact", v: true }] }],
    "023": [{ condition: { condition: "selfState", state: "active" }, mods: [{ mod: "energyGen", n: 1 }] }],
    "024": [
        onPlay([{ do: "modes", count: 1, modes: [
            { label: "Gain Blue energy generation", steps: [A.act(SELF, { action: "energyGen", n: 1, duration: "turn" })] },
            { label: "Give another character 1000 BP", steps: [own({ types: ["Character"], other: true }), bp(SELECTED, 1000)] },
        ] }]),
        main([own({ types: ["Character"], other: true }), bp(SELECTED, 1000), A.act(SELF, { action: "toHand" })], restCost),
    ],
    "025": [
        { zone: "hand", condition: noCards, mods: [{ mod: "costReduction", n: 2 }] },
        onPlay([{ do: "look", n: 3, pick: { max: 1, to: "sideline" }, rest: "top" }]),
    ],
    "026": [onPlay([
        topLook(3, name("Seijuro Hiko", "Kenshin Himura")),
        { do: "if", cond: { condition: "and", all: [
            { condition: "did" },
            { condition: "selectedMatches", filter: { energy: { min: 4 } } },
        ] }, then: [discard()] },
    ])],
    "027": [onPlay([{ do: "apActivate", n: 2 }])],
    "028": [onPlay([
        opposing({ types: ["Character"], bp: { max: { count: { side: "self", zones: ["area"], filter: name("Aoshi Shinomori") }, times: 1000, plus: 3000 } } }, 1),
        A.sideline,
    ])],
    "029": [onPlay([
        own(name("Aoshi Shinomori"), 1),
        bp(SELECTED, -1000),
        { do: "grantAbility", target: SELECTED, ability: { timing: "endAttack", steps: [
            { do: "may", prompt: "Rest another active Aoshi Shinomori to ready this character?", then: [
                { do: "select", side: "self", zones: ["frontLine"], filter: { names: ["Aoshi Shinomori"], state: "active", other: true }, min: 1, max: 1, prompt: "Choose an active Aoshi Shinomori" },
                A.rest,
                A.act(SELF, { action: "activate" }),
            ] },
        ] } },
    ])],
    "030": [onPlay([
        opposing({ types: ["Character"], bp: { max: { if: hasName("Seijuro Hiko"), then: 5000, else: 3000 } } }, 1),
        A.sideline,
        { do: "if", cond: hasName("Seijuro Hiko"), then: [own(name("Kenshin Himura"), 0), bp(SELECTED, 1000)] },
    ])],
    "031": [onPlay([{ do: "apActivate", n: 2 }])],
    "032": [onPlay([
        own(name("Kenshin Himura"), 1),
        bp(SELECTED, 2000),
        { do: "select", side: "self", zones: ["ap"], min: 0, max: 1, prompt: "Choose an AP card" },
        A.activate,
    ])],
    "033": [onPlay([
        { do: "modes", count: 1, modes: [
            { label: "Play from hand", steps: [{ do: "playFromHand", filter: { names: ["Aoshi Shinomori"], energy: { max: 2 }, ap: { max: 1 } }, min: 0, max: 1, line: "field", active: true }] },
            { label: "Play from sideline", steps: [{ do: "playFromSideline", filter: { names: ["Aoshi Shinomori"], energy: { max: 2 }, ap: { max: 1 } }, min: 0, max: 1, line: "field", active: true }] },
        ] },
        { do: "if", cond: { condition: "lastPlayedFromHand" }, then: [A.drawCards()] },
    ])],
    "034": [onPlay(drawDiscard), { timing: "whenSidelined", condition: hasName("Makoto Shishio", "self", ["frontLine"]), steps: [opposing(), A.rest] }],
    "035": [],
    "036": [onPlay([
        topLook(3, name("Kenshin Himura", "Hajime Saito", "Sanosuke Sagara")),
        { do: "if", cond: { condition: "did" }, then: [discard()] },
    ])],
    "037": [onPlay([
        own(name("Kenshin Himura", "Hajime Saito", "Sanosuke Sagara"), 0),
        { do: "act", target: SELECTED, action: { action: "swapLine" } },
    ])],
    "038": [
        { zone: "hand", condition: noCards, mods: [{ mod: "costReduction", n: 2 }] },
        { timing: "whenAttacking", steps: [
            { do: "may", prompt: "Return a character on your front line to your hand?", then: [
                { do: "select", side: "self", zones: ["frontLine"], filter: { anyOf: [name("Kenshin Himura", "Sanosuke Sagara"), { names: ["Hajime Saito"], other: true }] }, min: 1, max: 1, prompt: "Choose a character to return" },
                A.bounce,
                bp(SELF, 1500),
            ] },
        ] },
        { timing: "trigger", steps: [{ do: "playFromSideline", filter: { types: ["Character"], colors: ["Purple"], energy: { max: 2 }, ap: { min: 1, max: 1 } }, min: 1, max: 1, line: "frontLine", active: true }] },
    ],
    "039": [
        { mods: [{ mod: "keyword", target: SELF, k: "nullifyImpact", v: true }] },
        { mods: [{ mod: "keyword", target: SELF, k: "cannotBeBlockedBy2000", v: true }] },
        onPlay([topLook(5, name("Kenshin Himura", "Hajime Saito", "Sanosuke Sagara"))]),
    ],
    "040": [
        { mods: [{ mod: "keyword", target: SELF, k: "impact", v: 1 }] },
        onPlay([{ do: "if", cond: A.countCond({ side: "self", zones: ["area"], filter: trait("Oniwaban Group", "Ten Swords") }, "==", 0), then: [
            bp(SELF, 1000),
            keyword(SELF, "attackFromEnergy"),
            { do: "grantAbility", ability: { timing: "whenAttacking", condition: { condition: "selfIn", zone: "energyLine" }, steps: [
                { do: "act", target: SELF, action: { action: "toFrontLine" } },
                keyword(SELF, "snipe"),
            ] } },
        ] }]),
    ],
    "041": [onPlay(bounceOther({ types: ["Character"], energy: { max: 1 } }))],
    "042": [onPlay([{ do: "may", prompt: "Pay 1 AP to sideline an opposing site?", cost: [{ do: "payAP" }], then: [
        opposing({ types: ["Field"] }, 0), A.sideline,
    ] }])],
    "043": [
        { condition: { condition: "sourceBp", op: ">=", n: 5000 }, mods: [{ mod: "keyword", target: SELF, k: "impact", v: 1 }] },
        main([
            { do: "look", n: 1, saveAs: "mill", pick: { min: 1, max: 1, to: "sideline" }, rest: "keep" },
            bp(SELF, { savedCardEnergy: "mill", times: 500 }),
        ], [], undefined, true),
    ],
    "044": [onPlay([
        { do: "look", n: 1, saveAs: "mill", pick: { min: 1, max: 1, to: "sideline" }, rest: "keep" },
        opposing({ types: ["Character"], bp: { max: { savedCardEnergy: "mill", times: 1000 } } }, 0),
        A.sideline,
    ])],
    "045": [onPlay([{ do: "look", n: 2, pick: { filter: { colors: ["Purple"], noTraits: true }, max: 1, to: "sideline" }, rest: "top" }])],
    "046": [main([bp(SELF, 1000)], sidelineCost, undefined, true)],
    "047": [{ condition: { condition: "selfState", state: "active" }, mods: [{ mod: "energyGen", n: 1 }] }],
    "048": [
        { mods: [{ mod: "playsActive" }] },
        onPlay([{ do: "discountNextCardAp", n: 1, baseAp: 1, filter: { names: ["Hajime Saito"], energy: { max: 3 } } }]),
    ],
    "049": [main([A.selfEnergyGen, A.selfSidelineAtEndOfMain], restCost, undefined, true)],
    "050": [
        { timing: "whenAttacking", steps: [{ do: "releaseStack", min: 0, max: 1, prompt: "Add a face-down card under this character to your hand", rest: "keep" }] },
        { timing: "whenBlocking", steps: [
            { do: "may", prompt: "Sideline another character to attach a card from the top of your deck?", then: [
                own({ types: ["Character"], onLine: "frontLine", other: true }, 1),
                A.sideline,
                { do: "attachTopFaceDown" },
                bp(SELF, 500),
            ] },
        ] },
    ],
    "051": [{
        zone: "hand",
        condition: has({ colors: ["Blue", "Red"] }, "opponent"),
        mods: [{ mod: "costReduction", n: 1 }],
    }],
    "052": [{ condition: A.countCond({ side: "self", zones: ["area"], filter: trait("Ten Swords") }, ">=", 3), mods: [{ mod: "energyGen", n: 1 }] }],
    "053": [onPlay(drawDiscard)],
    "054": [onPlay([
        { do: "if", cond: { condition: "and", all: [
            A.countCond({ side: "opponent", zones: ["frontLine"] }, "<", 4),
            A.countCond({ side: "self", zones: ["hand"], filter: { anyOf: [name("Makoto Shishio", "Yumi Komagata"), trait("Ten Swords")] } }, ">=", 1),
        ] }, then: [
            { do: "may", prompt: "Reveal an affinity card and move an opponent's low-generation energy-line character?", then: [
                { do: "fromHand", min: 1, max: 1, to: "deckTop", exact: true, filter: { anyOf: [name("Makoto Shishio", "Yumi Komagata"), trait("Ten Swords")] }, prompt: "Reveal and place an affinity card from your hand on top of your deck" },
                { do: "select", side: "opponent", zones: ["energyLine"], filter: { generation: { max: 1 }, types: ["Character"] }, min: 0, max: 1, prompt: "Choose an opposing energy-line character" },
                { do: "moveLine", line: "frontLine", side: "opponent" },
            ] },
        ] },
    ])],
    "055": [],
    "056": [    { timing: "whenSidelined", oncePerTurn: true, namedOnce: true, condition: { condition: "sidelinedFromDeckThisTurn" }, steps: [
        { do: "may", prompt: "Place one card from your hand into your sideline to play this card rested?", then: [
            discard(),
            { do: "playFromSideline", filter: { names: ["Sojiro Seta"] }, min: 1, max: 1, line: "field", active: false },
        ] },
    ] }],
    "057": [onPlay([
        topLook(3, { anyOf: [name("Makoto Shishio", "Yumi Komagata"), trait("Ten Swords")] }),
        { do: "if", cond: { condition: "did" }, then: [discard()] },
    ])],
    "058": [
        main([{ do: "look", n: 1, pick: { max: 1, to: "sideline" }, rest: "top" }], [], { condition: "selfIn", zone: "frontLine" }, true),
        { timing: "trigger", steps: [{ do: "playFromSideline", filter: { types: ["Character"], colors: ["Purple"], energy: { max: 2 }, ap: { min: 1, max: 1 } }, min: 1, max: 1, line: "frontLine", active: true }] },
    ],
    "059": [
        { timing: "whenSidelined", oncePerTurn: true, namedOnce: true, condition: { condition: "and", all: [
            { condition: "sidelinedFromDeckThisTurn" },
            { condition: "meetsEnergy" },
        ] }, steps: [{ do: "may", prompt: "Perform Raid with Sojiro Seta from your sideline?", then: [
            { do: "playFromSideline", filter: { names: ["Sojiro Seta"], raid: true }, min: 1, max: 1, line: "field", active: true, allowRaid: true },
        ] }] },
        {
            ...onPlay([
                { do: "may", prompt: "Draw a card?", then: [{ do: "draw", n: 1 }] },
                keyword(SELF, "impact", 1),
            ]),
            condition: { condition: "not", cond: { condition: "playedFromHand" } },
        },
        main([{ do: "removeRaidBaseFromSource" }], [], { condition: "selfIn", zone: "frontLine" }, true),
    ],
    "060": [onPlay([
        own({ anyOf: [name("Makoto Shishio", "Yumi Komagata"), trait("Ten Swords")], other: true }, 0),
        bp(SELECTED, 1000),
    ])],
    "061": [{ mods: [{ mod: "keyword", target: SELF, k: "nullifyImpact", v: true }] }],
    "062": [
        onPlay([own(name("Makoto Shishio"), 0), { do: "grantAbility", target: SELECTED, ability: { timing: "whenUnblocked", steps: [optionalDraw()] } }]),
        main([A.act(SELF, { action: "sideline" })], restCost),
        { timing: "whenSidelined", steps: [{ do: "draw", n: 2 }] },
    ],
    "063": [onPlay([{ do: "apActivate", n: 2 }])],
    "064": [onPlay([
        opposing({ types: ["Character"], bp: { max: { if: hasName("Hajime Saito"), then: 5000, else: 3000 } } }, 1),
        A.sideline,
    ])],
    "065": [onPlay([{ do: "apActivate", n: 2 }])],
    "066": [onPlay([
        opposing({ types: ["Character"], bp: { max: { count: { side: "self", zones: ["area", "sideline"], filter: trait("Ten Swords") }, times: 1000 } } }, 1),
        A.sideline,
    ])],
    "067": [onPlay([
        { do: "recover", from: "sideline", filter: { anyOf: [name("Makoto Shishio", "Yumi Komagata"), trait("Ten Swords")] }, min: 1, max: 1, to: "deck", prompt: "Choose a Ten Swords card from your sideline" },
        { do: "select", side: "self", zones: ["ap"], min: 0, max: 1, prompt: "Choose an AP card" },
        A.activate,
    ])],
    "068": [onPlay(drawDiscard)],
    "069": [onPlay([own({ types: ["Character"], other: true }, 0), bp(SELECTED, 1000)])],
    "070": [
        onPlay([{ do: "if", cond: { condition: "selfIn", zone: "energyLine" }, then: [
            { do: "may", prompt: "Place a card from your hand into your sideline to ready this character?", then: [discard(), A.act(SELF, { action: "activate" })] },
        ] }]),
        main([own({ types: ["Character"], other: true }), bp(SELECTED, 1000)], restCost),
    ],
    "071": [
        { condition: hasName("Kenshin Himura", "self", ["frontLine"]), mods: [{ mod: "energyGen", n: 1 }] },
        main([
            own(name("Kenshin Himura"), 1),
            A.act(SELECTED, { action: "keyword", k: "targetTax", v: true, duration: "untilNextTurn" }),
        ], [], { condition: "and", all: [
            { condition: "playedThisTurn" },
            hasName("Kenshin Himura", "self", ["frontLine"]),
        ] }, true),
    ],
    "072": [onPlay([own(name("Kenshin Himura"), 0), A.act(SELECTED, { action: "suppressTurnAbilities" })])],
    "073": [],
    "074": [],
    "075": [{ timing: "whenUnblocked", steps: [A.drawCards()] }],
    "076": [
        { turn: "self", mods: [{ mod: "bp", target: SELF, n: 1000 }] },
        { timing: "allyAttackEnd", oncePerTurn: true, condition: { condition: "selfIn", zone: "energyLine" }, steps: [
            { do: "may", prompt: "Discard one card for a chance to swap with a front-line character?", cost: [discard()], then: [
                { do: "select", side: "self", zones: ["frontLine"], filter: { types: ["Character"], notAttackedThisTurn: true, canSwapWithSource: true }, min: 1, max: 1, prompt: "Choose a character that has not attacked" },
                A.ifDid([A.may("Swap with the chosen character?", [], [A.act(SELECTED, { action: "swapLine" })])]),
            ] },
        ] },
    ],
    "077": [
        { mods: [{ mod: "keyword", target: SELF, k: "damage", v: 2 }, { mod: "keyword", target: SELF, k: "nullifyImpact", v: true }] },
        { timing: "whenBlocked", steps: [
            { do: "may", prompt: "Rest another active Sanosuke to gain BP and Impact?", then: [
                { do: "select", side: "self", zones: ["frontLine"], filter: { names: ["Sanosuke Sagara"], state: "active", other: true }, min: 1, max: 1, prompt: "Choose an active Sanosuke Sagara" },
                A.rest, bp(SELF, 1000), keyword(SELF, "impact", 1),
            ] },
        ] },
        onPlay([A.drawCards()]),
    ],
    "078": [onPlay(bounceOther({ types: ["Character"], energy: { max: 1 } }))],
    "079": [{
        zone: "hand",
        condition: A.countCond({ side: "opponent", zones: ["area"], filter: { colors: ["Blue", "Purple"] } }, ">=", 1),
        mods: [{ mod: "costReduction", n: 1 }],
    }],
    "080": [onPlay([own({ types: ["Character"], other: true }, 0), bp(SELECTED, 1000)])],
    "081": [{ condition: { condition: "selfState", state: "active" }, mods: [{ mod: "energyGen", n: 1 }] }],
    "082": [onPlay([{ do: "modes", count: 1, modes: [
        { label: "Return a character from sideline to hand", steps: [{ do: "recover", from: "sideline", filter: { types: ["Character"], energy: { max: 1 } }, min: 0, max: 1, to: "hand", prompt: "Choose a character with 1 or less required energy" }] },
        { label: "Give another character 1500 BP", steps: [own({ types: ["Character"], other: true }), bp(SELECTED, 1500)] },
    ] }])],
    "083": [main([A.selfEnergyGen, A.selfSidelineAtEndOfMain], restCost, undefined, true)],
    "084": [onPlay([{ do: "modes", count: 1, modes: [
        { label: "Ready a resting Sanosuke", steps: [own({ names: ["Sanosuke Sagara"], onLine: "frontLine", state: "rested" }, 0), A.activate] },
        { label: "Rest a Sanosuke to rest an opposing character", steps: [
            { do: "may", prompt: "Rest an active Sanosuke to rest an opponent's character?", then: [
                own({ names: ["Sanosuke Sagara"], onLine: "frontLine", state: "active" }, 1), A.rest,
                opposing(), A.rest,
            ] },
        ] },
    ] }])],
    "085": [
        { mods: [{ mod: "keyword", target: SELF, k: "step", v: true }, { mod: "keyword", target: SELF, k: "moveLoserToEnergy", v: true }], turn: "self" },
    ],
    "086": [
        { turn: "self", mods: [{ mod: "keyword", target: SELF, k: "moveLoserToEnergy", v: true }] },
        onPlay([topLook(3, name("Kenshin Himura")), { do: "if", cond: { condition: "did" }, then: [discard()] }]),
    ],
    "087": [{ turn: "self", mods: [{ mod: "keyword", target: SELF, k: "moveLoserToEnergy", v: true }] }],
    "088": [
        { mods: [{ mod: "keyword", target: SELF, k: "nullifyImpact", v: true }] },
        { turn: "self", mods: [{ mod: "keyword", target: SELF, k: "moveLoserToEnergy", v: true }] },
        onPlay([{ do: "may", prompt: "Place one card from your hand into sideline to ready Kenshin?", then: [discard(), A.act(SELF, { action: "activate" })] }]),
        { timing: "trigger", steps: [opposing({ types: ["Character"], bp: { max: 2500 } }, 1), A.sideline] },
    ],
    "089": [
        { mods: [{ mod: "playsActive" }] },
        onPlay([A.drawCards(), discard()]),
        {
        timing: "main",
        oncePerTurn: true,
        condition: { condition: "selfIn", zone: "frontLine" },
        steps: [
            { do: "recover", from: "sideline", filter: name("Oath Not to Kill"), min: 1, max: 1, to: "removal", prompt: "Choose Oath Not to Kill from your sideline" },
            { do: "if", cond: { condition: "did" }, then: [
                A.drawCards(),
                A.act({ ref: "all", side: "self", zones: ["area"], filter: name("Kenshin Himura") }, { action: "suppressTurnAbilities" }),
            ] },
        ],
    }],
    "090": [
        { turn: "self", mods: [{ mod: "keyword", target: SELF, k: "moveLoserToEnergy", v: true }] },
        { timing: "whenAttacking", oncePerTurn: true, steps: [{ do: "may", prompt: "Place one card from your hand into your sideline to ready Kenshin?", then: [discard(), A.act(SELF, { action: "activate" })] }] },
        onPlay([A.drawCards()]),
    ],
    "091": [],
    "092": [{ zone: "hand", condition: noCards, mods: [{ mod: "costReduction", n: 2 }] }],
    "093": [
        main([A.drawCards(), bp(SELF, 1000)], [{ cost: "payAP" }], undefined, true),
        { timing: "whenAttacking", steps: [{ do: "may", prompt: "Place one card from hand into sideline to ready another character that has not attacked?", then: [
            discard(),
            { do: "select", side: "self", zones: ["area"], filter: { types: ["Character"], notAttackedThisTurn: true }, min: 0, max: 1, prompt: "Choose a character that has not attacked" },
            A.activate,
        ] }] },
        { timing: "trigger", steps: [opposing({ types: ["Character"], bp: { max: 2500 } }, 1), A.sideline] },
    ],
    "094": [onPlay([
        topLook(3, { types: ["Character"] }),
        { do: "if", cond: { condition: "and", all: [
            { condition: "did" },
            { condition: "not", cond: { condition: "selectedMatches", filter: name("Sanosuke Sagara") } },
        ] }, then: [discard()] },
    ])],
    "095": [onPlay([
        own(name("Sanosuke Sagara"), 0),
        bp(SELECTED, 1500),
        keyword(SELECTED, "impact", 1),
        A.drawCards(),
    ])],
    "096": [onPlay([{ do: "apActivate", n: 2 }])],
    "097": [onPlay([{ do: "apActivate", n: 2 }])],
    "098": [
        onPlay([opposing(), A.rest]),
        { timing: "whenSidelined", condition: { condition: "sidelinedFromHandByRedKenshin" }, steps: [A.drawCards()] },
    ],
    "099": [onPlay([
        { do: "if", cond: hasName("Sanosuke Sagara"), then: [
            opposing({ types: ["Character"], bp: { max: 5000 } }, 1),
            { do: "modes", count: 1, modes: [
                { label: "Sideline it", steps: [A.sideline] },
                { label: "Rest a Sanosuke to remove it", steps: [
                    own({ names: ["Sanosuke Sagara"], onLine: "frontLine", state: "active" }, 1), A.rest,
                    A.act(SELECTED, { action: "toRemoval" }),
                ] },
            ] },
        ] },
    ])],
    "100": [onPlay([
        opposing({ types: ["Character"], bp: { max: 5000 } }, 0),
        { do: "modes", count: 1, modes: [
            { label: "Move it to the opponent's energy line", steps: [{ do: "moveLine", line: "energyLine", side: "opponent" }] },
            { label: "Put it on the bottom of the opponent's deck", condition: hasName("Kenshin Himura"), steps: [A.act(SELECTED, { action: "toDeckBottom" })] },
        ] },
    ])],
    "101": [
        onPlay([{ do: "if", cond: { condition: "selfIn", zone: "energyLine" }, then: [
            { do: "may", prompt: "Place one card from your hand into your sideline to ready this character?", then: [discard(), A.act(SELF, { action: "activate" })] },
        ] }]),
        { timing: "attackPhaseEnd", oncePerTurn: true, namedOnce: true, condition: { condition: "and", all: [
            { condition: "not", cond: { condition: "opposingFrontCharacterSidelined" } },
            { condition: "selfState", state: "active" },
        ] }, steps: [
            { do: "may", prompt: "Rest this character to draw a card?", then: [A.rest, A.drawCards()] },
        ] },
    ],
    "102": [{ timing: "whenAttacking", steps: [
        { do: "may", prompt: "Rest an active character to gain Impact?", then: [
            own({ types: ["Character"], onLine: "frontLine", state: "active" }, 1),
            A.rest,
            keyword(SELF, "impact", 1),
        ] },
    ] }],
    "103": [
        { mods: [{ mod: "playsActive" }] },
        onPlay([keyword(SELF, "mustBlock")]),
        { timing: "whenRestedByAbility", oncePerTurn: true, condition: { condition: "selfIn", zone: "frontLine" }, steps: [A.act(SELF, { action: "activate" })] },
    ],
    "104": [onPlay([{ do: "look", n: 1, saveAs: "look", rest: "keep" }, { do: "topOrBottomSaved", key: "look" }])],
    "105": [
        { turn: "self", mods: [{ mod: "bp", target: SELF, n: -1000 }] },
        { turn: "self", mods: [{ mod: "keyword", target: SELF, k: "moveLoserToEnergy", v: true }] },
    ],
    "106": [
        { turn: "self", mods: [{ mod: "keyword", target: SELF, k: "moveLoserToEnergy", v: true }] },
        { mods: [{ mod: "keyword", target: SELF, k: "impact", v: 1 }] },
        onPlay([
            opposing({ types: ["Character"] }, 0),
            { do: "moveLine", line: "energyLine", side: "opponent" },
        ]),
    ],
    "107": [{ mods: [{ mod: "keyword", target: SELF, k: "nullifyImpact", v: true }] }],
    "108": [main([...drawDiscard], restCost)],
    "109": [onPlay([A.drawCards(), own(name("Kenshin Himura"), 0), { do: "grantAbility", target: SELECTED, ability: { timing: "whenAttacking", steps: [A.drawCards()] } }])],
    "110": [
        { mods: [{ mod: "keyword", target: SELF, k: "nullifyImpact", v: true }] },
        onPlay([topLook(3, { anyOf: [trait("Oniwaban Group"), { types: ["Event"], names: ["Kaiten Kenbu", "Kaiten Kenbu: Six Successions"] }] })]),
    ],
    "111": [
        onPlay([{ do: "look", n: 2, pick: { max: 2, to: "topOrSideline" }, rest: "sideline" }]),
        main([{ do: "act", target: SELF, action: { action: "swapLine" } }], [{ cost: "discard" }, { cost: "discard" }], hasName("Kenshin Himura"), true),
    ],
    "112": [onPlay([{ do: "fromHand", min: 1, max: 1, to: "deckTop", prompt: "Choose a card from your hand to place on top of your deck" }])],
    "113": [{ timing: "whenAttacking", steps: [
        { do: "may", prompt: "Draw a card and remain resting the next time this character would become active?", then: [A.drawCards(), A.act(SELF, { action: "stayStuck" })] },
    ] }],
};

const metadata: Record<string, string[]> = {
    "012": ["Oniwaban Group"], "013": ["Oniwaban Group"], "014": ["Oniwaban Group"], "015": ["Oniwaban Group"],
    "016": ["Oniwaban Group"], "017": ["Oniwaban Group"], "018": ["Oniwaban Group"],
    "019": ["Oniwaban Group"], "020": ["Oniwaban Group"], "021": ["Oniwaban Group"],
    "022": ["Oniwaban Group"], "023": ["Oniwaban Group"], "024": ["Oniwaban Group"],
    "025": ["Oniwaban Group"], "034": ["Ten Swords"], "040": [],
    "043": ["Ten Swords"], "044": ["Ten Swords"], "049": ["Ten Swords"],
    "050": ["Ten Swords"], "051": ["Ten Swords"], "052": ["Ten Swords"],
    "053": ["Ten Swords"], "054": ["Ten Swords"], "055": ["Ten Swords"], "056": ["Ten Swords"],
    "057": ["Ten Swords"], "058": ["Ten Swords"], "059": ["Ten Swords"],
    "060": ["Ten Swords"], "061": ["Ten Swords"], "062": ["Ten Swords"],
    "073": ["Sekihotai"],
    "110": ["Oniwaban Group"], "112": ["Ten Swords"],
};

export function applyRurouniKenshinScript(card: Card): Card {
    if (!card.id.startsWith("RNK-")) return card;
    const number = card.id.split("-").pop()!;
    if (number.startsWith("AP")) {
        card.implemented = true;
        return card;
    }
    const index = number.padStart(3, "0");
    const baseBpOverrides: Record<string, number> = {
        "008": 5000,
        "010": 3000,
        "011": 4000,
        "015": 2000,
        "018": 4000,
        "019": 3000,
        "038": 2500,
        "040": 4000,
        "043": 3000,
        "046": 3000,
        "050": 4000,
        "076": 3000,
        "077": 4000,
        "093": 3000,
        "105": 4000,
    };
    if (card.baseBp === undefined && baseBpOverrides[index] !== undefined) {
        card.baseBp = baseBpOverrides[index];
    }
    const abilities = scripts[index];
    if (!abilities) return card;
    const traits = metadata[index];
    if (traits?.length) card.traits = [...new Set([...(card.traits ?? []), ...traits])];
    if (index === "002") card.aliases = ["Kenshin Himura"];
    if (index === "111") {
        card.cannotPlayToFrontLine = true;
        card.canOnlyMoveToFrontLineByAbility = true;
        card.frontMovement = "ownAbility";
    }
    if (index === "013") card.leaveFieldReplacement = { names: ["Aoshi Shinomori"] };
    if (index === "099") card.playCondition = hasName("Sanosuke Sagara");
    const raid = card.abilityText?.match(/\[Raid\] <([^>]+)>/);
    if (raid) {
        card.raid = true;
        card.raidTarget = raid[1];
    }
    const text = card.abilityText ?? "";
    if (/^\[Impact(?: \(\d+\))?\]/m.test(text) && !abilities.some(ability => ability.mods?.some(mod => mod.mod === "keyword" && mod.k === "impact")))
        abilities.unshift({ mods: [{ mod: "keyword", target: SELF, k: "impact", v: 1 }] });
    if (/^\[Nullify Impact\]/m.test(text) && !abilities.some(ability => ability.mods?.some(mod => mod.mod === "keyword" && mod.k === "nullifyImpact")))
        abilities.unshift({ mods: [{ mod: "keyword", target: SELF, k: "nullifyImpact", v: true }] });
    if (/^\[Step\]/m.test(text) && !abilities.some(ability => ability.mods?.some(mod => mod.mod === "keyword" && mod.k === "step")))
        abilities.unshift({ mods: [{ mod: "keyword", target: SELF, k: "step", v: true }] });
    if (/^\[Damage \(2\)\]/m.test(text) && !abilities.some(ability => ability.mods?.some(mod => mod.mod === "keyword" && mod.k === "damage")))
        abilities.unshift({ mods: [{ mod: "keyword", target: SELF, k: "damage", v: 2 }] });
    card.abilities = abilities;
    card.implemented = true;
    return card;
}

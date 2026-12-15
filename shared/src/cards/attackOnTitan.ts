import type { Ability, CardFilter, Condition, Step, TargetRef, Value } from "../abilityTypes.js";
import type { Card } from "../card.js";
import { Modifier } from "../card.js";
import * as A from "../abilityShortcuts.js";
import { SHARED_TRIGGERS } from "../triggers.js";

const SELF: TargetRef = { ref: "self" };
const SELECTED: TargetRef = { ref: "selected" };
const affinity = (trait: string): CardFilter => ({ traits: [trait] });
const hasName = (name: string, side: "self" | "opponent" = "self"): Condition =>
    A.countCond({ side, zones: ["area"], filter: { names: [name] } }, ">=", 1);
const nameContains = (text: string, side: "self" | "opponent" = "self"): Condition =>
    A.countCond({ side, zones: ["area"], filter: { nameIncludes: [text] } }, ">=", 1);
const eventCount = (n: number): Condition =>
    A.countCond({ side: "self", zones: ["sideline"], filter: { types: ["Event"] } }, ">=", n);
const uniqueYellow = (n: number): Condition =>
    A.countCond({
        side: "self",
        zones: ["area"],
        filter: { types: ["Character"], colors: ["Yellow"], excludeTraits: ["Rumbling"] },
        distinctNames: true,
    }, ">=", n);
const bp = (target: TargetRef, n: Value, duration: "turn" | "battle" | "untilNextTurn" = "turn"): Step =>
    A.act(target, { action: "bp", n, duration });
const keyword = (target: TargetRef, k: "impact" | "doubleAttack" | "snipe" | "cannotBeChosenByTrigger" | "cannotBeChosenByCharacter" | "cannotBeChosenByEvent" | "cannotBeBlockedBy5000" | "damage" | "attackFromEnergy" | "targetTax" | "suppressActiveTriggers", v: number | boolean = true): Step =>
    A.act(target, { action: "keyword", k, v, duration: "turn" });
const own = (filter: CardFilter = { types: ["Character"] }, min = 0, max = 1, prompt = "Choose a character on your field"): Step =>
    A.ownField(filter, min, max, prompt);
const opponent = (filter: CardFilter = { types: ["Character"] }, min = 0, max = 1, prompt = "Choose a character on your opponent's front line"): Step =>
    A.oppFront(filter, min, max, prompt);
const discard = (n = 1): Step => A.discardFromHand(n);
const drawDiscard: Step[] = [A.drawCards(), discard()];
const scripts: Record<string, Ability[]> = {
    "AOT-1-002": [
        A.onPlay([{ do: "look", n: 3, pick: { filter: { names: ["Levi"] }, max: 1, to: "hand" }, rest: "arrange" }, { do: "if", cond: { condition: "did" }, then: [discard()] }]),
        A.mainAbility([{ cost: "payAP" }], [A.selfEnergyGen, { do: "grantAbility", target: SELF, ability: { timing: "attackPhaseStart", steps: [{ do: "apActivate", n: 1 }] } }], { oncePerTurn: true }),
    ],
    "AOT-1-003": [A.onPlay([
        A.may("Rest an active Titan-affinity character?", [], [{
            do: "modes",
            count: 1,
            modes: [
                {
                    label: "Choose a character on your field",
                    condition: A.countCond({ side: "self", zones: ["area"], filter: { anyOf: [affinity("Inheritor of the Titan"), affinity("Pure Titan")], state: "active" } }, ">=", 1),
                    steps: [
                        own({ anyOf: [affinity("Inheritor of the Titan"), affinity("Pure Titan")], state: "active" }, 1, 1, "Choose an active Titan-affinity character"),
                        A.rest,
                        { do: "draw", n: 1, side: "self" },
                    ],
                },
                {
                    label: "Choose a character on your opponent's field",
                    condition: A.countCond({ side: "opponent", zones: ["area"], filter: { anyOf: [affinity("Inheritor of the Titan"), affinity("Pure Titan")], state: "active" } }, ">=", 1),
                    steps: [
                        { do: "select", side: "opponent", zones: ["area"], filter: { anyOf: [affinity("Inheritor of the Titan"), affinity("Pure Titan")], state: "active" }, min: 1, max: 1, prompt: "Choose an active Titan-affinity character" },
                        A.rest,
                        { do: "draw", n: 1, side: "opponent" },
                    ],
                },
            ],
        }]),
    ])],
    "AOT-1-004": [{
        turn: "self",
        condition: { condition: "paidApDuringAttackPhase" },
        mods: [{ mod: "bp", target: SELF, n: 2000 }],
    }],
    "AOT-1-005": [A.mainAbility([A.costs.restSelf], [A.selfEnergyGen, A.selfSidelineAtEndOfMain], { oncePerTurn: true })],
    "AOT-1-006": [{ timing: "attackPhaseStart", condition: { condition: "playedThisTurn" }, steps: [{ do: "apActivate", n: 1 }] }],
    "AOT-1-008": [A.whenAttacking([A.may("Pay 1 AP to draw a card and gain 500 BP?", [{ do: "payAP" }], [A.drawCards(), bp(SELF, 500)])])],
    "AOT-1-009": [A.whenAttacking([A.may("Pay 1 AP to draw a card and gain 1000 BP?", [{ do: "payAP" }], [A.drawCards(), bp(SELF, 1000)])])],
    "AOT-1-010": [
        { timing: "attackPhaseStart", condition: { condition: "and", all: [{ condition: "playedThisTurn" }, { condition: "selfIn", zone: "frontLine" }, { condition: "selfState", state: "active" }] }, steps: [{ do: "apActivate", n: 1 }] },
        A.whenAttacking([A.may("Pay 1 AP to give a character 1000 BP and trigger protection?", [{ do: "payAP" }], [own(), bp(SELECTED, 1000), keyword(SELECTED, "cannotBeChosenByTrigger")])]),
    ],
    "AOT-1-011": [
        A.onPlay([
            bp(SELF, 1000),
            keyword(SELF, "doubleAttack"),
            {
                do: "grantAbility",
                target: SELF,
                ability: {
                    timing: "whenAttacking",
                    condition: { condition: "sourceAttackCount", op: "==", n: 3 },
                    steps: [A.act(SELF, { action: "keyword", k: "snipe", v: true, duration: "battle" })],
                },
            },
        ]),
        { timing: "endAttack", oncePerTurn: true, steps: [A.may("Pay 1 AP to ready Levi?", [{ do: "payAP" }], [A.act(SELF, { action: "activate" })])] },
    ],
    "AOT-1-013": [{ turn: "opponent", condition: hasName("Historia Reiss"), mods: [{ mod: "bp", target: SELF, n: 1000 }] }],
    "AOT-1-014": [A.whenAttacking([...drawDiscard, { do: "if", cond: eventCount(6), then: [A.may("Ready this character?", [], [A.act(SELF, { action: "activate" })])] }], { oncePerTurn: true })],
    "AOT-1-015": [A.onPlay([
        own({ types: ["Character"], energy: { max: 1 }, other: true }, 0, 1),
        { do: "if", cond: { condition: "did" }, then: [A.bounce], else: [A.act(SELF, { action: "toHand" })] },
    ])],
    "AOT-1-016": [{ zone: "hand", condition: A.countCond({ side: "opponent", zones: ["area"], filter: { colors: ["Green", "Red"] } }, ">=", 1), mods: [{ mod: "costReduction", n: 1 }] }],
    "AOT-1-020": [A.onPlay([{
        do: "if",
        cond: nameContains("Ymir"),
        then: [{ do: "look", n: 2, pick: { max: 2, to: "topOrSideline" }, rest: "top" }],
        else: [{ do: "look", n: 2, rest: "arrange" }],
    }])],
    "AOT-1-021": [
        { condition: nameContains("Ymir"), mods: [{ mod: "bp", target: SELF, n: 500 }] },
        A.onPlay([{ do: "if", cond: { condition: "playedEventThisTurn" }, then: [{ do: "apActivate", n: 1 }] }], { oncePerTurn: true, namedOnce: true }),
    ],
    "AOT-1-022": [
        A.whenAttacking([own(affinity("104th Cadet Corps")), bp(SELECTED, 1000)], { condition: eventCount(2) }),
        A.mainAbility([], [{ do: "apActivate", n: 1 }], { condition: { condition: "and", all: [eventCount(4), { condition: "selfIn", zone: "frontLine" }, { condition: "playedEventThisTurn" }] }, oncePerTurn: true }),
        { condition: eventCount(6), mods: [{ mod: "keyword", target: SELF, k: "impact", v: 1 }] },
    ],
    "AOT-1-023": [A.onPlay(drawDiscard)],
    "AOT-1-024": [
        { condition: eventCount(2), mods: [{ mod: "energyGen", n: 1 }] },
        { condition: eventCount(4), mods: [{ mod: "bp", target: SELF, n: 1000 }] },
    ],
    "AOT-1-025": [
        { mods: [{ mod: "keyword", target: SELF, k: "suppressActiveTriggers", v: true }] },
        A.onPlay([opponent({ types: ["Character"], bp: { max: 4000 } }), A.bounce]),
    ],
    "AOT-1-026": [{ condition: { condition: "selfState", state: "active" }, mods: [{ mod: "energyGen", n: 1 }] }],
    "AOT-1-027": [A.onPlay([{ do: "look", n: 5, pick: { filter: { colors: ["Blue"], types: ["Event"] }, max: 1, to: "hand" }, rest: "arrange" }, { do: "if", cond: { condition: "did" }, then: [discard()] }])],
    "AOT-1-028": [A.mainAbility([A.costs.restSelf], [{ do: "look", n: 1, pick: { filter: { colors: ["Blue"], types: ["Character"], energy: { max: 3 } }, max: 1, to: "hand" }, rest: "keep" }])],
    "AOT-1-029": [A.onPlay([...drawDiscard, { do: "apActivate", n: 1 }])],
    "AOT-1-030": [A.onPlay([{ do: "apActivate", n: 2 }])],
    "AOT-1-031": [A.onPlay([{ do: "look", n: 2, pick: { max: 2, to: "sideline" }, rest: "top" }, A.drawCards(2)])],
    "AOT-1-032": [A.onPlay([opponent({ types: ["Character"], bp: { max: 3500 } }), A.bounce])],
    "AOT-1-033": [A.onPlay([opponent({ types: ["Character"], bp: { max: { if: hasName("Historia Reiss"), then: { count: { side: "self", zones: ["sideline"], filter: { types: ["Event"] } }, times: 1000, plus: 2000 }, else: 2000 } } }, 1, 1), A.sideline])],
    "AOT-1-034": [A.onPlay([opponent({ types: ["Character"], bp: { max: { if: hasName("Levi"), then: 5000, else: 3000 } } }, 1, 1), A.sideline])],
    "AOT-1-035": [{ zone: "hand", condition: A.countCond({ side: "opponent", zones: ["area"], filter: { colors: ["Blue", "Red"] } }, ">=", 1), mods: [{ mod: "costReduction", n: 1 }] }],
    "AOT-1-036": [
        A.mainAbility([], [
            opponent({
                types: ["Character"],
                bp: { max: { maxBp: { side: "self", zones: ["area"], filter: { names: ["Kenny Ackermann"] } } } },
            }, 1, 1),
            A.sideline,
        ], { condition: { condition: "playedThisTurn" }, oncePerTurn: true }),
        A.mainAbility([{ cost: "discard" }], [bp(SELF, 1000)]),
    ],
    "AOT-1-037": [A.onPlay([own({ types: ["Character"], other: true }), bp(SELECTED, 1000)])],
    "AOT-1-038": [{ turn: "self", mods: [{ mod: "bp", target: SELF, n: 2000 }, { mod: "keyword", target: SELF, k: "damage", v: 2 }], condition: A.countCond({ side: "opponent", zones: ["frontLine"], filter: { types: ["Character"], state: "active" } }, ">=", 1) }, { timing: "whenSidelined", steps: [A.drawCards()] }],
    "AOT-1-039": [A.onPlay([own({ types: ["Character"], energy: { max: 1 }, other: true }, 0, 1), { do: "if", cond: { condition: "did" }, then: [A.bounce], else: [A.act(SELF, { action: "toHand" })] }])],
    "AOT-1-040": [A.onPlay([A.drawCards()])],
    "AOT-1-041": [A.onPlay(drawDiscard)],
    "AOT-1-046": [A.mainAbility([A.costs.restSelf], [own(affinity("Pure Titan")), bp(SELECTED, 1000)])],
    "AOT-1-047": [
        { turn: "self", condition: A.countCond({ side: "self", zones: ["area"], filter: affinity("Pure Titan") }, ">=", 3), mods: [{ mod: "bp", target: SELF, n: 1500 }] },
        A.onPlay([{ do: "playFromHand", filter: { traits: ["Pure Titan"], energy: { max: 2 }, ap: { max: 1 } }, min: 0, max: 1, line: "field", active: false }]),
    ],
    "AOT-1-048": [
        { zone: "hand", condition: A.countCond({ side: "self", zones: ["area"], filter: affinity("Pure Titan") }, ">=", 1), mods: [{ mod: "costReduction", n: 1 }] },
        A.onPlay([{ do: "act", target: { ref: "all", side: "self", zones: ["area"], filter: affinity("Pure Titan") }, action: { action: "bp", n: 1000, duration: "turn" } }]),
        A.mainAbility([], [own(affinity("Pure Titan")), keyword(SELECTED, "impact", 1), { do: "if", cond: { condition: "selfIn", zone: "frontLine" }, then: [{ do: "act", target: { ref: "all", side: "self", zones: ["area"], filter: affinity("Pure Titan") }, action: { action: "bp", n: 1000, duration: "turn" } }] }], { oncePerTurn: true }),
    ],
    "AOT-1-049": [{ timing: "whenSidelined", steps: [{ do: "playFromHand", filter: { traits: ["Pure Titan"], energy: { max: 2 }, ap: { max: 1 } }, min: 0, max: 1, line: "field", active: false }] }],
    "AOT-1-050": [A.onPlay(drawDiscard)],
    "AOT-1-051": [A.onPlay([{ do: "look", n: 3, pick: { filter: { anyOf: [affinity("Marleyan Warrior"), affinity("Pure Titan")] }, max: 1, to: "hand" }, rest: "arrange" }, { do: "if", cond: { condition: "did" }, then: [discard()] }])],
    "AOT-1-052": [{ condition: { condition: "selfState", state: "active" }, mods: [{ mod: "energyGen", n: 1 }] }],
    "AOT-1-053": [
        A.onPlay([{ do: "playFromHand", filter: { colors: ["Green"], types: ["Character"], energy: { max: 3 }, ap: { max: 1 } }, min: 0, max: 1, line: "field", active: false }]),
        { timing: "whenSidelined", steps: [{ do: "returnRaidBaseToHand" }] },
    ],
    "AOT-1-054": [A.mainAbility([A.costs.restSelf], [A.selfEnergyGen, A.selfSidelineAtEndOfMain], { oncePerTurn: true })],
    "AOT-1-055": [A.onPlay([{ do: "if", cond: A.countCond({ side: "self", zones: ["area"], filter: { generation: { min: 6 } } }, ">=", 1), then: [A.drawCards()] }])],
    "AOT-1-056": [{ mods: [{ mod: "keyword", target: SELF, k: "frontEnergy", v: true }] }],
    "AOT-1-057": [A.onPlay([opponent({ types: ["Character"], energy: { max: 0 } }, 0, 99), A.sideline, keyword(SELF, "cannotBeChosenByCharacter"), keyword(SELF, "cannotBeChosenByTrigger")])],
    "AOT-1-059": [{ condition: A.countCond({ side: "self", zones: ["area"], filter: { generation: { min: 6 } } }, ">=", 1), mods: [{ mod: "bp", target: SELF, n: 1000 }] }],
    "AOT-1-060": [A.onPlay([A.drawCards(2), discard()])],
    "AOT-1-062": [A.mainAbility([A.costs.restSelf, { cost: "discard" }], [A.selfEnergyGen], { oncePerTurn: true })],
    "AOT-1-061": [{ turn: "opponent", mods: [{ mod: "keyword", target: SELF, k: "targetTax", v: true }] }],
    "AOT-1-063": [A.onPlay([{ do: "look", n: 4, pick: { max: 1, to: "hand" }, rest: "arrange" }, { do: "if", cond: { condition: "selectedMatches", filter: { anyOf: [affinity("Pure Titan"), { nameIncludes: ["Rod Reiss", "Zeke Jaeger"] }] } }, then: [{ do: "apActivate", n: 1 }] }])],
    "AOT-1-064": [A.onPlay([{ do: "modes", count: 1, countValue: { if: nameContains("Reiner Braun"), then: 2, else: 1 }, modes: [
        { label: "Search the top seven cards", steps: [{ do: "look", n: 7, pick: { filter: { colors: ["Green"], types: ["Character"] }, max: 2, to: "hand" }, rest: "arrange" }] },
        { label: "Play up to two green characters", steps: [{ do: "playFromHand", filter: { colors: ["Green"], types: ["Character"], energy: { min: 4 }, ap: { max: 1 } }, min: 0, max: 2, line: "frontLine", active: true, allowRaid: true }] },
    ] }])],
    "AOT-1-065": [A.onPlay([{ do: "apActivate", n: 2 }])],
    "AOT-1-066": [A.onPlay([opponent({ types: ["Character"], bp: { max: { if: nameContains("Zeke Jaeger"), then: 5000, else: 3000 } } }, 1, 1), A.sideline])],
    "AOT-1-067": [A.onPlay([{ do: "select", side: "self", zones: ["area"], min: 1, max: 1, prompt: "Choose a card on your field" }, { do: "act", target: SELECTED, action: { action: "energyGen", n: 2, duration: "turn" } }, { do: "if", cond: nameContains("Bertholdt Hoover"), then: [{ do: "apActivate", n: 1 }] }])],
    "AOT-1-068": [A.mainAbility([A.costs.restSelf], [A.selfEnergyGen, A.selfSidelineAtEndOfMain], { oncePerTurn: true })],
    "AOT-1-069": [A.onPlay([{ do: "if", cond: A.countCond({ side: "self", zones: ["area"], filter: affinity("Inheritor of the Titan") }, ">=", 1), then: [A.drawCards()] }])],
    "AOT-1-070": [A.onPlay([own({ types: ["Character"], energy: { max: 1 }, other: true }, 0, 1), { do: "if", cond: { condition: "did" }, then: [A.bounce], else: [A.act(SELF, { action: "toHand" })] }])],
    "AOT-1-071": [A.mainAbility([A.costs.restSelf, A.costs.sidelineSelf], [A.drawCards(2), discard()], { condition: hasName("Grisha Jaeger") })],
    "AOT-1-072": [A.onPlay([{ do: "look", n: 5, pick: { filter: { colors: ["Red"], types: ["Character"], nameIncludes: ["Eren Jaeger"] }, max: 1, to: "hand" }, rest: "arrange" }, { do: "if", cond: { condition: "did" }, then: [discard()] }])],
    "AOT-1-073": [{ mods: [{ mod: "playsActive" }, { mod: "keyword", target: SELF, k: "doubleAttack", v: true }] }],
    "AOT-1-074": [{ zone: "hand", condition: A.countCond({ side: "opponent", zones: ["area"], filter: { colors: ["Blue", "Green"] } }, ">=", 1), mods: [{ mod: "costReduction", n: 1 }] }],
    "AOT-1-075": [A.onPlay(drawDiscard)],
    "AOT-1-076": [{ timing: "returnedToHand", turn: "self", steps: [A.may("Place a red 1-energy Armin from your hand into your sideline to draw two cards and discard one?", [{ do: "fromHand", min: 1, max: 1, to: "sideline", filter: { names: ["Armin Arlelt"], colors: ["Red"], energy: { max: 1 } } }], [A.drawCards(2), discard()])] }],
    "AOT-1-077": [A.onPlay([{ do: "modes", count: 1, modes: [
        { label: "Give another character 1000 BP", steps: [own({ types: ["Character"], other: true }), bp(SELECTED, 1000)] },
        { label: "Increase the next BP range by 1000", steps: [{ do: "discountSpecifiedSlot" }] },
    ] }]), A.mainAbility([], [{ do: "onPlay" }], { condition: { condition: "selfIn", zone: "frontLine" }, oncePerTurn: true })],
    "AOT-1-078": [A.onPlay([own({ types: ["Character"], other: true }), bp(SELECTED, 1000)])],
    "AOT-1-080": [A.onPlay([{ do: "look", n: 7, pick: { filter: affinity("Food"), max: 1, to: "hand" }, rest: "arrange" }, { do: "if", cond: { condition: "did" }, then: [discard()] }])],
    "AOT-1-081": [{ turn: "self", condition: { condition: "playedTraitFromHand", trait: "Food" }, mods: [{ mod: "bp", target: SELF, n: 500 }, { mod: "keyword", target: SELF, k: "impact", v: 1 }] }],
    "AOT-1-082": [A.onPlay([own(affinity("104th Cadet Corps")), bp(SELECTED, 1000), { do: "if", cond: { condition: "playedTraitFromHand", trait: "Food" }, then: [A.act(SELF, { action: "activate" })] }])],
    "AOT-1-084": [A.mainAbility([A.costs.restSelf], [own({ types: ["Character"], other: true }), bp(SELECTED, 1000)])],
    "AOT-1-086": [{ turn: "self", condition: A.countCond({ side: "self", zones: ["area"], filter: { traits: ["104th Cadet Corps"], other: true } }, ">=", 5), mods: [{ mod: "bp", target: SELF, n: 1000 }] }],
    "AOT-1-087": [{ condition: { condition: "selfState", state: "active" }, mods: [{ mod: "energyGen", n: 1 }] }],
    "AOT-1-088": [
        { timing: "returnedToHand", turn: "self", steps: [A.may("Place one card from your hand into your sideline?", [], [discard()])] },
        { turn: "self", condition: A.countCond({ side: "self", zones: ["area"], filter: { traits: ["104th Cadet Corps"], other: true } }, ">=", 5), mods: [{ mod: "bp", target: SELF, n: 500 }] },
    ],
    "AOT-1-089": [A.onPlay([opponent({ types: ["Character"], bp: { max: 3500 } }), A.sideline], { condition: nameContains("Eren Jaeger") })],
    "AOT-1-091": [
        { mods: [{ mod: "keyword", target: SELF, k: "step", v: true }] },
        A.mainAbility([], [{ do: "lifeToHand", n: 1 }, { do: "if", cond: { condition: "did" }, then: [bp(SELF, 1000)] }], { condition: { condition: "selfIn", zone: "frontLine" }, oncePerTurn: true }),
    ],
    "AOT-1-092": [A.whenAttacking([
        own(affinity("104th Cadet Corps"), 0, 1),
        { do: "act", target: SELECTED, action: { action: "toDeckTop" } },
        { do: "playFromHand", filter: { colors: ["Red"], energy: { max: 3 }, ap: { max: 1 }, traits: ["104th Cadet Corps"] }, min: 0, max: 1, line: "frontLine", active: true, returnToHandAtAttackPhaseEnd: true },
    ])],
    "AOT-1-093": [{ turn: "self", mods: [{ mod: "bp", target: SELF, n: 1000 }] }, A.whenAttacking([{ do: "modes", count: 1, modes: [{ label: "Draw a card", steps: [A.drawCards()] }, { label: "Sideline two cards to sideline a small character", condition: { condition: "life", side: "self", op: "<=", n: 3 }, steps: [discard(2), opponent({ types: ["Character"], bp: { max: 2000 } }), A.sideline] }] }])],
    "AOT-1-094": [
        A.mainAbility([], [opponent({ types: ["Character"], bp: { max: 2000 } }), A.sideline], { condition: { condition: "selfIn", zone: "frontLine" }, oncePerTurn: true }),
        A.whenAttacking([{ do: "modes", count: 1, modes: [{ label: "Gain Impact", steps: [keyword(SELF, "impact", 1)] }, { label: "Ready at 3 or less life", condition: { condition: "life", side: "self", op: "<=", n: 3 }, steps: [A.act(SELF, { action: "activate" })] }] }], { oncePerTurn: true }),
    ],
    "AOT-1-095": [{ zone: "hand", condition: A.countCond({ side: "self", zones: ["sideline"], filter: { names: ["Key to the Basement"] } }, ">=", 1), mods: [{ mod: "costReduction", n: 2 }] }, A.onPlay(drawDiscard)],
    "AOT-1-096": [{ zone: "hand", condition: nameContains("Eren Jaeger"), mods: [{ mod: "apReduction", n: 1 }] }, A.onPlay([opponent({ types: ["Character"], bp: { max: 5000 } }), A.sideline])],
    "AOT-1-097": [A.onPlay([{ do: "apActivate", n: 2 }])],
    "AOT-1-098": [A.onPlay([{ do: "look", n: 5, pick: { filter: { anyOf: [{ names: ["Basement"] }, affinity("Inheritor of the Titan")] }, max: 1, to: "hand" }, rest: "arrange" }, { do: "if", cond: { condition: "selectedMatches", filter: { energy: { min: 6 } } }, then: [{ do: "apActivate", n: 1 }] }])],
    "AOT-1-099": [A.onPlay([A.drawCards(2), { do: "playFromHand", filter: { colors: ["Red"], energy: { max: 3 }, ap: { max: 1 }, traits: ["104th Cadet Corps"] }, min: 0, max: 2, line: "frontLine", active: true, returnToHandAtAttackPhaseEnd: true }])],
    "AOT-1-100": [A.onPlay([
        { do: "fromHand", min: 0, max: 3, to: "deckBottom", prompt: "Place up to three cards on the bottom of your deck", saveAs: "bottomCards" },
        { do: "draw", n: { count: { side: "self", zones: [], saved: "bottomCards" }, times: 1 } },
        { do: "apActivate", n: 1 },
    ])],
    "AOT-1-104": [A.onPlay([{ do: "modes", count: 1, modes: [
        { label: "Search 104th Cadet Corps", steps: [{ do: "look", n: 3, pick: { filter: { traits: ["104th Cadet Corps"], energy: { max: 3 } }, max: 1, to: "hand" }, rest: "arrange" }] },
        { label: "Play a 104th Cadet Corps card", steps: [{ do: "playFromHand", filter: { colors: ["Red"], energy: { max: 3 }, ap: { max: 1 }, traits: ["104th Cadet Corps"] }, min: 0, max: 1, line: "frontLine", active: true, returnToHandAtAttackPhaseEnd: true }] },
    ] }], { condition: { condition: "selfIn", zone: "energyLine" } })],
    "AOT-1-105": [{ condition: hasName("Eren Jaeger"), mods: [{ mod: "playsActive" }, { mod: "keyword", target: SELF, k: "impact", v: 1 }] }],
    "AOT-1-106": [{ condition: { condition: "life", side: "self", op: "<=", n: 3 }, mods: [{ mod: "bp", target: SELF, n: 1000 }] }],
    "AOT-1-107": [A.onPlay([A.drawCards()]), A.mainAbility([], [{ do: "lifeToSideline", n: 1 }, { do: "if", cond: { condition: "did" }, then: [{ do: "apActivate", n: 1 }] }], { oncePerTurn: true, namedOnce: true })],
    "AOT-1-108": [
        A.onPlay([A.act(SELF, { action: "activate" })], {
            condition: A.countCond({ side: "self", zones: ["area"], filter: affinity("104th Cadet Corps") }, ">=", 5),
        }),
        A.mainAbility([A.costs.restSelf, A.costs.sidelineSelf], [
            A.act({ ref: "all", side: "self", zones: ["area"], filter: affinity("104th Cadet Corps") }, { action: "bp", n: 1000, duration: "turn" }),
        ]),
    ],
    "AOT-1-109": [A.onPlay([opponent({ types: ["Character"], bp: { max: { count: { side: "self", zones: ["area"], filter: affinity("104th Cadet Corps") }, times: 1000 } } }, 1, 1), A.sideline])],
    "AOT-1-110": [A.onPlay([opponent({ types: ["Character"], bp: { min: 2500 } }), bp(SELECTED, -2000)]), A.whenAttacking([A.may("Pay 1 AP to return a character with 2000 BP or less to its owner's hand?", [{ do: "payAP" }], [opponent({ types: ["Character"], bp: { max: 2000 } }), A.bounce])])],
    "AOT-1-111": [{ timing: "attackPhaseStart", condition: { condition: "and", all: [{ condition: "selfIn", zone: "frontLine" }, { condition: "selfState", state: "active" }] }, steps: [{ do: "apActivate", n: 1 }] }, A.whenAttacking([A.may("Pay 1 AP to gain 500 BP?", [{ do: "payAP" }], [bp(SELF, 500)])])],
    "AOT-1-112": [
        { turn: "opponent", mods: [{ mod: "keyword", target: SELF, k: "targetTax", v: true }] },
        A.onPlay([
            opponent({
                types: ["Character"],
                bp: {
                    max: {
                        if: A.countCond({ side: "self", zones: ["area"], filter: { generation: { min: 8 } } }, ">=", 1),
                        then: 4000,
                        else: 2000,
                    },
                },
            }),
            A.sideline,
        ]),
    ],
    "AOT-1-113": [A.onPlay([opponent({ types: ["Field"] }), A.sideline])],
    "AOT-2-001": [{ condition: { condition: "selfState", state: "active" }, mods: [{ mod: "energyGen", n: 1 }] }],
    "AOT-2-002": [A.onPlay([{ do: "playFromHand", filter: { colors: ["Yellow"], types: ["Character"], energy: { max: 3 }, ap: { max: 1 }, excludeTraits: ["Rumbling"], notOnField: true }, min: 0, max: 1, line: "field", active: false }])],
    "AOT-2-003": [A.onPlay([own({ types: ["Character"], other: true }), bp(SELECTED, 1500)], { condition: uniqueYellow(4) })],
    "AOT-2-004": [A.onPlay([own({ types: ["Character"], energy: { max: 1 }, other: true }, 0, 1), { do: "if", cond: { condition: "did" }, then: [A.bounce], else: [A.act(SELF, { action: "toHand" })] }])],
    "AOT-2-005": [{ condition: uniqueYellow(4), mods: [{ mod: "bp", target: SELF, n: 1000 }] }],
    "AOT-2-006": [{ turn: "self", condition: uniqueYellow(4), mods: [{ mod: "bp", target: SELF, n: 1500 }] }],
    "AOT-2-007": [
        { mods: [{ mod: "playsActive" }] },
        A.onPlay([bp(SELF, 2000), keyword(SELF, "snipe")], { condition: uniqueYellow(4) }),
        { timing: "opponentAttackEnd", steps: [A.act(SELF, { action: "sideline" })] },
        {
            timing: "whenAttacksAndWins",
            eventSourceFilter: { bp: { min: 5000 } },
            oncePerTurn: true,
            steps: [
                A.act(SELF, { action: "activate" }),
                A.act(SELF, { action: "keyword", k: "snipe", v: false, duration: "turn" }),
            ],
        },
    ],
    "AOT-2-008": [{ mods: [{ mod: "keyword", target: SELF, k: "cannotBeBlockedBy5000", v: true }, { mod: "keyword", target: SELF, k: "impact", v: 1 }], condition: { condition: "life", side: "opponent", op: "==", n: 1 } }, A.onPlay([A.act(SELF, { action: "activate" })], { condition: { condition: "and", all: [uniqueYellow(4), { condition: "life", side: "opponent", op: "<=", n: 5 }] }, oncePerTurn: true, namedOnce: true })],
    "AOT-2-009": [
        { turn: "self", mods: [{ mod: "bp", target: SELF, n: 1000 }] },
        A.mainAbility([{ cost: "payAP" }], [
            A.may("Place a card from your hand into your sideline to choose both effects?", [], [
                { do: "fromHand", min: 1, max: 1, to: "sideline" },
            ]),
            {
                do: "modes",
                count: 1,
                countValue: { if: { condition: "did" }, then: 2, else: 1 },
                modes: [
                    { label: "Ready this character", steps: [A.act(SELF, { action: "activate" })] },
                    { label: "Gain Double Attack", steps: [keyword(SELF, "doubleAttack")] },
                ],
            },
        ], { condition: uniqueYellow(4), oncePerTurn: true, namedOnce: true }),
    ],
    "AOT-2-010": [A.mainAbility([A.costs.restSelf], [A.selfEnergyGen, A.selfSidelineAtEndOfMain], { oncePerTurn: true })],
    "AOT-2-011": [A.onPlay(drawDiscard)],
    "AOT-2-012": [A.onPlay([{ do: "if", cond: uniqueYellow(4), then: [A.drawCards()], else: drawDiscard }])],
    "AOT-2-013": [{ zone: "hand", condition: uniqueYellow(4), mods: [{ mod: "costReduction", n: 3 }] }, A.onPlay([opponent({ types: ["Character"], bp: { max: 6000 } }), A.sideline], { condition: { condition: "selfIn", zone: "frontLine" } })],
    "AOT-2-014": [A.onPlay([A.act(SELF, { action: "activate" })], { condition: { condition: "and", all: [{ condition: "selfIn", zone: "energyLine" }, uniqueYellow(4)] } }), A.mainAbility([A.costs.restSelf], [own({ types: ["Character"], other: true }), bp(SELECTED, 1000)])],
    "AOT-2-015": [A.onPlay([own({ types: ["Character"], other: true }), bp(SELECTED, 1000)])],
    "AOT-2-016": [A.onPlay([{ do: "look", n: 3, pick: { filter: { types: ["Character"], excludeTraits: ["Rumbling"] }, max: 1, to: "hand" }, rest: "arrange" }, { do: "if", cond: { condition: "did" }, then: [discard()] }])],
    "AOT-2-017": [
        A.onPlay([
            {
                do: "select",
                side: "self",
                zones: ["area", "sideline"],
                filter: { types: ["Character"], energy: { max: 3 }, excludeTraits: ["Rumbling"], other: true },
                min: 0,
                max: 3,
                prompt: "Choose up to three eligible characters",
                distinctNames: true,
                saveAs: "jawTitanCards",
            },
            { do: "attachSelectedFaceDown", key: "jawTitanCards" },
        ]),
        A.mainAbility([A.costs.restSelf], [{ do: "releaseStack", min: 0, max: 1, prompt: "Add a face-down card under this character to your hand" }]),
    ],
    "AOT-2-019": [A.onPlay([
        bp(SELF, 1000),
        keyword(SELF, "impact", 1),
        A.act(SELF, {
            action: "grant",
            mods: [{ mod: "keyword", target: SELF, k: "targetTax", v: true }],
            duration: "untilNextTurn",
        }),
    ], { condition: uniqueYellow(4) })],
    "AOT-2-021": [{ condition: { condition: "or", any: [hasName("Ymir, Our Founder"), A.countCond({ side: "self", zones: ["sideline"], filter: { names: ["Ymir, Our Founder"] } }, ">=", 1)] }, mods: [{ mod: "energyGen", n: 1 }] }],
    "AOT-2-022": [
        { zone: "hand", condition: { condition: "and", all: [nameContains("Zeke"), { condition: "not", cond: hasName("Eren Jaeger (Doomsday Titan)") }] }, mods: [{ mod: "costReduction", n: 5 }] },
        { mods: [{ mod: "keyword", target: SELF, k: "cannotBlockImpact", v: true }, { mod: "keyword", target: SELF, k: "impact", v: 1 }] },
        A.onPlay([{
            do: "modes",
            count: 1,
            modes: [
                { label: "Play a Nine Titans card from hand", steps: [{ do: "playFromHand", filter: affinity("Nine Titans"), min: 0, max: 1, line: "field", active: true }] },
                { label: "Play a Nine Titans card from sideline", steps: [{ do: "playFromSideline", filter: affinity("Nine Titans"), min: 0, max: 1, line: "field", active: true }] },
            ],
        }]),
        A.mainAbility([{ cost: "payAP" }], [
            { do: "onPlay" },
        ], { condition: { condition: "not", cond: { condition: "playedThisTurn" } }, oncePerTurn: true }),
    ],
    "AOT-2-024": [A.onPlay([{ do: "modes", count: 1, modes: [{ label: "Look at the top three cards", steps: [{ do: "look", n: 3, pick: { max: 1, to: "sideline" }, rest: "arrange" }] }, { label: "Draw a card", condition: { condition: "playedFromSidelineThisTurn" }, steps: [A.drawCards()] }] }])],
    "AOT-2-025": [A.onPlay([keyword(SELF, "impact", 1), opponent({ types: ["Character"], bp: { max: { if: { condition: "and", all: [
        nameContains("Eren"),
        { condition: "or", any: [
            hasName("Ymir, Our Founder"),
            A.countCond({ side: "self", zones: ["sideline"], filter: { names: ["Ymir, Our Founder"] } }, ">=", 1),
        ] },
    ] }, then: 4000, else: 3000 } } }), A.sideline])],
    "AOT-2-026": [{ condition: { condition: "and", all: [nameContains("Eren"), nameContains("Zeke")] }, mods: [{ mod: "energyGen", n: 1 }] }],
    "AOT-2-027": [{ mods: [{ mod: "keyword", target: SELF, k: "step", v: true }] }, { turn: "self", condition: { condition: "and", all: [nameContains("Eren"), nameContains("Zeke")] }, mods: [{ mod: "bp", target: SELF, n: 1500 }] }],
    "AOT-2-028": [{ condition: { condition: "and", all: [nameContains("Eren"), nameContains("Zeke")] }, mods: [{ mod: "keyword", target: SELF, k: "sideliningImmune", v: true }, { mod: "keyword", target: SELF, k: "bpReductionImmune", v: true }, { mod: "keyword", target: SELF, k: "doubleBlock", v: true }] }],
    "AOT-2-029": [{ zone: "hand", condition: { condition: "and", all: [nameContains("Eren"), nameContains("Zeke")] }, mods: [{ mod: "costReduction", n: 2 }] }],
    "AOT-2-030": [A.onPlay([{ do: "look", n: 2, pick: { filter: { names: ["Zeke"] }, max: 1, to: "hand" }, rest: "sideline" }, { do: "if", cond: { condition: "did" }, then: [discard()] }]), { timing: "whenSidelined", steps: [{ do: "look", n: 2, pick: { filter: { names: ["Zeke"] }, max: 1, to: "hand" }, rest: "sideline" }, { do: "if", cond: { condition: "did" }, then: [discard()] }] }],
    "AOT-2-031": [
        A.onPlay([{ do: "look", n: 4, pick: { filter: affinity("Inheritor of the Titan"), max: 1, to: "hand" }, rest: "arrange" }, { do: "if", cond: { condition: "did" }, then: [discard()] }]),
        A.mainAbility([A.costs.restSelf, { cost: "discard" }, { cost: "discard" }, { cost: "payAP" }], [
            { do: "playFromSideline", filter: { nameIncludes: ["Jaeger"], colors: ["Yellow"], types: ["Character"], energy: { max: 2 } }, min: 1, max: 1, line: "field", active: false },
        ]),
    ],
    "AOT-2-032": [A.onPlay([
        own({ nameIncludes: ["Zeke"], colors: ["Yellow"], types: ["Character"] }, 1),
        A.sideline,
        opponent({ types: ["Character"], bp: { max: 5000 } }),
        A.sideline,
        { do: "modes", count: 1, modes: [
            { label: "Search Ymir", steps: [{ do: "look", n: 7, pick: { filter: { names: ["Ymir, Our Founder"] }, max: 1, to: "hand" }, rest: "arrange" }] },
            {
                label: "Play Zeke from sideline",
                condition: { condition: "or", any: [hasName("Ymir, Our Founder"), A.countCond({ side: "self", zones: ["sideline"], filter: { names: ["Ymir, Our Founder"] } }, ">=", 1)] },
                steps: [{ do: "playFromSideline", filter: { nameIncludes: ["Zeke"], colors: ["Yellow"], types: ["Character"], raid: false }, min: 0, max: 1, line: "field", active: false }],
            },
        ] },
    ])],
    "AOT-2-033": [A.onPlay([{ do: "apActivate", n: 2 }])],
    "AOT-2-034": [A.onPlay([
        { do: "fromHand", min: 0, max: 99, to: "sideline" },
        A.act({ ref: "all", side: "opponent", zones: ["frontLine"], filter: { types: ["Character"], bp: { max: 5000 } } }, { action: "sideline" }),
        { do: "restrictAttacksExcept", names: ["Eren Jaeger (Doomsday Titan)"] },
    ])],
    "AOT-2-035": [A.onPlay([{ do: "apActivate", n: 2 }])],
    "AOT-2-036": [A.onPlay([{ do: "look", n: 5, pick: { filter: { types: ["Character"], excludeTraits: ["Rumbling"] }, max: 3, distinctNames: true, to: "hand" }, rest: "arrange" }])],
    "AOT-2-037": [
        { zone: "hand", condition: uniqueYellow(4), mods: [{ mod: "apReduction", n: 1 }] },
        A.onPlay([opponent({ types: ["Character"], bp: { max: { if: hasName("Mikasa Ackermann"), then: 8000, else: 5000 } } }), A.sideline]),
    ],
    "AOT-2-038": [A.onPlay([own({ types: ["Character"], other: true }), bp(SELECTED, 1000)])],
    "AOT-2-039": [A.onPlay([opponent({ types: ["Character"], bp: { min: 2500 } }), bp(SELECTED, -2000)])],
    "AOT-2-040": [A.mainAbility([A.costs.restSelf], [own({ types: ["Character"], state: "active", onLine: "frontLine" }, 1), A.rest, A.selfEnergyGen])],
    "AOT-2-041": [A.whenAttacking([A.may("Pay 1 AP to give up to two characters 1500 BP?", [{ do: "payAP" }], [own({ types: ["Character"] }, 0, 2), bp(SELECTED, 1500)])])],
    "AOT-2-042": [A.onPlay([A.drawCards(), A.may("Place a card from your hand into your sideline to ready an AP?", [], [discard(), { do: "apActivate", n: 1 }])]), A.whenAttacking([A.may("Pay 1 AP to choose an attack effect?", [{ do: "payAP" }], [{ do: "modes", count: 1, modes: [{ label: "Draw and gain 1000 BP", steps: [A.drawCards(), bp(SELF, 1000)] }, { label: "Gain 1000 BP and Impact", steps: [bp(SELF, 1000), keyword(SELF, "impact", 1)] }] }])])],
    "AOT-2-043": [A.onPlay(drawDiscard)],
    "AOT-2-044": [A.mainAbility([A.costs.restSelf], [own(affinity("104th Cadet Corps"), 1), bp(SELECTED, 1000)], { condition: eventCount(6) })],
    "AOT-2-045": [A.onPlay([{ do: "modes", count: 1, modes: [{ label: "Draw and sideline a card", steps: drawDiscard }, { label: "Draw a card", condition: eventCount(2), steps: [A.drawCards()] }, { label: "Draw two and sideline a card", condition: eventCount(6), steps: [A.drawCards(2), discard()] }] }])],
    "AOT-2-046": [{ condition: eventCount(2), mods: [{ mod: "bp", target: SELF, n: 1000 }] }, { condition: eventCount(4), mods: [{ mod: "keyword", target: SELF, k: "nullifyImpact", v: true }] }],
    "AOT-2-047": [A.onPlay([{ do: "look", n: 2, pick: { filter: { types: ["Event"] }, max: 1, to: "sideline" }, rest: "top" }])],
    "AOT-2-048": [A.onPlay([{ do: "look", n: 4, pick: { filter: { types: ["Character"] }, max: 1, to: "hand" }, rest: "arrange" }, { do: "playFromHand", filter: { colors: ["Blue"], types: ["Character"], energy: { max: 3 }, ap: { max: 1 } }, min: 0, max: 1, line: "field", active: false }])],
    "AOT-2-049": [A.onPlay([opponent({ types: ["Character"], anyOf: [{ bp: { max: 2500 } }, { bp: { min: 4500 } }] }), A.sideline])],
    "AOT-2-050": [A.whenAttacking([
        own({ traits: ["Marleyan Warrior"], other: true }, 0, 1),
        { do: "if", cond: { condition: "selectedMatches", filter: { isRaided: true } }, then: [bp(SELECTED, 2000), bp(SELF, 2000)], else: [bp(SELECTED, 1000)] },
    ])],
    "AOT-2-051": [
        A.onPlay([A.act(SELF, { action: "activate" })], { condition: { condition: "selfIn", zone: "energyLine" } }),
        A.mainAbility([A.costs.restSelf, { cost: "discard" }], [
            own({ traits: ["Marleyan Warrior"], other: true }),
            { do: "if", cond: { condition: "selectedMatches", filter: { isRaided: true } }, then: [bp(SELECTED, 2000), bp(SELF, 2000)], else: [bp(SELECTED, 1000)] },
        ]),
    ],
    "AOT-2-052": [A.onPlay([{ do: "look", n: 5, pick: { filter: affinity("Pure Titan"), max: 1, to: "hand" }, rest: "arrange" }])],
    "AOT-2-053": [A.onPlay([
        opponent({ types: ["Character"], bp: { max: 3000 } }),
        A.sideline,
        { do: "if", cond: { condition: "did" }, then: [A.may("Pay 1 AP to play a Pure Titan from your sideline rested?", [{ do: "payAP" }], [{ do: "playFromSideline", filter: affinity("Pure Titan"), min: 0, max: 1, line: "field", active: false }])] },
    ])],
    "AOT-2-055": [A.onPlay([
        own({ traits: ["Marleyan Warrior"], other: true }, 0, 1),
        { do: "if", cond: { condition: "selectedMatches", filter: { isRaided: true } }, then: [bp(SELECTED, 2000), bp(SELF, 2000)], else: [bp(SELECTED, 1000)] },
    ])],
    "AOT-2-056": [
        {
            condition: { condition: "and", all: [
                { condition: "selfIn", zone: "frontLine" },
                { condition: "playedThisTurn" },
            ] },
            mods: [{ mod: "keyword", target: SELF, k: "impact", v: 1 }],
        },
        A.onPlay([A.may("Lose 2000 BP to gain Snipe and attack from the energy line?", [], [bp(SELF, -2000), keyword(SELF, "snipe"), keyword(SELF, "attackFromEnergy")])]),
        { timing: "whenSidelined", steps: [{ do: "returnRaidBaseToHand" }] },
    ],
    "AOT-2-058": [A.onPlay([{ do: "look", n: 4, pick: { filter: affinity("Marleyan Warrior"), max: 1, to: "hand" }, rest: "arrange" }]), A.whenAttacking([A.drawCards()], { condition: { condition: "sourceBp", op: ">=", n: 6000 } })],
    "AOT-2-060": [A.onPlay([A.may("Place a card from your hand into your sideline to gain 2000 BP?", [], [discard(), bp(SELF, 2000)])]), A.whenAttacking([A.drawCards(), keyword(SELF, "impact", 1)], { condition: { condition: "sourceBp", op: ">=", n: 6000 } })],
    "AOT-2-061": [A.onPlay([
        {
            do: "select",
            side: "self",
            zones: ["area"],
            filter: { nameIncludes: ["Pieck Finger"], types: ["Character"] },
            min: 0,
            max: 1,
            prompt: "Choose up to one Pieck Finger on your field",
            saveAs: "aotPieck",
        },
        A.sideline,
        opponent({
            types: ["Character"],
            bp: {
                max: {
                    if: A.countCond({ side: "self", zones: ["sideline"], filter: { nameIncludes: ["Pieck Finger"], types: ["Character"] } }, ">=", 1),
                    then: 5000,
                    else: 3000,
                },
            },
        }, 0, 1),
        A.sideline,
        {
            do: "if",
            cond: { condition: "savedCount", keys: ["aotPieck"], min: 1 },
            then: [{
                do: "recover",
                from: "sideline",
                filter: { nameIncludes: ["Pieck Finger"], types: ["Character"] },
                min: 0,
                max: 1,
                to: "hand",
                prompt: "Choose a Pieck Finger card to add to your hand",
            }],
        },
    ])],
    "AOT-2-062": [A.onPlay([{ do: "discountNextCardAp", n: 1, baseAp: 1, filter: affinity("Food") }])],
    "AOT-2-064": [A.whenAttacking([{ do: "look", n: 3, rest: "arrange" }])],
    "AOT-2-065": [A.onPlay([A.act(SELF, { action: "activate" })], { condition: { condition: "playedTraitFromHand", trait: "Food" }, oncePerTurn: true, namedOnce: true })],
    "AOT-2-066": [{ timing: "endPhaseStart", zone: "hand", condition: { condition: "and", all: [{ condition: "activeTurn" }, { condition: "returnedToHandThisAttackPhase", color: "Red", trait: "104th Cadet Corps" }] }, steps: [{ do: "playFromHand", filter: { names: ["Mikasa Ackermann"], colors: ["Red"] }, min: 0, max: 1, line: "frontLine", active: false }], oncePerTurn: true, namedOnce: true }],
    "AOT-2-067": [A.onPlay([{ do: "modes", count: 1, modes: [
        { label: "Recover a 104th Cadet Corps card", steps: [{ do: "recover", from: "sideline", filter: { traits: ["104th Cadet Corps"], energy: { max: 3 }, raid: false }, min: 0, max: 1, to: "hand", prompt: "Choose a 104th Cadet Corps card" }] },
        { label: "Sideline two cards to sideline a 5000 BP character", steps: [A.may("Place two cards from your hand into your sideline?", [], [discard(2), opponent({ types: ["Character"], bp: { min: 5000 } }), A.sideline])] },
    ] }])],
    "AOT-2-069": [A.onPlay([A.drawCards(3)], { condition: { condition: "selfIn", zone: "frontLine" } })],
    "AOT-2-070": [A.onPlay([{ do: "look", n: 3, pick: { filter: affinity("104th Cadet Corps"), max: 1, to: "hand" }, rest: "arrange" }, { do: "if", cond: { condition: "did" }, then: [discard()] }])],
    "AOT-2-071": [
        { mods: [{ mod: "keyword", target: SELF, k: "nullifyImpact", v: true }] },
        A.mainAbility([], [{ do: "lifeToHand", n: 1 }, { do: "if", cond: { condition: "did" }, then: [keyword(SELF, "impact", 1)] }], { oncePerTurn: true }),
        A.whenAttacking([{ do: "if", cond: { condition: "life", side: "self", op: "<=", n: 3 }, then: [A.drawCards()], else: [{ do: "look", n: 1, pick: { filter: { traits: ["104th Cadet Corps"], energy: { max: 3 } }, max: 1, to: "hand" }, rest: "arrange" }] }]),
    ],
    "AOT-2-072": [A.onPlay([bp(SELF, 1000, "untilNextTurn"), { do: "modes", count: 1, modes: [
        { label: "Sideline a character with 3000 BP or less", steps: [opponent({ types: ["Character"], bp: { max: 3000 } }), A.sideline] },
        { label: "Add a life card to your hand to sideline a 5000 BP character", steps: [{ do: "lifeToHand", n: 1 }, opponent({ types: ["Character"], bp: { max: 5000 } }), A.sideline] },
        { label: "At 3 or less life, sideline a 5000 BP character", condition: { condition: "life", side: "self", op: "<=", n: 3 }, steps: [opponent({ types: ["Character"], bp: { max: 5000 } }), A.sideline] },
    ] }])],
    "AOT-2-073": [A.onPlay([{ do: "modes", count: 1, modes: [
        { label: "Give one character 1000 BP and draw two", steps: [own({ types: ["Character"] }), bp(SELECTED, 1000), A.drawCards(2)] },
        { label: "Give two characters 1000 BP and draw one", steps: [own({ types: ["Character"] }, 0, 2), bp(SELECTED, 1000), A.drawCards()] },
        { label: "Give three characters 1000 BP", steps: [own({ types: ["Character"] }, 0, 3), bp(SELECTED, 1000)] },
    ] }])],
};

const affinityIds: Record<string, string[]> = {
    "Pure Titan": [
        "AOT-1-038", "AOT-1-040", "AOT-1-041", "AOT-1-042", "AOT-1-043", "AOT-1-044",
        "AOT-1-047", "AOT-1-048", "AOT-1-049", "AOT-1-057", "AOT-1-063", "AOT-2-026",
        "AOT-2-027", "AOT-2-029", "AOT-2-052", "AOT-2-053",
    ],
    "Inheritor of the Titan": [
        "AOT-1-002", "AOT-1-011", "AOT-1-014", "AOT-1-022", "AOT-1-038", "AOT-1-048",
        "AOT-1-053", "AOT-1-057", "AOT-1-061", "AOT-1-072", "AOT-1-092", "AOT-1-093",
        "AOT-1-094", "AOT-1-098", "AOT-1-107", "AOT-1-112", "AOT-1-113",
        "AOT-2-013", "AOT-2-019", "AOT-2-022", "AOT-2-025", "AOT-2-029", "AOT-2-056",
        "AOT-2-058", "AOT-2-060", "AOT-2-069", "AOT-2-072",
    ],
    "104th Cadet Corps": [
        "AOT-1-001", "AOT-1-002", "AOT-1-003", "AOT-1-004", "AOT-1-005", "AOT-1-006",
        "AOT-1-008", "AOT-1-009", "AOT-1-010", "AOT-1-011", "AOT-1-013", "AOT-1-015",
        "AOT-1-017", "AOT-1-018", "AOT-1-020", "AOT-1-021", "AOT-1-022", "AOT-1-023",
        "AOT-1-024", "AOT-1-025", "AOT-1-026", "AOT-1-027", "AOT-1-029", "AOT-1-030",
        "AOT-1-031", "AOT-1-073", "AOT-1-075", "AOT-1-076", "AOT-1-077", "AOT-1-078",
        "AOT-1-079", "AOT-1-080", "AOT-1-081", "AOT-1-082", "AOT-1-083", "AOT-1-084",
        "AOT-1-085", "AOT-1-086", "AOT-1-088", "AOT-1-089", "AOT-1-091", "AOT-1-092",
        "AOT-1-093", "AOT-1-094", "AOT-1-099", "AOT-1-103", "AOT-1-104", "AOT-1-105",
        "AOT-1-106", "AOT-1-108", "AOT-1-109", "AOT-1-110", "AOT-1-111",
        "AOT-2-003", "AOT-2-005", "AOT-2-006", "AOT-2-008", "AOT-2-009", "AOT-2-012",
        "AOT-2-014", "AOT-2-015", "AOT-2-038", "AOT-2-041", "AOT-2-043", "AOT-2-044",
        "AOT-2-045", "AOT-2-046", "AOT-2-047", "AOT-2-064", "AOT-2-066", "AOT-2-067",
        "AOT-2-068", "AOT-2-069", "AOT-2-070", "AOT-2-071", "AOT-2-073",
    ],
    "Marleyan Warrior": [
        "AOT-1-050", "AOT-1-051", "AOT-1-052", "AOT-1-053", "AOT-1-054", "AOT-1-055",
        "AOT-1-056", "AOT-1-057", "AOT-1-058", "AOT-1-059", "AOT-1-060", "AOT-1-061",
        "AOT-1-062", "AOT-1-063", "AOT-1-064", "AOT-1-065", "AOT-1-066", "AOT-1-067",
        "AOT-2-016", "AOT-2-017", "AOT-2-018", "AOT-2-019", "AOT-2-025", "AOT-2-030",
        "AOT-2-050", "AOT-2-051", "AOT-2-054", "AOT-2-055", "AOT-2-056", "AOT-2-057",
        "AOT-2-058", "AOT-2-059", "AOT-2-060", "AOT-2-061",
    ],
    "Food": ["AOT-1-080", "AOT-1-081", "AOT-1-082", "AOT-2-062", "AOT-2-065"],
    "Nine Titans": ["AOT-2-013", "AOT-2-022", "AOT-2-025", "AOT-2-026", "AOT-2-027", "AOT-2-028", "AOT-2-029", "AOT-2-056", "AOT-2-058", "AOT-2-060", "AOT-2-069", "AOT-2-072"],
};

function installPrintedKeywords(card: Card): void {
    // Only standalone printed keywords are permanent. Effects grant the rest.
    const text = (card.abilityText ?? "").split(/\r?\n/).map(line => line.trim().match(/^\[[^\]]+\]/)?.[0] ?? "").join(" ");
    if (text.includes("[Impact (")) {
        const n = Number(text.match(/\[Impact \((\d+)\)/)?.[1] ?? 1);
        card.numericModifiers.set(Modifier.Impact, n);
    }
    if (text.includes("[Damage (")) {
        const n = Number(text.match(/\[Damage \((\d+)\)/)?.[1] ?? 1);
        card.numericModifiers.set(Modifier.Damage, n);
    }
    if (text.includes("[Nullify Impact]")) card.booleanModifiers.add(Modifier.NullifyImpact);
    if (text.includes("[Double Block]")) card.booleanModifiers.add(Modifier.DoubleBlock);
    if (text.includes("[Double Attack]")) card.booleanModifiers.add(Modifier.DoubleAttack);
    if (text.includes("[Step]")) card.booleanModifiers.add(Modifier.Step);
    if (text.includes("[Snipe]")) card.booleanModifiers.add(Modifier.Snipe);
    if (card.id === "AOT-1-057" || card.id === "AOT-1-113" || card.id === "AOT-2-013" || card.id === "AOT-2-029" || card.id === "AOT-2-069")
        card.frontLineCapacityReduction = 1;
    if (card.id === "AOT-1-113" || card.id === "AOT-2-029")
        card.cannotPlayToEnergyLine = true;
}

const BASE_BP_OVERRIDES: Record<string, number> = {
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

export function applyAttackOnTitanScript(card: Card): Card {
    if (!card.id.startsWith("AOT-")) return card;
    if (card.baseBp === undefined && BASE_BP_OVERRIDES[card.id] !== undefined) {
        card.baseBp = BASE_BP_OVERRIDES[card.id];
    }
    for (const [trait, ids] of Object.entries(affinityIds)) {
        if (ids.includes(card.id)) card.traits = [...new Set([...(card.traits ?? []), trait])];
    }
    card.implemented = true;
    installPrintedKeywords(card);
    const abilities = [...(scripts[card.id] ?? [])];
    if (card.trigger) {
        if (card.id === "AOT-1-009" || card.id === "AOT-1-021")
            abilities.push(A.onTrigger([opponent({ types: ["Character"], bp: { max: 3500 } }), A.bounce]));
        else if (card.id === "AOT-1-056" || card.id === "AOT-1-063")
            abilities.push(A.onTrigger([{ do: "playFromHand", filter: { colors: ["Green"], types: ["Character"], energy: { max: 2 }, ap: { max: 1 } }, min: 1, max: 1, line: "field", active: true }]));
        else if (card.id === "AOT-1-088" || card.id === "AOT-1-098")
            abilities.push(A.onTrigger([opponent({ types: ["Character"], bp: { max: 2500 } }), A.sideline]));
        else if (card.id === "AOT-2-008" || card.id === "AOT-2-031")
            abilities.push(A.onTrigger([opponent({ types: ["Character"] }), A.rest, A.act(SELECTED, { action: "stayStuck" })]));
        else if (card.trigger === "color")
            abilities.push(A.onTrigger([opponent({ types: ["Character"], bp: { max: 3500 } }), A.bounce]));
        else if (SHARED_TRIGGERS[card.trigger])
            abilities.push(SHARED_TRIGGERS[card.trigger]!);
    }
    card.abilities = abilities;
    if (card.id === "AOT-2-026") {
        card.abilities.push({
            condition: { condition: "and", all: [hasName("Eren"), hasName("Zeke")] },
            mods: [{ mod: "keyword", target: SELF, k: "frontEnergy", v: true }],
        });
    }
    if (card.id === "AOT-2-059")
        card.aliases = ["Reiner Braun", "Bertholdt Hoover", "Annie Leonhart"];
    if (card.id === "AOT-1-053")
        card.raidTargetDiscount = {
            sourceTraits: ["Marleyan Warrior"],
            energy: 1,
            fromHand: true,
            targetLine: "frontLine",
        };
    if (card.id === "AOT-2-067") card.raidOnly = true;
    if (card.id === "AOT-2-068")
        card.raidTargetDiscount = {
            sourceNames: ["Armin Arlelt (Colossal Titan)"],
            energy: 2,
        };
    if (card.id === "AOT-1-108")
        card.playCondition = A.countCond({ side: "self", zones: ["area"], filter: affinity("104th Cadet Corps") }, ">=", 5);
    if (card.id === "AOT-1-067")
        card.playCondition = { condition: "eventUnused" };
    if (card.id === "AOT-2-031")
        card.playCondition = nameContains("Jaeger");
    if (card.id === "AOT-2-034")
        card.playCondition = {
            condition: "and",
            all: [
                nameContains("Eren"),
                nameContains("Zeke"),
                A.countCond({ side: "self", zones: ["hand"] }, ">=", 3),
            ],
        };
    const raid = card.abilityText?.match(/\[Raid\]\s*<([^>]+)>/);
    if (raid) {
        card.raid = true;
        card.raidTargetFilter = { names: [raid[1]], types: ["Character"] };
    }
    if (card.id === "AOT-1-011" || card.id === "AOT-1-014" || card.id === "AOT-1-022" || card.id === "AOT-1-038" ||
        card.id === "AOT-1-048" || card.id === "AOT-1-053" || card.id === "AOT-1-057" || card.id === "AOT-1-061" ||
        card.id === "AOT-1-089" || card.id === "AOT-1-092" || card.id === "AOT-1-093" || card.id === "AOT-1-094" ||
        card.id === "AOT-1-107" || card.id === "AOT-1-110" || card.id === "AOT-2-013" || card.id === "AOT-2-019" ||
        card.id === "AOT-2-022" || card.id === "AOT-2-025" || card.id === "AOT-2-053" || card.id === "AOT-2-056" ||
        card.id === "AOT-2-058" || card.id === "AOT-2-060" || card.id === "AOT-2-067" || card.id === "AOT-2-069" ||
        card.id === "AOT-2-072")
        card.raid = true;
    return card;
}

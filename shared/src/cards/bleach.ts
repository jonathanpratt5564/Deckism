import type {
    Ability,
    CardFilter,
    Condition,
    Cost,
    Step,
    TargetRef,
    Value,
    KeywordName,
    Duration,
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
    rest,
    sideline,
    sidelineSelf,
    ownField,
    ownFront,
    oppFront,
    oppField,
    may,
    ifThen,
    ifDid,
    mode,
    chooseOne,
    onPlay,
    whenAttacking,
    whenSidelined,
    mainAbility,
    drawCards: draw,
    discardFromHand: drop,
    drawThenDiscard: loot,
    selfOnFrontLine: front,
    countCond,
    selfKeyword,
    selfBp,
    lookAt,
    and,
    or,
    haveOnArea: has,
} = A;
const ich = "Ichigo Kurosaki",
    ren = "Renji Abarai",
    ruk = "Rukia Kuchiki",
    bya = "Byakuya Kuchiki",
    yw = "Yhwach",
    ken = "Kenpachi Zaraki",
    tos = "Toshiro Hitsugaya",
    yam = "Shigekuni Genryusai Yamamoto",
    nem = "Nemu Kurotsuchi";
const names = (...names: string[]): CardFilter => ({ names });
const unit: CardFilter = { types: ["Character"] },
    other = { other: true },
    rested: CardFilter = { state: "rested" },
    ap1 = { ap: { min: 1, max: 1 } },
    ap2 = { ap: { min: 2 } };
const court = { traits: ["Thirteen Court Guard Squads"] },
    zero = { traits: ["Squad Zero"] },
    corpse = { traits: ["Kurotsuchi Corpse Unit"] },
    stern = { traits: ["Stern Ritters"] };
const purple: CardFilter = { ...unit, colors: ["Purple"] },
    blue: CardFilter = { ...unit, colors: ["Blue"], ...ap1 };
const count = (filter: CardFilter, n = 1): Condition =>
    countCond({ side: "self", zones: ["area"], filter }, ">=", n);
const opp = (filter: CardFilter, n = 1, line = false): Condition =>
    countCond({ side: "opponent", zones: [line ? "frontLine" : "area"], filter: { ...unit, ...filter } }, ">=", n);
const six = count({ ...court, ...other }, 6),
    hasRest = opp(rested),
    fewer = countCond({ side: "self", zones: ["hand"] }, "<", {
        count: { side: "opponent", zones: ["hand"] },
        times: 1,
    });
const saved = (key: string, times = 1, plus = 0): Value => ({
    count: { side: "self", zones: [], saved: key },
    times,
    plus,
});
const your: Condition = { condition: "activeTurn" },
    lost: Condition = { condition: "ownSidelined" },
    discarded: Condition = { condition: "discardedThisTurn" };
const tap: Cost = { cost: "restSelf" },
    discard: Cost = { cost: "discard" },
    sac: Cost = { cost: "sidelineSelf" },
    pay: Cost = { cost: "payAP" };
const main = (steps: Step[], costs: Cost[] = [], condition?: Condition): Ability =>
    mainAbility(costs, steps, { oncePerTurn: true, condition });
const bp = (n: Value = 1000, target: TargetRef = SELECTED, duration: Duration = "turn") =>
    act(target, { action: "bp", n, duration });
const key = (
    k: KeywordName,
    target: TargetRef = SELF,
    v: number | boolean = k === "impact" ? 1 : true,
    duration: Duration = "turn",
) => act(target, { action: "keyword", k, v, duration });
const add = (k: "impact" | "damage") => act(SELECTED, { action: "keyword", k, v: 1, add: true, duration: "turn" });
const ap: Step = { do: "apActivate", n: 1, choose: true, min: 0 },
    final = onPlay([{ do: "apActivate", n: 2 }]);
const battery = main([A.selfEnergyGen, A.selfSidelineAtEndOfMain], [tap]);
const generator: Ability = { condition: A.selfIsActive, mods: [A.energyGen()] };
const colorCost = (condition?: Condition): Ability => ({
    zone: "hand",
    condition,
    mods: [{ mod: "costReduction", n: 1 }],
});
const recover = (filter: CardFilter, min = 0): Step => ({
    do: "recover",
    filter,
    min,
    max: 1,
    from: "sideline",
    to: "hand",
    prompt: "Recover a card",
});
const mill = (n: number): Step => ({ do: "mill", n });
const top = (n: number): Step => ({ do: "look", n, pick: { max: 1, to: "sideline" }, rest: "top" });
const hand = (filter: CardFilter, active = false, min = 0): Step => ({
    do: "playFromHand",
    clearFullLine: true,
    line: "field",
    chooseLine: true,
    filter,
    min,
    max: 1,
    active,
});
const bin = (filter: CardFilter, active = false, min = 0): Step => ({
    do: "playFromSideline",
    clearFullLine: true,
    line: "field",
    chooseLine: true,
    filter,
    min,
    max: 1,
    active,
});
const bounce = act(SELECTED, { action: "toHand" });
const returnOne = onPlay([ownField({ ...other, energy: { max: 1 } }, 1), ifDid([bounce], [A.bounceSelf])]);
const boost = [ownField(other), bp()],
    tapBuff = mainAbility([tap], [ownField(other, 1), bp()]);
const kill = (max: Value, min = 1) => [oppFront({ bp: { max } }, min), sideline];
const remove = (condition: Condition) => onPlay([ifThen(condition, kill(5000), kill(3000))]);
const search = (n: number, filter: CardFilter) => onPlay([lookAt(n, filter), ifDid([drop()])]);
const weaken = (n: number) => [oppFront(), bp(-n)];
const cost = (n: number, filter?: CardFilter): Step => ({
    do: "recover",
    from: "sideline",
    to: "removal",
    min: n,
    max: n,
    filter,
    prompt: "Move cards to removal",
});
const optional = (n: number, then: Step[], filter?: CardFilter) =>
    may("Move " + n + " to removal?", [], [cost(n, filter), ifThen({ condition: "selectedAtLeast", n }, then)]);
const spend = (n: number, then: Step[]): Step[] => [cost(n), ifThen({ condition: "selectedAtLeast", n }, then)];
const yhwach = (max: number) =>
    onPlay([
        chooseOne(
            mode("Remove the top Raid card", [
                oppFront({ isRaided: true }),
                act(SELECTED, { action: "uncoverRaid" }),
            ]),
            mode("Sideline a character", kill(max, 0)),
        ),
    ]);
const damage = key("damage", SELF, 2),
    drawOnWin: Ability = { timing: "whenAttacksAndWins", steps: [draw()] };
const selfBoost = (n = 1000) => bp(n, SELF);
const green: CardFilter = { ...unit, ...ap1, colors: ["Green"], energy: { max: 2 } };
const hold = act(SELECTED, { action: "holdThroughAttack" });
const guard = ownField(court);
const first: Record<number, Ability[]> = {
    3: [
        {
            mods: [
                selfBp({
                    count: { side: "opponent", zones: ["frontLine"], filter: { ...unit, ...rested } },
                    times: 1000,
                }),
            ],
        },
    ],
    4: [main([oppFront({ bp: { max: 3000 } }), rest], [], front)],
    5: [mainAbility([tap], [oppFront({}, 1), rest], { condition: front })],
    6: [
        { condition: hasRest, mods: [A.playsActive] },
        whenAttacking([oppField(rested), act(SELECTED, { action: "stayStuck" })]),
    ],
    7: [colorCost(A.opponentHasColor("Purple", "Green"))],
    10: [generator],
    11: [mainAbility([discard], [damage, { do: "grantAbility", ability: drawOnWin }])],
    13: [onPlay([oppFront({ bp: { max: 3500 } }), rest])],
    14: [onPlay([oppFront(rested), sideline], { condition: your })],
    15: [onPlay([draw()], { condition: hasRest })],
    16: [battery],
    17: [returnOne],
    19: [{ condition: opp({ bp: { min: 4000 } }, 2), mods: [selfBp(500)] }],
    20: [
        {
            timing: "attackPhaseEnd",
            turn: "self",
            condition: and(front, { condition: "triggerActivatedThisTurn", side: "opponent" }),
            steps: loot(2),
        },
        onPlay([A.opponentDiscards()], { condition: fewer }),
    ],
    22: [onPlay([{ do: "judgeOpponentTop" }])],
    23: [yhwach(2000)],
    24: [
        {
            turn: "self",
            condition: { condition: "sidelinedCount", n: 2 },
            mods: [selfBp(1000), selfKeyword("damage", 2)],
        },
        yhwach(3000),
    ],
    25: [
        {
            timing: "whenBlocking",
            steps: [ifThen({ condition: "attackerRaided" }, [selfBoost()], [selfBoost(-1000)])],
        },
    ],
    26: [{ mods: [selfKeyword("universalRaidBase")] }],
    27: [onPlay([draw()], { condition: opp({ bp: { min: 4000 } }) })],
    28: [
        onPlay([lookAt(3, stern)]),
        mainAbility([tap], [ownField({}, 1), ifDid([sideline, { do: "repeatEntry" }])]),
    ],
    29: [final],
    30: [onPlay([oppFront({}, 1), rest])],
    31: [
        onPlay([
            oppFront(),
            rest,
            ifThen(has("\u00c4s N\u00f6dt"), [act(SELECTED, { action: "stayStuck" }), draw()]),
        ]),
    ],
    32: [onPlay([chooseOne(mode("Boost", [ownField(), bp()]), mode("Weaken", weaken(1000)))])],
    33: [remove(or(opp({ isRaided: true }), has(yw)))],
    34: [onPlay(loot())],
    35: [returnOne],
    36: [onPlay([mill(2)])],
    37: [generator],
    38: [onPlay([may("Mill three cards?", [], [ifThen(A.deckAtMost(2), [mill(3)], [mill(3), recover(purple)])])])],
    40: [onPlay([top(1)])],
    41: [
        onPlay([
            mill(2),
            {
                do: "select",
                side: "self",
                zones: ["sideline"],
                min: 0,
                max: { count: { side: "self", zones: ["sideline"] }, times: 1 },
                saveAs: "removed",
                prompt: "Choose any number to remove",
            },
            ifDid([{ do: "moveSaved", key: "removed", to: "removal" }, oppFront(), bp(saved("removed", -500))]),
        ]),
    ],
    42: [battery],
    44: [colorCost(A.opponentHasColor("Yellow", "Green"))],
    46: [main([mill(1), ifDid([ownField(other), bp(500)])], [], front)],
    47: [main([damage], [pay]), onPlay([optional(4, weaken(3000))])],
    49: [onPlay(weaken(500))],
    50: [
        onPlay([optional(2, [bp(-1000, A.allOppFront(unit))])]),
        main(spend(3, [key("impact")])),
        whenAttacking([optional(1, weaken(1000))]),
    ],
    52: [whenAttacking(loot())],
    53: [onPlay([draw(3), drop(2)]), main([ownField(), bp(500)], [discard])],
    54: [onPlay([A.opponentDiscards()])],
    55: [main([oppFront({ bp: { max: 3500 } }), { do: "markNextTurn" }], [pay], front)],
    56: [mainAbility([tap, sac], [recover(purple, 1)])],
    58: [tapBuff],
    59: [onPlay(boost)],
    60: [onPlay([{ do: "declareEnergy", n: 2 }])],
    61: [{ mods: [A.playsActive] }, mainAbility([tap], [{ do: "checkSquadTop" }])],
    62: [onPlay([ownField({}, 1), bp(), ap])],
    63: [onPlay([{ do: "splitLook", n: 5 }])],
    64: [remove(has(ich))],
    65: [
        { zone: "hand", condition: has(bya), mods: [{ mod: "apReduction", n: 1 }] },
        onPlay([...weaken(3000), ...weaken(1000)]),
    ],
    66: [final],
    68: [returnOne],
    69: [battery],
    70: [
        onPlay([
            lookAt(4, { ...court, ...unit, energy: { max: 4 } }),
            { do: "discountNextCardAp", n: 1, filter: { ...unit, energy: { max: 4 } } },
        ]),
    ],
    72: [onPlay([draw()])],
    73: [colorCost(A.opponentHasColor("Yellow", "Purple"))],
    75: [generator],
    76: [onPlay([ownField(names(ken)), activate])],
    77: [onPlay(boost)],
    78: [whenAttacking([guard, bp(500)])],
    79: [main([act(SELF, { action: "energyGen", n: 2, duration: "turn" })], [discard])],
    80: [{ mods: [selfKeyword("bpReductionImmune")] }, { turn: "self", mods: [selfBp(1000)] }],
    81: [onPlay([ifThen(six, kill(4000, 0), kill(2000, 0))])],
    82: [whenAttacking(loot())],
    84: [{ condition: six, mods: [selfBp(500)] }],
    85: [
        onPlay([
            oppFront(),
            hold,
            ifThen(six, [
                act(
                    { ref: "all", side: "opponent", zones: ["energyLine"], filter: unit },
                    { action: "holdThroughAttack" },
                ),
            ]),
        ]),
    ],
    87: [onPlay([guard, add("impact")])],
    90: [whenAttacking([selfBoost()])],
    91: [
        {
            condition: { condition: "not", cond: count({ ...unit, ...other, onLine: "frontLine" }) },
            mods: [selfBp(1000)],
        },
    ],
    92: [{ mods: [selfKeyword("frontEnergy")] }, { turn: "self", mods: [selfKeyword("removeBattleLoser")] }],
    93: [
        onPlay([
            {
                do: "select",
                side: "self",
                zones: ["energyLine"],
                min: 0,
                max: 4,
                filter: court,
                prompt: "Move Court Guard cards to the front",
            },
            { do: "switchLines" },
        ]),
        whenAttacking([bp(2000, A.allOwnArea({ ...court, ...other }))]),
    ],
    94: [onPlay([draw()])],
    95: [onPlay([{ do: "look", n: 4, pick: { filter: court, max: 2, to: "hand" }, rest: "arrange" }])],
    96: [onPlay([oppFront({ bp: { max: 5000 } }, 1), ifThen(has(tos), [sideline], A.freeze)])],
    97: [onPlay([bp(1000, A.allOwnArea(court)), draw()])],
    98: [onPlay([optional(1, [draw(2)], unit)])],
    99: [remove(has(yam))],
    100: [final],
    103: [whenAttacking([selfBoost()])],
    104: [main(spend(4, [draw(), key("impact")]))],
    105: [onPlay(weaken(3000))],
    106: [onPlay([optional(3, [draw(2)])])],
    108: [mainAbility([tap, sac], loot(2))],
    109: [onPlay(loot(2))],
};

const bambies: CardFilter = { anyOf: [{ traits: ["Bambies"] }, names("Bambietta Basterbine")] };
const pair: Step[] = [
    {
        do: "select",
        side: "self",
        zones: ["frontLine"],
        filter: unit,
        min: 1,
        max: 1,
        saveAs: "front",
        prompt: "Choose a front character",
    },
    {
        do: "select",
        side: "self",
        zones: ["energyLine"],
        filter: { ...unit, canMoveToFront: true },
        min: 1,
        max: 1,
        saveAs: "back",
        prompt: "Choose an energy character",
    },
    act({ ref: "savedKeys", keys: ["front", "back"] }, { action: "swapChosenPair" }),
];
const byCharacter: Condition = { condition: "playedByCharacter" };
const fromIchigo = (steps: Step[]): Ability => ({ timing: "ichigoDiscard", zone: "sideline", steps });
const source: TargetRef = { ref: "saved", key: "ichigo" };
const twoFront = count({ ...ap2, ...unit, onLine: "frontLine" });
const nemu: CardFilter = { anyOf: [names(nem), corpse] },
    sacCorpse = [ownField(corpse, 1), sideline];
const distinct = (n: number) =>
    countCond({ side: "self", zones: ["removal"], filter: zero, distinctNames: true }, ">=", n);
const removeZero = (max: Value, min = 0): Step => ({
    do: "fromHand",
    min,
    max,
    filter: zero,
    to: "removal",
    saveAs: "zero",
    prompt: "Move Squad Zero cards to removal",
});
const zRange = (base: number) => saved("zero", 1000, base);
const heavy: Condition = { condition: "raidBaseEnergy", min: 4 };
const highBP: Ability = { mods: [selfKeyword("bpReductionImmune")] };
const afterDiscard: Ability = { turn: "self", condition: discarded, mods: [selfBp(500)] };
const second: Record<number, Ability[]> = {
    1: [main([ifThen(opp({ anyOf: [rested, { belowBase: true }] }, 1, true), [selfBoost()])])],
    2: [
        main(
            [
                chooseOne(mode("Swap", pair), mode("Boost", [selfBoost()]), {
                    ...mode("Both", [...pair, selfBoost()]),
                    condition: has(yw),
                }),
            ],
            [discard],
        ),
    ],
    3: [main([oppField({ bp: { min: 1500 } }, 1), bp(-1000)], [discard], front)],
    4: [onPlay([draw()], { condition: and(has(yw), fewer) })],
    5: [onPlay([oppFront(), rest], { condition: byCharacter })],
    6: [onPlay([draw()], { condition: byCharacter }), main([key("impact")], [pay])],
    7: [onPlay([bp(-500, A.allOppFront({ ...unit, bp: { min: 1000 } }))])],
    8: [onPlay(loot())],
    9: [
        onPlay([draw(2), drop(2)], {
            condition: count({ ...other, anyOf: [bambies, { traits: ["Zombie"] }] }, 3),
        }),
        main(
            [
                ownField({ excludeTraits: ["Zombie"] }, 1),
                ifDid([sideline, bin({ ...unit, colors: ["Yellow"], traits: ["Zombie"] }, true)]),
            ],
            [],
            front,
        ),
    ],
    10: [whenSidelined([oppFront({ bp: { max: 2000 } }), rest])],
    11: [
        onPlay([
            {
                do: "look",
                n: 3,
                publicReveal: true,
                pick: { to: "hand", max: 1, filter: bambies },
                rest: "sideline",
            },
            ifDid([drop()]),
        ]),
    ],
    12: [onPlay(kill({ count: { side: "self", zones: ["area"], filter: bambies }, times: 1000 }))],
    13: [
        fromIchigo([
            ownField(names(ich)),
            key("cannotBeChosenByCharacter", SELECTED, true, "untilNextTurn"),
            key("cannotBeChosenByTrigger", SELECTED, true, "untilNextTurn"),
        ]),
    ],
    14: [onPlay([ownField({ energy: { max: 2 } }), ifDid([bounce, ifDid([recover({ energy: { max: 2 } })])])])],
    15: [search(3, { ...unit, noTraits: true })],
    16: [onPlay(loot())],
    17: [main([key("cannotBeBlockedBy4000")], [discard])],
    18: [onPlay([oppFront({ bp: { max: 4000 } }), bounce]), main(loot(), [], front)],
    19: [
        onPlay([oppFront({ bp: { min: 2000 } }, 0, 2), bp(-1500)]),
        main([
            { do: "fromHand", min: 1, max: 1, filter: { nameIncludes: ["Zangetsu", "Getsuga"] }, to: "sideline" },
            ifDid([
                draw(),
                selfBoost(),
                { do: "grantAbility", ability: whenAttacking([may("Draw?", [], [draw()])]) },
            ]),
        ]),
    ],
    20: [returnOne],
    21: [fromIchigo([may("Avoid blockers with 3000 BP or less?", [], [key("cannotBeBlockedBy3000", source)])])],
    22: [battery],
    24: [
        { turn: "self", mods: [selfBp(500)] },
        onPlay([hand({ ...blue, noTraits: true, energy: { max: 1 } })], { condition: discarded }),
    ],
    26: [onPlay([ownField(ap2), add("impact")])],
    27: [
        {
            turn: "self",
            mods: [
                selfBp({ count: { side: "self", zones: ["frontLine"], filter: { ...unit, ...ap2 } }, times: 500 }),
            ],
        },
    ],
    28: [
        onPlay([may("Discard for AP?", [drop()], [ap])]),
        main([ifThen(count({ ...other, ...unit, ...ap2, onLine: "frontLine" }), [activateSelf])]),
    ],
    29: [generator],
    30: [
        onPlay([
            chooseOne(
                mode("Activate AP", [ifThen({ condition: "playedName", name: ruk }, [ap])]),
                mode("Discount Rukia", [{ do: "discountNextCardAp", filter: names(ruk), n: 1 }]),
            ),
        ]),
        whenAttacking([draw()]),
    ],
    32: [onPlay([lookAt(5, ap2)])],
    33: [onPlay([draw(), ifThen(twoFront, [may("Discard a card?", [], [drop()])], [drop()])])],
    34: [
        onPlay([oppFront(), rest, ifThen(and(your, twoFront), [act(SELECTED, { action: "holdWhileFront" })])], {
            condition: front,
        }),
    ],
    35: [main([ownField(corpse, 1), ifDid([sideline, lookAt(4, { anyOf: [nemu, names("Mayuri Kurotsuchi")] })])])],
    37: [
        onPlay([
            ownField(corpse),
            ifDid([
                { do: "rememberBp" },
                sideline,
                oppFront({ bp: { max: { rememberedBp: true } } }),
                sideline,
                draw(),
            ]),
        ]),
    ],
    38: [
        onPlay([ownField(nemu), bp(), key("impact", SELECTED)]),
        main([bin({ ...blue, ...nemu }, false, 1)], [], and(front, lost)),
    ],
    39: [whenSidelined([oppFront(), rest], { turn: "self", namedOnce: true })],
    40: [whenSidelined([draw()])],
    41: [{ turn: "self", condition: { condition: "sidelinedCount", n: 1, otherOwn: true }, mods: [selfBp(1000)] }],
    42: [whenSidelined([mill(2)])],
    43: [
        onPlay(
            [
                ifThen({ condition: "canPayAP" }, [
                    may("Pay 1 AP?", [{ do: "payAP" }], [bin(names("Kensei Muguruma & Rojuro Ohtoribashi"))]),
                ]),
            ],
            { namedOnce: true },
        ),
    ],
    44: [main(sacCorpse), main([bp(1000, A.allOwnArea({ ...unit, ...nemu }))], [tap], lost)],
    45: [
        onPlay([
            ownField(corpse, 1),
            ifDid([
                sideline,
                draw(),
                {
                    do: "deployFromZones",
                    clearFullLine: true,
                    zones: ["sideline"],
                    filter: { ...blue, ...nemu, energy: { max: { availableEnergy: true } } },
                    max: 2,
                    active: true,
                },
            ]),
        ]),
    ],
    46: [
        onPlay(kill(3500)),
        fromIchigo([
            may(
                "Place a card under your deck?",
                [{ do: "fromHand", min: 1, max: 1, to: "deckBottom" }],
                [key("doubleAttack", source)],
            ),
        ]),
    ],
    47: [onPlay([draw(2)]), fromIchigo([draw()])],
    48: [remove(has(ruk))],
    49: [final],
    50: [search(5, { ...unit, noTraits: true, raid: false })],
    51: [
        {
            condition: or(countCond({ side: "self", zones: ["removal"] }, ">=", 10), distinct(2)),
            mods: [selfKeyword("damage", 2)],
        },
        { condition: distinct(4), mods: [selfKeyword("impact", 1)] },
    ],
    52: [onPlay(loot())],
    53: [onPlay(weaken(1000))],
    54: [afterDiscard],
    55: [onPlay([A.rearrangeTop(1)])],
    57: [onPlay([removeZero({ count: { side: "self", zones: ["hand"] }, times: 1 }), ...kill(zRange(2500), 0)])],
    58: [onPlay([A.rearrangeTop(1)]), whenAttacking([removeZero(1), ifDid([selfBoost(2000)])])],
    60: [onPlay([{ do: "look", n: 4, rest: "top" }]), whenAttacking([{ do: "declareEnergy", n: 1 }])],
    61: [onPlay([removeZero(3), ...kill(zRange(3000)), draw(saved("zero"))])],
    62: [{ condition: count({ ...court, ...other }, 3), mods: [A.energyGen()] }],
    64: [
        mainAbility(
            [tap, sac],
            [
                ownField(names(ken)),
                ifDid([chooseOne(mode("Impact +1", [add("impact")]), mode("Damage +1", [add("damage")]))]),
            ],
        ),
    ],
    65: [
        { timing: "turnStart", steps: [{ do: "uncoverTop" }] },
        { mods: [selfKeyword("resistRestAndBounce")] },
        onPlay([draw(2)]),
    ],
    67: [
        highBP,
        { condition: heavy, mods: [selfKeyword("discardToUncover")] },
        onPlay([selfBoost(), damage], { condition: heavy }),
    ],
    68: [{ condition: six, mods: [selfBp(1500)] }],
    69: [onPlay([may("Discard a card?", [drop()], [recover(names(tos))])], { condition: six })],
    70: [
        onPlay([
            chooseOne(
                mode("Skip", []),
                {
                    ...mode("Sideline matching pair", [
                        {
                            do: "select",
                            side: "opponent",
                            zones: ["frontLine"],
                            filter: { ...unit, bp: { max: 2000 } },
                            sameBp: true,
                            min: 2,
                            max: 2,
                            prompt: "Choose two characters with the same BP",
                        },
                        sideline,
                    ]),
                    condition: front,
                },
                mode("Rest and activate", [oppFront({ bp: { min: 3000 } }), rest, activateSelf]),
            ),
        ]),
    ],
    71: [onPlay(loot())],
    72: [onPlay([hand(green)], { condition: has(tos) })],
    73: [
        remove(
            or(
                has(ken),
                countCond({ side: "self", zones: ["sideline"], filter: names("Yachiru Kusajishi") }, ">=", 1),
            ),
        ),
    ],
};
const extra: Record<number, Ability[]> = {
    1: [{ turn: "self", condition: discarded, mods: [selfBp(1000)] }],
    2: [search(3, names(ich, ren, ruk, bya))],
    3: [
        onPlay([
            chooseOne(
                mode("Boost", boost),
                mode("Boost and sideline", [
                    ownField(other),
                    bp(3000),
                    {
                        do: "grantAbility",
                        target: SELECTED,
                        ability: { timing: "endAttack", steps: [sidelineSelf] },
                    },
                ]),
            ),
        ]),
    ],
    4: [main([ownFront({ state: "active" }, 1), ifDid([rest, A.selfEnergyGen])], [tap])],
    5: [mainAbility([], [activateSelf], { condition: opp({ belowBase: true }, 1, true), namedOnce: true })],
    6: [onPlay([top(3)])],
    7: [search(3, court)],
    8: [
        colorCost(),
        highBP,
        { turn: "self", condition: opp({ bp: { min: 3500 } }, 1, true), mods: [selfBp(1000)] },
    ],
    9: [onPlay([draw()])],
    10: [onPlay([A.rearrangeTop(2)])],
    11: [
        { condition: { condition: "hasFaceDown" }, mods: [A.energyGen()] },
        onPlay([may("Store the top card?", [], [{ do: "attachTopFaceDown" }])]),
        mainAbility(
            [tap],
            [
                { do: "spendFieldUnder", n: 1, selfOnly: true, allowShort: true },
                ifDid([act(SELF, { action: "energyGen", n: 2, duration: "turn" })]),
            ],
        ),
    ],
};

const printed: Record<string, number> = {
    "1-003": 2000,
    "1-019": 3500,
    "1-024": 4000,
    "1-025": 3500,
    "1-053": 4000,
    "1-078": 3000,
    "1-080": 4000,
    "1-084": 3000,
    "1-090": 2500,
    "1-091": 2000,
    "1-103": 3000,
    "2-001": 3000,
    "2-002": 3000,
    "2-019": 4000,
    "2-024": 3500,
    "2-027": 2500,
    "2-041": 2000,
    "2-054": 3000,
    "2-058": 2000,
    "2-067": 4000,
    "2-068": 1500,
    "3-001": 3000,
    "3-008": 3000,
};
export function applyBleach(card: Card): Card {
    const match = /^BLC-([1234])-(\d{3})$/.exec(card.id);
    if (!match) return card;
    const set = Number(match[1]),
        n = Number(match[2]),
        id = card.id.slice(4);
    if (n < 1 || (set === 1 ? n === 51 || n > 109 : set === 2 ? n > 73 : set === 3 ? n > 11 : n !== 35))
        return card;
    if (printed[id]) card.baseBp = printed[id];
    const inRange = (min: number, max: number) => n >= min && n <= max;
    if (set === 1) {
        if (inRange(2, 27)) card.traits = stern.traits;
        if (inRange(44, 55) || inRange(67, 93) || inRange(105, 107)) card.traits = court.traits;
        if (inRange(56, 60)) card.traits = zero.traits;
    } else if (set === 2) {
        if (inRange(1, 4)) card.traits = stern.traits;
        if (n === 5) card.traits = [...court.traits, "Zombie"];
        if (n === 6) card.traits = [...stern.traits, "Zombie"];
        if (inRange(7, 11)) card.traits = [...stern.traits, "Bambies"];
        if (inRange(25, 38) || inRange(52, 54) || inRange(62, 72)) card.traits = court.traits;
        if (inRange(39, 42)) card.traits = ["Arrancars", ...corpse.traits];
        if (n === 43) card.traits = [...court.traits, ...corpse.traits];
        if (n === 44) card.traits = corpse.traits;
        if (inRange(55, 60)) card.traits = zero.traits;
    } else if (set === 3) {
        if ([2, 3, 5, 6, 7, 8, 9, 10].includes(n)) card.traits = court.traits;
        if (n === 11) card.traits = [...court.traits, "The Soul King's Right Arm"];
    } else card.traits = ["Arrancars"];
    if (id === "1-091") card.aliases = [yam];
    if (id === "1-081") card.cannotPlayToEnergyLine = card.cannotMoveToEnergyLine = true;
    const text = card.abilityText ?? "";
    const raid = text.match(/^\[Raid\] <([^>]+)>/m);
    if (raid) {
        card.raid = true;
        card.raidTarget = raid[1];
    }
    if (/^\[Nullify Impact\]/m.test(text)) card.booleanModifiers.add(Modifier.NullifyImpact);
    if (/^\[Step\]/m.test(text)) card.booleanModifiers.add(Modifier.Step);
    if (/^\[Double Block\]/m.test(text)) card.booleanModifiers.add(Modifier.DoubleBlock);
    if (/^\[Double Attack\]/m.test(text)) card.booleanModifiers.add(Modifier.DoubleAttack);
    if (/^\[Impact \(1\)\]/m.test(text)) card.numericModifiers.set(Modifier.Impact, 1);
    if (/^\[Damage \(2\)\]/m.test(text)) card.numericModifiers.set(Modifier.Damage, 2);
    const abilities = [...((set === 1 ? first : set === 2 ? second : set === 3 ? extra : {})[n] ?? [])];

    if (card.trigger === "color") {
        const trigger: Step[] =
            card.color === "Yellow"
                ? [oppFront({}, 1), ...A.freeze]
                : card.color === "Blue"
                  ? [oppFront({ bp: { max: 3500 } }, 1), bounce]
                  : card.color === "Green"
                    ? [hand(green, true, 1)]
                    : [
                          {
                              do: "select",
                              side: "self",
                              zones: ["sideline"],
                              filter: { ...purple, ...ap1, energy: { max: 2 } },
                              min: 1,
                              max: 1,
                              prompt: "Play a purple character",
                          },
                          ifDid([
                              { do: "clearSlot", line: "frontLine" },
                              act(SELECTED, { action: "playRested", line: "frontLine", active: true }),
                          ]),
                      ];
        abilities.push(A.onTrigger(trigger));
    } else if (card.trigger && SHARED_TRIGGERS[card.trigger]) abilities.push(SHARED_TRIGGERS[card.trigger]!);
    card.abilities = abilities;
    card.implemented = true;
    return card;
}

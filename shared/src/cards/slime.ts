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
const rim = "Rimuru",
    di = "Diablo",
    mi = "Milim",
    hi = "Hinata",
    lu = "Luminus";
const names = (...names: string[]): CardFilter => ({ names });
const unit: CardFilter = { types: ["Character"] },
    event: CardFilter = { types: ["Event"] },
    other = { other: true },
    notRim = { excludeNames: [rim] };
const kij: CardFilter = { traits: ["Kijin"] },
    lord: CardFilter = { traits: ["Demon Lord"] },
    reborn: CardFilter = { traits: ["Team Reborn"] };
const kFront = { ...kij, onLine: "frontLine" as const },
    kOther = { ...kFront, ...other };
const ap1 = { ap: { min: 1, max: 1 } },
    green = (max: number): CardFilter => ({ ...unit, ...ap1, colors: ["Green"], energy: { max } });
const count = (filter: CardFilter, n: number, bin = false): Condition =>
    countCond({ side: "self", zones: [bin ? "sideline" : "area"], filter }, ">=", n);
const scale = (filter: CardFilter, times = 1): Value => ({
    count: { side: "self", zones: ["area"], filter },
    times,
});
const big: CardFilter = { ...unit, originalBp: { min: 4000 } },
    strong = (n: number) => count(big, n, true),
    events = (n: number) => count(event, n, true);
const either = or(strong(4), events(4)),
    hasRim = has(rim),
    used = A.playedEventThisTurn;
const abilityPlay: Condition = { condition: "playedFromAbility" },
    your: Condition = { condition: "activeTurn" },
    played: Condition = { condition: "playedThisTurn" };
const matches = (filter: CardFilter): Condition => ({ condition: "selectedMatches", filter });
const not = (cond: Condition): Condition => ({ condition: "not", cond });
const at = (n: number): Condition => ({ condition: "sourceBp", op: ">=", n });
const tap: Cost = { cost: "restSelf" },
    discard: Cost = { cost: "discard" },
    sac: Cost = { cost: "sidelineSelf" };
const main = (steps: Step[], costs: Cost[] = [], condition?: Condition): Ability =>
    mainAbility(costs, steps, { oncePerTurn: true, condition });
const bp = (n = 1000, target: TargetRef = SELECTED, duration: Duration = "turn") =>
    act(target, { action: "bp", n, duration });
const key = (
    k: KeywordName,
    target: TargetRef = SELF,
    v: number | boolean = k === "impact" ? 1 : true,
    duration: Duration = "turn",
) => act(target, { action: "keyword", k, v, duration });
const ap: Step = { do: "apActivate", n: 1, choose: true, min: 0 },
    final = onPlay([{ do: "apActivate", n: 2 }]);
const battery = main([A.selfEnergyGen, A.selfSidelineAtEndOfMain], [tap]);
const generator: Ability = { condition: A.selfIsActive, mods: [A.energyGen()] };
const cheap = (condition: Condition): Ability => ({
    zone: "hand",
    condition,
    mods: [{ mod: "apReduction", n: 1 }],
});
const colorCost = (condition: Condition): Ability => ({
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
    prompt: "Recover from your sideline",
});
const mill = (n: number, max = 1, filter?: CardFilter): Step => ({
    do: "look",
    n,
    pick: { max, to: "sideline", filter },
    rest: "top",
});
const hand = (filter: CardFilter, active = false, allowRaid = false): Step => ({
    do: "playFromHand",
    clearFullLine: true,
    line: "field",
    chooseLine: true,
    filter,
    min: 0,
    max: 1,
    active,
    allowRaid,
});
const bin = (filter: CardFilter, active = false, optionalRaid = false): Step => ({
    do: "playFromSideline",
    clearFullLine: true,
    line: "field",
    chooseLine: true,
    filter,
    min: 0,
    max: 1,
    active,
    optionalRaid,
});
const bounce = act(SELECTED, { action: "toHand" });
const returnOne = onPlay([ownField({ ...other, energy: { max: 1 } }, 1), ifDid([bounce], [A.bounceSelf])]);
const boost = [ownField(other), bp()],
    tapBuff = mainAbility([tap], [ownField(other, 1), bp()]);
const kill = (max: number, min = 1) => [oppFront({ bp: { max } }, min), sideline];
const removal = (name: string, min = 1) => ifThen(has(name), kill(5000, min), kill(3000, min));
const search = (n: number, filter: CardFilter) => onPlay([lookAt(n, filter), ifDid([drop()])]);
const pay = (...steps: Step[]) => ifThen({ condition: "canPayAP" }, [may("Pay 1 AP?", [{ do: "payAP" }], steps)]);
const win = (steps: Step[], oncePerTurn = false): Ability => ({
    timing: "whenAttacksAndWins",
    steps,
    oncePerTurn,
});
const optionalDraw = may("Draw a card?", [], [draw()]);
const impact: Ability = { condition: at(5000), mods: [selfKeyword("impact", 1)] };
const rimBuff = chooseOne(
    mode("Boost the front line", [bp(1000, A.allOwnArea({ ...unit, ...other, onLine: "frontLine" }))]),
    mode("Boost one", [ownField(other), bp(2000)]),
);
const site = [oppField({ types: ["Field"] }), sideline];
const blue: CardFilter = { ...unit, colors: ["Blue"] },
    blue4 = { ...blue, ...ap1, energy: { max: 4 } };
const weaken = [oppField({ bp: { min: 1500 } }), bp(-1000)];
const blank = act(SELECTED, { action: "loseBaseAbilities" });
const effect = (steps: Step[]) => onPlay(steps, { condition: abilityPlay });
const seriesOne: Record<number, Ability[]> = {
    2: [battery],
    4: [impact],
    5: [onPlay([draw(2)], { condition: hasRim })],
    6: [impact, onPlay([{ do: "grantAbility", ability: { condition: at(7000), mods: [selfKeyword("snipe")] } }])],
    7: [colorCost(A.opponentHasColor("Blue", "Green"))],
    8: [generator],
    11: [onPlay(loot())],
    12: [whenAttacking([draw(), ownField({ ...other, bp: { min: 3000 } }), bp(2000)])],
    13: [onPlay([rimBuff], { condition: front }), whenAttacking([rimBuff], { condition: front })],
    14: [onPlay(boost)],
    16: [onPlay([pay(hand({ ...unit, ...kij, ...ap1, colors: ["Yellow"], energy: { max: 3 } }))])],
    17: [search(3, kij)],
    18: [returnOne],
    19: [
        cheap(count(kij, 4)),
        onPlay([
            ownFront({ ...kij, ...other }, 0, 2),
            bp(500, SELECTED, "untilNextTurn"),
            key("cannotBeChosenByCharacter", SELECTED, true, "untilNextTurn"),
        ]),
    ],
    21: [
        {
            timing: "whenBlocking",
            steps: [ifThen({ condition: "attackerRaided" }, [bp(1000, SELF)], [bp(-1000, SELF)])],
        },
    ],
    22: [tapBuff],
    23: [
        onPlay([ownFront({ state: "active" }), ifDid([act(SELECTED, { action: "swapLine" }), activateSelf])], {
            condition: { condition: "selfIn", zone: "energyLine" },
        }),
    ],
    26: [onPlay([oppFront(), ...A.freeze])],
    27: [whenAttacking([oppFront({ bp: { max: scale({ ...kij, ...other, sameLine: true }, 1000) } }), rest])],
    28: [{ timing: "allyWins", turn: "self", oncePerTurn: true, steps: [draw()] }],
    29: [onPlay([recover(names(di)), { do: "discountNextCardAp", filter: names(di), n: 1 }])],
    30: [final],
    31: [onPlay([oppFront({}, 1), rest, ownField(names("Shuna")), activate])],
    32: [onPlay([ifThen(has(di), kill(5000), kill(2000)), ifThen(hasRim, [ownField(), bp()])])],
    33: [cheap(hasRim), onPlay([oppFront({ bp: { max: 4000 } }, 1), act(SELECTED, { action: "toRemoval" })])],
    34: [onPlay([ifThen(count(kFront, 3), kill(5000, 0), kill(3000, 0))])],
    35: [mainAbility([tap, sac], loot(2))],
    36: [battery],
    37: [tapBuff],
    38: [{ mods: [selfKeyword("cannotBeBlockedBy2000")] }],
    40: [onPlay(loot())],
    41: [onPlay(weaken)],
    42: [{ mods: [selfBp(-1000)] }, whenSidelined([ownField(), bp()])],
    43: [
        { mods: [A.playsActive] },
        { timing: "attackPhaseEnd", turn: "self", condition: played, steps: [sidelineSelf] },
        onPlay([oppFront({ bp: { max: 4000 } }), bounce]),
    ],
    44: [main([bp(500, SELF)], [], used)],
    45: [main([draw()], [tap], and(front, used))],
    46: [returnOne],
    47: [
        onPlay([
            chooseOne(
                mode("Search", [lookAt(4, { ...unit, energy: { min: 3 } })]),
                mode("Move a character", [ownField({ ...other, canMoveToFront: true }), { do: "switchLines" }]),
            ),
        ]),
    ],
    48: [colorCost(A.opponentHasColor("Yellow", "Green"))],
    49: [generator],
    51: [onPlay([A.rearrangeTop(2)], { condition: strong(2) })],
    52: [
        onPlay([
            ownField(notRim),
            { do: "grantAbility", target: SELECTED, ability: { timing: "whenUnblocked", steps: [draw()] } },
        ]),
        whenAttacking([ownField(notRim), activate], { oncePerTurn: true, condition: strong(4) }),
    ],
    53: [
        onPlay([
            ifThen(
                either,
                [
                    chooseOne(
                        mode("Return to hand", [recover(blue4)]),
                        mode("Play or Raid", [bin(blue4, true, true)]),
                    ),
                ],
                [recover(blue4)],
            ),
        ]),
    ],
    55: [main(weaken, [], front)],
    56: [
        { timing: "whenBlocked", condition: hasRim, steps: [draw()] },
        onPlay([oppField({ bp: { min: 2500 } }), bp(-2000, SELECTED, "untilNextTurn")]),
        main([key("damage", SELF, 2)], [{ cost: "payAP" }]),
    ],
    57: [search(4, { ...event, colors: ["Blue"] })],
    59: [
        main([bp(1000, SELF)], [], used),
        main([
            {
                do: "recover",
                from: "sideline",
                to: "removal",
                filter: event,
                min: 2,
                max: 2,
                prompt: "Remove two events",
            },
            ifThen({ condition: "selectedAtLeast", n: 2 }, [key("cannotBeBlockedBy4000")]),
        ]),
    ],
    60: [
        onPlay([key("cannotBeBlockedBy4000")], { condition: events(2) }),
        mainAbility([], [{ do: "playRaidBase", line: "field", active: true, bottom: true }], {
            condition: and(events(4), { condition: "sourceRaided" }),
        }),
    ],
    61: [mainAbility([tap, sac], [recover(blue, 1)])],
    62: [final],
    63: [
        onPlay([
            { do: "selectEitherCharacter" },
            blank,
            act(SELECTED, { action: "stripStack" }),
            ifThen(matches(names("Shizu")), [ap]),
        ]),
    ],
    64: [onPlay([bp(-1000, A.allOppFront({ ...unit, bp: { min: 1500 } })), draw()])],
    65: [onPlay([removal("Soei")])],
    66: [onPlay([oppFront({}, 1), rest])],
    67: [cheap(hasRim), onPlay([...kill(4000), ...loot()])],
    70: [effect([oppFront({ bp: { max: 3000 } }), rest])],
    71: [effect([bp(1000, SELF), key("mustBlockEach")])],
    72: [onPlay([ownField(other, 0, { if: abilityPlay, then: 2, else: 1 }), bp()])],
    73: [effect([draw()])],
    74: [{ turn: "self", condition: hasRim, mods: [selfBp(500)] }, effect([activateSelf, bp(500, SELF)])],
    76: [search(3, lord)],
    77: [whenSidelined([draw()])],
    78: [{ mods: [selfKeyword("cannotBeBlockedBy4000")] }],
    80: [colorCost(A.opponentHasColor("Yellow", "Blue"))],
    81: [generator],
    83: [{ condition: { condition: "energyAtLeast", n: 6 }, mods: [selfBp(1000)] }],
    84: [
        { condition: count({ ...lord, ...other }, 5), mods: [A.playsActive] },
        onPlay([bp(1000, SELF, "untilNextTurn")]),
    ],
    85: [
        onPlay([...site, key("snipe")]),
        whenAttacking([chooseOne(mode("Impact", [key("impact")]), mode("Damage 3", [key("damage", SELF, 3)]))]),
    ],
    86: [battery],
    87: [returnOne],
    88: [onPlay([hand(green(2))]), main([key("frontEnergy")], [discard])],
    89: [onPlay(loot())],
    90: [win([draw(2)], true)],
    91: [
        main(
            [
                ownField(other, 1),
                ifDid([
                    bounce,
                    hand({ ...unit, ...ap1, energy: { max: { availableEnergy: true } } }, false, true),
                ]),
            ],
            [],
            front,
        ),
    ],
    92: [onPlay([pay(draw(), hand(green(4), false, true))])],
    94: [
        {
            condition: not(count({ ...unit, ...other, onLine: "frontLine" }, 1)),
            mods: [selfBp(500), selfKeyword("doubleBlock")],
        },
    ],
    95: [
        mainAbility(
            [tap, discard],
            [
                { do: "look", n: 1, pick: { min: 1, max: 1, to: "hand" }, rest: "keep" },
                ifThen(matches(lord), [A.selfEnergyGen]),
            ],
        ),
    ],
    96: [final],
    97: [onPlay([chooseOne(mode("Sideline a site", site), mode("Sideline a character", [removal(mi, 0)]))])],
    98: [onPlay([removal(rim)])],
    99: [
        onPlay([
            {
                do: "playFromDeck",
                n: 3,
                filter: green(4),
                min: 0,
                max: 1,
                line: "field",
                rest: "bottom",
                choosePlacement: true,
            },
        ]),
    ],
    100: [onPlay([draw(4), drop(2)])],
    102: [whenSidelined([draw(2)])],
    103: [whenAttacking(loot())],
    104: [onPlay([oppFront({ bp: { max: 3000 } }), act(SELECTED, { action: "toDeckBottom" })])],
    106: [{ condition: strong(2), mods: [selfBp(1000)] }],
    107: [onPlay(kill(2000, 0), { condition: strong(2) })],
    108: [
        onPlay([{ do: "look", n: 6, pick: { filter: big, max: 1, to: "under" }, rest: "arrange" }]),
        mainAbility(
            [tap, { cost: "sidelineSelf", saveStackAs: "cave" }],
            [{ do: "moveSaved", key: "cave", to: "hand" }],
        ),
    ],
    109: [onPlay([ownField({}, 1), bp(2000), ap])],
};

const hinata = { ...names(hi), ...ap1, energy: { max: 2 } };
const revive = bin(hinata),
    sacrifice = [ownField(other, 1), sideline];
const oppRest: Step = {
    do: "select",
    side: "opponent",
    zones: ["frontLine"],
    filter: { ...unit, state: "active" },
    chooser: "opponent",
    min: 1,
    max: 1,
    prompt: "Rest an active character",
};
const removeBase: Step = { do: "removeRaidBaseFromSource" };
const searchFour: CardFilter = { anyOf: [names(rim), { ...unit, energy: { min: 4, max: 4 } }] };
const grantDraw = (timing: "whenBlocked" | "whenUnblocked"): Step => ({
    do: "grantAbility",
    ability: { timing, steps: [optionalDraw] },
});
const purple = (...modes: ReturnType<typeof mode>[]): Step => ({ do: "modes", modes, count: 1, allowAll: true });
const bouncePlay = (step: Step) => [ownField(other), ifDid([bounce, ifDid([step])])];
const seriesTwo: Record<number, Ability[]> = {
    1: [search(4, names(di, rim))],
    2: [
        main([
            chooseOne(
                mode("Activate", [ifThen(at(6000), [activateSelf])]),
                mode("Draw on attack", [
                    { do: "grantAbility", ability: whenAttacking([optionalDraw], { condition: at(6000) }) },
                ]),
            ),
        ]),
    ],
    3: [
        main(
            [
                chooseOne(
                    mode("Boost Diablo", [ownField(names(di), 1), bp(2000)]),
                    mode("Activate entry ability", [ownField(names(di), 1), { do: "activateSelectedOnPlay" }]),
                ),
            ],
            [],
            played,
        ),
    ],
    4: [mainAbility([tap], [ownField({ ...other, ...kij }, 1), bp(500)])],
    5: [{ turn: "self", condition: count({ ...other, ...kij }, 4), mods: [selfBp(1000)] }],
    6: [onPlay(loot())],
    7: [
        { turn: "self", condition: front, mods: [{ mod: "bp", target: A.allOwnArea(kij), n: 500 }] },
        onPlay([hand({ ...kij, ...ap1, energy: { max: scale(kOther) } })]),
    ],
    8: [{ mods: [selfKeyword("targetTaxCharacter")] }],
    10: [onPlay([draw()], { condition: count(kOther, 3) })],
    11: [
        onPlay([
            ownField({ ...other, ...kij, energy: { max: 2 } }),
            ifDid([bounce, { do: "discountNextCardAp", filter: kij, n: 1 }]),
        ]),
        whenAttacking([ownField({ ...other, ...kij }), bp(500)]),
    ],
    12: [
        onPlay([
            draw(),
            chooseOne(
                mode("Boost Kijin", [bp(1000, A.allOwnArea(kFront))]),
                mode("Boost Diablo", [ownField(names(di)), bp(3000, SELECTED, "untilNextTurn")]),
            ),
        ]),
    ],
    13: seriesOne[38],
    15: [onPlay([draw()]), whenAttacking([drop()])],
    17: [onPlay([mill(3)])],
    18: [
        main([ownField({ ...big, ...notRim }, 1), blank, draw()], [], front),
        main(
            [
                oppFront({ bp: { min: 1500 } }),
                bp(-1000),
                ifThen(strong(4), [
                    may(
                        "Discard to move a character?",
                        [drop()],
                        [
                            {
                                do: "select",
                                side: "self",
                                zones: ["energyLine"],
                                filter: { ...unit, canMoveToFront: true },
                                min: 0,
                                max: 1,
                                prompt: "Move to the front line",
                            },
                            ifDid([
                                { do: "clearSlot", line: "frontLine" },
                                act(SELECTED, { action: "toFrontLine" }),
                            ]),
                        ],
                    ),
                ]),
            ],
            [],
            front,
        ),
    ],
    19: [onPlay([activateSelf], { condition: either, namedOnce: true })],
    20: [onPlay([ownField(), key("cannotBeChosenByEvent", SELECTED, true, "untilNextTurn")])],
    21: [onPlay([draw()], { condition: events(2) })],
    22: [{ mods: [selfKeyword("cannotBlock")] }],
    23: [
        onPlay([
            ownFront({}, 1),
            bp(2000),
            ifThen(has("Soei"), [
                act(SELECTED, { action: "keyword", k: "impact", v: 1, add: true, duration: "turn" }),
            ]),
        ]),
    ],
    24: [onPlay([mill(2, 2), bin({ ...blue, originalBp: { max: 4000 }, energy: { max: 2 } })])],
    25: [
        { turn: "self", condition: front, mods: [selfKeyword("discardInsteadOfSideline")] },
        win([may("Draw and discard?", [], loot())]),
    ],
    27: [
        whenAttacking([
            purple(
                mode("Avoid large blockers", [key("cannotBeBlockedBy4000")]),
                mode("Avoid small blockers", [key("cannotBeBlockedBy3000")]),
            ),
        ]),
    ],
    28: [whenSidelined([draw()])],
    29: [
        mainAbility(
            [tap, sac],
            [
                {
                    do: "playFromHand",
                    clearFullLine: true,
                    chooseLine: true,
                    allowRaid: true,
                    suppressEntry: true,
                    filter: { ...unit, ...ap1, colors: ["Purple"], energy: { max: 3 } },
                    min: 1,
                    max: 1,
                    line: "field",
                    active: true,
                },
                ifDid([{ do: "opponentDeploy" }]),
            ],
        ),
    ],
    30: [
        onPlay(
            [
                purple(
                    mode("Draw and discard", loot(2)),
                    mode("Opponent sidelines", [A.opponentPicksOwnFront(1, "Sideline a character"), sideline]),
                    mode("Activate", [activateSelf]),
                ),
            ],
            { condition: hasRim },
        ),
    ],
    31: [onPlay([ownField(names(hi)), bp()])],
    32: [
        mainAbility(
            [],
            [
                ownFront({ ...names(hi), raid: true, isRaided: false }, 1),
                ifDid([activate, act(SELECTED, { action: "becomeRaidBase" }), { do: "activateSelectedOnPlay" }]),
            ],
        ),
    ],
    33: [whenAttacking([may("Draw and boost?", [], [draw(), bp(1000, SELF), removeBase])])],
    34: [
        onPlay([draw(), key("cannotBeChosenByTrigger")]),
        whenAttacking([
            may(
                "Rest a character and gain Impact?",
                [],
                [oppFront({ bp: { min: 4000 } }), rest, key("impact"), removeBase],
            ),
        ]),
    ],
    35: [
        { mods: [{ mod: "cannotAttack" }] },
        mainAbility([tap], [oppRest, rest], { condition: front }),
        whenSidelined([oppRest, rest]),
    ],
    36: [
        onPlay([
            purple(
                mode("Keep one on top", [{ do: "look", n: 4, pick: { to: "keepTop", max: 1 }, rest: "arrange" }]),
                mode("Check the top card", [
                    { do: "look", n: 1, pick: { to: "hand", filter: searchFour, max: 1 }, rest: "either" },
                ]),
            ),
        ]),
    ],
    37: [onPlay(loot())],
    38: [returnOne],
    39: [
        whenAttacking([
            purple(
                mode("Rimuru", [ifThen(hasRim, [bp(500, SELF)])]),
                mode("Gobta", [ifThen(has("Gobta"), [bp(500, SELF)])]),
            ),
        ]),
    ],
    40: [whenSidelined([hand({ ...ap1, colors: ["Purple"], ...names(hi, lu), energy: { max: 3 } })])],
    41: [onPlay(loot())],
    42: [onPlay([mill(1)])],
    43: [generator],
    44: [onPlay(loot(2)), main([{ do: "enableAllModes", next: false }], [discard], front)],
    46: [search(4, names(hi, lu))],
    47: [
        onPlay([ownField(other), ifDid([sideline, revive])]),
        main([draw(), ownField(), bp(), ...sacrifice], [], front),
    ],
    48: [
        win([revive]),
        onPlay([bp(1000, SELF), key("damage", SELF, 2)]),
        main([draw(), { do: "repeatEntry" }, ...sacrifice], [], front),
    ],
    49: [battery],
    51: [
        main([
            ifThen(hasRim, [
                purple(
                    mode("Draw if blocked", [grantDraw("whenBlocked")]),
                    mode("Draw if unblocked", [grantDraw("whenUnblocked")]),
                ),
            ]),
        ]),
    ],
    52: [{ turn: "opponent", condition: hasRim, mods: [selfBp(1000)] }],
    53: [
        whenAttacking(
            [
                purple(
                    mode("Play Team Reborn", [
                        may(
                            "Discard a card?",
                            [drop()],
                            [bin({ ...reborn, colors: ["Purple"], energy: { max: 1 } })],
                        ),
                    ]),
                    mode("Boost another", [ownField(other), bp(2000)]),
                    mode("Gain Impact", [bp(1000, SELF), key("impact")]),
                ),
            ],
            { condition: hasRim },
        ),
    ],
    55: [onPlay([purple(mode("Search", [lookAt(5, searchFour)]), mode("Draw", [ifThen(hasRim, [draw()])]))])],
    56: [final],
    57: [onPlay([{ do: "enableAllModes", next: true }, ap])],
    58: [
        onPlay([
            oppFront({ bp: { max: 5000 } }, 1),
            purple(mode("Remove base abilities", [blank]), mode("Sideline", [sideline])),
        ]),
    ],
    59: [onPlay([removal(hi)])],
    60: [
        onPlay([
            { do: "look", n: 5, pick: { to: "hand", filter: unit, max: 1, min: 1 }, rest: "arrange" },
            ifThen(matches(names(hi)), [ap]),
        ]),
    ],
    61: [onPlay([recover(unit), ifThen(has(lu), [draw()])])],
    64: [search(3, lord)],
    65: [onPlay([{ do: "atOpponentAttackEnd", effect: "return" }], { condition: not(abilityPlay) })],
    66: [
        { mods: [selfKeyword("cannotBounce")] },
        onPlay(
            [
                oppFront(),
                sideline,
                ifThen(your, [oppFront(), bounce, { do: "atOpponentAttackEnd", effect: "uncover" }]),
            ],
            { namedOnce: true },
        ),
    ],
    67: [onPlay([mill(2, 1, lord)])],
    68: [{ mods: [A.energyGen()] }, onPlay([draw()])],
    69: [search(4, { anyOf: [names(rim), { ...unit, noTraits: true }] })],
    70: [onPlay(bouncePlay(hand(green(4), true, true)))],
    71: [
        { mods: [selfKeyword("frontEnergy")] },
        onPlay([
            chooseOne(
                mode("Recover", [recover(green(4))]),
                mode("Sacrifice and play", [ownField(other, 1), ifDid([sideline, bin(green(4))])]),
            ),
        ]),
    ],
    72: [
        { mods: [A.playsActive] },
        mainAbility([tap], [draw()], { condition: { condition: "abilityDeployed" }, namedOnce: true }),
    ],
    73: [
        onPlay([
            ownField({ types: ["Character", "Field"] }, 1),
            act(SELECTED, { action: "energyGen", n: 2, duration: "turn" }),
            ifThen(has(mi), [ap]),
        ]),
    ],
};
const promoFilter: CardFilter = { colors: ["Purple"], energy: { max: 1 }, anyOf: [names(rim), reborn] };
const promos: Record<number, Ability[]> = {
    1: [onPlay(boost), main(boost, [discard])],
    2: [whenAttacking([{ do: "optionalMill", max: 2 }, ifThen(not(strong(4)), [drop()])])],
    3: [onPlay([chooseOne(mode("Extra energy", [A.selfEnergyGen]), mode("Front energy", [key("frontEnergy")]))])],
    4: [
        { zone: "hand", condition: not(count({}, 1)), mods: [{ mod: "costReduction", n: 2 }] },
        { mods: [selfBp(-2000)] },
        onPlay([mill(1)]),
    ],
    5: [onPlay([purple(mode("Recover", [recover(promoFilter)]), mode("Play", [hand(promoFilter)]))])],
    6: [
        { mods: [A.playsActive] },
        {
            condition: countCond({ side: "self", zones: ["area"], filter: lord, distinctNames: true }, ">=", 3),
            mods: [selfKeyword("frontEnergy")],
        },
        onPlay([
            key("sideliningImmune", SELF, true, "untilNextTurn"),
            key("bpReductionImmune", SELF, true, "untilNextTurn"),
        ]),
    ],
};
const printed: Record<string, number> = {
    "1-021": 3500,
    "1-042": 4000,
    "1-044": 2500,
    "1-059": 3000,
    "1-071": 4000,
    "1-074": 3000,
    "1-083": 3000,
    "1-084": 4000,
    "1-094": 4000,
    "1-106": 3000,
    "2-005": 3000,
    "2-007": 3500,
    "2-031": 2000,
    "2-033": 3000,
    "2-039": 3000,
    "2-047": 3000,
    "2-048": 4000,
    "2-052": 2000,
    "2-053": 4000,
    "P-004": 4000,
};
export function applySlime(card: Card): Card {
    const match = /^TSK-([12P])-(\d{3})$/.exec(card.id);
    if (!match) return card;
    const set = match[1],
        n = Number(match[2]),
        id = card.id.slice(4);
    const scripts = set === "1" ? seriesOne : set === "2" ? seriesTwo : promos;
    if (n < 1 || n > (set === "1" ? 109 : set === "2" ? 73 : 6)) return card;
    if (printed[id]) card.baseBp = printed[id];
    const inRange = (a: number, b: number) => n >= a && n <= b;
    if (
        set === "1"
            ? inRange(14, 27) || inRange(54, 60) || n === 74 || inRange(103, 104)
            : set === "2" && (inRange(4, 11) || inRange(19, 22))
    )
        card.traits = ["Kijin"];
    if (set === "1" ? inRange(75, 94) : set === "2" ? inRange(41, 48) || inRange(63, 71) : [3, 6].includes(n))
        card.traits = ["Demon Lord"];
    if ((set === "2" && inRange(49, 54)) || id === "P-005") card.traits = ["Team Reborn"];
    if (id === "1-035") card.cannotPlayToFrontLine = true;
    if (id === "1-092") card.aliases = [rim];
    if (id === "2-027") {
        card.aliases = ["Gobta", "Ranga"];
        card.raidTargetFilter = names("Gobta", "Ranga");
    }
    if (id === "2-058") card.playCondition = has("Shion");
    if (id === "2-073") card.playCondition = { condition: "eventUnused" };
    const text = card.abilityText ?? "";
    const raid = text.match(/^\[Raid\] <([^>]+)>/m);
    if (raid) {
        card.raid = true;
        card.raidTarget = raid[1];
    }
    if (/^\[Nullify Impact\]/m.test(text)) card.booleanModifiers.add(Modifier.NullifyImpact);
    if (/^\[Step\]/m.test(text)) card.booleanModifiers.add(Modifier.Step);
    if (/^\[Double Block\]/m.test(text)) card.booleanModifiers.add(Modifier.DoubleBlock);
    if (/^\[Impact \(1\)\]/m.test(text)) card.numericModifiers.set(Modifier.Impact, 1);
    if (/^\[Damage \(2\)\]/m.test(text)) card.numericModifiers.set(Modifier.Damage, 2);
    const abilities = [...(scripts[n] ?? [])];
    if (card.trigger === "color") {
        const trigger: Step[] =
            card.color === "Yellow"
                ? [oppFront({}, 1), ...A.freeze]
                : card.color === "Blue"
                  ? [oppFront({ bp: { max: 3500 } }, 1), bounce]
                  : card.color === "Green"
                    ? [
                          {
                              do: "playFromHand",
                              clearFullLine: true,
                              filter: green(2),
                              min: 1,
                              max: 1,
                              line: "field",
                              chooseLine: true,
                              active: true,
                          },
                      ]
                    : [
                          {
                              do: "select",
                              side: "self",
                              zones: ["sideline"],
                              filter: { ...green(2), colors: ["Purple"] },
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

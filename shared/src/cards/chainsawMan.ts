import type { Ability, CardFilter, Condition, Cost, KeywordName, Step, TargetRef } from "../abilityTypes.js";
import { Modifier, type Card } from "../card.js";
import * as A from "../abilityShortcuts.js";
import { SHARED_TRIGGERS } from "../triggers.js";

const {
    SELF,
    SELECTED,
    act,
    activate,
    activateSelf,
    sideline,
    ownField,
    oppFront,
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
    haveOnArea: has,
    sidelineSelf,
} = A;
const den = "Denji",
    rez = "Reze",
    mak = "Makima",
    aki = "Aki Hayakawa",
    him = "Himeno",
    date = "A Movie Date";
const names = (...names: string[]): CardFilter => ({ names });
const unit: CardFilter = { types: ["Character"] },
    other = { other: true };
const event: CardFilter = { types: ["Event"], notTriggers: ["special", "final"] };
const matches = (filter: CardFilter): Condition => ({ condition: "selectedMatches", filter });
const not = (cond: Condition): Condition => ({ condition: "not", cond });
const events = (n: number): Condition => ({ condition: "eventsUsed", n });
const clear = (min: number, excludeNames?: string[]): Condition =>
    countCond(
        {
            side: "self",
            zones: ["area", "sideline"],
            filter: excludeNames ? { bp: { min }, excludeNames } : { originalBp: { min } },
        },
        "==",
        0,
    );
const lost: Condition = { condition: "sidelinedName", name: den },
    under: Condition = { condition: "hasFaceDown" };
const turn: Condition = { condition: "activeTurn" };
const tap: Cost = { cost: "restSelf" },
    discard: Cost = { cost: "discard" };
const main = (steps: Step[], costs: Cost[] = [], condition?: Condition): Ability =>
    mainAbility(costs, steps, { oncePerTurn: true, condition });
const bp = (n = 1000, target: TargetRef = SELECTED) => act(target, { action: "bp", n, duration: "turn" });
const key = (k: KeywordName, target: TargetRef = SELF) =>
    act(target, { action: "keyword", k, v: k === "impact" ? 1 : true, duration: "turn" });
const ap: Step = { do: "apActivate", n: 1 },
    final = onPlay([{ do: "apActivate", n: 2, choose: true, min: 0 }]);
const battery = main([A.selfEnergyGen, A.selfSidelineAtEndOfMain], [tap]);
const generator: Ability = { condition: A.selfIsActive, mods: [A.energyGen()] };
const cheap: Ability = {
    zone: "hand",
    condition: not(countCond({ side: "self", zones: ["area"] }, ">=", 1)),
    mods: [{ mod: "costReduction", n: 2 }],
};
const recover = (filter: CardFilter, min = 0): Step => ({
    do: "recover",
    filter,
    min,
    max: 1,
    from: "sideline",
    to: "hand",
    prompt: "Recover from your sideline",
});
const mill = (n: number, max = 1): Step => ({ do: "look", n, pick: { max, to: "sideline" }, rest: "top" });
const bounce = onPlay([
    ownField({ ...other, energy: { max: 1 } }, 1),
    ifDid([act(SELECTED, { action: "toHand" })], [A.bounceSelf]),
]);
const buff = onPlay([ownField(other), bp()]);
const sacrifice = (...steps: Step[]): Step[] => [ownField(other), ifDid([sideline, ...steps])];
const weaken = mode("-1000 BP", [oppFront(), bp(-1000)]);
const kill = (max: number): Step[] => [oppFront({ bp: { max } }, 1), sideline];
const removal = (name: string) => onPlay([ifThen(has(name), kill(5000), kill(3000))]);
const family = names(aki, den, "Power");
const spend = (onFront = false): Step => ({
    do: "spendFieldUnder",
    n: 1,
    optional: true,
    host: { ...names(aki), onLine: onFront ? "frontLine" : undefined },
});
const movable: CardFilter = { ...unit, canMoveToFront: true };
const clearFront: Step = { do: "clearSlot", line: "frontLine" };
const place = (line: "frontLine" | "energyLine", active = false): Step[] => [
    { do: "clearSlot", line },
    act(SELECTED, { action: "playRested", line, active }),
];
const revive: Step = { do: "reviveAndAttach" };
const energy = (filter: CardFilter = {}, min = 1): Step => ({
    do: "select",
    side: "self",
    zones: ["energyLine"],
    filter,
    min,
    max: 1,
    prompt: "Choose an energy line card",
});
const unblocked: Ability = { timing: "whenUnblocked", steps: [{ do: "may", prompt: "Draw one card?", then: [draw()] }] };
const beam = (...steps: Step[]) => mainAbility([tap, { cost: "sidelineSelf" }], [ownField(names(den)), ...steps]);
const scripts: Record<number, Ability[]> = {
    2: [
        {
            condition: countCond(
                { side: "self", zones: ["area"], filter: { ...names(rez), sameLine: true } },
                ">=",
                1,
            ),
            mods: [selfBp(1000), selfKeyword("nullifyImpact")],
        },
    ],
    3: [battery],
    4: [cheap, onPlay(loot())],
    5: [generator],
    6: [
        whenSidelined([
            ifThen(
                { condition: "sidelinedByOwnAbility" },
                [chooseOne(mode("Draw", [draw()]), mode("Search", [lookAt(4, names(rez, den))]))],
                [draw()],
            ),
        ]),
    ],
    7: [{ ...main([activateSelf], [], and(has(mak), events(2))), namedOnce: true }],
    8: [
        onPlay([
            lookAt(3, unit),
            ifDid([
                ifThen(
                    matches(names(mak)),
                    [drop(), ownField(other), bp()],
                    [ifThen(matches(names(rez)), [drop(), oppFront({ bp: { min: 1500 } }), bp(-1000)], [drop()])],
                ),
            ]),
        ]),
    ],
    9: [bounce],
    10: [
        { turn: "self", condition: and(has(mak), events(1)), mods: [selfBp(1000)] },
        { turn: "self", condition: and(has(mak), events(2)), mods: [selfKeyword("cannotBeBlockedBy4000")] },
    ],
    11: [buff],
    12: [{ timing: "whenAttacksAndWins", steps: [drop()] }],
    13: [whenAttacking([bp(500, SELF)], { condition: has(den) })],
    14: [beam(bp(), key("impact", SELECTED))],
    15: [{ turn: "self", mods: [selfBp({ eventsUsed: true, times: 500 })] }],
    16: [
        { turn: "self", condition: lost, mods: [selfKeyword("damage", 2)] },
        onPlay(sacrifice(activateSelf, ap, bp(1000, SELF), key("impact")), { condition: clear(4000, [rez]) }),
    ],
    17: [
        onPlay([
            chooseOne(weaken, {
                ...mode("Sacrifice for -5000 BP", sacrifice(oppFront(), bp(-5000))),
                condition: and(turn, clear(4000, [rez])),
            }),
        ]),
        main([key("impact"), { do: "removeRaidBaseFromSource" }]),
    ],
    19: [mainAbility([tap], [ownField(other, 1), bp()])],
    20: [buff],
    21: [onPlay([mill(3)])],
    22: [main([ownField(other, 1), key("impact", SELECTED)], [], and(front, events(1)))],
    23: [main([recover(event, 1)], [], front), main([ownField(other, 1), bp()], [], and(front, events(1)))],
    24: [
        onPlay([
            { do: "discountNextCardAp", n: 1, filter: event },
            chooseOne(mode("Draw", [draw()]), mode("+2000 BP", [ownField(other), bp(2000)])),
        ]),
    ],
    26: [onPlay(loot())],
    27: [{ turn: "self", condition: lost, mods: [selfBp(1000)] }],
    28: [
        onPlay([
            {
                do: "select",
                side: "self",
                zones: ["hand"],
                prompt: "Choose a card to play",
                filter: {
                    colors: ["Purple"],
                    names: [rez, den, "Caf\u00e9 Crossroads"],
                    energy: { max: 2 },
                    ap: { min: 1, max: 1 },
                },
                min: 0,
                max: 1,
            },
            ifDid([
                ifThen(matches({ types: ["Field"] }), place("energyLine"), [
                    chooseOne(mode("Front line", place("frontLine")), mode("Energy line", place("energyLine"))),
                ]),
            ]),
        ]),
    ],
    29: [{ timing: "whenUnblocked", condition: lost, steps: [draw()] }],
    30: [
        onPlay(
            sacrifice(
                chooseOne(
                    mode("Draw and boost", [draw(), ownField(other), bp(2000)]),
                    mode("Draw two", [draw(2)]),
                ),
            ),
        ),
    ],
    31: [
        onPlay([
            draw(),
            chooseOne(weaken, { ...mode("Activate AP", [ap]), onceKey: "Reze AP", condition: and(turn, lost) }),
        ]),
    ],
    32: [onPlay([recover({ ...names(den, date), energy: { max: 3 } })], { condition: has(mak) })],
    33: [onPlay([lookAt(3, unit), ifDid([ifThen(not(matches(names(rez))), [drop()])])])],
    34: [final],
    35: [
        onPlay([
            lookAt(6, unit),
            ifThen(
                matches(names(mak)),
                [recover(names(date))],
                [ifThen(matches(names(rez)), [recover({ ...names(den), energy: { max: 1 } })])],
            ),
        ]),
    ],
    36: [final],
    37: [
        onPlay([
            chooseOne(
                mode("Boost and treat purple characters as events", [
                    ownField({}, 1),
                    bp(),
                    { do: "purpleEvents" },
                    ap,
                ]),
                { ...mode("Draw two and discard", [...loot(2), ifThen(events(2), [ap])]), onceKey: date },
            ),
        ]),
    ],
    38: [onPlay([ownField({}, 1), ifDid([sideline, ap, draw(2)])])],
    39: [removal(rez)],
    40: [onPlay([...kill(5000), ifThen(events(2), [ownField(), bp()])])],
    42: [{ mods: [A.playsActive] }, main([ownField(other, 0, 2), bp()], [], front)],
    44: [bounce],
    46: [
        { timing: "whenMoved", steps: [key("cannotBeBlockedBy4000"), { do: "grantAbility", ability: unblocked }] },
    ],
    47: [
        whenSidelined([
            chooseOne(mode("Draw two", [draw(2)]), {
                ...mode("Return active", [clearFront, act(SELF, { action: "playActiveToFront" })]),
                condition: not({ condition: "noFaceDownWhenSidelined" }),
            }),
        ]),
    ],
    48: [
        {
            timing: "endAttack",
            condition: under,
            steps: [
                activateSelf,
                key("impact"),
                { do: "spendFieldUnder", n: 1, selfOnly: true },
                ifThen(matches(names("Pochita")), [may("Play Pochita?", [], place("energyLine"))]),
            ],
        },
    ],
    49: [battery],
    50: [onPlay(loot())],
    51: [
        onPlay([
            mill(2, 2),
            {
                do: "select",
                side: "self",
                zones: ["area"],
                filter: { ...names(den), isRaided: false, noFaceDown: true },
                min: 0,
                max: 1,
                saveAs: "host",
                prompt: "Choose Denji",
            },
            ifDid([
                {
                    do: "select",
                    side: "self",
                    zones: ["sideline"],
                    filter: names("Pochita", "In Exchange, Show Me Your Dreams"),
                    min: 0,
                    max: 1,
                    saveAs: "base",
                    prompt: "Choose a card to place underneath",
                },
                { do: "attachSavedFaceDown", cardKey: "base", targetKey: "host" },
            ]),
        ]),
    ],
    53: [onPlay([lookAt(3, names(aki, him, mak)), ifDid([drop()])])],
    54: [
        onPlay([draw(), { do: "storeFromHand" }], { condition: has(him) }),
        whenAttacking([spend(true), ifDid([bp(1500, SELF)])]),
    ],
    55: [
        main(
            [
                chooseOne(
                    {
                        ...mode("Avoid small blockers", [ownField({}, 1), key("cannotBeBlockedBy3000", SELECTED)]),
                        onceKey: "Aki block",
                    },
                    { ...mode("Search or draw", [lookAt(3, family), ifDid([], [draw()])]), onceKey: "Aki search" },
                ),
            ],
            [discard],
            front,
        ),
    ],
    56: [
        { timing: "turnStart", condition: not(under), steps: [sidelineSelf] },
        whenAttacking([
            { do: "releaseStack", min: 1, max: 1, prompt: "Return a face-down card to hand", rest: "keep" },
            ifThen(and(has(him), not(under)), [key("snipe"), key("impact")]),
        ]),
        onPlay([
            bp(1000, SELF),
            { do: "attachTopFaceDown" },
            { do: "attachTopFaceDown" },
            { do: "attachTopFaceDown" },
        ]),
    ],
    57: [onPlay([mill(2)])],
    58: [whenSidelined([draw()])],
    59: [main([A.selfEnergyGen], [discard])],
    60: [onPlay([draw()], { condition: has(den) })],
    61: [
        { timing: "whenAttacksAndWins", steps: [draw()] },
        onPlay([bp(1000, SELF), key("mustBlockEach")], { condition: has(den) }),
    ],
    62: [beam({ do: "grantAbility", target: SELECTED, ability: { ...unblocked, timing: "whenAttacking" } })],
    63: [onPlay(loot())],
    64: [cheap],
    65: [main([energy(), activate], [tap])],
    66: [
        { timing: "endAttack", steps: [may("Sideline Himeno?", [], [sidelineSelf])] },
        {
            timing: "endPhaseStart",
            condition: front,
            steps: [
                {
                    do: "select",
                    side: "self",
                    zones: ["frontLine"],
                    filter: { ...unit, excludeNames: [him] },
                    min: 0,
                    max: 1,
                    saveAs: "front",
                    prompt: "Choose a character to swap",
                },
                ifDid([
                    {
                        do: "select",
                        side: "self",
                        zones: ["energyLine"],
                        filter: movable,
                        min: 1,
                        max: 1,
                        saveAs: "back",
                        prompt: "Choose a character to swap",
                    },
                    act({ ref: "savedKeys", keys: ["front", "back"] }, { action: "swapChosenPair" }),
                ]),
            ],
        },
        onPlay([draw()]),
        whenSidelined(
            [energy(movable, 0), ifDid([bp(2000), clearFront, act(SELECTED, { action: "toFrontLine" })])],
            { condition: clear(4500) },
        ),
    ],
    67: [onPlay([mill(1)]), mainAbility([tap], [sidelineSelf, revive])],
    68: [whenSidelined([chooseOne(mode("Decline", []), payment(unit, 2), payment({ types: ["Event"] }, 1))])],
    69: [generator],
    70: [
        main([energy(movable), act(SELECTED, { action: "swapLine" })], [], front),
        whenAttacking([ownField({ excludeNames: [mak] }, 1), sideline]),
    ],
    71: [mainAbility([tap], [A.rearrangeTop(1)])],
    72: [
        whenAttacking([recover({ ...names(aki), energy: { max: 2 } })], {
            condition: { condition: "movedByAbility" },
        }),
    ],
    73: [onPlay([lookAt(4, family)])],
    74: [final],
    75: [onPlay([ownField({}, 1), bp(2000), spend(), ifDid([ap, ownField(names(aki)), key("impact", SELECTED)])])],
    76: [
        onPlay([
            chooseOne(
                mode("Look and revive", [mill(2, 2), revive]),
                mode("Place under Denji", [
                    ownField({ ...names(den), noFaceDown: true }, 1),
                    ifDid([ifThen(matches({ isRaided: false }), [ap]), act(SELECTED, { action: "attachSource" })]),
                ]),
            ),
        ]),
    ],
    77: [onPlay([...kill(5000), spend()])],
    78: [
        onPlay([
            ifThen(
                A.or(
                    has("Hayakawa Family"),
                    countCond(
                        { side: "self", zones: ["area"], filter: { ...names(den), hasFaceDown: true } },
                        ">=",
                        1,
                    ),
                ),
                [draw(3)],
                [draw(2)],
            ),
        ]),
    ],
    79: [final],
    80: [removal(den)],
};

function payment(filter: CardFilter, n: number) {
    return {
        ...mode(n === 2 ? "Discard two characters" : "Discard an event", [
            { do: "fromHand", min: n, max: n, filter, to: "sideline", exact: true },
            A.bounceSelf,
        ]),
        condition: countCond({ side: "self", zones: ["hand"], filter }, ">=", n),
    };
}
const printed: Record<number, number> = {
    2: 1000,
    10: 3000,
    13: 3500,
    15: 2000,
    16: 4000,
    27: 3000,
    54: 2500,
    56: 4000,
    61: 4000,
};
export function applyChainsawMan(card: Card): Card {
    const n = Number(/^CSM-1-(\d{3})$/.exec(card.id)?.[1]);
    if (!n || n > 80) return card;
    if (printed[n]) card.baseBp = printed[n];
    if (n === 16 || n === 17) card.aliases = [rez];
    if (n === 47 || n === 48) card.aliases = [den];
    if (n === 67) {
        card.cannotPlayToFrontLine = true;
        card.canOnlyMoveToFrontLineByAbility = true;
    }
    if (n === 38 || n === 40 || n === 77) card.playCondition = has(n === 38 ? rez : n === 40 ? mak : aki);
    const text = card.abilityText ?? "";
    const raid = text.match(/^\[Raid\] <([^>]+)>/m);
    if (raid) {
        card.raid = true;
        card.raidTarget = raid[1];
    }
    if (/^\[Nullify Impact\]/m.test(text)) card.booleanModifiers.add(Modifier.NullifyImpact);
    if (/^\[Step\]/m.test(text)) card.booleanModifiers.add(Modifier.Step);
    const abilities = [...(scripts[n] ?? [])];
    if (card.trigger === "color")
        abilities.push(
            A.onTrigger(
                card.color === "Red"
                    ? kill(2500)
                    : [
                          {
                              do: "select",
                              side: "self",
                              zones: ["sideline"],
                              prompt: "Choose a character to play",
                              filter: { ...unit, colors: ["Purple"], energy: { max: 2 }, ap: { min: 1, max: 1 } },
                              min: 1,
                              max: 1,
                          },
                          ifDid(place("frontLine", true)),
                      ],
            ),
        );
    else if (card.trigger && SHARED_TRIGGERS[card.trigger]) abilities.push(SHARED_TRIGGERS[card.trigger]!);
    card.abilities = abilities;
    card.implemented = true;
    return card;
}

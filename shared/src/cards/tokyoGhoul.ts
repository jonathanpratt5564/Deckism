import type { Ability, CardFilter, Condition, CountSpec, KeywordName, Step } from "../abilityTypes";
import { Modifier, type Card } from "../card";
import {
    SELF, SELECTED, or, opponentPicksOwnFront, ownFront, rest, raidAbilities, may, whenAttacking, act, and, rearrangeTop, countCond, freeze, mode, recoverFromSideline, selfKeyword, selfOnFrontLine, activateSelf, activate, apActivate, bounce, bounceSelf, bpThisTurn, continuous, costReduction,
    costs, discardFromHand, drawCards, drawThenDiscard, energyGen, entersActive,
    grantKeywordThisTurn, haveOnArea, ifDid, ifThen, lifeIs, lookAt, mainAbility,
    mill, onPlay, onTrigger, opponentHasColor, oppFront, ownField, selfBp,
    selfEnergyGen, selfIsActive, selfSidelineAtEndOfMain, sideline,
} from "../abilityShortcuts";

const temporaryEnergy = mainAbility([costs.restSelf], [selfEnergyGen, selfSidelineAtEndOfMain], { oncePerTurn: true });
const activeEnergy = continuous([energyGen()], { condition: selfIsActive });
const returnAlly = onPlay([
    ownField({ other: true, energy: { max: 1 } }, 1),
    ifDid([bounce], [bounceSelf]),
]);
const namedRemoval = (name: string) => onPlay([
    oppFront({ bp: { max: { if: haveOnArea(name), then: 5000, else: 3000 } } }, 1),
    sideline,
]);
const paidMain = (steps: Step[], front = false) =>
    mainAbility([{ cost: "payAP" }], steps, { oncePerTurn: true, condition: front ? selfOnFrontLine : undefined });
const refreshAP = onPlay([{ do: "modes", count: 1, modes: [0, 1, 2].map(n =>
    mode(`Activate ${n} AP`, [apActivate(n)])) }]);
const affinity = (trait: string): CountSpec => ({ side: "self", zones: ["area"], filter: { traits: [trait] } });
const ccg = affinity("CCG");
const mado = affinity("Mado Squad");
const distinctEnergy: CountSpec = { side: "self", zones: ["sideline"], distinctEnergy: true };
const inspectTop: Step = { do: "look", n: 1, pick: { max: 1, to: "sideline" }, rest: "keep" };
const purpleTrigger = onTrigger([
    { do: "select", side: "self", zones: ["sideline"], filter: { types: ["Character"], colors: ["Purple"], energy: { max: 2 }, ap: { min: 1, max: 1 } }, min: 1, max: 1, prompt: "Choose a purple character to play" },
    ifDid([{ do: "clearSlot", line: "frontLine" }, act(SELECTED, { action: "playActiveToFront" })]),
]);
const restKen = ownFront({ names: ["Ken Kaneki"], state: "active", energy: { max: 4 } }, 1);
const selfBuff = (n: number): Step => act(SELF, { action: "bp", n, duration: "turn" });
const keyword = (k: KeywordName, v: number | boolean = true): Step => act(SELF, { action: "keyword", k, v, duration: "turn" });
const stacked: Condition = { condition: "hasFaceDown" };
const unstackedKen = { names: ["Ken Kaneki"], noFaceDown: true };
const ccgEight = countCond(ccg, ">=", 8);
const remove = (filter: CardFilter, min: number, max = min): Step => ({ do: "recover", from: "sideline", to: "removal", filter, min, max, exact: min === max, prompt: "Choose cards to remove" });
const playOnLine = (target: "self" | "selected"): Step => ({
    do: "modes", count: 1, modes: (["frontLine", "energyLine"] as const).map(line => ({
        label: line === "frontLine" ? "Front line" : "Energy line",
        steps: [{ do: "clearSlot", line }, act({ ref: target }, { action: "playRested", line })],
    })),
});
const deploy = (zone: "hand" | "sideline", filter: CardFilter, min = 0): Step[] => [
    { do: "select", side: "self", zones: [zone], filter, min, max: 1, prompt: "Choose a card to play" },
    ifDid([playOnLine("selected")]),
];
const payDiscard = { cost: "discard" } as const;
const scripts: Record<number, Ability[]> = {
    1: [onPlay([ifThen(haveOnArea("Juzo Suzuya"), [rearrangeTop(2)], [rearrangeTop(1)])])],
    3: [continuous([energyGen()], { condition: or({ condition: "opposingCharacterSidelined" }, countCond({ side: "opponent", zones: ["frontLine"], filter: { types: ["Character"] } }, ">=", 1)) })],
    4: raidAbilities([
        continuous([selfKeyword("damage", 2)], { condition: { condition: "firstAttack" } }),
        { timing: "endAttack", oncePerTurn: true, condition: { condition: "opposingCharacterSidelined" }, steps: [activateSelf, drawCards()] },
        onPlay([act(SELF, { action: "keyword", k: "targetTax", v: true, duration: "untilNextTurn" })]),
    ]),
    5: [temporaryEnergy],
    6: [returnAlly],
    8: [onPlay(drawThenDiscard()), whenAttacking(drawThenDiscard(), { condition: { condition: "opposingCharacterSidelined" } })],
    9: [onPlay([may("Pay 1 AP?", [{ do: "payAP" }], [oppFront({ bp: { max: 2000 } }), sideline])], { condition: { condition: "canPayAP" } }),
        whenAttacking([act(SELF, { action: "bp", n: 1000, duration: "turn" })], { condition: { condition: "opposingCharacterSidelined" } }),
        onTrigger([oppFront({}, 1), ...freeze])],
    10: raidAbilities([continuous([selfKeyword("impact", 1)]), onPlay([opponentPicksOwnFront(1, "Choose a character to sideline"), sideline])]),
    11: [onPlay([lookAt(5, { names: ["Kisho Arima"] }), ifDid([discardFromHand()])])],
    12: [continuous([costReduction(1)], { zone: "hand", condition: opponentHasColor("Purple", "Red") })],
    14: [paidMain([recoverFromSideline({ traits: ["Mado Squad"], energy: { max: 2 } }, "Choose a Mado Squad card")], true)],
    15: [onPlay([lookAt(3, mado.filter), ifDid([discardFromHand()])]), onTrigger([oppFront({}, 1), ...freeze])],
    16: raidAbilities([continuous([selfKeyword("impact", 1)]),
        mainAbility([], [apActivate(99), { do: "lockHand" }], { oncePerTurn: true, condition: { condition: "playedThisTurn" } }),
        paidMain([act({ ref: "all", side: "self", zones: ["area"], filter: mado.filter }, { action: "bp", n: 1000, duration: "turn" })], true)]),
    17: [activeEnergy],
    18: [onPlay([activateSelf], { condition: and({ condition: "selfIn", zone: "energyLine" }, countCond(mado, ">=", 6)) }),
        mainAbility([costs.restSelf], [ownField({ ...mado.filter, other: true }, 1), act(SELECTED, { action: "waiveAP" })], { namedOnce: true })],
    19: [onPlay(drawThenDiscard()), paidMain(drawThenDiscard())],
    20: [continuous([selfKeyword("nullifyImpact")]), paidMain([act(SELF, { action: "keyword", k: "impact", v: 1, duration: "turn" })])],
    21: [continuous([selfBp(1000)], { condition: countCond(mado, ">=", 4) }),
        paidMain([ifThen(selfOnFrontLine, [ownField({ onLine: "energyLine" })], [ownFront()]),
            ifDid([act(SELECTED, { action: "swapLine" })], [act(SELF, { action: "swapLine" })])])],
    22: [paidMain([{ do: "modes", count: 1, modes: [mode("Switch to active", [activateSelf]), { ...mode("Draw a card", [drawCards()]), condition: selfIsActive }] }], true)],
    23: [continuous([selfBp(500)], { condition: countCond(mado, ">=", 4) }), paidMain([drawCards()], true)],
    24: [onPlay([ownField({ ...mado.filter, other: true }), bpThisTurn(1000)]),
        paidMain([ownField({ ...mado.filter, other: true }, 1), bpThisTurn(1000)])],
    25: [paidMain([act(SELF, { action: "bp", n: 3000, duration: "turn" })])],
    26: [continuous([selfBp(2000)], { condition: { condition: "usedPaidMain" } }),
        mainAbility([], [ownField({ ...mado.filter, other: true }, 1), act(SELECTED, { action: "copyPaidMain" })], { condition: selfOnFrontLine, oncePerTurn: true })],
    27: [{ timing: "allyWins", oncePerTurn: true, steps: [drawCards()] }],
    28: [refreshAP],
    29: [continuous([{ mod: "apReduction", n: 1 }], { zone: "hand", condition: haveOnArea("Kisho Arima") }),
        onPlay([oppFront({ bp: { max: 5000 } }, 1), sideline, ...drawThenDiscard()])],
    30: [onPlay([{ do: "modes", count: 1, modes: [
        mode("Play Hanbei Abara", deploy("sideline", { names: ["Hanbei Abara"], ap: { min: 1, max: 1 }, energy: { max: { availableEnergy: true } } })),
        mode("Look for Juzo Suzuya", [lookAt(6, { names: ["Juzo Suzuya"] }), ifThen(haveOnArea("Hanbei Abara"), [apActivate()])]),
    ] }])],
    31: [refreshAP],
    32: [namedRemoval("Haise Sasaki")],
    33: [onPlay([{ do: "look", n: 5, pick: { filter: mado.filter, max: 3, to: "hand", distinctNames: true }, rest: "arrange" }])],
    34: [onPlay([{ do: "look", n: 3, pick: { max: 1, to: "sideline" }, rest: "top" }])],
    35: [returnAlly],
    36: [onPlay([oppFront({ bp: { min: 1500 } }), bpThisTurn(-1000)]),
        paidMain([oppFront({ bp: { min: 1500 } }, 1), bpThisTurn(-1000)], true)],
    37: [onPlay([{ do: "look", n: 4, millFirst: true, pick: { max: 1, to: "hand", filter: { types: ["Character"], anyOf: [{ raid: true }, { ap: { min: 2 } }] } }, rest: "arrange" }, ifDid([discardFromHand()])]),
        mainAbility([costs.restSelf, costs.sidelineSelf], [{ do: "look", n: 3, pick: { max: 1, to: "hand" }, rest: "sideline" }])],
    39: [mainAbility([], [inspectTop], { condition: and(selfOnFrontLine, selfIsActive), oncePerTurn: true })],
    40: [continuous([selfKeyword("damage", 2)], { condition: countCond(distinctEnergy, ">=", 5) }), onPlay([inspectTop]), purpleTrigger],
    41: [continuous([costReduction(2)], { zone: "hand", condition: countCond(distinctEnergy, ">=", 5) }), entersActive,
        continuous([selfBp(1000)], { turn: "self" }), onPlay([keyword("mustBlock"), keyword("winReactivates")])],
    42: raidAbilities([continuous([selfKeyword("impact", 1)]), whenAttacking([
        { do: "recover", from: "sideline", side: "opponent", to: "removal", min: 0, max: 7, allOrNone: true, prompt: "Remove seven cards or decline" },
        ifDid(drawThenDiscard(2), [oppFront({ bp: { max: 5000 } }), sideline]),
    ])]),
    43: [{ timing: "whenSidelined", steps: [ownField(unstackedKen), act(SELECTED, { action: "attachSource" })] }],
    44: [mainAbility([], [{ ...ownField(unstackedKen, 1), saveAs: "ken" } as Step, ifDid([act(SELECTED, { action: "attachSource" }),
        may("Discard to activate Ken Kaneki?", [discardFromHand()], [act({ ref: "saved", key: "ken" }, { action: "activate" }), act({ ref: "saved", key: "ken" }, { action: "bp", n: -1000, duration: "turn" })])])],
        { zone: "sideline", condition: countCond({ side: "self", zones: ["area"], filter: unstackedKen }, ">=", 1) })],
    46: [mainAbility([], [restKen, ifDid([rest, act(SELF, { action: "bp", n: 2000, duration: "turn" })])], { oncePerTurn: true, condition: selfOnFrontLine }), purpleTrigger],
    47: raidAbilities([onPlay([{ do: "modes", count: 1, modes: [mode("Activate a character", [ownField({ energy: { max: 3 } }), activate]), mode("Draw", [drawCards()])] }]),
        mainAbility([], [restKen, ifDid([rest, keyword("doubleAttack")])], { condition: selfOnFrontLine, oncePerTurn: true })]),
    48: [continuous([costReduction(1)], { zone: "hand", condition: opponentHasColor("Yellow", "Red") })],
    50: [onPlay([{ do: "look", n: 2, pick: { filter: { types: ["Event"] }, max: 1, to: "hand" }, rest: "sideline" }, ifDid([discardFromHand()])])],
    51: [onPlay([may("Remove two or more cards?", [], [remove({}, 2, 99), ifThen(countCond({ side: "self", zones: ["removal"] }, ">=", 10), [activateSelf])])], { namedOnce: true, condition: countCond({ side: "self", zones: ["sideline"] }, ">=", 2) }),
        { timing: "whenSidelined", steps: [may("Remove two other Shu Tsukiyama cards?", [remove({ names: ["Shu Tsukiyama"], other: true }, 2)], [bounceSelf])] }],
    52: raidAbilities([onPlay([{ ...oppFront(), saveAs: "victim" } as Step, bpThisTurn(-1000), { do: "pairedRemoval", targetKey: "victim" }]),
        whenAttacking([may("Remove a character and an event?", [remove({ types: ["Character"] }, 1), remove({ types: ["Event"] }, 1)], [keyword("impact", 1)])])]),
    53: [onPlay([mill(2)])],
    54: [onPlay([ownField({ other: true }), bpThisTurn(1000)])],
    55: [onPlay([{ do: "modes", count: 1, modes: [mode("Draw, then discard", drawThenDiscard()),
        { ...mode("Give another character 1000 BP", [ownField({ other: true }), bpThisTurn(1000)]), condition: { condition: "activeTurn" } }] }])],
    56: [temporaryEnergy],
    57: [activeEnergy],
    58: [onPlay([ownField({ other: true }), bpThisTurn(1000)]), paidMain([ownField({ other: true }, 1), bpThisTurn(1000)])],
    59: [continuous([selfBp(1000)], { condition: countCond({ side: "self", zones: ["sideline", "removal"] }, ">=", 10) })],
    60: [onPlay([{ do: "recover", from: "removal", min: 0, max: 2, to: "sideline", prompt: "Choose up to two cards" }]),
        mainAbility([costs.restSelf], [{ do: "recover", from: "sideline", min: 2, max: 2, exact: true, to: "removal", prompt: "Choose two cards" }, ifDid(drawThenDiscard())], { condition: haveOnArea("Shu Tsukiyama") })],
    61: [refreshAP],
    62: [refreshAP],
    63: [onPlay([{ do: "look", n: 2, pick: { max: 1, to: "hand" }, rest: "sideline" }, { do: "discountNextKen" }])],
    64: [onPlay([drawCards(), ifThen(haveOnArea("Shu Tsukiyama"), [apActivate()])]), purpleTrigger],
    65: [continuous([costReduction(2)], { zone: "hand", condition: and(haveOnArea("Ken Kaneki"), countCond(distinctEnergy, ">=", 3)) }),
        onPlay([oppFront({ bp: { max: 5000 } }, 1), sideline])],
    66: [continuous([costReduction(2)], { zone: "hand", condition: haveOnArea("Shu Tsukiyama") }), onPlay([oppFront({ bp: { max: 5000 } }, 1), sideline])],
    67: [onPlay([ifThen(lifeIs("<=", 3), [drawCards()], [ifThen(lifeIs("<=", 5), drawThenDiscard())])])],
    69: [continuous([selfBp(1000)], { condition: lifeIs("<=", 5) }), onPlay(drawThenDiscard())],
    70: [mainAbility([], [{ do: "lifeToHand", n: 1 }, ifDid([selfBuff(1000)])], { oncePerTurn: true }),
        { timing: "whenSidelined", condition: and({ condition: "battleSidelined" }, lifeIs("<=", 3)), steps: [may("Discard to rest a character?", [discardFromHand()], [oppFront(), rest])] }],
    71: raidAbilities([continuous([selfKeyword("impact", 1), selfKeyword("damage", 2)]),
        { timing: "opponentAttackEnd", steps: [{ do: "modes", count: 1, modes: [{ ...mode("Add a life card to hand", [{ do: "lifeToHand", n: 1 }]), condition: lifeIs(">=", 1) }, mode("Sideline and draw", [act(SELF, { action: "sideline" }), drawCards()])] }] }]),
    73: [],
    74: [onPlay([ifThen(lifeIs(">=", 6), drawThenDiscard(), [drawCards()])]),
        onTrigger([oppFront({ bp: { max: 2500 } }, 1), sideline])],
    75: raidAbilities([onPlay([keyword("doubleAttack")]), { timing: "whenSidelined", steps: deploy("hand", { types: ["Character"], colors: ["Red"], ap: { min: 1, max: 1 }, energy: { max: { if: lifeIs("<=", 3), then: 3, else: 1 } } }) }]),
    76: [continuous([costReduction(1)], { zone: "hand", condition: opponentHasColor("Yellow", "Purple") })],
    77: [entersActive, onPlay([oppFront({ bp: { max: { if: lifeIs("<=", 3), then: 3500, else: 2500 } } }), sideline], { condition: lifeIs("<=", 5) })],
    78: [continuous([selfKeyword("nullifyImpact")]), ...(["whenAttacking", "whenBlocking"] as const).map(timing => ({ timing, condition: lifeIs("<=", 3), steps: [selfBuff(1000)] }))],
    79: [{ timing: "whenSidelined", steps: [{ do: "modes", count: 1, modes: [
        mode("Skip", []), { ...mode("Take a life card and play this character", [{ do: "lifeToHand", n: 1 }, playOnLine("self")]), condition: lifeIs(">=", 1) },
        { ...mode("Discard two to return this card", [discardFromHand(2), bounceSelf]), condition: countCond({ side: "self", zones: ["hand"] }, ">=", 2) },
    ] }] }],
    81: [onPlay([lookAt(2, { anyOf: [ccg.filter!, { names: ["Amon's Pushups"] }] }), ifDid([discardFromHand()])]),
        onTrigger([oppFront({ bp: { max: 2500 } }, 1), sideline])],
    82: [continuous([selfKeyword("nullifyImpact")]), mainAbility([costs.restSelf],
        [ownField(ccg.filter, 0, 2), bpThisTurn(1000), ifThen(countCond(ccg, ">=", 8), [drawCards()])],
        { condition: selfOnFrontLine, oncePerTurn: true })],
    83: raidAbilities([onPlay([drawCards()], { condition: countCond(ccg, ">=", 4) }), mainAbility([costs.restSelf],
        [drawCards(), { do: "recover", from: "sideline", to: "removal", min: 0, max: 1, filter: { names: ["Amon's Pushups"] }, prompt: "Remove Amon's Pushups?" }, ifDid([apActivate()])],
        { oncePerTurn: true, condition: selfOnFrontLine })]),
    84: [continuous([costReduction({ count: ccg, times: 1 })], { zone: "hand" }), entersActive,
        mainAbility([], [act(SELF, { action: "keyword", k: "impact", v: 1, duration: "turn" }),
            act(SELF, { action: "keyword", k: "damage", v: 2, duration: "turn" })],
            { oncePerTurn: true, condition: countCond(ccg, ">=", 8) })],
    85: [continuous([selfKeyword("doubleBlock"), selfKeyword("nullifyImpact")], { condition: countCond(ccg, ">=", 4) })],
    86: [mainAbility([], [ownField({ names: ["Juzo Suzuya"] }, 1), bpThisTurn(1000)], { condition: { condition: "selfIn", zone: "frontLine" }, oncePerTurn: true })],
    88: [continuous([selfBp(500)], { turn: "self", condition: countCond(ccg, ">=", 4) })],
    89: raidAbilities([onPlay([oppFront({ bp: { max: { count: ccg, times: 500 } } }), sideline], { namedOnce: true })]),
    90: [temporaryEnergy],
    91: [onPlay(drawThenDiscard())],
    92: [activeEnergy],
    93: [returnAlly],
    94: [onPlay(drawThenDiscard(), { condition: countCond(ccg, ">=", 4) }), mainAbility([payDiscard],
        [ownField({ names: ["Kotaro Amon"], restedByAbility: true }, 1), activate], { oncePerTurn: true })],
    95: [entersActive, mainAbility([costs.restSelf, payDiscard], [ownField({}, 1), bpThisTurn(1500)], { condition: lifeIs("<=", 5) })],
    96: [refreshAP],
    97: [refreshAP],
    98: [onPlay([ownField({ names: ["Kotaro Amon"] }, 1), bpThisTurn(3000), grantKeywordThisTurn("impact", 1, true)])],
    99: [continuous([{ mod: "apReduction", n: 1 }], { zone: "hand", condition: haveOnArea("Ken Kaneki") }),
        onPlay([oppFront({ bp: { max: 5000 } }), sideline, ifThen(lifeIs("<=", 3), [ownFront({ names: ["Ken Kaneki"] }), bpThisTurn(1000)])])],
    100: [onPlay([oppFront({ bp: { max: { count: ccg, times: 1000 } } }, 1), sideline])],
    101: [continuous([selfKeyword("nullifyImpact")], { condition: stacked }), continuous([selfBp(1000)], { condition: stacked, turn: "self" })],
    102: raidAbilities([continuous([selfKeyword("nullifyImpact")]), onPlay(drawThenDiscard(2)),
        mainAbility([], [activateSelf], { oncePerTurn: true, condition: and(selfOnFrontLine, stacked) })]),
    103: [continuous([selfBp(500)], { turn: "self" }), onPlay([ownFront({ names: ["Ken Kaneki"], state: "active", energy: { max: 4 } }), ifDid([rest, activateSelf])])],
    104: [entersActive, mainAbility([], [restKen, ifDid([rest, keyword("doubleAttack"), keyword("secondImpact")])], { oncePerTurn: true })],
    105: [onPlay([{ do: "recover", from: "sideline", to: "deck", min: 0, max: 1, filter: { names: ["Ken Kaneki"], energy: { max: 4 } }, prompt: "Choose a Ken Kaneki card to put on top of your deck" }])],
    106: [onPlay([inspectTop])],
    107: [onPlay([ownField(), activate]), mainAbility([costs.restSelf, costs.sidelineSelf], [ownField(undefined, 1), activate])],
    108: [onPlay(drawThenDiscard(3))],
    109: [namedRemoval("Touka Kirishima")],
    110: [],
    111: raidAbilities([onPlay([lookAt(3, mado.filter)]), paidMain(deploy("hand", { colors: ["Yellow"], traits: ["Mado Squad"], ap: { min: 1, max: 1 }, energy: { max: 3 } }, 1), true)]),
    112: [continuous([selfBp(500)], { turn: "self", condition: lifeIs("<=", 5) }),
        continuous([selfKeyword("nullifyImpact")], { condition: lifeIs("<=", 3) }),
        onPlay([may("Add a life card to your hand to draw?", [{ do: "lifeToHand", n: 1 }], [drawCards()])], { condition: lifeIs(">=", 1) })],
    113: [continuous([selfKeyword("impact", 1)], { condition: countCond(ccg, ">=", 4) })],
};

// The import drops printed BP values ending in "+". These are their printed base values.
const printedBP: Record<number, number> = {
    9: 3000, 16: 4000, 21: 2000, 23: 1500, 25: 1000, 26: 3000, 41: 4000,
    46: 2000, 59: 3000, 69: 1500, 70: 3000, 78: 3000, 82: 3000, 88: 2500,
    101: 3000, 103: 3500, 112: 3500,
};
export function applyTokyoGhoulScript(card: Card): Card {
    const match = /^TKG-1-(\d{3})$/.exec(card.id);
    if (!match) return card;
    const number = Number(match[1]);
    if (printedBP[number]) card.baseBp ??= printedBP[number];
    if (number >= 1 && number <= 26 || number >= 80 && number <= 94 || [110, 111, 113].includes(number)) {
        card.traits = ["CCG"];
        if (printedBP[number]) card.baseBp ??= printedBP[number];
    if (number >= 13 && number <= 26 || number === 111) card.traits.push("Mado Squad");
        if (printedBP[number]) card.baseBp ??= printedBP[number];
    if (number >= 19 && number <= 26) card.traits.push("Qs");
    }
    if (card.type === "AP" || (!scripts[number] && card.abilityText)) return card;
    const raid = card.abilityText?.match(/\[Raid\] <([^>]+)>/);
    if (raid) { card.raid = true; card.raidTarget = raid[1]; }
    if (number === 26) card.discardInsteadOfAP = true;
    if (number === 42) card.raidDiscount = { energy: { count: distinctEnergy, times: 1 } };
    if (number === 64) card.playCondition = { condition: "eventUnused" };
    if (number === 66) card.faceDownTargetDiscount = 2;
    if (number === 71) card.raidOnly = true;
    if (number === 89) card.raidDiscount = { ap: 1, condition: ccgEight };
    if (number === 73 || number === 14 || number === 21) card.booleanModifiers.add(Modifier.Step);
    if (number === 110) card.numericModifiers.set(Modifier.Damage, 2);
    card.abilities = scripts[number] ?? [];
    card.implemented = true;
    return card;
}

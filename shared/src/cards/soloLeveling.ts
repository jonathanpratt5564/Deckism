import type { Ability, CardFilter, Condition, Cost, KeywordName, Step, TargetRef, Value } from "../abilityTypes.js";
import { Modifier, type Card } from "../card.js";
import * as A from "../abilityShortcuts.js";
import { SHARED_TRIGGERS } from "../triggers.js";

const { SELF, SELECTED, act, activate, activateSelf, bounceSelf, sideline, ownField, ownFront, oppFront,
    may, ifThen, ifDid, mode, chooseOne, onPlay, whenAttacking, whenSidelined, mainAbility, drawCards,
    discardFromHand, drawThenDiscard, selfOnFrontLine: front, selfIsActive, countCond, selfKeyword, selfBp } = A;
const jin = "Sung Jinwoo";
const characters: CardFilter = { types: ["Character"] };
const shadow: CardFilter = { traits: ["Shadow Army"] };
const jeju: CardFilter = { traits: ["Fourth Jeju Island Raid"] };
const japanese: CardFilter = { traits: ["Japanese Hunters"] };
const soldier: CardFilter = { ...characters, names: ["Shadow Soldiers"] };
const jinOrShadow: CardFilter = { anyOf: [{ names: [jin] }, shadow] };
const green: CardFilter = { ...characters, colors: ["Green"], energy: { max: 3 }, ap: { min: 1, max: 1 } };
const count = (filter: CardFilter, n = 1, distinctNames = false): Condition =>
    countCond({ side: "self", zones: ["area"], filter, distinctNames }, ">=", n);
const hand = (n: number) => countCond({ side: "self", zones: ["hand"] }, ">=", n);
const bin = (n: number) => countCond({ side: "self", zones: ["sideline"] }, ">=", n);
const hasJin = count({ names: [jin] }), five = count(jeju, 5), three = count(japanese, 3);
const yourTurn: Condition = { condition: "activeTurn" };
const energy: Condition = { condition: "selfIn", zone: "energyLine" };
const effectPlay = A.and(yourTurn, { condition: "playedFromAbility" });
const tap: Cost = { cost: "restSelf" }, drop: Cost = { cost: "discard" };
const main = (steps: Step[], costs: Cost[], condition?: Condition): Ability =>
    mainAbility(costs, steps, { oncePerTurn: true, condition });
const bp = (n: Value, target: TargetRef = SELECTED): Step => act(target, { action: "bp", n, duration: "turn" });
const key = (k: KeywordName, target: TargetRef = SELF): Step =>
    act(target, { action: "keyword", k, v: k === "impact" ? 1 : true, duration: "turn" });
const boost = (condition: Condition, n: Value): Ability => ({ turn: "self", condition, mods: [selfBp(n)] });
const battery = main([A.selfEnergyGen, A.selfSidelineAtEndOfMain], [tap]);
const generator: Ability = { condition: selfIsActive, mods: [{ mod: "energyGen", n: 1 }] };
const discard = (...then: Step[]) => may("Discard a card?", [discardFromHand()], then);
const mill = (n = 1): Step => ({ do: "mill", n });
const recover = (filter: CardFilter): Step => ({ do: "recover", from: "sideline", to: "hand", filter,
    min: 0, max: 1, prompt: "Add a matching card from your sideline to your hand" });
const recovered = (steps: Step[]): Ability => ({ timing: "recoveredToHand", zone: "hand", steps });
const look = (n: number, filter?: CardFilter): Step =>
    ({ do: "look", n, pick: { to: "sideline", filter, max: 1 }, rest: "top" });
const search = (n: number, filter: CardFilter): Ability => onPlay([
    { do: "look", n, pick: { filter, to: "hand", max: 1 }, rest: "arrange" }, ifDid([discardFromHand()]),
]);
const cheap: CardFilter = { ...characters, other: true, energy: { max: 1 } };
const returnOne = onPlay([ifThen(count(cheap), [ownField(cheap, 1), A.bounce], [bounceSelf])]);
const grant = (ability: Ability, target: TargetRef = SELECTED): Step => ({ do: "grantAbility", target, ability });
const swap = act(SELECTED, { action: "swapLine" });
const freeze = act(SELF, { action: "stayStuck" });
const ap: Step = { do: "apActivate", n: 2, min: 0, choose: true };
const kill = (condition: Condition, base = 3000): Step[] =>
    [oppFront({ bp: { max: { if: condition, then: 5000, else: base } } }, 1), sideline];
const fiveBonus = (plus = 0): Value => ({ sidelineGroupsOfFive: true, plus });
const levelUp = (n: number): Ability => ({
    timing: "attackPhaseEnd", turn: "self", requiresRaid: true,
    condition: { condition: "fieldUnderAtLeast", n },
    steps: [may("Spend " + n + " face-down cards and remove the top Raid card?", [],
        [{ do: "spendFieldUnder", n }, { do: "levelRaid", energy: n + 3 }])],
});
const charge = whenAttacking([drawCards(), { do: "storeFromHand" }]);
const restShadow = (max: number): CardFilter => ({ ...characters, ...shadow, state: "rested", originalBp: { max } });
const support = (modes: { label: string; steps: Step[] }[]): Ability => ({
    timing: "allyAttacking", eventSourceFilter: { ...shadow, originalBp: { max: 2000 } },
    condition: selfIsActive, steps: [{ do: "supportModes", modes }],
});
const shadowCost = (min: number): Step => ({ do: "fromHand", min, max: 1, filter: shadow, to: "sideline" });
const end = (steps: Step[], condition?: Condition): Ability => ({ timing: "attackPhaseEnd", turn: "self", condition, steps });
const once = { oncePerTurn: true, namedOnce: true };
const drawWithJin = onPlay([drawCards()], { condition: hasJin });
const choi = [bp(-1000, A.allOppFront({ ...characters, bp: { min: 1500 } }))];
const scripts: Record<number, Ability[]> = {
    1: [boost(bin(5), 500)],
    2: [onPlay([chooseOne(mode("Draw and discard", drawThenDiscard()),
        mode("Boost another character on your turn", [ifThen(yourTurn, [ownField({ other: true }), bp(1000)])]))])],
    3: [recovered([ownField(), bp(1000)]), { condition: bin(10), mods: [{ mod: "energyGen", n: 1 }] }, whenAttacking([look(1)])],
    4: [boost(A.or({ condition: "history", key: "handToSideline", side: "self", caused: "self", op: ">=", n: 1 },
        { condition: "history", key: "sidelineToHand", side: "self", caused: "self", op: ">=", n: 1 }), 500), onPlay(drawThenDiscard())],
    6: [generator],
    7: [whenSidelined([drawCards()])],
    8: [recovered(drawThenDiscard()), search(4, { names: [jin, "Demon's Castle"] })],
    9: [main([bp(1500, SELF)], [drop])],
    10: [boost(bin(10), 1000)],
    11: [recovered([{ do: "playRecovered", line: "field" }]),
        { condition: bin(10), mods: [selfKeyword("cannotBeBlockedBy4000")] }, onPlay([may("Mill a card?", [], [mill()])])],
    12: [drawWithJin],
    13: [battery],
    14: [recovered([{ do: "playRecovered", line: "energyLine" }]), onPlay([mill()])],
    16: [onPlay([mill(2)])],
    17: [{ zone: "hand", condition: { condition: "not", cond: count({}) }, mods: [{ mod: "costReduction", n: 2 }] }, onPlay([look(1)])],
    18: [search(3, jinOrShadow)],
    19: [mainAbility([], [shadowCost(1), ifDid([bounceSelf])], { ...once, zone: "sideline",
        condition: countCond({ side: "self", zones: ["hand"], filter: shadow }, ">=", 1) }),
        onPlay([shadowCost(0), ifDid([drawCards()])])],
    20: [onPlay([drawCards(), discard(recover({ ...characters, bp: { max: 3000 }, excludeNames: [jin] }))]),
        whenAttacking([...drawThenDiscard(), bp(fiveBonus(), SELF)])],
    21: [{ condition: { condition: "sourceBp", op: ">=", n: 6000 }, mods: [selfKeyword("impact", 1)] },
        whenAttacking([bp(fiveBonus(), SELF)]), { timing: "whenAttacksAndWins",
            steps: [recover({ ...characters, bp: { max: fiveBonus(2000) }, excludeNames: [jin] })] }, onPlay([key("mustBlockEach")])],
    22: [{ condition: { condition: "outsideFieldAndSideline" }, mods: [{ mod: "costReduction", n: {
        count: { side: "self", zones: ["area"], filter: shadow }, times: 1 } }] },
        { timing: "allyAttackEnd", condition: energy, steps: [ownFront(shadow), swap] },
        onPlay([ownFront(shadow), activate, { do: "select", side: "self", zones: ["energyLine"],
            filter: shadow, min: 0, max: 1, prompt: "Ready a Shadow Army card on your energy line" }, activate, key("snipe")])],
    24: [{ mods: [selfKeyword("cannotBeBlockedBy4000")] }, whenSidelined([
        { do: "select", chooser: "opponent", side: "opponent", zones: ["area"], filter: characters, min: 0, max: 1,
            prompt: "Choose a character to evade blockers with 4000+ BP" }, key("cannotBeBlockedBy4000", SELECTED)])],
    25: [onPlay([chooseOne(mode("Draw two", [drawCards(2)]), mode("Draw and recover", [
        drawCards(), recover({ ...characters, noTraits: true, energy: { max: 3 } })]))])],
    26: [returnOne],
    27: [boost(yourTurn, { count: { side: "self", zones: ["area"], filter: restShadow(2500) }, times: 500 })],
    28: [onPlay([{ do: "deployFromZones", zones: ["hand", "sideline"], filter: soldier, max: 1, active: false }])],
    29: [support([mode("Evade blockers with 4000+ BP", [ownField({ attacking: true }), key("cannotBeBlockedBy4000", SELECTED)]),
        mode("Protect from opposing abilities", [ownField({ attacking: true }), key("abilityProtected", SELECTED)])])],
    30: [onPlay([look(2, jinOrShadow)], { condition: count({ ...shadow, other: true }) })],
    31: [support([mode("Attacker gains 1500 BP", [ownField({ attacking: true }, 1), bp(1500)]), mode("Draw and discard", drawThenDiscard())])],
    33: [whenAttacking([discard(activateSelf)], { ...once, condition: count(restShadow(3000), 4) })],
    34: [main([mill()], [tap]), mainAbility([tap, drop], [{ do: "useElixir" }], { condition: bin(20) })],
    35: [mainAbility([tap], [bp({ if: count(shadow, 5), then: 1000, else: 500 }, A.allOwnArea(shadow))])],
    36: [onPlay([drawCards(3), discardFromHand(2)])],
    37: [onPlay([recover({ ...characters, originalBp: { max: 4000 } }), drawCards()])],
    38: [onPlay([ap])],
    39: [onPlay([chooseOne(mode("Play one active", [{ do: "deployFromZones", zones: ["sideline"],
        filter: { ...characters, ...shadow }, max: 1, active: true }]), mode("Play up to two resting", [
        { do: "deployFromZones", zones: ["sideline"], filter: { ...characters, ...shadow, energy: { max: 3 } }, max: 2, active: false }]))])],
    40: [onPlay(kill(hasJin))],
    41: [generator],
    42: [battery],
    43: [onPlay(drawThenDiscard())],
    44: [onPlay(drawThenDiscard()), mainAbility([tap], [ownField({ names: [jin] }, 1), ifDid([
        may("Place your top card underneath?", [], [{ do: "storeTopUnderSelected" }]),
        act(SELECTED, { action: "keyword", k: "damage", v: 1, add: true, duration: "turn" })])], { condition: front })],
    46: [search(4, { names: [jin, "Daily Quest"] })],
    47: [levelUp(2), onPlay([drawCards()]), charge],
    48: [levelUp(3), onPlay([{ do: "playFromHand", line: "field", chooseLine: true, filter: green, min: 0, max: 1 },
        ifThen(effectPlay, [drawCards()])]), charge],
    49: [{ mods: [selfBp(500)] }, onPlay([oppFront(), sideline], { condition: effectPlay }), charge],
    50: [mainAbility([tap, { cost: "sidelineSelf" }], [recover({ names: [jin] })])],
    51: [onPlay([chooseOne(mode("Recover a character", [recover({ ...characters, energy: { max: 2 } })]),
        mode("Raid from the sideline", [may("Pay 1 AP and discard?", [{ do: "payAP" }, discardFromHand()], [
            { do: "playFromSideline", filter: { colors: ["Green"], names: [jin], raid: true, energy: { min: 4, max: 4 } },
                line: "field", min: 0, max: 1, allowRaid: true, raidOnly: true }])]))])],
    53: [drawWithJin],
    54: [onPlay([look(2, jeju)])],
    57: [onPlay([activateSelf, grant(whenAttacking([freeze]), SELF)], { ...once, condition: five })],
    58: [onPlay([bp(1000, SELF)]), whenAttacking([discard(ownFront({ frozen: true }), activate, activateSelf)], { oncePerTurn: true })],
    59: [onPlay([discard(activateSelf, bp(1000, SELF))]), whenAttacking([
        { do: "look", n: 4, pick: { max: 2, to: "hand", filter: jeju }, rest: "arrange" }, ifDid([freeze])])],
    60: [end([ownFront({ frozen: true }), swap], energy)],
    61: [end([discard(ownField(jeju), activate)]), onPlay([ownField({ ...jeju, other: true }),
        ifThen({ condition: "selectedMatches", filter: { names: ["Baek Yoonho"] } },
            [act(SELECTED, { action: "bp", n: 1000, duration: "untilNextTurn" })], [bp(1000)])])],
    62: [boost(five, 1500)],
    63: [search(3, jeju)],
    64: [onPlay(choi, { condition: five }), whenAttacking([may("Use a mode and skip the next ready?", [], [
        chooseOne(mode("Repeat the on-play effect", [ifThen(five, choi)]), mode("Sideline a 2000 BP or smaller character", [
            oppFront({ bp: { max: 2000 } }), sideline])), freeze])])],
    65: [{ turn: "self", condition: hand(5), mods: [selfBp(1000), selfKeyword("impact", 1)] }],
    67: [onPlay([drawCards(), activateSelf, bp(1000, SELF)], { condition: three, ...once })],
    68: [returnOne],
    69: [boost(hand(5), 1500)],
    70: [onPlay([ownField({ ...japanese, other: true }), act(SELECTED, { action: "keyword", k: "targetAPAllCards", v: true, duration: "opponentNextTurn" })])],
    71: [main([ownField({ other: true }, 1), bp(1000), bounceSelf], [tap])],
    72: [onPlay([drawCards()], { condition: three })],
    73: [{ timing: "allySidelined", condition: front, eventSourceFilter: { ...jeju, excludeTraits: japanese.traits },
        steps: [grant(whenSidelined([bounceSelf]), A.allOwnArea(japanese))] },
        onPlay([ownField(), bp(1000), ifThen(hand(7), [ap])], once)],
    74: [onPlay([ownField({ ...japanese, other: true }), key("impact", SELECTED)])],
    75: [mainAbility([tap], [{ do: "attachTopFaceDown" }], { condition: hasJin }),
        mainAbility([tap, drop], [{ do: "spendFieldUnder", n: 1, optional: true }, ifDid([recover({ names: [jin], energy: { max: 0 } })])])],
    76: [onPlay(kill(hasJin))],
    77: [onPlay([...kill(five, 2000), ifThen(count(jeju, 5, true), [ownField(), bp(1000)])])],
    78: [onPlay([ap])],
    79: [onPlay([ap])],
    80: [onPlay([drawCards(), ownField({ names: ["Cha Hae-in"] }), grant(whenAttacking([may("Draw a card?", [], [drawCards()])]))])],
};

// The catalog omits numeric BP when the printed value includes a plus sign.
const printed: Record<number, number> = { 1:2500, 4:3500, 9:1500, 10:3000, 20:4000, 21:4000, 27:3000,
    49:4000, 58:4000, 59:4000, 62:1500, 65:4000, 67:3000, 69:2500, 73:4000 };

export function applySoloLeveling(card: Card): Card {
    const match = /^SLG-1-(\d{3})$/.exec(card.id);
    if (!match) return card;
    const n = Number(match[1]);
    if (n < 1 || n > 80) return card;
    if (printed[n]) card.baseBp = printed[n];
    if ((n >= 27 && n <= 33) || n === 35) card.traits = ["Shadow Army"];
    if (n >= 54 && n <= 74) card.traits = n >= 65 ? ["Japanese Hunters", "Fourth Jeju Island Raid"] : ["Fourth Jeju Island Raid"];
    if (n === 14) { card.cannotPlayToFrontLine = true; card.canOnlyMoveToFrontLineByAbility = true; }
    const text = card.abilityText ?? "";
    const raid = text.match(/^\[Raid\] <([^>]+)>/m);
    if (raid) { card.raid = true; card.raidTarget = raid[1]; }
    if (/^\[Nullify Impact\]/m.test(text)) card.booleanModifiers.add(Modifier.NullifyImpact);
    if (/^\[Double Block\]/m.test(text)) card.booleanModifiers.add(Modifier.DoubleBlock);
    if (/^\[Impact \(1\)\]/m.test(text)) card.numericModifiers.set(Modifier.Impact, 1);
    const abilities = [...(scripts[n] ?? [])];
    if (/^Play this (site|character) set to active/.test(text)) abilities.unshift({ mods: [A.playsActive] });
    if (card.trigger === "color") {
        const play: Step = card.color === "Green"
            ? { do: "playFromHand", chooseLine: true, line: "field", filter: { ...green, energy: { max: 2 } }, active: true, min: 1, max: 1 }
            : { do: "playFromSideline", line: "frontLine", filter: { ...green, colors: ["Purple"], energy: { max: 2 } }, active: true, min: 1, max: 1 };
        abilities.push(A.onTrigger([play]));
    } else if (card.trigger && SHARED_TRIGGERS[card.trigger]) abilities.push(SHARED_TRIGGERS[card.trigger]!);
    card.abilities = abilities;
    card.implemented = true;
    return card;
}

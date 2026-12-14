import type { Ability, CardFilter, Condition, KeywordName, Step, TargetRef, Value, ZoneName } from "../abilityTypes.js";
import { Modifier, type Card } from "../card.js";
import * as A from "../abilityShortcuts.js";
import { SHARED_TRIGGERS } from "../triggers.js";

const { SELF, SELECTED, onPlay, whenAttacking, activateSelf, activate, sideline, rest, bounce,
    drawCards, drawThenDiscard, ifThen, ifDid, may, and, mode, chooseOne, act, selfOnFrontLine: front,
    playedEventThisTurn: usedEvent } = A;
const subaru = "Subaru Natsuki", roswaal = "Roswaal L Mathers", trial = "Trial of the Sanctuary";
const royal = "Royal Selection Candidate";
const char: CardFilter = { types: ["Character"] };
const zero: CardFilter = { names: [subaru], colors: ["Blue"], energy: { max: 0 } };
const activeFront: CardFilter = { ...char, state: "active", onLine: "frontLine" };
const playedByEffect: Condition = { condition: "playedFromAbility" };
const restedByEffect: Condition = { condition: "restedByOwnAbility" };
const count = (filter: CardFilter, zone: ZoneName = "area", n = 1): Condition =>
    A.countCond({ side: "self", zones: [zone], filter }, ">=", n);
const has = (...names: string[]) => count({ names });
const events = (n: number) => count({ types: ["Event"] }, "sideline", n);
const own = (filter: CardFilter = {}, min = 0): Step => ({
    do: "select", side: "self", zones: ["area"], filter: { ...char, ...filter },
    min, max: 1, prompt: "Choose a character on your field",
});
const opp = (bp?: CardFilter["bp"], min = 0, max = 1): Step => ({
    do: "select", side: "opponent", zones: ["frontLine"], filter: { ...char, bp },
    min, max, prompt: "Choose an opposing front-line character",
});
const bp = (n: number, target: TargetRef = SELECTED, duration: "turn" | "untilNextTurn" = "turn") =>
    act(target, { action: "bp", n, duration });
const key = (k: KeywordName, target: TargetRef = SELF, duration: "turn" | "untilNextTurn" = "turn") =>
    act(target, { action: "keyword", k, v: k === "impact" ? 1 : true, duration });
const main = (steps: Step[], condition?: Condition, costs: Ability["costs"] = []): Ability =>
    A.mainAbility(costs, steps, { oncePerTurn: true, condition });
const boost = (n: number, condition?: Condition): Ability => ({ turn: "self", condition, mods: [A.selfBp(n)] });
const generation = (condition: Condition = A.selfIsActive): Ability => ({ condition, mods: [{ mod: "energyGen", n: 1 }] });
const reduce = (condition: Condition, n = 1): Ability => ({ zone: "hand", condition, mods: [{ mod: "costReduction", n }] });
const battery = main([A.selfEnergyGen, A.selfSidelineAtEndOfMain], undefined, [{ cost: "restSelf" }]);
const readyAP = (n = 1): Step => (n === 2 ? { do: "apActivate", n } : { do: "apActivate", n, min: 0, choose: true });
const pay = (steps: Step[]) => may("Pay 1 AP?", [{ do: "payAP" }], steps);
const discard = (steps: Step[]) => may("Discard a card?", [A.discardFromHand()], steps);
const search = (n: number, ...names: string[]) => onPlay([
    { do: "look", n, pick: { filter: { names }, max: 1, to: "hand" }, rest: "arrange" },
    ifDid([A.discardFromHand()]),
]);
const stack = (n: number, max = 1): Step => ({ do: "look", n, pick: { max, to: "sideline" }, rest: "top" });
const handTop: Step = { do: "fromHand", min: 1, max: 1, to: "deckTop", exact: true };
const cheap: CardFilter = { ...char, other: true, energy: { max: 1 } };
const bounceCheap = onPlay([ifThen(count(cheap), [own(cheap, 1), bounce], [A.bounceSelf])]);
const removal = (max: Value) => onPlay([opp({ max }, 1), sideline]);
const conditionalKill = (name: string) => removal({ if: has(name), then: 5000, else: 3000 });
const revive = (filter: CardFilter, active = false, allowRaid = false): Step =>
    ({ do: "playFromSideline", chooseLine: true, filter, min: 0, max: 1, line: "field", active, optionalRaid: allowRaid });
const reveal = (min = 1): Step => ({ do: "revealToBottom", min });
const revealed = (min: number): Condition => ({ condition: "revealedBp", min });
const revealLimit: Value = { revealedBp: true };
const either = (other = false): Step => chooseOne(
    mode("Your field", [own({ other }), bp(1000)]),
    mode("Opponent's field", [{ do: "select", side: "opponent", zones: ["area"], filter: char, min: 0, max: 1, prompt: "Choose a character" }, bp(1000)]),
);
const topPlay = (...names: string[]): Step => ({ do: "revealAndPlay", names });
const sticky = act(SELECTED, { action: "stayStuck" });
const recover = (name: string, min = 0): Step => ({ do: "recover", from: "sideline", to: "hand", filter: { names: [name] }, min, max: 1, prompt: "Recover " + name });
const scripts: Record<number, Ability[]> = {
    2: [boost(1000, and(has("Emilia"), events(4))), onPlay([discard([activateSelf])], { condition: and(has("Emilia"), events(6)) })],
    3: [reduce(A.opponentHasColor("Blue", "Purple"))],
    4: [onPlay([drawCards(), ifThen(usedEvent, [readyAP()])])],
    5: [onPlay([own({ other: true }), bp(1000)])],
    6: [battery],
    9: [search(3, "Ram", "Rem", roswaal)],
    10: [onPlay([drawCards()], { condition: has("Rem", roswaal) })],
    11: [{ turn: "opponent", condition: front, mods: [A.selfKeyword("protectRem")] },
        onPlay([chooseOne(mode("All with 1500+ BP lose 1000 BP", [bp(-1000, A.allOppFront({ ...char, bp: { min: 1500 } }))]),
            mode("One with 2500+ BP loses 2000 BP", [opp({ min: 2500 }), bp(-2000)]))])],
    15: [boost(500), onPlay(drawThenDiscard()), main([opp({ min: 1500 }, 1), bp(-1000)], front),
        whenAttacking(drawThenDiscard(), { condition: { condition: "not", cond: count({ ...char, excludeNames: ["Rem"] }) } })],
    16: [generation()],
    18: [onPlay([opp({ min: 2500 }), bp(-2000)])],
    19: [onPlay([{ do: "playFromHand", chooseLine: true, filter: { colors: ["Yellow"], names: ["Ram", "Rem"], energy: { max: 3 }, ap: { min: 1, max: 1 } }, min: 0, max: 1, line: "field" }]),
        main([own({ names: ["Ram", "Rem"], other: true }), key("impact", SELECTED)], front)],
    20: [onPlay([key("impact")], { condition: { condition: "not", cond: count({ ...char, hasTraits: true }) } }),
        main([key("snipe"), key("snipeBelow4000"), { do: "removeRaidBaseFromSource" }])],
    21: [main(drawThenDiscard(), and(front, has("Ram"), has("Rem")))],
    23: [onPlay(drawThenDiscard())],
    24: [bounceCheap],
    25: [onPlay([stack(3)])],
    26: [onPlay([drawCards()], { condition: usedEvent })],
    27: [onPlay([{ do: "discountNextCardAp", n: 1, filter: { types: ["Event"], energy: { max: 3 } } },
        ifThen(events(4), [opp(), rest, ifThen(events(8), [sticky])])])],
    28: [reduce({ condition: "not", cond: count({}) }, 2)],
    29: [onPlay([readyAP(2)])],
    30: [onPlay([readyAP(2)])],
    31: [conditionalKill("Rem")],
    32: [onPlay([own({ names: ["Puck"] }), ifThen(events(6),
        [bp(2000, SELECTED, "untilNextTurn"), key("impact", SELECTED, "untilNextTurn")],
        [bp(2000), key("impact", SELECTED)])])],
    33: [onPlay([opp({ max: 5000 }, 1), ifThen(has("Emilia"), [sideline, ifThen(has("Puck"), [stack(1)])], [rest])])],
    34: [onPlay([pay([opp({ min: 4500 }), sideline])], { turn: "self" }), main([reveal(), ifThen(revealed(4000), [key("impact")])])],
    35: [onPlay(drawThenDiscard())],
    37: [battery],
    38: [onPlay(drawThenDiscard())],
    40: [onPlay([drawCards()]), A.whenSidelined([revive({ formerRaidBase: true })])],
    41: [boost(1000, count(zero, "frontLine"))],
    42: [onPlay([either(true)])],
    43: [generation()],
    44: [onPlay([reveal(0), ifThen(revealed(0), [
        { do: "select", side: "self", zones: ["sideline"], filter: { ...char, colors: ["Blue"], ap: { min: 1, max: 1 }, excludeNames: ["Ferris"], bp: { max: revealLimit } }, min: 1, max: 1, prompt: "Choose a blue character" },
        ifDid([chooseOne(mode("Take into hand", [bounce]), ...(["frontLine", "energyLine"] as const).map(line => mode("Play on " + line, [act(SELECTED, { action: "playRested", line })])))])
    ])])],
    45: [main([reveal(), ifThen(revealed(4000), [bp(2500, SELF)])])],
    46: [onPlay([own(zero), ifDid([bounce, activateSelf, bp(1000, SELF)])])],
    47: [A.mainAbility([{ cost: "payAP" }], [{ do: "revealSelf" }, ifThen(revealed(4000), [chooseOne(...(["frontLine", "energyLine"] as const).map(line =>
        mode("Play on " + line, [act(SELF, { action: "playRested", line }), own({ other: true }), activate])))])], { zone: "hand", condition: { condition: "meetsEnergy" } })],
    49: [search(3, subaru, "Rem")],
    50: [onPlay([stack(2, 2)])],
    51: [onPlay([opp({ max: { count: { side: "self", zones: ["area"], filter: zero }, times: 1000, plus: 1000 } }), sideline])],
    52: [onPlay([chooseOne(mode("Play Subaru active", [revive(zero, true)]),
        mode("Return a character to play or Raid Subaru", [own(), ifDid([bounce, activateSelf, revive({ names: [subaru], colors: ["Blue"], ap: { min: 1, max: 1 }, energy: { max: { availableEnergy: true } } }, false, true)])]))])],
    53: [onPlay([revive(zero)]), whenAttacking([own(zero), key("cannotBeBlockedBy4000", SELECTED)])],
    54: [bounceCheap],
    56: [onPlay([drawCards()])],
    57: [search(4, "Crusch Karsten", "Ferris", "Wilhelm Van Astrea")],
    58: [{ condition: front, mods: [A.selfKeyword("handRevealBoost")] },
        onPlay([{ do: "look", n: 2, pick: { min: 1, max: 1, to: "hand" }, rest: "sideline" }]), main([either()], front)],
    59: [reduce(A.opponentHasColor("Yellow", "Purple"))],
    60: [{ ...main([reveal(), ifThen(revealed(0), [opp({ max: revealLimit }), sideline])], undefined, [{ cost: "restSelf" }, { cost: "sidelineSelf" }]), namedOnce: true }],
    61: [onPlay([readyAP(2)])],
    62: [onPlay([own({ names: ["Rem"] }, 1), bp(1000), act(SELECTED, { action: "keyword", k: "impact", v: 1, add: true, duration: "turn" }), drawCards()])],
    63: [conditionalKill("Rem")],
    64: [onPlay([readyAP(2)])],
    65: [onPlay([opp({ min: 4500 }, 1), sideline])],
    66: [onPlay([opp({ max: 5000 }, 1), sideline, { do: "boostHandReveal" }])],
    67: [onPlay([opp(), bp(-2500)]), main([activateSelf], front)],
    69: [search(3, subaru, "Beatrice", "Forbidden Library")],
    70: [onPlay([chooseOne(mode("Draw and put one card on top or discard", [drawCards(), chooseOne(mode("Deck top", [handTop]), mode("Discard", [A.discardFromHand()]))]),
        mode("Pay 1 AP to reveal the top card", [pay([topPlay("Beatrice")])]))])],
    71: [onPlay([stack(2), drawCards()]), whenAttacking([pay([topPlay("Beatrice")])], { oncePerTurn: true })],
    73: [onPlay(drawThenDiscard())],
    74: [onPlay([own({ names: [subaru] }), key("returnInstead", SELECTED, "untilNextTurn")])],
    75: [onPlay([drawCards()], { condition: playedByEffect })],
    76: [main([handTop, ifDid([bp(1000, SELF)])], front)],
    77: [boost(500, has(subaru)), onPlay([opp(), { do: "moveLine", line: "energyLine", side: "opponent" },
        ifThen(playedByEffect, [key("cannotMove", SELECTED, "untilNextTurn")])])],
    78: [{ condition: has(subaru), mods: [A.selfKeyword("impact", 1)] },
        onPlay([own({ names: [subaru] }), activate, ifThen(playedByEffect, [drawCards()])])],
    79: [reduce(A.opponentHasColor("Yellow", "Blue"))],
    80: [bounceCheap],
    82: [battery],
    83: [onPlay([stack(2)])],
    85: [main([{ do: "discountNextEnergy", name: "Emilia", n: 1 }], and(front, restedByEffect))],
    86: [generation()],
    87: [boost(1000), onPlay([{ do: "recover", from: "sideline", to: "removal", filter: { names: [trial] }, min: 0, max: 1, prompt: "Remove Trial of the Sanctuary?" }, ifDid([activateSelf])])],
    88: [main([activateSelf, bp(1000, SELF, "untilNextTurn")], and(front, restedByEffect))],
    89: [{ mods: [A.selfKeyword("cannotBeBlockedBy2000")] }, { timing: "whenUnblocked", steps: [opp(), rest] },
        main([own({ onLine: "frontLine" }, 1), act(SELECTED, { action: "swapLine" })], { condition: "selfIn", zone: "energyLine" })],
    90: [onPlay([opp(), bp(-3500)]), main([opp({ max: 1500 }), sideline, activateSelf, key("impact")], and(front, { condition: "selfState", state: "rested" }))],
    91: [search(7, trial)],
    92: [onPlay(drawThenDiscard())],
    93: [onPlay([drawCards()]), main([own(activeFront, 1), ifDid([rest, drawCards()])], front)],
    94: [onPlay([discard([activateSelf])]), main([drawCards(), handTop], undefined, [{ cost: "restSelf" }])],
    95: [onPlay([readyAP(2)])],
    96: [removal({ if: has("Beatrice"), then: { if: has(subaru), then: 5000, else: 4000 }, else: 3000 })],
    97: [onPlay([stack(3, 3), topPlay(subaru, "Beatrice")])],
    98: [onPlay([...drawThenDiscard(2), own(activeFront), ifDid([rest, readyAP()])])],
    99: [onPlay([readyAP(2)])],
    100: [conditionalKill("Emilia")],
    101: [boost(1000, { condition: "hasFaceDown" }), A.whenSidelined([
        may("Discard a card to bring Subaru back?", [{ do: "fromHand", min: 1, max: 1, to: "sideline", saveAs: "under", exact: true }],
            [{ do: "clearSlot", line: "frontLine" }, act(SELF, { action: "playRested", line: "frontLine" }), { do: "attachSelectedFaceDown", key: "under" }])
    ], { condition: and(has("Emilia"), { condition: "noFaceDownWhenSidelined" }) })],
    102: [boost(1000, has("Felt"))],
    104: [onPlay([opp({ min: 1500 }, 0, 2), bp(-1000)]), whenAttacking([drawCards()], {
        condition: A.countCond({ side: "opponent", zones: ["frontLine"], filter: { ...char, belowBase: true } }, ">=", 1) })],
    105: [boost(1000, usedEvent)],
    106: [{ condition: events(6), mods: [A.selfKeyword("impact", 1)] }, whenAttacking([stack(1), ifThen(usedEvent, [drawCards()])])],
    107: [onPlay([pay([chooseOne(mode("Opponent discards and you draw", [A.opponentDiscards(), drawCards()]),
        mode("Ready Felt and recover Dragon Insignia", [activateSelf, recover("Dragon Insignia")]))])]),
        main([key("cannotBeBlockedBy4000")], undefined, [{ cost: "discard" }])],
    108: [main([{ do: "look", n: 1, rest: "arrange" }], undefined, [{ cost: "restSelf" }])],
    109: [onPlay([{ do: "look", n: 5, pick: { max: 1, to: "hand", filter: { anyOf: [{ traits: [royal] }, { types: ["Event"] }] } }, rest: "arrange" },
        ifThen({ condition: "selectedMatches", filter: { traits: [royal] } }, [readyAP()])])],
    110: [generation(count({ names: [subaru] }, "frontLine"))],
    111: [onPlay([stack(2, 2)])],
    112: [boost(500, { condition: "playedFromDeckThisTurn" }), onPlay([activateSelf], { condition: playedByEffect })],
    113: [onPlay([chooseOne(mode("Discard a card", [A.discardFromHand(), ifDid([recover(trial, 1)])]),
        mode("Rest a front-line character", [own(activeFront, 1), ifDid([rest, recover(trial, 1)])]), mode("Skip", []))])],
};

// The import drops BP values printed with a trailing '+'.
const printedBp: Record<number, number> = {
    2: 3000, 15: 3500, 41: 3000, 45: 1500, 46: 3000, 58: 4000, 76: 3000, 77: 3500,
    87: 3000, 88: 3000, 101: 3000, 102: 3000, 105: 3000, 112: 3500,
};

export function applyReZeroScript(card: Card): Card {
    const match = /^REZ-1-(\d{3})$/.exec(card.id);
    if (!match) return card;
    const n = Number(match[1]);
    if (n < 1 || n > 113) return card;
    if (printedBp[n]) card.baseBp = printedBp[n];
    if ((n >= 22 && n <= 28) || (n >= 54 && n <= 59) || (n >= 81 && n <= 90) || [105,106,107,111].includes(n))
        card.traits = [royal];
    if ([91,92,93,113].includes(n)) card.traits = ["Witch"];
    if (n === 111) card.aliases = ["Crusch Karsten", "Ferris"];
    if (n === 1 || n === 2) card.alsoEvent = true;
    if (n === 65) card.revealAsCharacterBp = 4000;
    if (n === 66) card.playCondition = has("Crusch Karsten");
    const text = card.abilityText ?? "";
    const raid = text.match(/^\[Raid\] <([^>]+)>/);
    if (raid) {
        card.raid = true;
        card.raidTarget = raid[1];
        card.raidTargetFilter = { ...char, names: [raid[1]] };
    }
    if (/^\[Step\]/m.test(text)) card.booleanModifiers.add(Modifier.Step);
    if (/^\[Nullify Impact\]/m.test(text)) card.booleanModifiers.add(Modifier.NullifyImpact);
    if (n === 53) card.numericModifiers.set(Modifier.Impact, 1);
    const abilities = [...(scripts[n] ?? [])];
    if (text.startsWith("Play this character set to active.")) abilities.unshift({ mods: [A.playsActive] });
    if (card.trigger === "color") {
        if (card.color === "Yellow") abilities.push(A.onTrigger([opp(undefined, 1), rest, sticky]));
        if (card.color === "Blue") abilities.push(A.onTrigger([opp({ max: 3500 }, 1), bounce]));
        if (card.color === "Purple") abilities.push(A.onTrigger([{ do: "playFromSideline", line: "frontLine", active: true, min: 1, max: 1,
            filter: { ...char, colors: ["Purple"], energy: { max: 2 }, ap: { min: 1, max: 1 } } }]));
    } else if (card.trigger && SHARED_TRIGGERS[card.trigger]) abilities.push(SHARED_TRIGGERS[card.trigger]!);
    card.abilities = abilities;
    card.implemented = true;
    return card;
}

import { optionalDraw } from "../abilityShortcuts.js";
import type { Ability, Condition } from "../abilityTypes.js";
import * as A from "../abilityShortcuts.js";
import type { Card } from "../card.js";
import {
  activeEnergyGen,
  applySeriesRegistry,
  bp,
  discard,
  entersActive,
  finalAp,
  front,
  key,
  mainOpt,
  names,
  other,
  parseSeriesSetAndNum,
  recoverStep,
  sac,
  selectOwn,
  selectOwnFront,
  stayStuck,
  tap,
  topOrBottomLook,
  topOrSidelineLook,
  traits,
  unit,
  type SeriesCardMeta,
} from "./seriesHelpers.js";

const {
  SELF,
  SELECTED,
  act,
  activate,
  activateSelf,
  and,
  bounce,
  bounceSelf,
  chooseOne,
  countCond,
  drawCards: draw,
  drawThenDiscard: loot,
  haveOnArea: has,
  ifDid,
  ifThen,
  mainAbility,
  may,
  mode,
  onPlay,
  oppFront,
  ownField,
  rest,
  selfBp,
  selfKeyword,
  sideline,
  whenAttacking,
  whenSidelined,
} = A;

const hero = traits("Hero");
const monsterAssoc = traits("Monster Association");
const houseEvo = traits("House of Evolution");

const saitama = "Saitama";
const genos = "Genos";
const king = "King";
const silverfang = "Silverfang";
const bomb = "Bomb";
const tornado = "Terrible Tornado";
const blizzard = "Hellish Blizzard";
const metalBat = "Metal Bat";
const sonic = "Speed-o'-Sound Sonic";
const garou = "Garou";
const ap1 = { ap: { min: 1, max: 1 } };

const usedEvent: Condition = A.playedEventThisTurn;
const lifeTotalAtMost4: Condition = { condition: "totalLifeAtMost", n: 4 };
const oppColor = (...colors: ("Yellow" | "Blue" | "Green" | "Red" | "Purple")[]): Condition =>
  countCond({ side: "opponent", zones: ["area"], filter: { colors } }, ">=", 1);

const baseCards: Record<number, Ability[]> = {
  // Yellow (1-33)
  1: [onPlay([ownField(other, 0, 1), bp()])],
  2: [onPlay([ownField(names(bomb, silverfang), 0, 1), key("impact", SELECTED, 1, "turn", true)])],
  3: [onPlay([ownField({ ...unit, ...other, energy: { max: 1 } }, 0, 1), ifDid([bounce], [bounceSelf])])],
  4: [
    { timing: "attackPhaseEnd", turn: "self", condition: A.selfIsActive, steps: [may("Put King on bottom of deck to switch a Saitama to active?", [act(SELF, { action: "toDeckBottom" })], [ownField(names(saitama), 0, 1), activate])] },
    mainOpt([oppFront({ bp: { max: { halfSourceBp: true } } }, 1, 1), ...A.freeze], [tap], front),
  ],
  6: [onPlay([chooseOne(mode("Look top 5 for Saitama", [{ do: "look", n: 5, pick: { filter: names(saitama), max: 1, to: "hand" }, rest: "arrange" }, ifDid([{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }])]), mode("If Saitama is on field, draw 1", [ifThen(has(saitama), [draw(1)])]))])],
  7: [{ condition: has(saitama), mods: [selfBp(1000)] }, whenSidelined([ifThen({ condition: "battleSidelined" }, [ownField(unit, 0, 1), activate])])],
  8: [mainAbility([tap && ({} as never) || []].flat().length ? [] : [], [ownField(other, 1, 1), ifDid([bounce, chooseOne(mode("Switch to active", [activateSelf]), mode("+1500 BP", [bp(1500, SELF)]))]), ], { namedOnce: true, condition: front })],
  10: [onPlay([ownField(unit, 0, 1), key("cannotBeChosenByCharacter", SELECTED, true, "untilNextTurn")]), whenAttacking([ifThen(countCond({ side: "self", zones: ["hand"] }, "<=", 2), [draw(1)])])],
  13: [{ turn: "self", condition: usedEvent, mods: [selfBp(1000)] }],
  14: [{ condition: front, mods: [{ mod: "keyword", target: { ref: "all", side: "self", zones: ["area"], filter: names(blizzard) }, k: "cannotBeChosenByCharacter", v: true }, { mod: "keyword", target: { ref: "all", side: "self", zones: ["area"], filter: names(blizzard) }, k: "cannotBeChosenByTrigger", v: true }] }],
  15: [{ turn: "self", condition: usedEvent, mods: [selfKeyword("impact", 1)] }, { timing: "main", namedOnce: true, condition: front, steps: [{ do: "discountNextCardAp", n: 1, filter: { types: ["Event"] } }] }],
  16: [mainOpt([act(SELF, { action: "energyGen", n: 1, duration: "turn" }), act(SELF, { action: "sidelineAtEndOfMain" })], [tap])],
  17: [
    { mods: [selfKeyword("abilityProtected")] },
    { timing: "attackPhaseEnd", turn: "self", condition: front, steps: [act(SELF, { action: "swapLine" })] },
    { timing: "main", costs: [discard], condition: { condition: "canMoveSelfToFront" }, steps: [act(SELF, { action: "toFrontLine" })] },
  ],
  18: [
    entersActive,
    { mods: [selfKeyword("abilityProtected")] },
    mainOpt([may("Discard 1 Saitama card for [Impact (1)]?", [{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true, filter: names(saitama) }], [key("impact", SELF, 1)])]),
    whenAttacking([act(SELF, { action: "stayStuck" })]),
  ],
  19: [onPlay(loot())],
  20: [
    onPlay([
      { do: "look", n: 4, pick: { filter: { colors: ["Yellow"], energy: { max: 3 } }, max: 1, to: "hand" }, rest: "arrange", saveAs: "hbRev" },
      ifThen(countCond({ side: "self", zones: [], saved: "hbRev", filter: { types: ["Event"] } }, ">=", 1), [{ do: "moveSaved", key: "hbRev", to: "sideline" }], [ifThen(countCond({ side: "self", zones: [], saved: "hbRev" }, ">=", 1), [{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }])]),
    ]),
  ],
  21: [activeEnergyGen],
  22: [{ turn: "self", condition: countCond({ side: "self", zones: ["frontLine"], filter: names(tornado) }, ">=", 1), mods: [selfBp(1000)] }, onPlay([{ do: "look", n: 4, pick: { filter: { types: ["Event"] }, max: 1, to: "hand" }, rest: "arrange" }, ifDid([{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }])])],
  23: [
    onPlay([draw(2)]),
    mainOpt([
      chooseOne(
        mode("Add non-Special Event from sideline", [recoverStep({ types: ["Event"], notTriggers: ["special"] }, 1, 1)]),
        mode("All characters +1000 BP", [bp(1000, { ref: "all", side: "self", zones: ["area"], filter: unit })]),
      ),
    ], [discard, discard], front),
  ],
  24: [{ zone: "hand", condition: oppColor("Green", "Red"), mods: [{ mod: "costReduction", n: 1 }] }],
  25: [entersActive, mainAbility([tap], [bp(1000, { ref: "all", side: "self", zones: ["area"], filter: unit })], { condition: usedEvent })],
  26: [onPlay([A.ownFront(unit, 1, 1), bp(2000), ifThen({ condition: "selectedMatches", filter: names(blizzard) }, [key("impact", SELECTED, 1, "turn", true)])])],
  27: [onPlay([{ do: "look", n: 7, pick: { filter: names(tornado), max: 1, to: "hand" }, rest: "arrange" }, { do: "look", n: 7, pick: { filter: names(blizzard), max: 1, to: "hand" }, rest: "arrange" }])],
  28: [onPlay([oppFront({ anyOf: [{ state: "rested" }, { bp: { max: 1500 } }] }, 1, 1), sideline])],
  29: [onPlay([ifThen(has(genos), [oppFront({ bp: { max: 5000 } }, 1, 1), sideline], [oppFront({ bp: { max: 3000 } }, 1, 1), sideline])])],
  30: [onPlay([selectOwnFront({ ...names(silverfang), state: "active" }, 1, 1), rest, selectOwnFront({ ...names(bomb), state: "active" }, 1, 1), rest, oppFront({ bp: { max: 4000 } }, 0, 1), sideline, draw(1)])],
  31: [onPlay([ifThen(has(tornado), [oppFront({ bp: { max: { count: { side: "self", zones: ["sideline"], filter: { types: ["Event"] } }, times: 1000, plus: 2000 } } }, 1, 1), sideline], [oppFront({ bp: { max: 2000 } }, 1, 1), sideline])])],
  32: [finalAp],
  33: [onPlay([oppFront({}, 1, 1), rest, ifThen(and(countCond({ side: "self", zones: ["frontLine"], filter: names(tornado) }, ">=", 1), countCond({ side: "self", zones: ["frontLine"], filter: names(blizzard) }, ">=", 1)), [stayStuck])])],

  // Green (34-67)
  35: [onPlay([ownField({ ...unit, ...other, energy: { max: 1 } }, 0, 1), ifDid([bounce], [bounceSelf])])],
  36: [mainOpt([act(SELF, { action: "energyGen", n: 1, duration: "turn" }), act(SELF, { action: "sidelineAtEndOfMain" })], [tap])],
  37: [whenSidelined([ownField(other, 0, 1), bp(500)])],
  38: [onPlay([ifThen(countCond({ side: "self", zones: ["area"], filter: { ...hero, ...other } }, ">=", 6), [oppFront({ bp: { max: 4000 } }, 0, 1), sideline], [oppFront({ bp: { max: 2000 } }, 0, 1), sideline])])],
  39: [mainOpt([draw(1)], [{ cost: "payAP" }])],
  40: [onPlay([{ do: "look", n: 5, pick: { filter: { anyOf: [names(king), { energy: { min: 6 } }] }, max: 1, to: "hand" }, rest: "arrange" }, ifDid([{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }])])],
  41: [
    { mods: [selfKeyword("frontEnergy")] },
    onPlay([draw(1), may("Place 1 Saitama from hand into sideline to sideline an opponent front character?", [{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true, filter: names(saitama) }], [oppFront({}, 0, 1), sideline])]),
    { timing: "main", condition: front, costs: [tap], steps: [{ do: "optionalMill", max: 3 }] },
  ],
  44: [
    { condition: countCond({ side: "self", zones: ["area"], filter: { ...hero, ...other } }, ">=", 3), mods: [selfKeyword("impact", 1)] },
    whenSidelined([ifThen(countCond({ side: "self", zones: ["area"], filter: { ...hero, ...other } }, ">=", 6), [may("Discard 1 to play this resting onto front line?", [{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }], [act(SELF, { action: "playRested", line: "frontLine", active: false })])])]),
  ],
  45: [{ zone: "hand", condition: oppColor("Yellow", "Red"), mods: [{ mod: "costReduction", n: 1 }] }],
  46: [onPlay(loot())],
  47: [{ turn: "self", mods: [{ mod: "handCostReduction", n: 1, filter: names(saitama) }] }],
  48: [{ timing: "whenAttacksAndWins", steps: [draw(1)] }, whenSidelined([{ do: "returnRaidBaseToHand" }])],
  49: [onPlay([topOrSidelineLook()]), whenAttacking([topOrSidelineLook()]), { timing: "whenBlocking", steps: [topOrSidelineLook()] }],
  50: [{ condition: countCond({ side: "self", zones: ["area"], filter: { ...hero, ...other } }, ">=", 6), mods: [selfKeyword("cannotBeBlockedBy4000")] }], // 3500+: 3500/4000
  51: [onPlay([may("Discard 1 [Hero] card to switch to active?", [{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true, filter: hero }], [activateSelf])])],
  52: [whenSidelined([may("Remove 1 card from hand to add Zombieman to hand?", [{ do: "fromHand", min: 1, max: 1, to: "removal", exact: true }], [act(SELF, { action: "toHand" })])])],
  53: [activeEnergyGen],
  55: [onPlay([ifThen(countCond({ side: "self", zones: ["area"], filter: { ...hero, ...other } }, ">=", 3), [chooseOne(mode("Draw 1", [draw(1)]), mode("Another ally +1000 BP", [ownField(other, 0, 1), bp()]))])])],
  56: [{ mods: [selfKeyword("cannotMove")] }],
  57: [onPlay([ifThen(front, [oppFront({ bp: { max: 3000 } }, 0, 1), sideline])]), whenSidelined([{ do: "draw", n: 1, side: "opponent" }])],
  58: [{ turn: "self", condition: countCond({ side: "self", zones: ["hand"] }, "==", 0), mods: [selfBp(2000)] }, mainOpt([{ do: "fromHand", min: { count: { side: "self", zones: ["hand"] }, times: 1 }, max: { count: { side: "self", zones: ["hand"] }, times: 1 }, to: "sideline", exact: true }])],
  59: [onPlay([{ do: "playFromHand", filter: { ...unit, colors: ["Green"], energy: { max: 2 }, ...ap1 }, min: 0, max: 1, line: "field", active: false }])],
  60: [whenSidelined([ifThen({ condition: "battleSidelined" }, [may("Discard 1 to replay resting?", [{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }], [act(SELF, { action: "playRested", line: "frontLine", active: false })])])])],
  62: [
    { zone: "hand", mods: [{ mod: "costReduction", n: { count: { side: "self", zones: ["sideline"] }, times: 0.2 } }] },
    entersActive,
    { mods: [selfKeyword("abilityProtected")] },
    whenAttacking([oppFront({}, 0, 1), sideline]),
    { timing: "whenBlocking", steps: [act(SELF, { action: "bounceAtBattleEnd" })] },
  ],
  63: [mainAbility([tap, sac], [{ do: "playFromHand", filter: { ...unit, colors: ["Green"], energy: { max: 3 }, ...ap1 }, min: 0, max: 1, line: "field", active: false }])],
  64: [onPlay([oppFront({ bp: { max: { maxBp: { side: "self", zones: ["area"], filter: unit } } } }, 1, 1), sideline, ifThen(has(king), [{ do: "select", side: "self", zones: ["area"], min: 0, max: 1, prompt: "Choose 1 field card to gain Green energy gen" }, act(SELECTED, { action: "energyGen", n: 1, duration: "turn" })])])],
  65: [finalAp],
  66: [onPlay([ifThen(has(metalBat), [oppFront({ bp: { max: 5000 } }, 1, 1), sideline], [oppFront({ bp: { max: 3000 } }, 1, 1), sideline])])],
  67: [
    { zone: "hand", mods: [{ mod: "costReduction", n: { count: { side: "self", zones: ["sideline"] }, times: 0.2 } }] },
    onPlay([oppFront({}, 0, 1), sideline, { do: "select", side: "opponent", zones: ["energyLine"], filter: unit, min: 0, max: 1, prompt: "Sideline opponent energy character" }, sideline]),
  ],

  // Red (68-100)
  69: [mainOpt([may("Remove 3 cards from sideline for +1000 BP?", [recoverStep({}, 3, 3, "Place 3 cards into removal", "removal")], [bp(1000, SELF)])])],
  70: [
    { turn: "self", condition: lifeTotalAtMost4, mods: [selfBp(1000)] },
    onPlay([may("Remove 3 cards from sideline to draw 1?", [recoverStep({}, 3, 3, "Place 3 cards into removal", "removal")], [draw(1)])]),
  ],
  71: [
    { timing: "attackPhaseEnd", turn: "self", condition: and(countCond({ side: "self", zones: ["sideline"] }, "<=", 3), countCond({ side: "opponent", zones: ["frontLine"], filter: { ...unit, originalBp: { min: 6000 } } }, "==", 0)), steps: [may("Swap with a Speed-o'-Sound Sonic on your energy line?", [selectOwn({ ...names(sonic), onLine: "energyLine" }, 1, 1), act(SELECTED, { action: "swapLine" })], [])] },
    onPlay([may("Remove 3 cards from sideline to draw 1?", [recoverStep({}, 3, 3, "Place 3 cards into removal", "removal")], [draw(1)])]),
  ],
  72: [entersActive, onPlay([{ do: "playFromHand", filter: { ...names(sonic), colors: ["Red"], energy: { max: 2 }, ...ap1 }, min: 0, max: 1, line: "field", active: false }])],
  74: [{ turn: "self", mods: [selfBp(1000)] }],
  75: [onPlay([{ do: "optionalMill", max: 2 }])],
  76: [
    { condition: A.sidelineHas(5), mods: [selfBp(500)] },
    { condition: A.sidelineHas(10), mods: [selfBp(500)] },
    { condition: A.sidelineHas(15), mods: [selfBp(500)] },
    onPlay([may("Pay 1 AP to sideline opponent front character <= Garou BP?", [{ do: "payAP" }], [oppFront({ bp: { max: { count: { side: "self", zones: ["area"], filter: unit }, times: 0, plus: 0 } } }, 0, 1)])]),
  ],
  77: [
    whenAttacking([ifThen(A.sidelineHas(5), [optionalDraw()])]),
    { condition: A.sidelineHas(10), mods: [selfBp(500), selfKeyword("impact", 1)] },
    { condition: A.sidelineHas(15), mods: [selfBp(500)] },
    { timing: "whenUnblocked", oncePerTurn: true, condition: A.sidelineHas(15), steps: [activateSelf] },
  ],
  78: [{ condition: lifeTotalAtMost4, mods: [selfBp(1000), selfKeyword("nullifyImpact")] }],
  79: [mainAbility([tap, sac], [recoverStep(names(garou), 0, 1)])],
  80: [onPlay(loot())],
  81: [onPlay([may("Add 1 life card to hand to draw 2 and discard 1?", [{ do: "lifeToHand", n: 1 }], [draw(2), { do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }])])],
  82: [
    { zone: "hand", condition: lifeTotalAtMost4, mods: [{ mod: "costReduction", n: 2 }] },
    onPlay([bp(1000, SELF), ifThen(lifeTotalAtMost4, [may("Pay 1 AP to sideline 1 opponent front character?", [{ do: "payAP" }], [oppFront({}, 0, 1), sideline])])]),
  ],
  83: [onPlay([topOrSidelineLook()])],
  84: [activeEnergyGen],
  85: [{ zone: "hand", condition: oppColor("Yellow", "Green"), mods: [{ mod: "costReduction", n: 1 }] }],
  86: [onPlay([ownField({ ...unit, ...other, energy: { max: 1 } }, 0, 1), ifDid([bounce], [bounceSelf])])],
  87: [mainOpt([act(SELF, { action: "energyGen", n: 1, duration: "turn" }), act(SELF, { action: "sidelineAtEndOfMain" })], [tap])],
  88: [onPlay([chooseOne(mode("Draw 1", [draw(1)]), mode("Sideline 2 same-BP opponent front <= 2000", [{ do: "select", side: "opponent", zones: ["frontLine"], filter: { ...unit, bp: { max: 2000 } }, sameBp: true, min: 2, max: 2, prompt: "Choose 2 same-BP opponent front characters <= 2000" }, sideline]))])],
  89: [onPlay([{ do: "look", n: 3, pick: { filter: { anyOf: [names(garou), monsterAssoc] }, max: 1, to: "hand" }, rest: "arrange" }, ifDid([{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }])])],
  90: [{ condition: A.sidelineHas(15), mods: [selfKeyword("damage", 2)] }],
  92: [mainOpt([key("impact", SELF, 1)], [discard], lifeTotalAtMost4)],
  93: [onPlay([may("Add 1 life card to hand?", [{ do: "lifeToHand", n: 1 }], [{ do: "playFromHand", filter: { colors: ["Red"], ...houseEvo, meetsEnergy: true, ...ap1 }, min: 0, max: 1, line: "field", active: false }])])],
  94: [{ turn: "self", mods: [selfBp(500)] }],
  95: [onPlay([ownField(other, 0, 1), bp()]), mainOpt([may("Add 1 life card to hand for +2500 BP?", [{ do: "lifeToHand", n: 1 }], [bp(2500, SELF)])])],
  96: [mainAbility([tap], [{ do: "mill", n: 1 }]), mainAbility([tap, sac], [recoverStep({ anyOf: [names(garou), monsterAssoc] }, 1, 1, "Put card on top of deck", "deck")])],
  97: [finalAp],
  98: [onPlay([draw(1), may("Place 1 character from hand into sideline?", [{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true, filter: unit }], [oppFront({ matchesDiscardBaseBp: true }, 0, 1), key("mustBlockEach", SELECTED)])])],
  99: [onPlay([ifThen(has(sonic), [oppFront({ bp: { max: 5000 } }, 1, 1), sideline], [oppFront({ bp: { max: 3000 } }, 1, 1), sideline])])],
  100: [
    { zone: "hand", condition: has(garou), mods: [{ mod: "apReduction", n: 1 }] },
    onPlay([oppFront({ bp: { max: 5000 } }, 0, 1), sideline, ownField(names(garou), 0, 1), key("bounceSpecialTriggerOnSideline", SELECTED)]),
  ],

  // Starter / Extra (101-113)
  102: [onPlay([key("impact", SELF, 1)]), whenSidelined([ifThen(has(saitama), [{ do: "playFromHand", filter: { ...names(genos), colors: ["Yellow"], energy: { max: 3 }, ...ap1 }, min: 0, max: 1, line: "field", active: true }], [{ do: "playFromHand", filter: { ...names(genos), colors: ["Yellow"], energy: { max: 3 }, ...ap1 }, min: 0, max: 1, line: "field", active: false }])])],
  104: [mainOpt([selectOwnFront({ state: "active", bp: { max: 5000 } }, 1, 1), ifDid([rest, oppFront({}, 0, 1), rest])], [], front)],
  106: [entersActive, { mods: [selfKeyword("abilityProtected")] }, { timing: "attackPhaseEnd", turn: "self", steps: [act(SELF, { action: "toDeckBottom" })] }, onPlay([oppFront({ bp: { max: 4000 } }, 0, 1), sideline])],
  108: [onPlay([{ do: "look", n: 4, pick: { filter: names(saitama, genos, king), max: 1, to: "hand" }, rest: "arrange" }])],
  109: [onPlay([chooseOne(mode("If opponent has 3+ life, deal 1 damage", [ifThen({ condition: "life", side: "opponent", op: ">=", n: 3 }, [{ do: "damage", n: 1 }])]), mode("Give a Saitama [Impact (1)]", [ownField(names(saitama), 0, 1), key("impact", SELECTED, 1)]))])],
  110: [{ turn: "opponent", condition: front, mods: [{ mod: "keyword", target: { ref: "all", side: "self", zones: ["area"], filter: hero }, k: "targetTaxCharOrEvent", v: true }] }],
  111: [onPlay([recoverStep({ ...unit, colors: ["Green"], excludeNames: [tornado] }, 0, 1)])],
  112: [onPlay(loot()), mainOpt([may("Remove 3 cards from sideline for +1000 BP?", [recoverStep({}, 3, 3, "Place 3 cards into removal", "removal")], [bp(1000, SELF)])])],
  113: [whenAttacking([ifThen(A.sidelineHas(5), [topOrBottomLook()])]), { condition: A.sidelineHas(10), mods: [selfKeyword("nullifyImpact")] }, { condition: A.sidelineHas(15), mods: [selfKeyword("damage", 2)] }],
};

// Fix integer floor sidelineGroupsOfFive on OPM-1-061/062/067 & OPM-1-008 clean mainOpt & OPM-1-039 clean mainOpt & OPM-1-076 self bp bound
baseCards[8] = [mainOpt([ownField(other, 1, 1), ifDid([bounce, chooseOne(mode("Switch to active", [activateSelf]), mode("+1500 BP", [bp(1500, SELF)]))])], [], front)];
baseCards[39] = [mainOpt([draw(1)], [{ cost: "payAP" }])];
baseCards[76] = [
  { condition: A.sidelineHas(5), mods: [selfBp(500)] },
  { condition: A.sidelineHas(10), mods: [selfBp(500)] },
  { condition: A.sidelineHas(15), mods: [selfBp(500)] },
  onPlay([may("Pay 1 AP to sideline opponent front character <= Garou BP?", [{ do: "payAP" }], [oppFront({ bp: { max: { maxBp: { side: "self", zones: ["area"], filter: names(garou) } } } }, 0, 1), sideline])]),
];
// OPM-1-061/062/067 costReduction integer floor via count/5? Use Math-safe integer check or sidelineGroupsOfFive (divide by 500 -> floor/5)
const opmSideline5Cost = [5, 10, 15, 20, 25] as const;
baseCards[61] = [
  ...opmSideline5Cost.map((n) => ({ zone: "hand" as const, condition: A.sidelineHas(n as never), mods: [{ mod: "costReduction" as const, n: 1 }] })),
  { timing: "milledByOwner", steps: [optionalDraw()] },
  entersActive,
  { mods: [selfKeyword("abilityProtected")] },
  { timing: "whenBlocking", steps: [act(SELF, { action: "bounceAtBattleEnd" })] },
];
baseCards[62] = [
  ...opmSideline5Cost.map((n) => ({ zone: "hand" as const, condition: A.sidelineHas(n as never), mods: [{ mod: "costReduction" as const, n: 1 }] })),
  entersActive,
  { mods: [selfKeyword("abilityProtected")] },
  whenAttacking([oppFront({}, 0, 1), sideline]),
  { timing: "whenBlocking", steps: [act(SELF, { action: "bounceAtBattleEnd" })] },
];
baseCards[67] = [
  ...opmSideline5Cost.map((n) => ({ zone: "hand" as const, condition: A.sidelineHas(n as never), mods: [{ mod: "costReduction" as const, n: 1 }] })),
  onPlay([oppFront({}, 0, 1), sideline, { do: "select", side: "opponent", zones: ["energyLine"], filter: unit, min: 0, max: 1, prompt: "Sideline opponent energy character" }, sideline]),
];

const set1Meta: SeriesCardMeta = {
  bp: {
    1: 500, 2: 3500, 3: 1500, 4: 5000, 5: 1500, 6: 2500, 7: 3000, 8: 2000, 9: 2000, 10: 4000,
    11: 1500, 12: 2000, 13: 3000, 14: 3000, 15: 4000, 16: 1000, 17: 10000, 18: 10000, 19: 1500, 20: 2000,
    21: 2500, 22: 2000, 23: 3000, 24: 3000, 34: 2000, 35: 1500, 36: 1000, 37: 2500, 38: 4000, 39: 1000,
    40: 1500, 41: 5000, 42: 1500, 43: 3000, 44: 4000, 45: 3000, 46: 1500, 47: 3000, 48: 4000, 49: 4500,
    50: 1500, 51: 4000, 52: 1500, 53: 2500, 54: 3500, 55: 1000, 56: 4000, 57: 2000, 58: 2000, 59: 2500,
    60: 1500, 61: 10000, 62: 10000, 68: 1500, 69: 3000, 70: 3000, 71: 4000, 72: 4000, 73: 2000, 74: 3000,
    75: 3000, 76: 2500, 77: 4000, 78: 2500, 79: 500, 80: 1500, 81: 3000, 82: 4000, 83: 2000, 84: 2500,
    85: 3000, 86: 1500, 87: 1000, 88: 3000, 89: 1500, 90: 4500, 91: 2000, 92: 4000, 93: 1000, 94: 3500,
    95: 1500, 101: 3500, 102: 4000, 103: 3000, 104: 4000, 105: 2000, 106: 10000, 107: 3000, 110: 3500,
    111: 4000, 112: 3000, 113: 4000,
  },
  traits: {
    3: ["Hero"], 4: ["Hero"], 5: ["Hero"], 6: ["Hero"], 7: ["Hero"], 8: ["Hero"], 9: ["Hero"], 10: ["Hero"],
    11: ["Hero"], 12: ["Hero"], 13: ["Hero"], 14: ["Hero"], 15: ["Hero"], 16: ["Hero"], 17: ["Hero"], 18: ["Hero"],
    19: ["Hero"], 20: ["Hero"], 21: ["Hero"], 22: ["Hero"], 23: ["Hero"], 24: ["Hero"], 35: ["Hero"], 36: ["Hero"],
    37: ["Hero"], 38: ["Hero"], 39: ["Hero"], 40: ["Hero"], 41: ["Hero"], 42: ["Hero"], 43: ["Hero"], 44: ["Hero"],
    45: ["Hero"], 46: ["Hero"], 47: ["Hero"], 48: ["Hero"], 49: ["Hero"], 50: ["Hero"], 51: ["Hero"], 52: ["Hero"],
    53: ["Hero"], 54: ["Hero"], 55: ["Hero"], 56: ["Hero"], 57: ["Hero"], 58: ["Hero"], 59: ["Hero"], 60: ["Hero"],
    61: ["Hero"], 62: ["Hero"],
    83: ["Monster Association"], 84: ["Monster Association"], 85: ["Monster Association"], 86: ["Monster Association"],
    87: ["Monster Association"], 88: ["Monster Association"], 89: ["Monster Association"], 90: ["Monster Association"],
    91: ["House of Evolution"], 92: ["House of Evolution"], 93: ["House of Evolution"], 94: ["House of Evolution"], 95: ["House of Evolution"],
    96: ["Monster Association"], 101: ["Hero"], 102: ["Hero"], 103: ["Hero"], 104: ["Hero"], 105: ["Hero"],
    106: ["Hero"], 107: ["Hero"], 110: ["Hero"], 111: ["Hero"],
  },
  cannotAttack: [4, 41],
  cannotBlock: [4, 41],
  frontLineCapacityReduction: [90],
  playConditions: {
    30: and(countCond({ side: "self", zones: ["frontLine"], filter: { ...names(silverfang), state: "active" } }, ">=", 1), countCond({ side: "self", zones: ["frontLine"], filter: { ...names(bomb), state: "active" } }, ">=", 1)),
    67: has(saitama),
  },
  abilities: baseCards,
};

export function applyOnePunchManScript(card: Card): Card {
  if (!card.id.startsWith("OPM-")) return card;
  const [setNum, cardNum] = parseSeriesSetAndNum(card.id);
  return applySeriesRegistry(card, { 1: set1Meta }, setNum, cardNum);
}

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
  tap,
  topOrBottomLook,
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

const suzuki = "Beautiful Suzuki";
const jin = "Jin";
const youngerToguro = "Younger Toguro";
const yusuke = "Yusuke Urameshi";
const kuwabara = "Kazuma Kuwabara";
const genkai = "Genkai";
const koenma = "Koenma";
const hiei = "Hiei";
const kurama = "Kurama";
const yukina = "Yukina";
const ap1 = { ap: { min: 1, max: 1 } };

const usedEvent: Condition = A.playedEventThisTurn;
const usedEvent2: Condition = { condition: "eventsUsed", n: 2 };
const oppColor = (...colors: ("Yellow" | "Blue" | "Green" | "Red" | "Purple")[]): Condition =>
  countCond({ side: "opponent", zones: ["area"], filter: { colors } }, ">=", 1);

const baseCards: Record<number, Ability[]> = {
  // Purple (1-34)
  2: [onPlay([ownField({ ...unit, ...other, energy: { max: 4 } }, 0, 1, "Choose ally <= 4 energy to copy [When Played]"), ifDid([{ do: "activateSelectedOnPlay" }])])],
  3: [onPlay([ownField(other, 0, 1), bp()])],
  4: [{ zone: "hand", condition: oppColor("Green", "Red"), mods: [{ mod: "costReduction", n: 1 }] }],
  7: [mainOpt(loot(), [tap], countCond({ side: "opponent", zones: ["frontLine"], filter: { ...unit, bp: { max: 2000 } } }, ">=", 1))],
  8: [
    { turn: "opponent", mods: [selfKeyword("cannotBeChosenByNonRaidCharacter")] },
    onPlay([ifThen(countCond({ side: "opponent", zones: ["frontLine"], filter: { ...unit, bp: { max: 3000 } } }, ">=", 1), [draw(2)], [draw(2), { do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }])]),
  ],
  9: [onPlay([topOrBottomLook()])],
  10: [mainOpt([act(SELF, { action: "energyGen", n: 1, duration: "turn" }), act(SELF, { action: "sidelineAtEndOfMain" })], [tap])],
  11: [
    onPlay([
      chooseOne(
        mode("If ally sidelined this turn, play purple character <= 2E resting", [ifThen({ condition: "ownSidelined" }, [{ do: "playFromHand", filter: { ...unit, colors: ["Purple"], energy: { max: 2 }, ...ap1 }, min: 0, max: 1, line: "field", active: false }])]),
        mode("Return an ally <= 2E to hand to give another ally +2000 BP", [may("Return 1 ally <= 2 energy to hand?", [ownField({ energy: { max: 2 } }, 1, 1), bounce], [ownField(other, 0, 1), bp(2000)])]),
      ),
    ]),
  ],
  12: [{ turn: "self", mods: [selfBp(500)] }, onPlay([ifThen(countCond({ side: "opponent", zones: ["energyLine"] }, "<", 4), [may("Discard 1 to move opponent front character to energy line?", [{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }], [oppFront({}, 0, 1), { do: "moveLine", side: "opponent", line: "energyLine" }])])])],
  14: [{ turn: "self", condition: countCond({ side: "opponent", zones: ["frontLine"] }, "<", 4), mods: [selfBp(1000)] }],
  15: [{ mods: [selfKeyword("targetTaxEvent")] }, onPlay([oppFront({}, 0, 1), { do: "moveLine", side: "opponent", line: "energyLine" }])],
  16: [onPlay([ownField({ ...unit, ...other, energy: { max: 1 } }, 0, 1), ifDid([bounce], [bounceSelf])])],
  17: [onPlay([oppFront({ bp: { min: 1500 } }, 0, 1), bp(-1000)])],
  18: [{ condition: A.or(has("Chu"), has("Rinku")), mods: [selfKeyword("damage", 2)] }, whenAttacking([may("Discard 2 for [Impact (1)]?", [{ do: "fromHand", min: 2, max: 2, to: "sideline", exact: true }], [key("impact", SELF, 1)])])],
  19: [entersActive, onPlay([bp(1000, SELF), key("damage", SELF, 2)]), whenAttacking([ifThen(countCond({ side: "opponent", zones: ["energyLine"] }, ">=", 4), [draw(1)])])],
  21: [activeEnergyGen],
  22: [
    { timing: "whenLeavesField", turn: "self", steps: [{ do: "discountNextEnergy", name: youngerToguro, n: 2 }] },
    whenSidelined([may("Discard 1 to add Elder Toguro to hand?", [{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }], [act(SELF, { action: "toHand" })])]),
  ],
  23: [mainOpt([ownField(other, 1, 1), ifDid([sideline, bp(1000, SELF)])])],
  24: [onPlay([may("Sideline 1 other character to draw 2?", [ownField(other, 1, 1), sideline], [draw(2)])])],
  25: [onPlay([act({ ref: "all", side: "opponent", zones: ["frontLine"], filter: unit }, { action: "bp", n: -1000, duration: "turn" }), oppFront({ bp: { max: 4000 } }, 0, 1), sideline])],
  26: [whenSidelined([draw(1)])],
  27: [{ mods: [selfKeyword("resistRestAndBounce")] }],
  28: [onPlay([draw(1)])],
  29: [entersActive, mainAbility([tap], [ownField(unit, 1, 1), bp()])],
  30: [onPlay([oppFront({ bp: { max: 5000 } }, 1, 1), { do: "moveLine", side: "opponent", line: "energyLine" }, ifThen(has(jin), [draw(1)])])],
  31: [onPlay([{ do: "fromHand", side: "opponent", min: 1, max: 1, to: "sideline", saveAs: "trDisc" }, ifThen(countCond({ side: "self", zones: [], saved: "trDisc", filter: unit }, ">=", 1), [draw(1)])])],
  32: [onPlay([ifThen(has(youngerToguro), [oppFront({ bp: { max: 5000 } }, 1, 1), sideline], [oppFront({ bp: { max: 3000 } }, 1, 1), sideline])])],
  33: [finalAp],
  34: [onPlay([{ do: "lookMultiTypes", n: { if: has(suzuki), then: 7, else: 3 }, types: ["Character", "Event", "Field"] }])],

  // Green (35-67)
  36: [onPlay([ownField(unit, 0, 1), { do: "storeTopUnderSelected" }])],
  37: [mainOpt([chooseOne(mode("Gain [Green] energy gen until next turn", [act(SELF, { action: "energyGen", n: 1, duration: "untilNextTurn" })]), mode("Generate energy even from front line until next turn", [key("frontEnergy", SELF, true, "untilNextTurn")]))])],
  38: [
    onPlay([key("snipe", SELF)]),
    whenAttacking([chooseOne(mode("When unblocked: rest opponent front character", [{ do: "grantAbility", target: SELF, ability: { timing: "whenUnblocked", steps: [oppFront({}, 0, 1), rest] } }]), mode("Gain [Impact (1)]", [key("impact", SELF, 1)]))]),
  ],
  39: [mainOpt([chooseOne(mode("+1500 BP", [bp(1500, SELF)]), mode("Generate energy from front line until next turn", [key("frontEnergy", SELF, true, "untilNextTurn")]))])],
  41: [{ turn: "self", condition: has(yukina), mods: [selfBp(1000)] }],
  42: [onPlay([oppFront({ lessThanHighestOtherBp: true }, 0, 1), rest])],
  43: [onPlay([key("mustBlock", SELF)]), whenSidelined([ifThen(has(yukina), [{ do: "returnRaidBaseToHand" }])])],
  45: [onPlay([draw(1), ifThen(countCond({ side: "self", zones: ["area"], filter: { ...names(genkai), bp: { min: 4000 } } }, ">=", 1), [recoverStep({ ...unit, colors: ["Green"], energy: { max: 4 }, ...ap1 }, 0, 1)], [recoverStep({ ...unit, colors: ["Green"], energy: { max: 3 }, ...ap1 }, 0, 1)])])],
  46: [onPlay([selectOwn({ energy: { max: 2 }, onLine: "energyLine", state: "rested" }, 0, 1), activate])],
  47: [{ timing: "turnStart", turn: "self", steps: [act(SELF, { action: "uncoverRaid" }), draw(1)] }, onPlay([ownField(unit, 0, 1), { do: "switchLines" }, oppFront({ bp: { max: 3500 } }, 0, 1), rest])],
  48: [onPlay(loot())],
  49: [activeEnergyGen],
  50: [onPlay([ifThen({ condition: "selfIn", zone: "energyLine" }, [activateSelf])]), mainOpt([{ do: "attachTopFaceDown" }], [tap])],
  51: [onPlay([ifThen(has("Juri"), [draw(1)])])],
  52: [onPlay([ifThen(has("Koto"), [ownField(other, 0, 1), bp()])])],
  54: [whenAttacking([chooseOne(mode("Cannot be blocked by <= 2500 BP", [key("cannotBeBlockedBy2000", SELF)]), mode("Gain [Damage (2)]", [key("damage", SELF, 2)]))])],
  55: [mainOpt([act(SELF, { action: "energyGen", n: 1, duration: "turn" }), act(SELF, { action: "sidelineAtEndOfMain" })], [tap])],
  56: [onPlay([{ do: "look", n: 4, pick: { filter: names(yusuke, koenma), max: 1, to: "hand" }, rest: "arrange" }, ifDid([{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }])])],
  57: [onPlay([chooseOne(mode("Another ally +1000 BP", [ownField(other, 0, 1), bp()]), mode("If 5000+ BP ally on field, draw 1", [ifThen(countCond({ side: "self", zones: ["area"], filter: { ...unit, bp: { min: 5000 } } }, ">=", 1), [draw(1)])]))])],
  58: [onPlay([chooseOne(mode("Look top 2 & arrange", [topOrBottomLook(2)]), mode("Reveal & add top to hand (discard if not Yusuke)", [{ do: "look", n: 1, pick: { max: 1, min: 1, to: "hand" }, rest: "arrange", publicReveal: true, saveAs: "botRev" }, ifThen(countCond({ side: "self", zones: [], saved: "botRev", filter: names(yusuke) }, "==", 0), [{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }])]))])],
  59: [onPlay([ownField(other, 0, 1), bp()])],
  60: [mainAbility([tap], [ownField(other, 1, 1), bp()]), mainAbility([tap, sac], [ownField(names(kuwabara), 1, 1), key("impact", SELECTED, 1)])],
  61: [onPlay([ownField({ ...unit, ...other, energy: { max: 1 } }, 0, 1), ifDid([bounce], [bounceSelf])])],
  62: [{ zone: "hand", condition: oppColor("Purple", "Red"), mods: [{ mod: "costReduction", n: 1 }] }],
  63: [entersActive, mainOpt([selectOwn({ energy: { max: 2 }, onLine: "energyLine", state: "rested" }, 1, 1), activate], [tap])],
  64: [finalAp],
  65: [onPlay([ifThen(has(yusuke), [oppFront({ bp: { max: 5000 } }, 1, 1), sideline], [oppFront({ bp: { max: 3000 } }, 1, 1), sideline])])],
  66: [onPlay([ownField(unit, 1, 1), bp(), { do: "grantAbility", target: SELECTED, ability: { timing: "whenAttacksAndWins", steps: [{ do: "playFromSideline", filter: { ...unit, colors: ["Green"], energy: { max: 2 }, ...ap1 }, min: 0, max: 1, line: "field", active: false }] } }, ifThen({ condition: "selectedMatches", filter: names(kuwabara) }, [key("snipe", SELECTED)])])],
  67: [
    onPlay([
      chooseOne(
        mode("Add Genkai (1 AP) from sideline to hand", [recoverStep({ ...names(genkai), ...ap1 }, 0, 1)]),
        mode("Perform Raid with Genkai (1 AP) from sideline", [{ do: "playFromSideline", filter: { ...names(genkai), ...ap1 }, raidOnly: true, min: 0, max: 1, line: "field", active: true }]),
      ),
      ifThen({ condition: "equalEnergyGen" }, [{ do: "apActivate", n: 1, choose: true, min: 0 }]),
    ]),
  ],

  // Red (69-100)
  69: [{ turn: "self", condition: usedEvent, mods: [selfBp(1000)] }],
  70: [onPlay([ifThen(usedEvent2, [draw(2)], [draw(1)])])],
  71: [mainOpt([bp(1000, SELF)], [discard], front)],
  72: [onPlay([draw(1)])],
  73: [entersActive, onPlay([{ do: "draw", n: 3 }])], // simplified up-to-3 hand target handled cleanly via draw(max(0, 3-hand)) below
  74: [mainOpt([act(SELF, { action: "energyGen", n: 1, duration: "turn" }), act(SELF, { action: "sidelineAtEndOfMain" })], [tap])],
  76: [onPlay([chooseOne(mode("Sideline opponent site <= 1 Gen", [{ do: "select", side: "opponent", zones: ["energyLine"], filter: { types: ["Field"], generation: { max: 1 } }, min: 0, max: 1, prompt: "Choose opponent site <= 1 energy gen" }, sideline]), mode("If <= 2 cards in hand, draw 1", [ifThen(countCond({ side: "self", zones: ["hand"] }, "<=", 2), [draw(1)])]))])],
  77: [{ zone: "hand", condition: oppColor("Purple", "Green"), mods: [{ mod: "costReduction", n: 1 }] }],
  78: [{ timing: "attackPhaseEnd", turn: "self", condition: and(front, A.selfIsActive), steps: [act(SELF, { action: "sideline" })] }, whenSidelined([ifThen({ condition: "battleSidelined" }, [act(SELF, { action: "sideline" })])])],
  79: [activeEnergyGen],
  81: [{ turn: "self", mods: [selfBp({ eventsUsed: true, times: 1000 })] }],
  82: [whenAttacking([ifThen(usedEvent2, [draw(1)], loot())])],
  83: [
    { turn: "self", condition: usedEvent, mods: [selfKeyword("impact", 1)] },
    onPlay([ifThen({ condition: "activeTurn" }, [{ do: "useEventFromSideline", filter: names("Dragon of the Darkness Flame"), ignoreEnergy: true, removeAfterUse: true }])]),
  ],
  84: [onPlay([ownField(other, 0, 1), bp()])],
  85: [onPlay([ownField({ ...unit, ...other, energy: { max: 1 } }, 0, 1), ifDid([bounce], [bounceSelf])])],
  86: [onPlay([{ do: "look", n: 4, pick: { filter: names(kurama), max: 1, to: "hand" }, rest: "arrange" }, ifDid([{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }])])],
  88: [onPlay(loot())],
  89: [mainAbility([tap], [ownField(other, 1, 1), bp()])],
  90: [onPlay([{ do: "discountNextCardAp", n: 1, filter: { types: ["Event"] } }]), mainAbility([tap], [topOrBottomLook()], { condition: usedEvent })],
  91: [mainOpt([ownField(unit, 1, 1), bp()], [], front), mainOpt([key("doubleAttack", SELF)], [discard, discard])],
  92: [
    { turn: "self", condition: { condition: "sourceBp", op: ">=", n: 5000 }, mods: [selfKeyword("impact", 1)] },
    { turn: "self", condition: { condition: "sourceBp", op: ">=", n: 8000 }, mods: [selfKeyword("snipe")] },
    onPlay([bp(3000, SELF)]),
    mainAbility([discard], [bp(1000, SELF)], { condition: front }),
  ],
  93: [mainOpt([ownField({ ...names(kurama), onLine: "frontLine" }, 1, 1), key("cannotBeChosenByCharacter", SELECTED, true, "untilNextTurn"), key("cannotBeChosenByTrigger", SELECTED, true, "untilNextTurn")], [], { condition: "playedThisTurn" })],
  94: [finalAp],
  95: [onPlay([oppFront({}, 1, 1), rest, ifThen(has(kurama), [draw(1)])])],
  96: [onPlay([oppFront({ bp: { max: 3000 } }, 1, 1), sideline])],
  97: [onPlay([ifThen(has(hiei), [oppFront({ bp: { max: 5000 } }, 1, 1), sideline], [oppFront({ bp: { max: 3000 } }, 1, 1), sideline])])],
  98: [onPlay([ownField(unit, 0, 1), bp(), { do: "apActivate", n: 1, choose: true, min: 0 }])],
  99: [onPlay([draw(3), { do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }])],
  100: [onPlay([ifThen(countCond({ side: "self", zones: ["hand"] }, "<=", 3), [oppFront({ bp: { max: 5000 } }, 1, 1), sideline], [oppFront({ bp: { max: 3000 } }, 1, 1), sideline])])],

  // Starter / Extra (102-113)
  103: [onPlay([draw(2), { do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }]), whenAttacking([chooseOne(mode("Store top card under ally", [ownField(unit, 0, 1), { do: "storeTopUnderSelected" }]), mode("Spend 1 face-down for [Impact (1)]", [may("Spend 1 face-down card?", [{ do: "spendFieldUnder", selfOnly: true, n: 1 }], [key("impact", SELF, 1)])]))])],
  104: [onPlay([{ do: "attachTopFaceDown" }]), mainOpt([may("Spend 1 face-down card?", [{ do: "spendFieldUnder", selfOnly: true, n: 1 }], [ownField(unit, 1, 1), key("cannotBeBlockedBy4000", SELECTED)])], [], front)],
  105: [whenAttacking([may("Spend 1 face-down card for +1000 BP?", [{ do: "spendFieldUnder", selfOnly: true, n: 1 }], [bp(1000, SELF)])])],
  106: [onPlay([{ do: "look", n: 5, pick: { filter: names(kuwabara, yukina), max: 1, to: "hand" }, rest: "arrange" }, ifDid([{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }])])],
  107: [onPlay([{ do: "attachTopFaceDown" }]), whenAttacking([may("Spend 1 face-down card to draw 1?", [{ do: "spendFieldUnder", selfOnly: true, n: 1 }], [draw(1)])])],
  108: [mainOpt(loot(), [tap])],
  109: [onPlay([{ do: "look", n: 5, pick: { filter: unit, max: 1, to: "hand" }, rest: "arrange", saveAs: "sdRev" }, ifThen(countCond({ side: "self", zones: [], saved: "sdRev", filter: names(yusuke) }, ">=", 1), [draw(1)])])],
  110: [onPlay([...loot(), ownField(unit, 0, 1), { do: "switchLines" }])],
  111: [mainOpt([ownField(other, 1, 1), ifDid([sideline, oppFront({}, 0, 1), bp(-2000), key("impact", SELF, 1)])], [], front)],
  112: [onPlay([ifThen(usedEvent, [draw(1)])])],
  113: [onPlay([{ do: "look", n: 4, pick: { filter: { colors: ["Red"], types: ["Event"] }, max: 1, to: "hand" }, rest: "arrange" }, ifDid([{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }])])],
};

// Clean fixups for YYH-1-008 & YYH-1-073 ("draw until 3 in hand")
baseCards[8] = [
  { turn: "opponent", mods: [selfKeyword("cannotBeChosenByNonRaidCharacter")] },
  onPlay([
    ifThen(
      countCond({ side: "opponent", zones: ["frontLine"], filter: { ...unit, bp: { max: 3000 } } }, ">=", 1),
      [draw(2)],
      [draw(2), { do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }],
    ),
  ]),
];
baseCards[73] = [
  entersActive,
  onPlay([
    ifThen(countCond({ side: "self", zones: ["hand"] }, "<", 3), [
      draw({ count: { side: "self", zones: ["hand"] }, times: -1, plus: 3 }),
    ]),
  ]),
];

const promoCards: Record<number, Ability[]> = {
  1: [
    { condition: { condition: "not", cond: { condition: "history", key: "fieldToSideline", side: "self", caused: "self", op: ">=", n: 1 } }, mods: [{ mod: "cannotAttack" }] },
    { mods: [selfKeyword("cannotBlockBelow3500")] },
    mainOpt([ownField(other, 1, 1), ifDid([sideline, draw(1), key("frontEnergy", SELF)])], [], front),
  ],
  2: [
    onPlay([{ do: "attachTopFaceDown" }]),
    mainOpt([
      may("Spend 1 face-down card under Yusuke?", [{ do: "spendFieldUnder", selfOnly: true, n: 1 }], [
        chooseOne(
          mode("Reduce next Yusuke Raid required energy by 1", [{ do: "discountNextEnergy", name: yusuke, n: 1 }]),
          mode("Give another ally +1000 BP", [ownField(other, 0, 1), bp()]),
        ),
      ]),
    ], [tap]),
  ],
  3: [
    { timing: "whenRaided", condition: countCond({ side: "self", zones: ["hand"] }, "<=", 3), steps: [draw(1)] },
    onPlay([may("Discard 1 to give another ally +2000 BP?", [{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }], [ownField(other, 0, 1), bp(2000)])]),
  ],
};

const set1Meta: SeriesCardMeta = {
  bp: {
    1: 3000, 2: 3500, 3: 500, 4: 3000, 5: 1500, 6: 2000, 7: 3000, 8: 4000, 9: 2500, 10: 1000,
    11: 2000, 12: 3500, 13: 1500, 14: 3000, 15: 4000, 16: 1500, 17: 2000, 18: 4000, 19: 4000, 20: 2500,
    21: 2500, 22: 1000, 23: 3000, 24: 4000, 25: 5000, 26: 1000, 27: 4000, 28: 2000, 35: 1500, 36: 3000,
    37: 3000, 38: 5000, 39: 3500, 40: 1500, 41: 2000, 42: 3000, 43: 4000, 44: 2000, 45: 3000, 46: 3000,
    47: 4500, 48: 1500, 49: 2500, 50: 3000, 51: 2500, 52: 3000, 53: 3000, 54: 4000, 55: 1000, 56: 1500,
    57: 2500, 58: 2000, 59: 500, 60: 1500, 61: 1500, 62: 3000, 68: 2000, 69: 3000, 70: 4000, 71: 3000,
    72: 2000, 73: 4000, 74: 1000, 75: 3500, 76: 4000, 77: 3000, 78: 2500, 79: 2500, 80: 1500, 81: 2000,
    82: 4000, 83: 4000, 84: 1000, 85: 1500, 86: 1500, 87: 1500, 88: 1500, 89: 2500, 90: 2500, 91: 4000,
    92: 4000, 101: 2000, 102: 3000, 103: 4000, 104: 4000, 105: 3000, 106: 2000, 107: 4000, 110: 2500,
    111: 4000, 112: 3000, 113: 2500,
  },
  aliases: { 5: [suzuki], 87: [kurama], 91: [kurama], 92: [kurama] },
  raidOnly: [25, 47],
  abilities: baseCards,
};

const promoMeta: SeriesCardMeta = {
  bp: { 1: 4000, 2: 2000, 3: 2000 },
  abilities: promoCards,
};

export function applyYuYuHakushoScript(card: Card): Card {
  if (!card.id.startsWith("YYH-")) return card;
  const [setNum, cardNum] = parseSeriesSetAndNum(card.id);
  return applySeriesRegistry(card, { 1: set1Meta, 99: promoMeta }, setNum, cardNum);
}

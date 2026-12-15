import { optionalDraw } from "../abilityShortcuts.js";
import * as A from "../abilityShortcuts";
import type { Ability, AbilityTiming, CardAction, CardFilter, Condition, ContinuousMod, KeywordName, Side, Step, TargetRef, Value } from "../abilityTypes";
import type { Card } from "../card";
import {
  SELECTED,
  SELF,
  act,
  allCards,
  and,
  continuous,
  countCond,
  discardFromHand,
  drawCards,
  drawThenDiscard,
  may,
  mill,
  mode,
  opponentDiscards,
  whenAttacking,
  onPlay,
  whenSidelined,
} from "../abilityShortcuts";
import {
  type SeriesCardMeta,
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
  pay,
  recoverStep,
  sac,
  selectOwn,
  selectOwnFront,
  stayStuck,
  tap,
  topOrBottomLook,
  traits,
  unit,
} from "./seriesHelpers";

const { mainAbility } = A;
const all = allCards;
const count = countCond;
const draw = drawCards;
const loot = (): Step[] => drawThenDiscard(1);
const discardCards = (n: Value = 1, side: Side = "self"): Step =>
  side === "opponent" ? opponentDiscards(n) : discardFromHand(n);
const look = (
  n: Value,
  filter?: CardFilter,
  max: Value = 1,
  opts: Partial<Extract<Step, { do: "look" }>["pick"]> & {
    rest?: Extract<Step, { do: "look" }>["rest"];
    saveAs?: string;
    publicReveal?: boolean;
  } = {},
): Step => {
  const { rest = "arrange", saveAs, publicReveal, ...pick } = opts;
  return {
    do: "look",
    n,
    ...(saveAs ? { saveAs } : {}),
    ...(publicReveal ? { publicReveal } : {}),
    pick: { ...(filter ? { filter } : {}), max, to: "hand", ...pick },
    rest,
  };
};
const modes = (countN: number, m: Extract<Step, { do: "modes" }>["modes"]): Step => ({ do: "modes", count: countN, modes: m });
const onAttack = whenAttacking;
const onSidelined = whenSidelined;
const triggered = (timing: AbilityTiming, steps: Step[], extra: Omit<Ability, "timing" | "steps"> = {}): Ability =>
  ({ timing, steps, ...extra });
const onAttacksAndWins = (steps: Step[], extra: Omit<Ability, "timing" | "steps"> = {}): Ability =>
  triggered("whenAttacksAndWins", steps, extra);
const onAttacksAndLoses = (steps: Step[], extra: Omit<Ability, "timing" | "steps"> = {}): Ability =>
  triggered("whenAttacksAndLoses", steps, extra);
const selfMod = (m: ContinuousMod): ContinuousMod => m;
const keyword = (k: KeywordName, target: TargetRef = SELF, v: number | boolean = true): ContinuousMod =>
  ({ mod: "keyword", target, k, v });
const gainEnergy = (n: Value = 1): ContinuousMod => A.energyGen(n);
const buffSelf = (n: Value): ContinuousMod => A.selfBp(n);
const selfKeyword = A.selfKeyword;

const selfCount = (
  filter: CardFilter,
  n: number,
  zones: ("frontLine" | "energyLine" | "area" | "sideline" | "hand")[] = ["area"],
): Condition => count({ side: "self", zones, filter }, ">=", n);

const hasField = (...n: string[]) => selfCount(names(...n), 1);
const oppFront = (bpMax?: number, extra: CardFilter = {}): CardFilter => ({
  ...unit,
  ...(bpMax !== undefined ? { bp: { max: bpMax } } : {}),
  ...extra,
});
const selectOppFront = (filter: CardFilter, min = 0, max = 1, prompt = "Choose a character on your opponent's front line"): Step => ({
  do: "select",
  side: "opponent",
  zones: ["frontLine"],
  filter,
  min,
  max,
  prompt,
});
const selectOppField = (filter: CardFilter, min = 0, max = 1, prompt = "Choose a character on your opponent's field"): Step => ({
  do: "select",
  side: "opponent",
  zones: ["area"],
  filter,
  min,
  max,
  prompt,
});
const actOppFront = (bpMax: number | undefined, action: CardAction, min = 0, max = 1, extra: CardFilter = {}): Step[] => [
  selectOppFront(oppFront(bpMax, extra), min, max),
  act(SELECTED, action),
];
const apActivate = (n = 1): Step => ({ do: "apActivate", n, choose: true, min: 0 });
const kmyEnergyTapSac = (): Ability[] => [
  mainOpt([
    act(SELF, { action: "energyGen", n: 1, duration: "turn" }),
    act(SELF, { action: "sidelineAtEndOfMain" }),
  ], [tap]),
];
const kmyReturnE1 = (): Ability[] => [
  onPlay([
    selectOwn({ ...other, energy: { max: 1 } }, 1, 1, "Choose another character with 1 or less required energy to return to your hand"),
    { do: "if", cond: { condition: "did" }, then: [act(SELECTED, { action: "toHand" })], else: [act(SELF, { action: "toHand" })] },
  ]),
];
const kmyOpponentColorDiscount = (c1: "Yellow" | "Purple" | "Red", c2: "Yellow" | "Purple" | "Red"): Ability[] => [
  continuous([selfMod({ mod: "costReduction", n: 1 })], {
    zone: "hand",
    condition: { condition: "count", spec: { side: "opponent", zones: ["area"], filter: { colors: [c1, c2] } }, op: ">=", n: 1 },
  }),
];
const kmySpecialIf = (baseMax: number, upgradedMax: number, cond: Condition): Ability[] => [
  onPlay([
    {
      do: "if",
      cond,
      then: actOppFront(upgradedMax, { action: "sideline" }, 1, 1),
      else: actOppFront(baseMax, { action: "sideline" }, 1, 1),
    },
  ]),
];
const hashiraOrKagayaCount = (n: number): Condition =>
  selfCount({ ...other, anyOf: [names("Kagaya Ubuyashiki"), traits("Hashira")] }, n);
const byZohakuten: Condition = count({ side: "self", zones: [], saved: "eventSource", filter: names("Zohakuten") }, ">=", 1);
const tengenGroup: CardFilter = { anyOf: [names("Tengen Uzui"), traits("Tengen's Wife"), traits("Disguised")] };
const nichirinChosenThisTurn: Condition = { condition: "chosenByNichirinThisTurn" };
const nichirinTriggered = (steps: Step[], extra: Partial<Ability> = {}): Ability =>
  triggered("whenChosenByNichirin", steps, { oncePerTurn: true, ...extra });
const eventOrRengokuDiscard: Condition = { condition: "discardedBy", types: ["Event"], names: ["Kyojuro Rengoku"] };
const byEventOrRengoku: CardFilter = { anyOf: [{ types: ["Event"] }, names("Kyojuro Rengoku")] };
const lookTwoSpecific = (group1: CardFilter, label1: string, group2: CardFilter, label2: string, n: number, discardIfTwo = false): Step[] => [
  { do: "look", n, saveAs: "kmyLook", rest: "keep" },
  { do: "select", side: "self", zones: ["deck"], filter: { inSaved: "kmyLook", ...group1 }, min: 0, max: 1, prompt: `Reveal up to one ${label1}`, saveAs: "kmyPick1" },
  { do: "select", side: "self", zones: ["deck"], filter: { inSaved: "kmyLook", ...group2 }, min: 0, max: 1, prompt: `Reveal up to one ${label2}`, saveAs: "kmyPick2" },
  { do: "moveSaved", key: "kmyPick1", to: "hand" },
  { do: "moveSaved", key: "kmyPick2", to: "hand" },
  { do: "moveSaved", key: "kmyLook", to: "deckBottom", onlyFromZone: "deck" },
  ...(discardIfTwo
    ? [{
        do: "if" as const,
        cond: and({ condition: "savedCount", keys: ["kmyPick1"], min: 1 }, { condition: "savedCount", keys: ["kmyPick2"], min: 1 }),
        then: [discardCards(1)],
      }]
    : []),
];
const zohakutenTier = (n: number): Condition => count({ side: "self", zones: [], sourceStack: true }, ">=", n);

const TABLES: Record<number, SeriesCardMeta> = {
  1: {
    bp: {
      1: 2500, 2: 1500, 3: 2500, 4: 1000, 5: 1500, 6: 3000, 7: 4000, 8: 4000, 9: 1500, 10: 3000,
      11: 3500, 12: 2000, 13: 3000, 14: 2500, 15: 2500, 16: 2000, 17: 3000, 18: 3000, 19: 1500, 20: 4000,
      21: 2500, 22: 2000, 23: 3000, 24: 4000, 25: 4000, 26: 4500, 27: 4000, 34: 2000, 35: 5000, 36: 3000,
      37: 1000, 38: 2500, 39: 3000, 40: 2000, 41: 1500, 42: 1500, 43: 3000, 44: 2500, 45: 4000, 46: 2000,
      47: 1000, 48: 3500, 49: 2000, 50: 2500, 51: 4000, 52: 4000, 53: 2000, 54: 3000, 55: 4000, 56: 4000,
      57: 2000, 58: 3000, 59: 3500, 60: 1500, 68: 1500, 69: 2500, 70: 3500, 71: 4000, 72: 2500, 73: 2500,
      74: 2500, 75: 1000, 76: 1500, 77: 2500, 78: 5000, 79: 4000, 80: 3000, 81: 2000, 82: 2000, 83: 3000,
      84: 2500, 85: 1500, 86: 2000, 87: 4000, 88: 1500, 89: 3500, 90: 4000, 91: 3000, 92: 2000, 93: 2500,
      101: 2000, 102: 3000, 103: 4000, 104: 3000, 105: 2000, 106: 3000, 107: 4000,
    },
    traits: {
      17: ["Hashira"], 18: ["Hashira"], 19: ["Hashira"], 20: ["Hashira"], 21: ["Hashira"], 22: ["Hashira"],
      23: ["Hashira"], 24: ["Hashira"], 25: ["Hashira"], 26: ["Hashira"], 27: ["Hashira"],
      44: ["Lower Rank Demon"], 45: ["Lower Rank Demon"], 46: ["Lower Rank Demon"], 47: ["Lower Rank Demon"],
      48: ["Lower Rank Demon"], 49: ["Lower Rank Demon"], 50: ["Lower Rank Demon"],
      51: ["Upper Rank Demon"], 52: ["Upper Rank Demon"], 53: ["Upper Rank Demon"], 54: ["Upper Rank Demon"],
      55: ["Upper Rank Demon"], 56: ["Upper Rank Demon"], 57: ["Upper Rank Demon"], 58: ["Upper Rank Demon"],
      59: ["Upper Rank Demon"], 60: ["Upper Rank Demon"],
      82: ["Tengen's Wife"], 83: ["Tengen's Wife"], 84: ["Tengen's Wife"],
      85: ["Hashira"], 86: ["Hashira"], 87: ["Hashira"], 88: ["Hashira"], 89: ["Hashira"], 90: ["Hashira"],
      91: ["Disguised"], 92: ["Disguised"], 93: ["Disguised"], 107: ["Hashira"],
    },
    aliases: {
      36: ["Muzan Kibutsuji"],
      37: ["Muzan Kibutsuji"],
      38: ["Muzan Kibutsuji"],
      60: ["Daki"],
      91: ["Inosuke Hashibira"],
      92: ["Tanjiro Kamado"],
      93: ["Zenitsu Agatsuma"],
    },
    minSidelineForFrontLine: {
      35: 20,
    },
    abilities: {
      1: [onPlay([
        look(4, names("Tanjiro Kamado", "Nezuko Kamado", "Inosuke Hashibira"), 1),
        { do: "if", cond: { condition: "did" }, then: [discardCards(1)] },
      ])],
      2: [mainAbility([tap, discard, sac], [apActivate(1)])],
      3: [mainAbility([tap], [selectOwn(other, 1, 1), bp(1000)])],
      4: kmyEnergyTapSac(),
      5: [],
      6: [onPlay([{ do: "playFromHand", filter: { ...unit, ...names("Nezuko Kamado"), energy: { max: 2 }, ap: { min: 1, max: 1 } }, min: 0, max: 1, line: "frontLine", active: false }])],
      7: [onPlay(actOppFront(3000, { action: "sideline" }))],
      8: [onPlay([
        recoverStep({ ...names("Nezuko Kamado"), energy: { max: 3 }, ap: { min: 1, max: 1 } }, 0, 1),
        { do: "playFromHand", filter: { ...unit, ...names("Nezuko Kamado"), energy: { max: 3 }, ap: { min: 1, max: 1 } }, min: 0, max: 1, line: "field", active: false, chooseLine: true },
      ])],
      9: [continuous([buffSelf(1000)], { turn: "self", condition: hasField("Tanjiro Kamado") })],
      10: [onPlay([selectOppFront(oppFront(undefined, { bp: { min: 1500 } }), 0, 1), act(SELECTED, { action: "bp", n: -1000, duration: "turn" })], { condition: and(front, hasField("Tanjiro Kamado")) })],
      11: [
        continuous([buffSelf(500)], { turn: "self", condition: hasField("Tanjiro Kamado") }),
        onAttack([may("Swap a <Tanjiro Kamado> on your front line with another character on your energy line?", [], [
          { do: "chooseSwap", front: { ...unit, ...names("Tanjiro Kamado") }, energy: { ...unit, ...other }, frontPrompt: "Choose <Tanjiro Kamado> on your front line", energyPrompt: "Choose another character on your energy line" },
        ])]),
      ],
      12: [],
      13: [triggered("oppFrontSidelined", [may("Draw 1 card and discard 1 card?", [], [...loot()])], { oncePerTurn: true, turn: "self" })],
      14: [continuous([gainEnergy(1)], { condition: A.selfIsActive })],
      15: [
        triggered("attackPhaseEnd", [act(SELF, { action: "sideline" })], { turn: "self", condition: and(front, A.selfIsActive) }),
        onAttacksAndLoses([act(SELF, { action: "sideline" })]),
      ],
      16: [],
      17: [onPlay([...loot()])],
      18: [],
      19: kmyReturnE1(),
      20: [onPlay([{
        do: "if",
        cond: hashiraOrKagayaCount(6),
        then: actOppFront(4000, { action: "sideline" }),
        else: [{ do: "if", cond: hashiraOrKagayaCount(3), then: actOppFront(3000, { action: "sideline" }) }],
      }], { condition: front })],
      21: [onPlay([{
        do: "modes",
        count: 1,
        countValue: { if: hashiraOrKagayaCount(6), then: 3, else: 1 },
        modes: [
          mode("Draw a card", [draw(1)]),
          mode("Switch an opponent's front-line character with <=3000 BP to resting", actOppFront(3000, { action: "rest" })),
          mode("Give another character on your field +1000 BP", [selectOwn(other, 0, 1), bp(1000)]),
        ],
      }])],
      22: [],
      23: kmyOpponentColorDiscount("Purple", "Red"),
      24: [
        onPlay([selectOppFront(unit, 0, 1), act(SELECTED, { action: "rest" }), stayStuck]),
        onSidelined(actOppFront(undefined, { action: "rest" })),
      ],
      25: [onAttack([draw(1)])],
      26: [continuous([selfKeyword("impact")], { condition: hashiraOrKagayaCount(3) })],
      27: [continuous([selfKeyword("doubleBlock")], { condition: hashiraOrKagayaCount(3) })],
      28: [mainAbility([tap, sac], [recoverStep({ types: ["Character"], colors: ["Yellow"], energy: { max: 3 } }, 0, 2)])],
      29: [finalAp],
      30: [onPlay([
        look(4, {}, 1, { min: 0, saveAs: "hmPick" }),
        { do: "if", cond: { condition: "selectedMatches", filter: traits("Hashira") }, then: [apActivate(1)] },
      ])],
      31: kmySpecialIf(3000, 5000, hashiraOrKagayaCount(3)),
      32: [onPlay([
        ...actOppFront(undefined, { action: "rest" }, 1, 1),
        selectOwn(names("Sakonji Urokodaki"), 0, 1, "Choose <Sakonji Urokodaki> to switch to active"),
        act(SELECTED, { action: "activate" }),
      ])],
      33: kmySpecialIf(3000, 5000, hasField("Tanjiro Kamado")),
      34: [onPlay([
        look(5, traits("Lower Rank Demon"), 1),
        { do: "if", cond: { condition: "did" }, then: [discardCards(1)] },
      ])],
      35: [],
      36: [mainOpt([selectOwn(other, 1, 1, "Choose another character on your field to sideline"), act(SELECTED, { action: "sideline" }), { do: "if", cond: { condition: "did" }, then: [mill(1), bp(1000, SELF)] }])],
      37: kmyEnergyTapSac(),
      38: [continuous([gainEnergy(1)], { condition: A.selfIsActive })],
      39: kmyOpponentColorDiscount("Yellow", "Red"),
      40: [],
      41: [onSidelined([modes(1, [
        mode("Move a character on your field to the other line", [selectOwn({}, 0, 1), { do: "if", cond: { condition: "did" }, then: [{ do: "moveOtherLine" }] }]),
        mode("Swap one character on your front line and energy line", [
          may("Swap a character on your front line with one on your energy line?", [], [
            { do: "chooseSwap", front: unit, energy: unit, frontPrompt: "Choose front-line character", energyPrompt: "Choose energy-line character" },
          ]),
        ]),
      ])])],
      42: kmyReturnE1(),
      43: [mainAbility([tap, discard], [modes(1, [
        mode("Move a character on your field to the other line", [selectOwn({}, 1, 1), { do: "if", cond: { condition: "did" }, then: [{ do: "moveOtherLine" }] }]),
        mode("Swap one character on your front line and energy line", [
          { do: "chooseSwap", front: unit, energy: unit, frontPrompt: "Choose front-line character", energyPrompt: "Choose energy-line character" },
        ]),
      ])])],
      44: [onPlay([{ do: "if", cond: { condition: "sidelinedCount", n: 1 }, then: [draw(1)] }])],
      45: [
        continuous([buffSelf(500)], { condition: selfCount({}, 15, ["sideline"]) }),
        onPlay([draw(2), discardCards(1)]),
      ],
      46: [onSidelined([draw(1)])],
      47: [onSidelined([draw(1)])],
      48: [onSidelined(actOppFront(undefined, { action: "bp", n: -2000, duration: "turn" }), { turn: "self" })],
      49: [onSidelined([...loot()])],
      50: [onPlay([{ do: "if", cond: { condition: "sidelinedCount", n: 1 }, then: actOppFront(undefined, { action: "bp", n: -1500, duration: "turn" }) }])],
      51: [],
      52: [entersActive, onPlay([may("Place 2 cards from your hand into your sideline to gain [Snipe] and [Impact (1)]?", [{ do: "fromHand", min: 2, max: 2, to: "sideline", exact: true }], [key("snipe", SELF), key("impact", SELF, 1)])])],
      53: [mainOpt([draw(1)], [pay])],
      54: [onPlay([{ do: "if", cond: hasField("Daki"), then: [...loot()] }])],
      55: [
        onAttacksAndWins([act(SELF, { action: "activate" })], { oncePerTurn: true }),
        onAttack([{ do: "if", cond: hasField("Daki"), then: [draw(1)] }]),
      ],
      56: [
        onPlay(actOppFront(3000, { action: "sideline" }), { condition: front }),
        onSidelined([
          look(3, names("Daki"), 1),
          { do: "if", cond: { condition: "did" }, then: [discardCards(1)] },
        ]),
      ],
      57: [onSidelined([
        look(6, names("Gyutaro"), 1),
        { do: "if", cond: { condition: "did" }, then: [discardCards(1)] },
      ])],
      58: [
        onPlay([{ do: "playFromSideline", filter: { ...unit, ...names("Gyutaro"), energy: { max: 3 }, ap: { min: 1, max: 1 } }, min: 0, max: 1, line: "frontLine", active: true }]),
        onSidelined([{ do: "playFromSideline", filter: { ...unit, ...names("Gyutaro"), energy: { max: 3 }, ap: { min: 1, max: 1 } }, min: 0, max: 1, line: "frontLine", active: true }]),
      ],
      59: [
        continuous([buffSelf(500)], { turn: "self", condition: hasField("Gyutaro") }),
        onSidelined([may("Place 1 card from your hand into your sideline to play this Daki rested onto your front line?", [{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }], [{ do: "act", target: SELF, action: { action: "playRested", active: false, line: "frontLine" } }])], { condition: hasField("Gyutaro") }),
      ],
      60: [],
      61: [mainAbility([tap, sac], [recoverStep(names("Gyutaro", "Daki"), 0, 1)])],
      62: [onPlay([
        selectOwn({}, 1, 1),
        bp({ sidelinedThisTurn: true, times: 1000, plus: 1000 }),
        { do: "if", cond: { condition: "selectedMatches", filter: { bp: { min: 5000 } } }, then: [key("impact", SELECTED, 1, "turn", true)] },
      ])],
      63: [onPlay([selectOwn({}, 1, 1), act(SELECTED, { action: "sideline" }), { do: "if", cond: { condition: "did" }, then: [...actOppFront(undefined, { action: "sideline" }), draw(1)] }])],
      64: [onPlay([selectOwn({}, 1, 1), act(SELECTED, { action: "sideline" }), { do: "if", cond: { condition: "did" }, then: [apActivate(1), draw(2)] }])],
      65: [onPlay(lookTwoSpecific(names("Gyutaro"), "<Gyutaro>", names("Daki"), "<Daki>", 7))],
      66: kmySpecialIf(3000, 5000, hasField("Gyutaro")),
      67: [finalAp],
      68: [],
      69: [onPlay([
        look(7, { raid: true }, 1),
        { do: "if", cond: { condition: "did" }, then: [discardCards(1)] },
      ])],
      70: [onPlay([recoverStep({ types: ["Character"], excludeNames: ["Zenitsu Agatsuma"] }, 0, 1)])],
      71: [
        continuous([selfKeyword("damage", 2)], { condition: hasField("Tanjiro Kamado") }),
        onPlay([{ do: "if", cond: hasField("Inosuke Hashibira"), then: [draw(2), discardCards(1)] }]),
      ],
      72: [mainAbility([tap], [selectOwn(other, 1, 1), bp(1000)])],
      73: [
        continuous([buffSelf(1000)], { turn: "self", condition: hasField("Inosuke Hashibira") }),
        continuous([buffSelf(1000)], { turn: "opponent", condition: hasField("Zenitsu Agatsuma") }),
      ],
      74: [continuous([gainEnergy(1)], { condition: A.selfIsActive })],
      75: kmyEnergyTapSac(),
      76: [],
      77: [continuous([buffSelf(500)], { condition: { condition: "movedByAbility" } })],
      78: [
        entersActive,
        triggered("attackPhaseEnd", [act(SELF, { action: "sideline" })], { turn: "self" }),
      ],
      79: [
        continuous([selfKeyword("impact")], { condition: hasField("Tanjiro Kamado") }),
        onPlay([{ do: "if", cond: hasField("Zenitsu Agatsuma"), then: [selectOwn(other, 0, 1), act(SELECTED, { action: "activate" })] }]),
      ],
      80: kmyOpponentColorDiscount("Yellow", "Purple"),
      81: [onPlay([selectOwn(other, 0, 1), bp(1000)])],
      82: [],
      83: [onSidelined([recoverStep(names("Tengen Uzui"), 0, 1)])],
      84: [continuous([buffSelf(500)], { turn: "self", condition: hasField("Tengen Uzui") })],
      85: [],
      86: [onPlay([look(4, { anyOf: [traits("Tengen's Wife"), traits("Disguised")] }, 1)])],
      87: [
        onPlay([key("doubleAttack", SELF)]),
        mainOpt([bp(500, all("self", ["area"], { anyOf: [traits("Tengen's Wife"), traits("Disguised")] }))]),
      ],
      88: kmyReturnE1(),
      89: [mainOpt([bp(500, all("self", ["area"], unit))], [discard], front)],
      90: [
        entersActive,
        onPlay([may("Place 1 card from your hand into your sideline?", [{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }], [
          ...actOppFront(3000, { action: "sideline" }),
          key("impact", SELF, 1),
        ])]),
      ],
      91: [],
      92: [],
      93: [onPlay([topOrBottomLook(1)])],
      94: [entersActive, mainAbility([tap], [selectOwn({}, 1, 1), bp(1000)])],
      95: [onPlay([draw(2), discardCards(1)])],
      96: [onPlay(actOppFront(undefined, { action: "sideline" }, 1, 1, { bp: { max: { count: { side: "self", zones: ["area"], filter: tengenGroup }, times: 1000 } } }))],
      97: kmySpecialIf(3000, 5000, hasField("Zenitsu Agatsuma")),
      98: [onPlay([
        selectOwnFront(unit, 1, 1),
        bp(2000),
        { do: "if", cond: { condition: "selectedMatches", filter: names("Inosuke Hashibira") }, then: [key("damage", SELECTED, 1, "turn", true)] },
      ])],
      99: [finalAp],
      100: [onPlay([selectOwnFront(unit, 1, 1), bp(3000)])],
      101: [],
      102: [],
      103: [onPlay([{ do: "if", cond: hasField("Nezuko Kamado"), then: [bp(500, SELF, "untilNextTurn"), key("impact", SELF, 1, "untilNextTurn")] }])],
      104: [onPlay(actOppFront(undefined, { action: "sideline" }, 0, 1, { energy: { max: 3 } }))],
      105: [onPlay([selectOwn(other, 0, 1), bp(1000)])],
      106: [],
      107: [onPlay([...actOppFront(undefined, { action: "rest" }), draw(1)])],
      108: [mainAbility([tap, sac], [bp(1000, all("self", ["area"], unit))])],
      109: [onPlay([look(5, names("Tanjiro Kamado", "Nezuko Kamado", "Zenitsu Agatsuma", "Inosuke Hashibira"), 2)])],
    },
  },
  2: {
    bp: { 1: 3000, 2: 2000, 3: 2000, 4: 1500, 5: 3500, 6: 3500, 7: 2500, 8: 4000, 9: 4000, 10: 4000, 11: 4000 },
    traits: { 3: ["Hashira"], 4: ["Hashira"], 5: ["Hashira"], 6: ["Hashira"], 7: ["Hashira"], 8: ["Hashira"], 9: ["Hashira"], 10: ["Hashira"], 11: ["Hashira"] },
    abilities: {
      1: [triggered("allyMoved", [selectOwn({}, 0, 1), bp(1000)], { oncePerTurn: true, turn: "self", condition: { condition: "inAttackPhase" } })],
      2: [triggered("attackPhaseStart", [{ do: "select", side: "self", zones: ["frontLine"], filter: { ...unit, canSwapWithSource: true }, min: 1, max: 1, prompt: "Choose a front-line character to swap with Nezuko" },
          { do: "if", cond: { condition: "did" }, then: [may("Swap the chosen character with Nezuko?", [], [act(SELECTED, { action: "swapLine" })])] }], { turn: "self", condition: { condition: "selfIn", zone: "energyLine" } })],
      3: [],
      4: [mainOpt([bp(2500, SELF)], [pay])],
      5: [mainOpt([selectOppField({ ...unit, bp: { min: 1500 } }, 0, 1, "Choose an opponent's character with 1500+ BP to lose 1000 BP"), act(SELECTED, { action: "bp", n: -1000, duration: "turn" })], [], front)],
      6: [
        continuous([buffSelf(500)], { turn: "self", condition: hashiraOrKagayaCount(3) }),
        onPlay([act(SELF, { action: "activate" })], { condition: hashiraOrKagayaCount(6) }),
      ],
      7: [continuous([gainEnergy(1)], { condition: hashiraOrKagayaCount(3) })],
      8: [onPlay([key("sideliningImmune", SELF, true, "untilNextTurn")])],
      9: [onPlay([may("Place 1 card from your hand into your sideline to play a Hashira character?", [{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }], [{ do: "playFromHand", filter: { ...unit, ...traits("Hashira"), excludeNames: ["Gyomei Himejima"], ap: { min: 1, max: 1 }, meetsEnergy: true }, min: 0, max: 1, line: "field", active: false, chooseLine: true }])])],
      10: [
        entersActive,
        onAttack([may("Swap a [Tengen's Wife] on your front line with a <Tengen Uzui> or [Disguised] on your energy line?", [], [
          { do: "chooseSwap", front: traits("Tengen's Wife"), energy: { anyOf: [names("Tengen Uzui"), traits("Disguised")] }, frontPrompt: "Choose [Tengen's Wife] on front line", energyPrompt: "Choose <Tengen Uzui> or [Disguised] on energy line" },
        ])]),
      ],
      11: [
        continuous([keyword("cannotBeSniped", all("self", ["area"], { ...unit, excludeNames: ["Kyojuro Rengoku"] }))], { condition: front }),
        onSidelined([selectOwn(other, 0, 1), bp(1000)]),
      ],
    },
  },
  3: {
    bp: {
      1: 1000, 2: 4000, 3: 1500, 4: 2000, 5: 2000, 6: 2000, 7: 3000, 8: 2500, 9: 3500, 10: 4000,
      12: 2500, 13: 1000, 14: 1500, 15: 2500, 16: 3000, 17: 4000, 18: 2000, 19: 2000, 20: 3000, 21: 3500,
      22: 2000, 23: 3500, 24: 4000, 25: 2000, 26: 2500, 27: 1500, 28: 500, 29: 4000, 30: 2000, 31: 2000,
      32: 4000, 33: 3500, 34: 4000, 35: 1500, 36: 3000, 37: 3000, 38: 4000, 39: 4000, 49: 4000, 50: 2500,
      51: 1500, 52: 4000, 53: 3000, 54: 4000, 55: 1000, 56: 3000, 57: 2000, 58: 2000, 59: 1500, 60: 4000,
      62: 3000, 63: 2000, 64: 4000, 65: 3000, 66: 3000, 67: 1000, 68: 3500, 69: 3000, 70: 1500, 71: 3000, 72: 4500,
    },
    traits: {
      7: ["Hashira"], 8: ["Hashira"], 9: ["Hashira"], 10: ["Hashira"],
      25: ["Swordsmith Village"], 26: ["Swordsmith Village"], 27: ["Swordsmith Village"], 28: ["Swordsmith Village"], 29: ["Swordsmith Village"],
      30: ["Hashira"], 31: ["Hashira"], 32: ["Hashira"], 33: ["Hashira"], 34: ["Hashira"],
      35: ["Hashira"], 36: ["Hashira"], 37: ["Hashira"], 38: ["Hashira"], 39: ["Hashira"],
      40: ["Swordsmith Village"], 41: ["Nichirin Sword"], 42: ["Nichirin Sword"], 43: ["Nichirin Sword"],
      50: ["Upper Rank Demon"], 51: ["Upper Rank Demon"], 52: ["Upper Rank Demon"], 53: ["Upper Rank Demon"],
      54: ["Upper Rank Demon"], 55: ["Upper Rank Demon"],
      56: ["Upper Rank Demon", "Hantengu's Duplicate"],
      57: ["Upper Rank Demon", "Hantengu's Duplicate"],
      58: ["Upper Rank Demon", "Hantengu's Duplicate"],
      59: ["Upper Rank Demon", "Hantengu's Duplicate"],
      60: ["Upper Rank Demon", "Hantengu's Duplicate"],
      68: ["Tengen's Wife"], 69: ["Hashira"], 70: ["Hashira"], 71: ["Hashira"], 72: ["Hashira"],
    },
    abilities: {
      1: [mainAbility([tap, sac], [selectOwn(traits("Hashira"), 1, 1), act(SELECTED, { action: "activate" })])],
      2: [
        continuous([keyword("cannotBeChosenByCharacter", all("self", ["area"], names("Nezuko Kamado"))), keyword("cannotBeChosenByTrigger", all("self", ["area"], names("Nezuko Kamado")))], { turn: "self", condition: front }),
        onPlay([may("Switch an active <Nezuko Kamado> on your front line to resting?", [{ do: "select", side: "self", zones: ["frontLine"], filter: { ...names("Nezuko Kamado"), state: "active" }, min: 1, max: 1, prompt: "Switch active <Nezuko Kamado> to resting" }, act(SELECTED, { action: "rest" })], [act(SELF, { action: "activate" })])]),
      ],
      3: [onPlay([...loot()])],
      4: [onPlay([may("Place 1 card from your hand into your sideline?", [{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }], [recoverStep({ types: ["Character"], colors: ["Yellow"], energy: { max: 3 } }, 0, 1)])])],
      5: [mainAbility([tap], [{
        do: "if",
        cond: { condition: "count", spec: { side: "opponent", zones: ["sideline"], filter: {} }, op: ">=", n: 10 },
        then: [{ do: "recover", from: "sideline", side: "opponent", min: 2, max: 2, to: "removal", prompt: "Place 2 cards from your opponent's sideline into removal" }],
        else: [{ do: "recover", from: "sideline", side: "opponent", min: 1, max: 1, to: "removal", prompt: "Place 1 card from your opponent's sideline into removal" }],
      }])],
      6: [continuous([buffSelf(1000)], { condition: hasField("Tamayo") })],
      7: [mainOpt([selectOwn({ ...traits("Hashira"), ap: { min: 2, max: 2 } }, 1, 1), act(SELECTED, { action: "activate" })], [discard], front)],
      8: [
        onAttacksAndLoses([optionalDraw()]),
        onSidelined([draw(1)], { condition: { condition: "not", cond: { condition: "battleSidelined" } } }),
      ],
      9: [mainOpt([selectOwn({ ...traits("Hashira"), ap: { min: 2, max: 2 } }, 1, 1), key("impact", SELECTED, 1, "turn", true)], [], front)],
      10: [
        continuous([selfMod({ mod: "apReduction", n: 1 })], { zone: "hand", condition: hashiraOrKagayaCount(3) }),
        onAttack([{ do: "if", cond: hashiraOrKagayaCount(6), then: [selectOwn({ ...other, ...traits("Hashira") }, 0, 1), bp(1500)] }]),
      ],
      11: [onPlay([recoverStep({ types: ["Character"] }, 1, 1)])],
      12: [onPlay([modes(1, [
        mode("Move a character on your field to the other line", [selectOwn({}, 0, 1), { do: "if", cond: { condition: "did" }, then: [{ do: "moveOtherLine" }] }]),
        mode("Swap one character on your front line and energy line", [
          may("Swap a front-line character with an energy-line character?", [], [
            { do: "chooseSwap", front: unit, energy: unit, frontPrompt: "Choose front-line character", energyPrompt: "Choose energy-line character" },
          ]),
        ]),
      ])])],
      13: kmyEnergyTapSac(),
      14: [],
      15: [nichirinTriggered([bp(500, SELF)])],
      16: [
        nichirinTriggered([selectOwn(names("Nezuko Kamado"), 0, 1), bp(1000)]),
        mainOpt([selectOwn(names("Nezuko Kamado"), 1, 1), bp(1000)], [pay], front),
      ],
      17: [
        nichirinTriggered([key("impact", SELF, 1)]),
        onPlay([may("Return a <Nezuko Kamado> on your field to your hand?", [{ do: "select", side: "self", zones: ["area"], filter: names("Nezuko Kamado"), min: 1, max: 1, prompt: "Choose <Nezuko Kamado> to return to hand" }, act(SELECTED, { action: "toHand" })], [discardCards(1), ...actOppFront(4000, { action: "sideline" })])]),
      ],
      18: [onPlay([topOrBottomLook(1)])],
      19: [onPlay([draw(1), { do: "fromHand", min: 1, max: 1, to: "deckTop", exact: true, prompt: "Place 1 card from your hand on the top or bottom of your deck" }])],
      20: [onAttack([look(1, names("Tanjiro Kamado", "Nichirin Sword (Tanjiro Kamado)"), 1, { publicReveal: true, to: "keepTop", rest: "top" }), { do: "if", cond: { condition: "did" }, then: [bp(1000, SELF)] }])],
      21: [
        continuous([buffSelf(500)], { turn: "self", condition: hasField("Tanjiro Kamado") }),
        onPlay([{
          do: "if",
          cond: and(hasField("Tanjiro Kamado"), hasField("Nichirin Sword (Tanjiro Kamado)")),
          then: [may("Draw 2 cards, then place 1 card from your hand on top of your deck instead?", [], [draw(2), { do: "fromHand", min: 1, max: 1, to: "deckTop", exact: true, prompt: "Place 1 card from your hand on top of your deck" }])],
          else: [{ do: "if", cond: hasField("Tanjiro Kamado"), then: [draw(1)] }],
        }]),
      ],
      22: [],
      23: [],
      24: [entersActive, onSidelined([may("Add Genya to your hand?", [], [act(SELF, { action: "toHand" })])])],
      25: [onPlay([modes(1, [
        mode("Look at top 7 for a [Nichirin Sword] card", [look(7, traits("Nichirin Sword"), 1)]),
        mode("Draw 1 card if you have a [Nichirin Sword] on your field", [{ do: "if", cond: selfCount(traits("Nichirin Sword"), 1), then: [draw(1)] }]),
      ])])],
      26: [continuous([gainEnergy(1)], { condition: A.selfIsActive })],
      27: kmyReturnE1(),
      28: [onPlay([
        look(4, { anyOf: [traits("Swordsmith Village"), traits("Nichirin Sword")] }, 1),
        { do: "if", cond: { condition: "did" }, then: [discardCards(1)] },
      ])],
      29: [onSidelined([modes(1, [
        mode("Look at top 7 for a [Nichirin Sword] card", [look(7, traits("Nichirin Sword"), 1)]),
        mode("Add up to 1 [Nichirin Sword] card from sideline to hand", [recoverStep(traits("Nichirin Sword"), 0, 1)]),
      ])])],
      30: [],
      31: [onSidelined([selectOwn({}, 0, 1), bp(1000)])],
      32: [nichirinTriggered([key("damage", SELF, 2)], { turn: "self" })],
      33: [continuous([gainEnergy(1)], { condition: hasField("Nichirin Sword (Mitsuri Kanroji)") })],
      34: [
        nichirinTriggered([bp(1000, SELF, "untilNextTurn")]),
        onPlay([{ do: "select", side: "opponent", zones: ["frontLine"], chooser: "opponent", filter: unit, min: 1, max: 1, prompt: "Choose a character on your front line to return to your hand" }, act(SELECTED, { action: "toHand" })]),
        onAttack([selectOwn(other, 0, 1), bp(1000)]),
      ],
      35: [],
      36: [onAttack([...loot()])],
      37: [mainOpt([act(SELF, { action: "swapLine" })], [], nichirinChosenThisTurn)],
      38: [onAttack([{
        do: "if",
        cond: nichirinChosenThisTurn,
        then: [modes(1, [
          mode("Choose 1 opponent's front-line character with 2500+ BP (-2000 BP)", [selectOppFront(oppFront(undefined, { bp: { min: 2500 } }), 0, 1), act(SELECTED, { action: "bp", n: -2000, duration: "turn" })]),
          mode("Choose up to 2 opponent's front-line characters with 1500+ BP (-1000 BP)", [selectOppFront(oppFront(undefined, { bp: { min: 1500 } }), 0, 2), act(SELECTED, { action: "bp", n: -1000, duration: "turn" })]),
        ])],
      }])],
      39: [
        nichirinTriggered([
          key("cannotBeBlockedBy3000", SELF, true, "untilNextTurn"),
          key("cannotBeChosenByCharacter", SELF, true, "untilNextTurn"),
          key("cannotBeSniped", SELF, true, "untilNextTurn"),
        ]),
        onPlay([selectOppFront(oppFront(undefined, { bp: { min: 2500 } }), 0, 1), act(SELECTED, { action: "bp", n: -2000, duration: "turn" })]),
        onAttack([draw(1), selectOppFront(oppFront(undefined, { bp: { min: 1500 } }), 0, 1), act(SELECTED, { action: "bp", n: -1000, duration: "turn" })]),
      ],
      40: [entersActive, mainAbility([tap], [
        look(2, { anyOf: [traits("Swordsmith Village"), traits("Nichirin Sword")] }, 1, { rest: "top" }),
        { do: "if", cond: { condition: "did" }, then: [discardCards(1)] },
      ])],
      41: [entersActive, mainAbility([tap], [
        selectOwn({ ...names("Tanjiro Kamado"), notChosenByNichirinThisTurn: true }, 1, 1, "Choose <Tanjiro Kamado>"),
        bp(1000),
        may("Look at the top card of your deck?", [], [topOrBottomLook(1)]),
      ])],
      42: [entersActive, mainAbility([tap], [
        selectOwn({ ...names("Mitsuri Kanroji"), notChosenByNichirinThisTurn: true }, 1, 1, "Choose <Mitsuri Kanroji>", { saveAs: "nichirinMitsuri" }),
        may("Place 1 card from your hand into your sideline for +2000 BP instead?", [{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }], [bp(2000, { ref: "saved", key: "nichirinMitsuri" })]),
        { do: "if", cond: { condition: "not", cond: { condition: "did" } }, then: [bp(1000, { ref: "saved", key: "nichirinMitsuri" })] },
      ])],
      43: [entersActive, mainAbility([tap], [
        selectOwn({ ...names("Muichiro Tokito"), notChosenByNichirinThisTurn: true }, 1, 1, "Choose <Muichiro Tokito>"),
        bp(1000),
        key("cannotBeBlockedBy2000", SELECTED),
      ])],
      44: [finalAp],
      45: [onPlay([{
        do: "if",
        cond: and(hasField("Tanjiro Kamado"), hasField("Nichirin Sword (Tanjiro Kamado)")),
        then: actOppFront(5000, { action: "sideline" }, 1, 1),
        else: [{ do: "if", cond: hasField("Tanjiro Kamado"), then: actOppFront(4000, { action: "sideline" }, 1, 1), else: actOppFront(3000, { action: "sideline" }, 1, 1) }],
      }])],
      46: [onPlay([
        { do: "select", side: "self", zones: ["area"], filter: { ...unit, chosenByNichirinThisTurn: true }, min: 1, max: 1, prompt: "Choose a character chosen by a [Nichirin Sword] ability this turn", saveAs: "ragingTarget" },
        { do: "if", cond: { condition: "did" }, then: [
          bp(1000, { ref: "saved", key: "ragingTarget" }),
          modes(1, [
            mode("Gain [Impact (+1)]", [key("impact", { ref: "saved", key: "ragingTarget" }, 1, "turn", true)]),
            mode("Gain [Damage (+1)]", [key("damage", { ref: "saved", key: "ragingTarget" }, 1, "turn", true)]),
          ]),
        ] },
        draw(1),
      ])],
      47: [
        continuous([selfMod({ mod: "apReduction", n: 1 })], { zone: "hand", condition: hasField("Muichiro Tokito") }),
        onPlay(actOppFront(5000, { action: "toDeckBottom" }, 1, 1)),
      ],
      48: [onPlay([
        ...actOppFront(5000, { action: "toHand" }),
        { do: "if", cond: hasField("Mitsuri Kanroji"), then: [draw(1), selectOwn(names("Mitsuri Kanroji"), 0, 1), key("impact", SELECTED, 1, "turn", true)] },
      ])],
      49: [
        continuous([selfKeyword("impact")], { condition: selfCount({}, 15, ["sideline"]) }),
        onPlay([selectOwn(other, 0, 99, "Choose any number of other characters on your field to sideline"), act(SELECTED, { action: "sideline" }), { do: "if", cond: { condition: "did" }, then: [draw({ count: { side: "self", zones: [], saved: "discardedPlaceholder" }, times: 0, plus: 0 })] }]),
        mainOpt([{ do: "playFromHand", filter: { ...unit, colors: ["Purple"], energy: { max: 3 }, ap: { min: 1, max: 1 } }, min: 0, max: 1, line: "field", active: false, chooseLine: true }], [], { condition: "sidelinedAllyOnPlayThisTurn" }),
      ],
      50: [onPlay([selectOppField(oppFront(undefined, { bp: { min: 1500 } }), 0, 1), act(SELECTED, { action: "bp", n: -1000, duration: "turn" })], { condition: hasField("Daki") })],
      51: [onPlay([...loot()])],
      52: [
        onPlay([{
          do: "if",
          cond: { condition: "sidelinedCount", n: 1 },
          then: actOppFront(undefined, { action: "bp", n: -2500, duration: "turn" }),
          else: actOppFront(undefined, { action: "bp", n: -1500, duration: "turn" }),
        }]),
        onAttack([...loot()]),
      ],
      53: [mainAbility([], [selectOwnFront({ ...names("Daki"), isRaided: false, raid: true }, 1, 1, "Choose a non-Raided <Daki> with [Raid] on your front line"), act(SELECTED, { action: "activate" }), act(SELECTED, { action: "becomeRaidBase" })])],
      54: [
        onPlay([selectOppField(oppFront(undefined, { bp: { min: 1500 } }), 0, 1), act(SELECTED, { action: "bp", n: -1000, duration: "turn" })], { condition: hasField("Gyutaro") }),
        mainOpt([selectOwn(names("Gyutaro"), 1, 1), key("impact", SELECTED, 1, "turn", true)], [pay], front),
      ],
      55: [onSidelined([
        { do: "select", side: "self", zones: ["sideline"], filter: names("Aizetsu", "Urogi", "Karaku", "Sekido"), distinctNames: true, min: 0, max: 4, prompt: "Choose up to one each of Aizetsu, Urogi, Karaku, and Sekido", saveAs: "hantenguPool" },
        { do: "playFromSideline", filter: { inSaved: "hantenguPool" }, min: 0, max: 2, line: "field", active: false },
        { do: "moveSaved", key: "hantenguPool", to: "hand", onlyFromZone: "sideline" },
      ])],
      56: [onSidelined([{
        do: "if",
        cond: byZohakuten,
        then: actOppFront(undefined, { action: "bp", n: -2000, duration: "turn" }),
        else: actOppFront(undefined, { action: "bp", n: -1000, duration: "turn" }),
      }], { condition: { condition: "sidelinedByOwnAbility" } })],
      57: [onSidelined([{ do: "if", cond: byZohakuten, then: [draw(2)], else: [draw(1)] }], { condition: { condition: "sidelinedByOwnAbility" } })],
      58: [onSidelined([mill(1), { do: "if", cond: byZohakuten, then: [apActivate(1)] }])],
      59: [],
      60: [
        onPlay([
          selectOwn({ names: ["Aizetsu", "Urogi", "Karaku"] }, 0, 3, "Choose up to one each of Aizetsu, Urogi, and Karaku to sideline", { distinctNames: true, saveAs: "zohakutenSubs" }),
          act(SELECTED, { action: "sideline" }),
          { do: "attachSelectedFaceDown", key: "zohakutenSubs" },
        ]),
        onSidelined([may("Play Zohakuten set to resting onto your field?", [], [modes(1, [
          mode("Play to front line", [{ do: "act", target: SELF, action: { action: "playRested", active: false, line: "frontLine" } }]),
          mode("Play to energy line", [{ do: "act", target: SELF, action: { action: "playRested", active: false, line: "energyLine" } }]),
        ])])], { condition: { condition: "faceDownCountAtExit", n: 1 } }),
        continuous([selfKeyword("damage", 2), selfKeyword("doubleBlock")], { condition: zohakutenTier(2) }),
        continuous([buffSelf(500), selfKeyword("doubleAttack")], { condition: zohakutenTier(3) }),
      ],
      61: kmySpecialIf(3000, 5000, selfCount({}, 5, ["sideline"])),
      62: [continuous([buffSelf(1000)], { condition: selfCount({ ...names("Tanjiro Kamado", "Inosuke Hashibira"), isRaided: true }, 1) })],
      63: [
        mainAbility([tap, sac], [selectOwn({ ...names("Zenitsu Agatsuma"), isRaided: true }, 1, 1), key("impact", SELECTED, 1, "turn", true)]),
        mainAbility([tap, sac], [selectOwn({ ...names("Inosuke Hashibira"), isRaided: true }, 1, 1), key("damage", SELECTED, 1, "turn", true)]),
      ],
      64: [
        onPlay(lookTwoSpecific(names("Zenitsu Agatsuma"), "<Zenitsu Agatsuma>", names("Inosuke Hashibira"), "<Inosuke Hashibira>", 5, true)),
        mainAbility([tap], [
          selectOwn(names("Zenitsu Agatsuma"), 0, 1, "Choose <Zenitsu Agatsuma>"),
          bp(2000),
          selectOwn(names("Inosuke Hashibira"), 0, 1, "Choose <Inosuke Hashibira>"),
          bp(2000),
        ], { condition: front }),
      ],
      65: [onPlay([act(SELF, { action: "activate" })], { condition: selfCount({ ...names("Tanjiro Kamado", "Zenitsu Agatsuma"), isRaided: true }, 1) })],
      66: [onAttack([modes(1, [mode("Gain 1000 BP", [bp(1000, SELF)]), mode("Draw a card", [draw(1)])])], { condition: eventOrRengokuDiscard })],
      67: [triggered("ownDiscard", [draw(1)], { eventSourceFilter: byEventOrRengoku })],
      68: [
        continuous([buffSelf(500)], { turn: "self", condition: hasField("Tengen Uzui") }),
        triggered("whenMoved", [selectOwn({ anyOf: [names("Tengen Uzui"), traits("Disguised")] }, 0, 1), bp(1000)], { turn: "self", condition: { condition: "inAttackPhase" } }),
      ],
      69: [continuous([buffSelf(1000)], { turn: "self", condition: selfCount({ anyOf: [traits("Tengen's Wife"), traits("Disguised")] }, 3) })],
      70: [onPlay([...loot()])],
      71: [mainOpt([{ do: "boostNextBpRange", n: 1000 }], [discard])],
      72: [
        continuous([buffSelf(500), selfKeyword("impact")], { turn: "self", condition: eventOrRengokuDiscard }),
        onPlay([
          { do: "fromHand", min: 0, max: 99, to: "sideline", prompt: "Place any number of cards from your hand into your sideline", saveAs: "kyojuroDiscards" },
          selectOppFront({ ...unit, bp: { max: { count: { side: "self", zones: [], saved: "kyojuroDiscards" }, times: 500, plus: 3000 } } }, 0, 1),
          act(SELECTED, { action: "sideline" }),
        ]),
      ],
      73: [onPlay([
        ...actOppFront(undefined, { action: "sideline" }, 1, 1, { bp: { max: { if: hasField("Kyojuro Rengoku"), then: 5000, else: 3000 } } }),
        ...loot(),
      ])],
    },
  },
  99: {
    bp: { 1: 1000, 2: 4000, 3: 1500 },
    traits: { 2: ["Upper Rank Demon"], 3: ["Hashira"] },
    abilities: {
      1: [onPlay([
        selectOwn(names("Nichirin Sword (Tanjiro Kamado)"), 0, 1),
        act(SELECTED, { action: "activate" }),
        { do: "if", cond: { condition: "raidedThisTurn", color: "Blue", names: ["Tanjiro Kamado", "Nezuko Kamado"] }, then: [draw(1)] },
      ])],
      2: [
        continuous([buffSelf(1000)], { turn: "self" }),
        onPlay([act(SELF, { action: "activate" })], { namedOnce: true, condition: { condition: "sidelinedCount", n: 1 } }),
      ],
      3: [onPlay([modes(1, [
        mode("Look at top 3 for a 'Rengoku' character", [look(3, { ...unit, nameIncludes: ["Rengoku"] }, 1), { do: "if", cond: { condition: "did" }, then: [discardCards(1)] }]),
        mode("Gain [Red] energy generation if you have 5+ energy generation", [{ do: "if", cond: { condition: "energyGenAtLeast", n: 5 }, then: [act(SELF, { action: "energyGen", n: 1, duration: "turn" })] }]),
      ])])],
    },
  },
};

// Fix KMY-3-049 Muzan draw count using saveAs on select + count saved!
TABLES[3].abilities[49] = [
  continuous([selfKeyword("impact")], { condition: selfCount({}, 15, ["sideline"]) }),
  onPlay([
    selectOwn(other, 0, 99, "Choose any number of other characters on your field to sideline", { saveAs: "muzanSac" }),
    act(SELECTED, { action: "sideline" }),
    { do: "if", cond: { condition: "did" }, then: [draw({ count: { side: "self", zones: [], saved: "muzanSac" }, times: 1 })] },
  ]),
  mainOpt([{ do: "playFromHand", filter: { ...unit, colors: ["Purple"], energy: { max: 3 }, ap: { min: 1, max: 1 } }, min: 0, max: 1, line: "field", active: false, chooseLine: true }], [], { condition: "sidelinedAllyOnPlayThisTurn" }),
];

export function applyDemonSlayerScript(card: Card): Card {
  const [setNum, cardNum] = parseSeriesSetAndNum(card.id);
  return applySeriesRegistry(card, TABLES, setNum, cardNum);
}

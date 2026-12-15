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
  topOrSidelineLook,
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
const selfMod = (m: ContinuousMod): ContinuousMod => m;
const keyword = (k: KeywordName, target: TargetRef = SELF, v: number | boolean = true): ContinuousMod =>
  ({ mod: "keyword", target, k, v });
const gainEnergy = (n: Value = 1): ContinuousMod => A.energyGen(n);
const buffSelf = (n: Value): ContinuousMod => A.selfBp(n);
const selfKeyword = A.selfKeyword;
const playsActive = A.playsActive;

const selfCount = (filter: CardFilter, n: number, zones: ("frontLine" | "energyLine" | "area" | "sideline" | "hand")[] = ["area"]): Condition =>
  count({ side: "self", zones, filter }, ">=", n);

const hasField = (...n: string[]) => selfCount(names(...n), 1);
const hasFront = (...n: string[]) => selfCount(names(...n), 1, ["frontLine"]);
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
const OPP_FRONT: TargetRef = all("opponent", ["frontLine"], unit);
const actOppFront = (bpMax: number | undefined, action: CardAction, min = 0, max = 1, extra: CardFilter = {}): Step[] => [
  selectOppFront(oppFront(bpMax, extra), min, max),
  act(SELECTED, action),
];
const apActivate = (n = 1): Step => ({ do: "apActivate", n, choose: true, min: 0 });
const restDiscardNote = (text: string, thenSteps: Step[], costs: Step[]): Step => may(text, costs, thenSteps);

const fhsOrTohdoh: CardFilter = {
  anyOf: [traits("Four Holy Swords"), names("Kyoshiro Tohdoh", "Gekka (Tohdoh Fighter)")],
};

const cgEnergyTapSac = (): Ability[] => [
  mainOpt([
    act(SELF, { action: "energyGen", n: 1, duration: "turn" }),
    act(SELF, { action: "sidelineAtEndOfMain" }),
  ], [tap]),
];

const cgReturnE1 = (): Ability[] => [
  onPlay([
    selectOwn({ ...other, energy: { max: 1 } }, 1, 1, "Choose another character with 1 or less required energy to return to your hand"),
    { do: "if", cond: { condition: "did" }, then: [act(SELECTED, { action: "toHand" })], else: [act(SELF, { action: "toHand" })] },
  ]),
];

const cgSpecial5000If = (baseMax: number, upgradedMax: number, cond: Condition): Ability[] => [
  {
    timing: "onPlay",
    steps: [
      {
        do: "if",
        cond,
        then: actOppFront(upgradedMax, { action: "sideline" }, 1, 1),
        else: actOppFront(baseMax, { action: "sideline" }, 1, 1),
      },
    ],
  },
];

const cgOpponentColorDiscount = (c1: "Purple" | "Green" | "Red", c2: "Purple" | "Green" | "Red"): Ability[] => [
  continuous([selfMod({ mod: "costReduction", n: 1 })], {
    zone: "hand",
    condition: { condition: "count", spec: { side: "opponent", zones: ["area"], filter: { colors: [c1, c2] } }, op: ">=", n: 1 },
  }),
];

const TABLES: Record<number, SeriesCardMeta> = {
  1: {
    bp: {
      1: 2500, 2: 1500, 3: 2000, 4: 2000, 5: 1000, 6: 1500, 7: 1500, 8: 1500, 9: 1500, 10: 3000,
      11: 2000, 12: 1500, 13: 3000, 14: 1000, 15: 3000, 16: 2500, 17: 3500, 18: 2500, 19: 2000, 20: 1500,
      21: 2500, 22: 4000, 23: 4000, 24: 4000, 25: 3500, 26: 3500, 34: 1500, 35: 2000, 36: 3500, 37: 2500,
      38: 1500, 39: 2500, 40: 3000, 41: 1000, 42: 2500, 43: 1500, 44: 2000, 45: 1000, 46: 1000, 47: 2000,
      48: 2000, 49: 3000, 50: 2000, 51: 2000, 52: 3000, 53: 1500, 54: 2500, 55: 4000, 56: 2500, 57: 3000,
      58: 4000, 59: 4000, 60: 5000, 68: 2000, 69: 2000, 70: 4000, 71: 3000, 72: 1500, 73: 2500, 74: 4000,
      75: 1500, 76: 3000, 77: 4000, 78: 3000, 79: 1000, 80: 2000, 81: 3000, 82: 2500, 84: 2000, 85: 3000,
      86: 2000, 87: 2000, 88: 2500, 89: 1500, 90: 1500, 91: 3000, 92: 4000, 93: 3000, 101: 3000, 102: 4000,
      103: 3000, 104: 2000, 105: 2000, 106: 3500, 107: 4000,
    },
    traits: {
      1: ["Order of the Black Knights"], 2: ["Order of the Black Knights"], 3: ["Order of the Black Knights"],
      4: ["Order of the Black Knights"], 5: ["Order of the Black Knights"], 6: ["Order of the Black Knights"],
      7: ["Order of the Black Knights"], 8: ["Order of the Black Knights"], 9: ["Order of the Black Knights"],
      10: ["Order of the Black Knights"], 11: ["Order of the Black Knights"], 12: ["Order of the Black Knights"],
      13: ["Order of the Black Knights"], 14: ["Order of the Black Knights"], 15: ["Order of the Black Knights"],
      16: ["Order of the Black Knights"], 17: ["Order of the Black Knights"],
      18: ["Order of the Black Knights", "Four Holy Swords"], 19: ["Order of the Black Knights", "Four Holy Swords"],
      20: ["Order of the Black Knights", "Four Holy Swords"], 21: ["Order of the Black Knights", "Four Holy Swords"],
      22: ["Order of the Black Knights", "KMF"], 23: ["Order of the Black Knights", "KMF"],
      24: ["Order of the Black Knights", "KMF"],
      25: ["Order of the Black Knights", "KMF", "Four Holy Swords"],
      26: ["Order of the Black Knights", "KMF", "Four Holy Swords"],
      34: ["Holy Britannian Empire"], 35: ["Holy Britannian Empire"], 36: ["Holy Britannian Empire"],
      37: ["Holy Britannian Empire"], 38: ["Holy Britannian Empire"], 39: ["Holy Britannian Empire"],
      40: ["Holy Britannian Empire"], 41: ["Holy Britannian Empire"], 42: ["Holy Britannian Empire"],
      43: ["Holy Britannian Empire"], 44: ["Holy Britannian Empire"], 45: ["Holy Britannian Empire"],
      46: ["Holy Britannian Empire"], 47: ["Holy Britannian Empire"], 48: ["Holy Britannian Empire"],
      49: ["Holy Britannian Empire", "Pureblood Faction"], 50: ["Holy Britannian Empire", "Pureblood Faction"],
      51: ["Holy Britannian Empire", "Pureblood Faction"], 52: ["Holy Britannian Empire", "Pureblood Faction"],
      53: ["Holy Britannian Empire", "Royal Guards"], 54: ["Holy Britannian Empire", "Royal Guards"],
      55: ["Holy Britannian Empire", "KMF"], 56: ["Holy Britannian Empire", "KMF"],
      57: ["Holy Britannian Empire", "KMF"], 58: ["Holy Britannian Empire", "KGF"],
      59: ["Holy Britannian Empire", "KMF"], 60: ["Holy Britannian Empire", "KMF"],
      68: ["Ashford Academy"], 69: ["Ashford Academy"], 70: ["Ashford Academy"], 71: ["Ashford Academy"],
      72: ["Ashford Academy"], 73: ["Ashford Academy"], 74: ["Ashford Academy"], 75: ["Ashford Academy"],
      76: ["Ashford Academy"], 77: ["Ashford Academy"], 78: ["Ashford Academy"], 79: ["Ashford Academy"],
      80: ["Ashford Academy"], 81: ["Ashford Academy"], 82: ["Ashford Academy"], 84: ["Ashford Academy"],
      85: ["Ashford Academy"], 86: ["Ashford Academy"], 87: ["Ashford Academy"], 88: ["Ashford Academy"],
      89: ["Ashford Academy"], 90: ["Ashford Academy"], 91: ["Ashford Academy"], 92: ["Ashford Academy"],
      93: ["Ashford Academy", "KMF"], 99: ["Pizza"], 100: ["Pizza"],
      101: ["Order of the Black Knights"], 102: ["Order of the Black Knights"], 103: ["Order of the Black Knights"],
      104: ["Order of the Black Knights"], 105: ["Order of the Black Knights"],
      106: ["Order of the Black Knights", "KMF"], 107: ["Order of the Black Knights", "KMF"],
    },
    aliases: {
      9: ["Lelouch Lamperouge"],
    },
    raid: [25, 26, 56, 57, 93, 106],
    raidTargetFilter: {
      25: traits("Four Holy Swords"),
      26: { anyOf: [traits("Four Holy Swords"), names("Kyoshiro Tohdoh")] },
      56: traits("Royal Guards"),
      57: traits("Pureblood Faction"),
      93: traits("Ashford Academy"),
      106: traits("Order of the Black Knights"),
    },
    abilities: {
      1: [continuous([gainEnergy(1)], { condition: A.selfIsActive })],
      2: [],
      3: [continuous([buffSelf(1000)], { turn: "self", condition: hasField("Lelouch Lamperouge") })],
      4: [onPlay([look(5, { nameIncludes: ["Guren"] }, 1)])],
      5: cgEnergyTapSac(),
      6: [onSidelined([draw(1)])],
      7: [onPlay([draw(1), { do: "if", cond: { condition: "playedCardBaseApAtLeast", n: 2 }, then: [draw(1)] }])],
      8: cgReturnE1(),
      9: [],
      10: cgOpponentColorDiscount("Green", "Red"),
      11: [onPlay([topOrBottomLook(1)])],
      12: [],
      13: [mainOpt([bp(500, all("self", ["area"], traits("Four Holy Swords")))], [], front)],
      14: [mainAbility([tap, sac], [recoverStep(traits("KMF"), 1, 1, "Add one [KMF] card from your sideline to your hand", "hand")])],
      15: [onPlay([selectOwn({}, 0, 1, "Choose a character to gain evasion"), key("cannotBeBlockedBy2000", SELECTED)])],
      16: [onPlay(actOppFront(undefined, { action: "bp", n: -1000, duration: "turn" }))],
      17: [
        continuous([selfKeyword("cannotBeBlockedBy3500")]),
        onPlay([discardCards(1, "opponent")]),
        onSidelined([draw(2)]),
      ],
      18: [
        onAttack([restDiscardNote("Place 1 card from your hand into your sideline to recover a Four Holy Swords/Tohdoh card?", [recoverStep(fhsOrTohdoh, 0, 1)], [{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }])]),
      ],
      19: [onPlay([selectOwn(other, 0, 1), bp(1000)])],
      20: [onSidelined([look(3, fhsOrTohdoh, 1)])],
      21: [mainAbility([tap], actOppFront(undefined, { action: "bp", n: -500, duration: "turn" }, 1, 1))],
      22: [
        continuous([selfKeyword("cannotBeBlockedBy2000")]),
        onPlay([act(OPP_FRONT, { action: "bp", n: -1000, duration: "turn" })]),
      ],
      23: [onPlay([{ do: "if", cond: hasField("Lelouch Lamperouge"), then: [key("mustBlock"), key("impact", SELF, 1)] }])],
      24: [
        mainOpt([bp(500, all("self", ["area"], traits("Four Holy Swords")))], [], front),
        onAttack([selectOwn(traits("Four Holy Swords"), 0, 1, "Choose a [Four Holy Swords] card to activate"), act(SELECTED, { action: "activate" })], { oncePerTurn: true }),
      ],
      25: [
        continuous([selfKeyword("cannotBeBlockedBy2000")]),
        continuous([selfKeyword("impact")], { condition: selfCount({ ...fhsOrTohdoh, ...other }, 3) }),
      ],
      26: [onPlay([look(4, fhsOrTohdoh, 1)])],
      27: [entersActive, mainOpt([draw(1), discardCards(1)], [tap])],
      28: [onPlay([{ do: "playFromSideline", filter: { ...unit, colors: ["Purple"], energy: { max: 3 }, ap: { min: 1, max: 1 } }, min: 1, max: 1, line: "field", active: false, chooseLine: true }])],
      29: [onPlay([{ do: "apActivate", n: 2 }])],
      30: [onPlay([
        ...actOppFront(5000, { action: "sideline" }, 1, 1),
        { do: "if", cond: hasField("Lelouch Lamperouge"), then: [apActivate(1)] },
      ])],
      31: [onPlay([
        selectOppFront(unit, 1, 1),
        act(SELECTED, { action: "bp", n: { count: { side: "self", zones: ["area"], filter: fhsOrTohdoh }, times: -1000 }, duration: "turn" }),
      ])],
      32: [onPlay([selectOwn({ colors: ["Purple"] }, 1, 1), key("cannotBeBlockedBy2000", SELECTED), draw(1)])],
      33: [onPlay([
        selectOwnFront(unit, 1, 1),
        bp(2000),
        { do: "if", cond: hasField("Lelouch Lamperouge"), then: [key("impact", SELECTED, 1, "turn", true)] },
      ])],
      34: [],
      35: [onPlay([draw(1)])],
      36: [triggered("allySidelined", [may("Move Suzaku to the front line?", [], [act(SELF, { action: "toFrontLine" })])], {
        eventSourceFilter: names("Euphemia li Britannia"),
        condition: { condition: "selfIn", zone: "energyLine" },
      })],
      37: [mainAbility([tap], [selectOwn(other, 1, 1), bp(1000)])],
      38: [],
      39: [onPlay([{ do: "playFromHand", filter: { ...unit, colors: ["Green"], energy: { max: 2 }, ap: { min: 1, max: 1 } }, min: 0, max: 1, line: "field", active: false, chooseLine: true }])],
      40: [onPlay([
        look(3, {}, 1),
        { do: "discountNextCardAp", n: 1, filter: { types: ["Event"] } },
      ])],
      41: [onPlay([selectOwn(other, 0, 1), bp(1000)])],
      42: [continuous([gainEnergy(1)], { condition: A.selfIsActive })],
      43: cgReturnE1(),
      44: [],
      45: cgEnergyTapSac(),
      46: [continuous([keyword("cannotBeChosenByEvent", all("self", ["area"], { ...unit, excludeNames: ["Euphemia li Britannia"] }))], { condition: front })],
      47: [],
      48: [onPlay([
        look(5, { anyOf: [traits("KMF"), traits("KGF"), names("Special Corps Head Trailer")] }, 1),
        { do: "if", cond: { condition: "did" }, then: [discardCards(1)] },
      ])],
      49: cgOpponentColorDiscount("Purple", "Red"),
      50: [],
      51: [],
      52: [],
      53: [continuous([buffSelf({ count: { side: "self", zones: ["frontLine"], filter: { ...unit, ...other } }, times: 500 })], { condition: front })],
      54: [continuous([buffSelf(1000)], {
        turn: "self",
        condition: {
          condition: "count",
          spec: { side: "self", zones: ["frontLine"], filter: unit },
          op: ">=",
          n: { count: { side: "opponent", zones: ["frontLine"], filter: unit }, times: 1 },
        },
      })],
      55: [onPlay([{ do: "playFromDeck", n: 5, filter: { ...unit, colors: ["Green"], energy: { max: 2 }, ap: { min: 1, max: 1 } }, min: 0, max: 1, line: "field", active: false, rest: "bottom", choosePlacement: true }])],
      56: [
        continuous([selfKeyword("impact")], { condition: { condition: "sourceBp", op: ">=", n: 4000 } }),
        continuous([buffSelf({ count: { side: "self", zones: ["frontLine"], filter: { ...unit, ...other } }, times: 500 })], { condition: front }),
      ],
      57: [continuous([buffSelf(1000)])],
      58: [onPlay([recoverStep({ types: ["Character"], excludeNames: ["Siegfried"] }, 0, 1)])],
      59: [
        onPlay([bp(1000, SELF, "untilNextTurn")]),
        onSidelined([{ do: "returnRaidBaseToHand", bottom: true }]),
      ],
      60: [onPlay(actOppFront(5000, { action: "sideline" }))],
      61: [mainOpt([act(SELF, { action: "energyGen", n: 2, duration: "turn" })], [discard])],
      62: [finalAp],
      63: cgSpecial5000If(3000, 5000, { condition: "count", spec: { side: "self", zones: ["area"], filter: { anyOf: [names("Suzaku Kururugi"), { nameIncludes: ["Lancelot"] }] } }, op: ">=", n: 1 }),
      64: [onPlay([
        bp(1000, all("self", ["area"], traits("Holy Britannian Empire"))),
        selectOwnFront(unit, 1, 1),
        key("impact", SELECTED, 1, "turn", true),
        { do: "if", cond: hasField("Charles zi Britannia"), then: [draw(1)] },
      ])],
      65: [onPlay([selectOwnFront(unit, 1, 1), bp(3000)])],
      66: [onPlay([
        look(5, { anyOf: [{ types: ["Character"] }, names("Special Corps Head Trailer")] }, 1, { saveAs: "umPick" }),
        { do: "if", cond: { condition: "selectedMatches", filter: traits("KMF", "KGF") }, then: [apActivate(1)] },
      ])],
      67: [onPlay([
        selectOppFront(oppFront(), 1, 1, "Choose a character to sideline (max BP = 1000 + 1000 per front-line character)"),
        {
          do: "if",
          cond: {
            condition: "selectedMatches",
            filter: { bp: { max: { sum: [1000, { count: { side: "self", zones: ["frontLine"], filter: unit }, times: 1000 }] } } },
          },
          then: [act(SELECTED, { action: "sideline" })],
        },
      ])],
      68: [],
      69: [],
      70: [
        mainOpt([draw(1)], [pay]),
        mainOpt([selectOwn(other, 1, 1), bp(1000)], [pay]),
      ],
      71: [onAttack([bp(1000, SELF)])],
      72: [],
      73: [onPlay([{ do: "playFromHand", filter: { ...unit, colors: ["Red"], energy: { max: 2 }, ap: { min: 1, max: 1 } }, min: 0, max: 1, line: "field", active: false, chooseLine: true }])],
      74: [onAttack([selectOwn({ ...other, bp: { max: 3000 } }, 0, 1, "Choose another character to activate"), act(SELECTED, { action: "activate" })], { oncePerTurn: true })],
      75: [onPlay([...loot()])],
      76: [
        continuous([buffSelf(500)], { condition: selfCount(names("Delivery Pizza"), 1, ["sideline"]) }),
        continuous([buffSelf(500)], { condition: selfCount(names("Giant Pizza"), 1, ["sideline"]) }),
      ],
      77: [
        continuous([playsActive], { condition: selfCount(traits("Pizza"), 2, ["sideline"]) }),
        continuous([selfKeyword("impact")], { condition: selfCount(traits("Pizza"), 4, ["sideline"]) }),
        continuous([buffSelf(1000), selfKeyword("doubleAttack")], { turn: "self", condition: selfCount(traits("Pizza"), 6, ["sideline"]) }),
      ],
      78: [],
      79: cgEnergyTapSac(),
      80: [mainAbility([tap], [...loot()])],
      81: [
        mainAbility([tap], [...loot()]),
        onPlay([recoverStep({ types: ["Event"], colors: ["Red"] }, 0, 1)]),
      ],
      82: [continuous([gainEnergy(1)], { condition: A.selfIsActive })],
      84: [mainAbility([tap], [selectOwn({ ...other, bp: { max: 3000 } }, 1, 1), bp(1000), key("impact", SELECTED, 1, "turn", true)])],
      85: cgOpponentColorDiscount("Purple", "Green"),
      86: [onPlay([selectOwn(other, 0, 1), bp(1000)])],
      87: [onAttack([...loot()])],
      88: [onPlay([
        look(5, { types: ["Event"], colors: ["Red"] }, 1),
        { do: "if", cond: { condition: "did" }, then: [discardCards(1)] },
      ])],
      89: cgReturnE1(),
      90: [],
      91: [onPlay([look(7, traits("Pizza"), 1)])],
      92: [onPlay([{
        do: "if",
        cond: selfCount({ types: ["Event"] }, 4, ["sideline"]),
        then: actOppFront(4000, { action: "sideline" }),
        else: actOppFront(2000, { action: "sideline" }),
      }])],
      93: [onPlay([look(7, traits("Pizza"), 1)])],
      94: [entersActive, mainAbility([tap], [selectOwn({ bp: { max: 3000 }, ...traits("Ashford Academy"), playedThisTurn: true }, 1, 1), act(SELECTED, { action: "activate" })])],
      95: [finalAp],
      96: [onPlay([look(4, { ...unit, ...traits("Ashford Academy") }, 2)])],
      97: cgSpecial5000If(3000, 5000, selfCount({ types: ["Event"] }, 3, ["sideline"])),
      98: cgSpecial5000If(3000, 5000, { condition: "life", side: "opponent", op: "<=", n: 4 }),
      99: [onPlay([selectOwn({}, 1, 1), bp(1000), apActivate(1)])],
      100: [onPlay([...loot(), apActivate(1)])],
      101: [],
      102: [onPlay([recoverStep({ types: ["Character"], colors: ["Purple"] }, 0, 1)])],
      103: [onPlay(actOppFront(undefined, { action: "bp", n: -3000, duration: "turn" }))],
      104: [],
      105: [onPlay([
        look(4, traits("KMF"), 1),
        { do: "if", cond: { condition: "did" }, then: [discardCards(1)] },
      ])],
      106: [onPlay([draw(1)])],
      107: [onPlay([...actOppFront(3000, { action: "sideline" }), key("impact", SELF, 1)])],
      108: [entersActive, mainAbility([tap], [bp(500, all("self", ["area"], traits("Order of the Black Knights")))])],
      109: [onPlay([look(3, traits("Order of the Black Knights"), 2)])],
    },
  },
  2: {
    bp: {
      1: 2500, 2: 1000, 3: 3000, 4: 2000, 5: 3500, 6: 2500, 7: 1500, 8: 3000, 9: 2000, 10: 3000,
      11: 1000, 12: 2000, 13: 3500, 14: 1500, 15: 3000, 16: 4000, 17: 2000, 18: 1000, 19: 2500, 20: 2000,
      21: 3000, 22: 1500, 23: 2500, 24: 3500, 25: 3500, 26: 4000, 27: 3500, 28: 4000, 29: 3000, 30: 4500,
      38: 3500, 39: 3000, 40: 2500, 41: 2000, 42: 4000, 43: 2000, 44: 2500, 45: 2000, 46: 3500, 47: 4000,
      48: 3500, 50: 3000, 51: 2500, 52: 2000, 53: 1500, 54: 3000, 55: 3000, 56: 2000, 57: 2000, 58: 3500,
      59: 3500, 60: 4000, 62: 2500, 63: 3500, 64: 3500, 65: 2500, 66: 4000, 67: 2000, 68: 4000, 69: 1500,
      70: 2500, 71: 2000, 72: 4000,
    },
    traits: {
      1: ["Order of the Black Knights"], 2: ["Order of the Black Knights"], 3: ["Order of the Black Knights"],
      4: ["Order of the Black Knights"], 5: ["Order of the Black Knights"], 6: ["Order of the Black Knights"],
      7: ["Order of the Black Knights"], 8: ["Order of the Black Knights"], 9: ["Order of the Black Knights"],
      10: ["Order of the Black Knights"], 11: ["Order of the Black Knights"], 12: ["Order of the Black Knights"],
      13: ["Order of the Black Knights"], 14: ["Order of the Black Knights"], 15: ["Order of the Black Knights"],
      16: ["Order of the Black Knights"], 17: ["Chinese Federation"], 18: ["Chinese Federation"],
      19: ["Chinese Federation"], 20: ["Chinese Federation"], 21: ["Chinese Federation"], 22: ["Chinese Federation"],
      23: ["Chinese Federation"], 24: ["Chinese Federation"],
      25: ["Order of the Black Knights", "KMF"], 26: ["Order of the Black Knights", "KMF"],
      27: ["Order of the Black Knights", "KMF"], 28: ["Order of the Black Knights", "KMF"],
      29: ["Chinese Federation", "KMF"],
      30: ["Order of the Black Knights", "Chinese Federation", "KMF"],
      38: ["Order of the Black Knights"], 39: ["Order of the Black Knights"], 40: ["Order of the Black Knights"],
      41: ["Order of the Black Knights"], 42: ["Order of the Black Knights"],
      43: ["Order of the Black Knights", "Four Holy Swords"], 44: ["Order of the Black Knights", "Four Holy Swords"],
      45: ["Order of the Black Knights", "Four Holy Swords"],
      46: ["Order of the Black Knights", "KMF"], 47: ["Order of the Black Knights", "KMF"],
      48: ["Order of the Black Knights", "KMF", "Four Holy Swords"],
      50: ["Holy Britannian Empire"], 51: ["Holy Britannian Empire"], 52: ["Holy Britannian Empire"],
      53: ["Holy Britannian Empire", "Knights of the Round"], 54: ["Holy Britannian Empire", "Knights of the Round"],
      55: ["Holy Britannian Empire", "Knights of the Round"], 56: ["Holy Britannian Empire", "Knights of the Round"],
      57: ["Holy Britannian Empire", "Knights of the Round"],
      58: ["Holy Britannian Empire", "Knights of the Round", "KMF"],
      59: ["Holy Britannian Empire", "Knights of the Round", "KMF"],
      60: ["Holy Britannian Empire", "Knights of the Round", "KMF"],
      62: ["Ashford Academy"], 63: ["Ashford Academy"], 64: ["Ashford Academy"], 65: ["Ashford Academy"],
      66: ["Ashford Academy"], 67: ["Ashford Academy"], 68: ["Ashford Academy"], 69: ["Ashford Academy"],
      70: ["Ashford Academy"], 71: ["Ashford Academy"], 72: ["Ashford Academy"],
    },
    aliases: {
      8: ["Lelouch Lamperouge"],
      9: ["Lelouch Lamperouge"],
    },
    raid: [29, 48],
    raidTargetFilter: {
      29: traits("Chinese Federation"),
      48: traits("Four Holy Swords"),
    },
    abilities: {
      1: [continuous([buffSelf(1000)], { turn: "opponent" })],
      2: [onSidelined([draw(1)])],
      3: [onPlay([
        selectOppFront(oppFront(3000), 0, 1),
        { do: "if", cond: { condition: "selectedMatches", filter: { state: "rested" } }, then: [act(SELECTED, { action: "sideline" })], else: [act(SELECTED, { action: "toHand" })] },
      ])],
      4: [onSidelined([selectOwn({}, 0, 1), key("nullifyImpact", SELECTED)])],
      5: [onPlay([may("Place 2 cards from your hand into your sideline to look at the top 3 cards?", [{ do: "fromHand", min: 2, max: 2, to: "sideline", exact: true }], [look(3, {}, 2)])]),],
      6: [],
      7: cgReturnE1(),
      8: [onPlay([may("Switch an active [Order of the Black Knights] card on your front line to resting?", [{ do: "select", side: "self", zones: ["frontLine"], filter: { ...traits("Order of the Black Knights"), state: "active" }, min: 1, max: 1, prompt: "Switch an active [Order of the Black Knights] card on your front line to resting" }, act(SELECTED, { action: "rest" })], [
        { do: "select", side: "opponent", zones: ["frontLine"], chooser: "opponent", filter: { ...unit, state: "active" }, min: 1, max: 1, prompt: "Choose an active character on your front line to switch to resting" },
        act(SELECTED, { action: "rest" }),
      ])])],
      9: [onPlay([
        look(4, traits("Order of the Black Knights"), 1),
        { do: "if", cond: { condition: "did" }, then: [discardCards(1)] },
      ])],
      10: [onPlay([topOrBottomLook(1)])],
      11: [onPlay([recoverStep(traits("KMF"), 0, 1, "Place a [KMF] card from your sideline on the top of your deck", "deck")])],
      12: [],
      13: [onPlay([{ do: "if", cond: { condition: "count", spec: { side: "opponent", zones: ["area"], filter: { ...unit, state: "rested" } }, op: ">=", n: 1 }, then: [draw(1)] }])],
      14: [],
      15: [mainAbility([tap], actOppFront(undefined, { action: "rest" }, 1, 1), { condition: front })],
      16: [onPlay([may("Pay 1 AP to sideline a character with [Activate: Main], <=3000 BP, and <=1 energy gen?", [{ do: "payAP" }], [
        { do: "select", side: "opponent", zones: ["area"], filter: { ...unit, hasMainAbility: true, bp: { max: 3000 }, generation: { max: 1 } }, min: 0, max: 1, prompt: "Choose a character with [Activate: Main], <=3000 BP, and <=1 energy gen" },
        act(SELECTED, { action: "sideline" }),
      ])])],
      17: [],
      18: cgEnergyTapSac(),
      19: [continuous([gainEnergy(1)], { condition: A.selfIsActive })],
      20: [
        triggered("allyDiscard", [
          may("Switch active Tianzi to resting to add 1 discarded card to your hand?", [act(SELF, { action: "rest" })], [recoverStep({ inSaved: "discarded" }, 0, 1, "Add a discarded card to your hand")]),
        ], {
          turn: "self",
          condition: A.selfIsActive,
          eventSourceFilter: names("Li Xingke", "Shen Hu"),
        }),
        onPlay([act(SELF, { action: "activate" })], { condition: and({ condition: "selfIn", zone: "energyLine" }, hasFront("Li Xingke", "Shen Hu")) }),
      ],
      21: [continuous([buffSelf(1000)], { condition: selfCount({ ...traits("Chinese Federation"), ...other }, 4) })],
      22: [],
      23: [onPlay([...loot()])],
      24: [
        continuous([buffSelf(500)], { turn: "self", condition: hasField("Tianzi") }),
        onPlay([draw(2), discardCards(2)]),
      ],
      25: [onAttack([act({ ref: "all", side: "opponent", zones: ["frontLine"], filter: { ...unit, bp: { min: 1000 } } }, { action: "bp", n: -500, duration: "turn" })])],
      26: [
        onPlay([selectOppFront(unit, 0, 1), act(SELECTED, { action: "rest" }), stayStuck]),
        mainAbility([tap], actOppFront(undefined, { action: "rest" }, 1, 1), { condition: front }),
      ],
      27: [
        continuous([selfKeyword("cannotBeBlockedBy2000")]),
        continuous([buffSelf(500)], { turn: "self" }),
      ],
      28: [
        mainOpt([draw(1), key("cannotBeChosenByCharacter", SELF), key("cannotBeChosenByTrigger", SELF)], [], and(front, { condition: "count", spec: { side: "opponent", zones: ["area"], filter: { ...unit, state: "rested" } }, op: ">=", n: 1 })),
      ],
      29: [
        continuous([buffSelf(1000)], { turn: "self", condition: selfCount({ ...traits("Chinese Federation"), ...other }, 4) }),
        onPlay([look(3, traits("Chinese Federation"), 1)]),
      ],
      30: [
        triggered("attackPhaseEnd", [
          may("Place 1 card from hand into sideline instead of sidelining Shen Hu?", [{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }], []),
          { do: "if", cond: { condition: "not", cond: { condition: "did" } }, then: [act(SELF, { action: "sideline" })] },
        ], { turn: "self", condition: front }),
        onPlay([
          ...actOppFront(3500, { action: "toHand" }),
          { do: "select", side: "self", zones: ["energyLine"], filter: names("Tianzi"), min: 0, max: 1, prompt: "Choose a <Tianzi> on your energy line to switch to active" },
          act(SELECTED, { action: "activate" }),
        ]),
      ],
      31: [entersActive, mainAbility([tap], [selectOwn(traits("Order of the Black Knights"), 1, 1), bp(500)])],
      32: [onPlay([{ do: "lookMultiTypes", n: 7, types: ["Character"] }])],
      33: [
        continuous([selfMod({ mod: "apReduction", n: 1 })], { zone: "hand", condition: hasFront("Shen Hu") }),
        onPlay([selectOwnFront(traits("Chinese Federation"), 1, 1), bp(1000), key("doubleAttack", SELECTED)]),
      ],
      34: [onPlay([modes(1, [
        mode("Switch an opponent's front-line character to resting", [
          selectOppFront(unit, 0, 1),
          { do: "if", cond: hasField("Rolo Lamperouge", "Vincent (Rolo Fighter)"), then: [act(SELECTED, { action: "rest" }), stayStuck, draw(1)], else: [act(SELECTED, { action: "rest" })] },
        ]),
        mode("Sideline a resting character on your opponent's front line", actOppFront(undefined, { action: "sideline" }, 0, 1, { state: "rested" })),
      ])])],
      35: cgSpecial5000If(3000, 5000, hasField("Li Xingke", "Shen Hu")),
      36: [finalAp],
      37: [onPlay([
        { do: "select", side: "self", zones: ["area"], filter: names("Rolo Lamperouge", "Vincent (Rolo Fighter)"), min: 1, max: 1, prompt: "Choose <Rolo Lamperouge> or <Vincent (Rolo Fighter)>" },
        act(SELECTED, { action: "activate" }),
        bp(1000),
        { do: "if", cond: hasField("Lelouch Lamperouge", "Shinkiro"), then: [apActivate(1)] },
      ])],
      38: [onPlay([draw(1), { do: "discountNextCardAp", n: 1, baseAp: 2 }])],
      39: [
        {
          timing: "main",
          zone: "sideline",
          namedOnce: true,
          condition: { condition: "count", spec: { side: "self", zones: ["hand"], filter: { colors: ["Purple"] } }, op: ">=", n: 2 },
          steps: [may("Place 2 purple cards from hand into sideline to return C.C. to hand?", [{ do: "fromHand", min: 2, max: 2, to: "sideline", exact: true, filter: { colors: ["Purple"] } }], [act(SELF, { action: "toHand" })])],
        },
        onPlay([look(3, {}, 1)]),
      ],
      40: [continuous([gainEnergy(1)], { condition: A.selfIsActive })],
      41: [onAttack([...loot()])],
      42: [
        continuous([selfKeyword("cannotBeBlockedBy4500")]),
        onPlay([
          may("Place 1 card with 2 AP cost from your hand into your sideline to choose two instead?", [{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true, filter: { ap: { min: 2, max: 2 } } }], []),
          {
            do: "modes",
            count: 1,
            countValue: { if: { condition: "did" }, then: 2, else: 1 },
            modes: [
              mode("Give an opponent's front-line character -3000 BP", actOppFront(undefined, { action: "bp", n: -3000, duration: "turn" })),
              mode("Switch this character to active", [act(SELF, { action: "activate" })]),
              mode("Switch up to one AP card to active", [apActivate(1)]),
            ],
          },
        ]),
      ],
      43: [],
      44: [],
      45: [],
      46: [
        continuous([selfKeyword("cannotBeBlockedBy4000")]),
        onPlay([...loot()]),
      ],
      47: [onPlay([selectOwn(traits("Four Holy Swords"), 0, 1), bp(2000)])],
      48: [onPlay([recoverStep({ anyOf: [traits("Four Holy Swords"), names("Kyoshiro Tohdoh")], energy: { max: 2 } }, 0, 1)])],
      49: [onPlay([recoverStep({ types: ["Character"] }, 1, 1)])],
      50: [continuous([selfKeyword("frontEnergy")], { condition: hasField("Schneizel el Britannia") })],
      51: [onPlay([selectOwn(other, 0, 1), bp({ count: { side: "self", zones: ["frontLine"], filter: unit }, times: 500 })])],
      52: [
        continuous([gainEnergy(1)], { condition: { condition: "count", spec: { side: "self", zones: ["energyLine"], filter: {} }, op: ">=", n: 4 } }),
        onPlay([...loot()]),
      ],
      53: [onPlay([...loot()])],
      54: [],
      55: [onAttack([selectOwn({ ...other, ...traits("Knights of the Round") }, 0, 1), key("damage", SELECTED, 1, "turn", true)], { oncePerTurn: true })],
      56: [],
      57: [onPlay([
        look(3, traits("Knights of the Round"), 1),
        { do: "if", cond: { condition: "did" }, then: [discardCards(1)] },
      ])],
      58: [
        continuous([buffSelf(500)], { turn: "self", condition: selfCount({ ...traits("Knights of the Round"), ...other }, 3) }),
        onPlay([draw(1)]),
      ],
      59: [
        continuous([buffSelf(500)], { turn: "self", condition: selfCount({ ...traits("Knights of the Round"), ...other }, 3) }),
        onPlay([selectOwn({ ...other, ...traits("Knights of the Round") }, 0, 1), key("impact", SELECTED, 1, "turn", true)]),
      ],
      60: [
        continuous([buffSelf(1000), selfKeyword("impact")], { turn: "self", condition: selfCount({ ...traits("Knights of the Round"), ...other }, 3) }),
        mainOpt([selectOwn({ ...other, ...traits("Knights of the Round") }, 1, 1), bp(1000)], [], front),
      ],
      61: [onPlay([look(5, traits("Knights of the Round"), 2)])],
      62: [continuous([buffSelf({ eventsUsed: true, times: 1000 })], { turn: "self" })],
      63: [
        continuous([buffSelf(500)], { turn: "self", condition: selfCount({ types: ["Event"] }, 2, ["sideline"]) }),
        continuous([selfKeyword("impact")], { condition: selfCount({ types: ["Event"] }, 4, ["sideline"]) }),
      ],
      64: [continuous([gainEnergy(1)], { condition: selfCount({ types: ["Event"] }, 4, ["sideline"]) })],
      65: [continuous([gainEnergy(1)], { condition: selfCount(traits("Pizza"), 2, ["sideline"]) })],
      66: [
        onPlay([may("Place 2 cards from your hand into your sideline to draw 3 cards?", [{ do: "fromHand", min: 2, max: 2, to: "sideline", exact: true }], [draw(3)])]),
        onSidelined([{ do: "if", cond: selfCount(traits("Pizza"), 3, ["sideline"]), then: [recoverStep({ types: ["Character"], energy: { max: 3 }, excludeNames: ["C.C."] }, 0, 1)] }]),
      ],
      67: [onPlay([topOrSidelineLook()])],
      68: [onPlay([selectOwnFront({ ...other, bp: { max: 3000 } }, 0, 1, "Choose another character on your front line to activate"), act(SELECTED, { action: "activate" })])],
      69: [mainAbility([tap, sac], [draw(2)], { condition: selfCount({ types: ["Event"] }, 4, ["sideline"]) })],
      70: [onPlay([{ do: "if", cond: selfCount({ types: ["Event"] }, 2, ["sideline"]), then: [draw(1)] }])],
      71: [continuous([buffSelf(1000)], { condition: hasField("Lelouch Lamperouge") })],
      72: [onAttack([selectOwn(names("Lelouch Lamperouge", "Rolo Lamperouge"), 0, 1), bp(1000)])],
      73: [onPlay([draw(1), { do: "if", cond: and(hasField("Lelouch Lamperouge"), hasField("Shirley Fenette")), then: [apActivate(1)] }])],
    },
    playConditions: {
      37: { condition: "eventUnused" },
    },
  },
  99: {
    bp: {},
    abilities: {},
  },
};

// CGH-2-032 An Everlasting Promise looks at top 7 and reveals up to 1 Li Xingke/Shen Hu and up to 1 Tianzi.
// Replace its generic lookMultiTypes step with explicit distinct two-group look pick via existing pick helper?
// Wait: look(7) pick only has one filter! Let's replace CGH-2-032 cleanly using look with saveAs + select up to 1 each, or lookMultiTypes!
// Wait: we already wrote a clean helper? Notice CGH-2-032 wasn't lookMultiTypes for different types, it was two name groups!
// Let's fix CGH-2-032 right here in TABLES[2].abilities[32]:
TABLES[2].abilities[32] = [
  onPlay([
    { do: "look", n: 7, saveAs: "cgPromise", rest: "keep" },
    {
      do: "select",
      side: "self",
      zones: ["deck"],
      filter: { inSaved: "cgPromise", names: ["Li Xingke", "Shen Hu"] },
      min: 0,
      max: 1,
      prompt: "Reveal up to one <Li Xingke> or <Shen Hu> card",
      saveAs: "cgPick1",
    },
    {
      do: "select",
      side: "self",
      zones: ["deck"],
      filter: { inSaved: "cgPromise", names: ["Tianzi"] },
      min: 0,
      max: 1,
      prompt: "Reveal up to one <Tianzi> card",
      saveAs: "cgPick2",
    },
    { do: "moveSaved", key: "cgPick1", to: "hand" },
    { do: "moveSaved", key: "cgPick2", to: "hand" },
    { do: "moveSaved", key: "cgPromise", to: "deckBottom", onlyFromZone: "deck" },
  ]),
];

export function applyCodeGeassScript(card: Card): Card {
  const [setNum, cardNum] = parseSeriesSetAndNum(card.id);
  return applySeriesRegistry(card, TABLES, setNum, cardNum);
}

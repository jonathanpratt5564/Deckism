import { optionalDraw } from "../abilityShortcuts.js";
import type { Ability, CardFilter, Condition } from "../abilityTypes.js";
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
  selectOwn,
  selectOwnFront,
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

const counters = traits("Counters");
const exotic = traits("Exotic");
const exoticOrWardress = traits("Exotic", "Wardress");
const tetra = traits("Tetra Line");
const missilis = traits("Missilis");
const pioneer = traits("Pioneer");
const inherit = traits("Inherit");

const rapunzel = "Rapunzel";
const marian = "Marian";
const rapi = "Rapi";
const anis = "Anis";
const noir = "Noir";
const blanc = "Blanc";
const rupee = "Rupee";
const alice = "Alice";
const laplace = "Laplace";
const dorothy = "Dorothy";
const memory = "Memory";
const ap1 = { ap: { min: 1, max: 1 } };

const usedEvent: Condition = A.playedEventThisTurn;
const handAtMost = (n: number): Condition => countCond({ side: "self", zones: ["hand"] }, "<=", n);
const handEmpty: Condition = countCond({ side: "self", zones: ["hand"] }, "==", 0);
const noTrigFilter: CardFilter = { noTrigger: true };
const noTrig0: Condition = countCond({ side: "self", zones: ["area"], filter: { triggers: ["get", "draw", "active", "color", "special", "final", "raid"] } }, "==", 0);
const noTrig4: Condition = countCond({ side: "self", zones: ["area"], filter: noTrigFilter }, ">=", 4);
const missilis4kFront2: Condition = countCond({ side: "self", zones: ["frontLine"], filter: { ...missilis, ...other, bp: { min: 4000 } } }, ">=", 2);
const missilis4kFront1: Condition = countCond({ side: "self", zones: ["frontLine"], filter: { ...missilis, ...other, bp: { min: 4000 } } }, ">=", 1);
const oppColor = (...colors: ("Yellow" | "Blue" | "Green" | "Red" | "Purple")[]): Condition =>
  countCond({ side: "opponent", zones: ["area"], filter: { colors } }, ">=", 1);
const selfRestedByOwnFront: Condition = and(front, { condition: "restedByOwnAbility" });

const baseCards: Record<number, Ability[]> = {
  // Yellow (1-33)
  1: [mainOpt([act(SELF, { action: "energyGen", n: 1, duration: "turn" }), act(SELF, { action: "sidelineAtEndOfMain" })], [tap])],
  2: [activeEnergyGen],
  3: [{ zone: "hand", condition: oppColor("Purple", "Green"), mods: [{ mod: "costReduction", n: 1 }] }],
  4: [onPlay([ownField({ ...unit, ...other, energy: { max: 1 } }, 0, 1), ifDid([bounce], [bounceSelf])])],
  5: [mainOpt([bp(1000, SELF)], [], usedEvent)],
  6: [{ condition: usedEvent, mods: [selfKeyword("damage", 2)] }, whenAttacking([ifThen(usedEvent, [may("Draw 1 and discard 1?", [], loot())])])],
  7: [onPlay(loot())],
  8: [
    onPlay([
      { do: "look", n: 7, pick: { filter: names(memory), max: 1, to: "hand" }, rest: "arrange" },
      ifDid([{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }]),
    ]),
  ],
  10: [onPlay([topOrBottomLook(2)])],
  11: [
    onPlay([ifThen(usedEvent, [selectOwn(counters, 0, 1, "Move a [Counters] card to the other line"), ifDid([{ do: "switchLines" }])])]),
    whenAttacking([may("Remove 4 events from sideline to re-stand another [Counters] ally?", [recoverStep({ types: ["Event"] }, 4, 4, "Place 4 event cards into removal", "removal")], [ownField({ ...counters, excludeNames: [rapi] }, 0, 1), activate])]),
  ],
  12: [onPlay([ownField(other, 0, 1), bp()])],
  13: [mainOpt([act({ ref: "all", side: "opponent", zones: ["frontLine"], filter: { ...unit, bp: { min: 1000 } } }, { action: "bp", n: -500, duration: "turn" })], [], selfRestedByOwnFront)],
  14: [onPlay([selectOwn(exoticOrWardress, 0, 1, "Choose [Exotic] or [Wardress] card to move"), ifDid([{ do: "switchLines" }])])],
  15: [
    onPlay([ifThen({ condition: "selfIn", zone: "energyLine" }, [{ do: "playFromHand", filter: { ...exoticOrWardress, bp: { max: 3500 }, ...ap1 }, min: 0, max: 1, line: "field", active: true }])]),
    mainOpt([
      selectOwnFront({ state: "active" }, 1, 1, "Switch 1 active front character to resting"),
      ifDid([
        rest,
        ownField(unit, 1, 1),
        key("damage", SELECTED, 1, "turn", true),
        act({ ref: "all", side: "opponent", zones: ["frontLine"], filter: { ...unit, bp: { min: 1000 } } }, { action: "bp", n: -500, duration: "turn" }),
      ]),
    ], [tap]),
  ],
  18: [
    onPlay([
      ifThen(
        usedEvent,
        [draw(3), { do: "fromHand", min: 2, max: 2, to: "sideline", exact: true }],
        [draw(2), { do: "fromHand", min: 2, max: 2, to: "sideline", exact: true }],
      ),
    ]),
  ],
  19: [
    onPlay([recoverStep(names(memory), 0, 8, "Add any number of Memory cards from sideline")]),
    whenAttacking([
      { do: "fromHand", min: 0, max: 8, to: "sideline", filter: { types: ["Event"] }, saveAs: "modDisc" },
      oppFront({ bp: { max: { count: { side: "self", zones: [], saved: "modDisc" }, times: 1000, plus: 1000 } } }, 0, 1),
      sideline,
    ]),
  ],
  21: [
    onPlay([
      { do: "look", n: 3, pick: { filter: exoticOrWardress, max: 1, to: "hand" }, rest: "arrange" },
      ifDid([{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }]),
    ]),
    mainOpt([
      selectOwnFront({ state: "active" }, 1, 1, "Switch 1 active front character to resting"),
      ifDid([
        rest,
        { do: "look", n: 3, pick: { filter: exoticOrWardress, max: 1, to: "hand" }, rest: "arrange" },
        ifDid([{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }]),
      ]),
    ], [tap]),
  ],
  22: [{ timing: "allyRestedByOwnAbility", oncePerTurn: true, steps: [bp(1000, SELF)] }],
  23: [mainOpt([activateSelf], [], selfRestedByOwnFront)],
  24: [mainOpt([{ do: "select", side: "opponent", zones: ["area"], filter: unit, min: 1, max: 1, prompt: "Choose opponent character to rest" }, rest], [], selfRestedByOwnFront)],
  26: [onPlay([oppFront({ bp: { max: 3000 } }, 0, 1), rest])],
  27: [
    onPlay([may("Switch an active front character to resting?", [selectOwnFront({ state: "active" }, 1, 1), rest], [draw(1), act({ ref: "all", side: "opponent", zones: ["frontLine"], filter: { ...unit, bp: { min: 1000 } } }, { action: "bp", n: -500, duration: "turn" })])]),
    mainOpt([A.pickOnePerLine("Swap a front and energy character"), act(SELECTED, { action: "swapChosenPair" })], [], front),
  ],
  28: [onPlay([draw(1), { do: "discountNextCardAp", n: 1, filter: names(anis) }])],
  29: [finalAp],
  30: [onPlay([draw(2), { do: "fromHand", min: 1, max: 1, to: "sideline", exact: true, saveAs: "memDisc" }, ifThen(countCond({ side: "self", zones: [], saved: "memDisc", filter: { types: ["Event"] } }, ">=", 1), [{ do: "apActivate", n: 1, choose: true, min: 0 }])])],
  31: [onPlay([ifThen(has(rapi), [oppFront({ bp: { max: 5000 } }, 1, 1), sideline], [oppFront({ bp: { max: 3000 } }, 1, 1), sideline])])],
  32: [onPlay([may("Switch active [Exotic] or [Wardress] front ally to resting to draw 3?", [selectOwnFront({ ...exoticOrWardress, state: "active" }, 1, 1), rest], [draw(3)])])],
  33: [onPlay([oppFront({}, 1, 1), ...A.freeze, ifThen(countCond({ side: "self", zones: ["area"], filter: exotic }, ">=", 3), [ownField(unit, 0, 1), activate])])],

  // Purple (34-66)
  34: [onPlay([{ do: "look", n: 7, pick: { filter: { colors: ["Purple"], types: ["Field"] }, max: 1, to: "hand" }, rest: "arrange" }, ifDid([{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }])])],
  35: [onPlay([{ do: "look", n: 3, pick: { filter: inherit, max: 1, to: "hand" }, rest: "arrange" }, ifDid([{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }])])],
  36: [mainOpt([act(SELF, { action: "energyGen", n: 1, duration: "turn" }), act(SELF, { action: "sidelineAtEndOfMain" })], [tap])],
  37: [{ mods: [selfKeyword("cannotBeBlockedBy2000")] }],
  38: [activeEnergyGen],
  39: [
    { condition: countCond({ side: "self", zones: ["area"], filter: noTrigFilter }, ">=", 3), mods: [selfKeyword("cannotBeBlockedBy2000")] },
    { turn: "self", condition: countCond({ side: "self", zones: ["area"], filter: noTrigFilter }, ">=", 5), mods: [selfBp(1000)] },
  ],
  40: [{ condition: noTrig0, mods: [selfBp(500)] }],
  41: [
    { turn: "self", condition: noTrig4, mods: [selfBp(1000)] },
    whenAttacking([ifThen(countCond({ side: "opponent", zones: ["area"], filter: { hasTrigger: true } }, ">=", 2), [ownField(other, 0, 1), bp(500)])]),
  ],
  42: [{ timing: "lifeNoTriggerSidelined", turn: "opponent", namedOnce: true, condition: front, steps: [draw(1)] }],
  43: [onPlay([ifThen(noTrig4, [oppFront({ bp: { max: { count: { side: "opponent", zones: ["area"], filter: { hasTrigger: true } }, times: 1000 } } }, 0, 1), sideline])])],
  45: [{ turn: "opponent", condition: noTrig0, mods: [selfBp(500), selfKeyword("doubleBlock")] }],
  46: [{ timing: "lifeNoTriggerSidelined", turn: "opponent", namedOnce: true, steps: [activateSelf, bp(1000, SELF)] }],
  47: [onPlay(loot())],
  48: [onPlay([{ do: "playFromHand", filter: { ...unit, colors: ["Purple"], energy: { max: 2 }, ...ap1, ...noTrigFilter }, min: 0, max: 1, line: "field", active: false }])],
  49: [
    { condition: noTrig4, mods: [selfKeyword("impact", 1)] },
    whenAttacking([{ do: "look", n: 2, pick: { filter: noTrigFilter, max: 1, to: "hand" }, rest: "top" }]),
  ],
  51: [onPlay([ownField({ ...unit, ...other, energy: { max: 1 } }, 0, 1), ifDid([bounce], [bounceSelf])])],
  52: [
    entersActive,
    mainOpt([
      { do: "fromHand", min: 0, max: 3, to: "sideline", saveAs: "scDisc" },
      ifThen(countCond({ side: "self", zones: [], saved: "scDisc" }, ">=", 1), [{ do: "grantAbility", target: SELF, ability: { timing: "whenAttacking", steps: [optionalDraw()] } }]),
      ifThen(countCond({ side: "self", zones: [], saved: "scDisc" }, ">=", 2), [bp(1000, SELF)]),
      ifThen(countCond({ side: "self", zones: [], saved: "scDisc" }, ">=", 3), [key("doubleAttack", SELF)]),
    ]),
  ],
  53: [{ zone: "hand", condition: oppColor("Yellow", "Green"), mods: [{ mod: "costReduction", n: 1 }] }],
  54: [onPlay([ifThen(handAtMost(2), [optionalDraw()])])],
  55: [mainOpt([oppFront({}, 1, 1), act(SELECTED, { action: "loseBaseAbilities" })], [discard, discard], front), whenAttacking([ifThen(handAtMost(2), [optionalDraw()])])],
  57: [onPlay([{ do: "look", n: 3, pick: { filter: pioneer, max: 1, to: "hand" }, rest: "arrange" }, ifDid([{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }])])],
  58: [onPlay([recoverStep({ ...unit, excludeNames: [rapunzel] }, 0, 1)]), whenAttacking([ifThen(handEmpty, [oppFront({ bp: { max: 2000 } }, 0, 1), rest])])],
  59: [onPlay(loot())],
  60: [onPlay([oppFront({}, 0, 1), bp(-1000)])],
  61: [onPlay([may("Reduce opponent front character BP by 3000 and discard entire hand?", [], [oppFront({}, 1, 1), bp(-3000), { do: "fromHand", min: 99, max: 99, to: "sideline" }])])],
  62: [
    { zone: "hand", condition: countCond({ side: "self", zones: ["area"], filter: { ...unit, ...noTrigFilter } }, ">=", 3), mods: [{ mod: "costReduction", n: 3 }] },
    { timing: "lifeNoTriggerSidelined", turn: "opponent", namedOnce: true, condition: A.selfIsActive, steps: [may("Switch Eden to resting to add that card to hand?", [act(SELF, { action: "rest" })], [recoverStep({ lastLifeSidelined: true }, 1, 1)])] },
  ],
  63: [finalAp],
  64: [onPlay([ifThen(handAtMost(3), [oppFront({ bp: { max: 5000 } }, 1, 1), sideline], [oppFront({ bp: { max: 3000 } }, 1, 1), sideline])])],
  65: [onPlay([{ do: "scheduleAttackPhaseEnd", steps: [may("Draw 3 and discard 1?", [], [draw(3), { do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }])] }])],
  66: [onPlay([ifThen(has(dorothy), [oppFront({ bp: { max: 5000 } }, 1, 1), sideline], [oppFront({ bp: { max: 3000 } }, 1, 1), sideline])])],

  // Green (67-100)
  67: [{ turn: "opponent", condition: { condition: "hasFaceDown" }, mods: [selfBp(500)] }],
  69: [whenAttacking([may("Place 1 face-down under Alice into sideline for +1000 BP?", [{ do: "spendFieldUnder", selfOnly: true, n: 1 }], [bp(1000, SELF)])])],
  70: [
    onPlay([
      { do: "playFromDeck", n: 4, filter: { ...unit, colors: ["Green"], energy: { max: 2 }, ...ap1 }, min: 0, max: 1, line: "field", active: false, rest: "bottom" },
      may("Spend 2 face-down cards instead for 3 or less?", [{ do: "spendFieldUnder", n: 2 }], [{ do: "playFromHand", filter: { ...unit, colors: ["Green"], energy: { max: 3 }, ...ap1 }, min: 0, max: 1, line: "field", active: false }]),
    ]),
  ],
  71: [{ zone: "hand", condition: oppColor("Yellow", "Purple"), mods: [{ mod: "costReduction", n: 1 }] }],
  73: [
    mainOpt([
      may("Place 1 face-down under Noir into sideline?", [{ do: "spendFieldUnder", selfOnly: true, n: 1 }], [
        ifThen(
          has(blanc),
          [bp(500, { ref: "all", side: "self", zones: ["area"], filter: unit })],
          [ownField(unit, 0, 2), bp(500)],
        ),
      ]),
    ], [], front),
  ],
  74: [
    onPlay([ifThen(and({ condition: "selfIn", zone: "energyLine" }, has(noir)), [activateSelf])]),
    mainAbility([tap], [selectOwn({ ...tetra, ...other }, 1, 1, "Choose another [Tetra Line] card"), ifDid([bp(500), { do: "storeTopUnderSelected" }])]),
  ],
  75: [onPlay([selectOwn({ ...tetra, ...other }, 0, 1, "Choose another [Tetra Line] card"), ifDid([bp(500), { do: "storeTopUnderSelected" }])])],
  76: [onPlay([may("Place 1 face-down under a character into sideline?", [{ do: "spendFieldUnder", n: 1 }], [draw(1)])])],
  77: [whenAttacking([may("Place 2 face-down cards into sideline to activate a [Tetra Line] ally played this turn?", [{ do: "spendFieldUnder", n: 2 }], [ownField({ ...tetra, excludeNames: [rupee] }, 0, 1), activate])])],
  78: [onPlay([{ do: "look", n: 3, pick: { filter: tetra, max: 1, to: "hand" }, rest: "arrange" }, ifDid([selectOwn(tetra, 0, 1, "Choose [Tetra Line] host", { saveAs: "b78H" }), ifDid([{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true, saveAs: "b78C" }, { do: "attachSavedFaceDown", cardKey: "b78C", targetKey: "b78H" }])])])],
  80: [onPlay([topOrBottomLook()])],
  81: [activeEnergyGen],
  82: [onPlay(loot())],
  83: [onPlay([draw(1), selectOwn(tetra, 0, 1, "Choose [Tetra Line] host", { saveAs: "l83H" }), ifDid([{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true, saveAs: "l83C" }, { do: "attachSavedFaceDown", cardKey: "l83C", targetKey: "l83H" }])])],
  84: [
    onPlay([{ do: "look", n: 3, pick: { filter: missilis, max: 1, to: "hand" }, rest: "arrange" }, ifDid([{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }])]),
    mainAbility([tap], [ownField(other, 1, 1), bp()]),
  ],
  85: [{ timing: "whenUnblocked", steps: [draw(1)] }],
  87: [whenAttacking([ifThen(missilis4kFront2, [{ do: "look", n: 3, pick: { max: 3, to: "keepTop" }, rest: "arrange" }])])],
  88: [onPlay([ownField(other, 0, 1), bp()])],
  89: [onPlay([ownField(other, 0, 1), bp(3000), ifThen(missilis4kFront2, [activateSelf])])],
  91: [{ turn: "self", condition: missilis4kFront1, mods: [selfBp(1000)] }],
  92: [{ condition: missilis4kFront2, mods: [selfKeyword("damage", 2)] }, onPlay([oppFront({}, 0, 1), { do: "moveLine", side: "opponent", line: "energyLine" }])],
  93: [onPlay([ownField({ ...unit, ...other, energy: { max: 1 } }, 0, 1), ifDid([bounce], [bounceSelf])])],
  94: [{ turn: "self", condition: missilis4kFront1, mods: [selfBp(1000)] }],
  95: [mainOpt([act(SELF, { action: "energyGen", n: 1, duration: "turn" }), act(SELF, { action: "sidelineAtEndOfMain" })], [tap])],
  96: [entersActive, { timing: "allyWins", oncePerTurn: true, condition: A.selfIsActive, steps: [may("Switch Arena to resting to draw 1?", [act(SELF, { action: "rest" })], [draw(1)])] }],
  97: [
    onPlay([
      ifThen(
        has(alice),
        [
          ownField(tetra, 0, 1), bp(2000), key("impact", SELECTED, 1, "turn", true),
          ownField(tetra, 0, 1), draw(1), activate,
        ],
        [
          chooseOne(
            mode("+2000 BP and [Impact (+1)]", [ownField(tetra, 0, 1), bp(2000), key("impact", SELECTED, 1, "turn", true)]),
            mode("Draw 1, store 1 face-down and activate", [ownField(tetra, 0, 1), draw(1), activate]),
          ),
        ],
      ),
    ]),
  ],
  98: [finalAp],
  99: [onPlay([ownField(unit, 1, 1), sideline, ifDid([{ do: "look", n: 4, pick: { filter: missilis, max: 2, to: "hand" }, rest: "arrange" }, { do: "apActivate", n: 1, choose: true, min: 0 }])])],
  100: [
    onPlay([
      ifThen(has(laplace), [oppFront({ bp: { max: 5000 } }, 1, 1), sideline], [oppFront({ bp: { max: 2000 } }, 1, 1), sideline]),
      ifThen(countCond({ side: "self", zones: ["area"], filter: missilis, distinctNames: true }, ">=", 5), [ownField(unit, 0, 1), bp()]),
    ]),
  ],

  // Starter / Extra (103-113)
  103: [whenAttacking([ifThen(usedEvent, [may("Draw 1 and discard 1?", [], loot())])])],
  104: [whenSidelined([{ do: "look", n: 5, pick: { filter: { anyOf: [names(memory), { ...counters, energy: { max: 3 } }] }, max: 1, to: "hand" }, rest: "arrange" }, ifDid([{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }])])],
  105: [mainAbility([tap], loot())],
  106: [
    { condition: countCond({ side: "self", zones: ["area"], filter: { ...counters, ...other } }, ">=", 3), mods: [selfKeyword("impact", 1)] },
    onPlay([{ do: "look", n: 4, pick: { filter: { colors: ["Yellow"], types: ["Event"] }, max: 1, to: "hand" }, rest: "arrange" }, ifDid([{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }])]),
    whenAttacking([ownField({ ...counters, ...other }, 0, 1), bp()]),
  ],
  107: [onPlay([oppFront({}, 0, 1), ...A.freeze, ifThen(usedEvent, [activateSelf])])],
  108: [onPlay([may("Discard 1 to draw 2?", [{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }], [draw(2)])]), mainOpt([{ do: "mill", n: 1 }], [tap])],
  109: [onPlay([{ do: "look", n: 5, pick: { filter: counters, max: 2, to: "hand" }, rest: "arrange" }])],
  110: [{ turn: "self", condition: handAtMost(2), mods: [selfBp(1000)] }, whenAttacking([oppFront({}, 0, 1), bp(-1000), { do: "fromHand", min: 1, max: 1, to: "sideline" }])],
  111: [mainOpt([bp(1000, SELF)], [discard]), whenAttacking([ifThen(handEmpty, [topOrSidelineLook()])])],
  112: [{ condition: { condition: "hasFaceDown" }, mods: [selfKeyword("impact", 1)] }],
  113: [whenAttacking([ifThen({ condition: "sourceBp", op: ">=", n: 4000 }, [ownField(unit, 0, 1), key("cannotBeChosenByTrigger", SELECTED)])])],
};

// Fix NIK-1-061 ("all cards in hand -> sideline"): safely cap by hand length using min:0 max:99 no, use exact count or hand
baseCards[61] = [onPlay([may("Reduce opponent front character BP by 3000 and place all cards in hand into sideline?", [], [oppFront({}, 1, 1), bp(-3000), { do: "fromHand", min: { count: { side: "self", zones: ["hand"] }, times: 1 }, max: { count: { side: "self", zones: ["hand"] }, times: 1 }, to: "sideline", exact: true }])])];

const set2Cards: Record<number, Ability[]> = {
  13: [onPlay([ifThen(countCond({ side: "self", zones: ["removal"] }, ">=", 3), [draw(1)])])],
};

const promoCards: Record<number, Ability[]> = {
  1: [{ condition: countCond({ side: "self", zones: ["area"], filter: { ...counters, ...other } }, ">=", 3), mods: [selfBp(1000)] }, onPlay([{ do: "look", n: 3, pick: { filter: { anyOf: [names(memory), counters] }, max: 1, to: "hand" }, rest: "arrange" }, ifDid([{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }])])],
  2: [{ timing: "ownDiscard", condition: and(countCond({ side: "self", zones: ["area"], filter: { colors: ["Purple"] } }, ">=", 1), handAtMost(2)), steps: [ownField(pioneer, 0, 1), activate] }],
  3: [{ timing: "onPlay", namedOnce: true, condition: countCond({ side: "opponent", zones: ["area"], filter: { ...unit, bp: { min: 4000 } } }, ">=", 1), steps: [{ do: "discountNextCardAp", n: 1, filter: missilis }] }],
};

// Keep marian import check clear
void marian;

const set1Meta: SeriesCardMeta = {
  bp: {
    1: 1000, 2: 2500, 3: 3000, 4: 1500, 5: 2000, 6: 4000, 7: 1500, 8: 3000, 9: 1500, 10: 2000,
    11: 4000, 12: 3000, 13: 2000, 14: 3000, 15: 3000, 16: 2000, 17: 3000, 18: 4000, 19: 4000, 20: 2000,
    21: 2000, 22: 2500, 23: 3500, 24: 3500, 25: 1500, 26: 2000, 27: 4000, 34: 1500, 35: 2000, 36: 1000,
    37: 2500, 38: 2500, 39: 3000, 40: 2000, 41: 3000, 42: 4000, 43: 4000, 44: 2000, 45: 3000, 46: 3500,
    47: 2500, 48: 3000, 49: 4000, 50: 2000, 51: 1500, 52: 4000, 53: 3000, 54: 3000, 55: 4000, 56: 1500,
    57: 3000, 58: 4000, 59: 1500, 60: 2000, 61: 4000, 67: 3500, 68: 1500, 69: 2500, 70: 4000, 71: 3000,
    72: 2500, 73: 3500, 74: 2000, 75: 500, 76: 3000, 77: 3500, 78: 1500, 79: 2000, 80: 3500, 81: 2500,
    82: 1500, 83: 3000, 84: 2000, 85: 3000, 86: 2000, 87: 4000, 88: 1500, 89: 4000, 90: 1500, 91: 2000,
    92: 4000, 93: 1500, 94: 3000, 95: 1000, 101: 3000, 102: 2000, 103: 3000, 104: 4000, 105: 2000,
    106: 4000, 107: 4000, 110: 3000, 111: 2000, 112: 3500, 113: 3000,
  },
  traits: {
    2: ["Elysion", "Aegis"], 3: ["Elysion", "Infinity Rail"], 4: ["Elysion", "A.C.P.U."],
    5: ["Elysion", "Counters"], 6: ["Elysion", "Counters"], 7: ["Elysion", "Counters"], 8: ["Elysion", "Counters"],
    9: ["Elysion", "Counters"], 10: ["Elysion", "Counters"], 11: ["Elysion", "Counters"],
    12: ["Elysion", "Triangle"], 13: ["Tetra Line", "Exotic"], 14: ["Tetra Line", "Exotic"], 15: ["Tetra Line", "Exotic"],
    16: ["Tetra Line", "Counters"], 17: ["Tetra Line", "Counters"], 18: ["Tetra Line", "Counters"],
    19: ["Pilgrim", "Heretic"], 20: ["Missilis", "Exotic"], 21: ["Missilis", "Exotic"], 22: ["Missilis", "Exotic"], 23: ["Missilis", "Exotic"],
    24: ["Missilis", "Wardress"], 25: ["Missilis", "Wardress"], 26: ["Missilis", "Wardress"], 27: ["Missilis", "Wardress"],
    35: ["Inherit"], 36: ["Missilis"],
    37: ["Pilgrim", "Inherit"], 38: ["Pilgrim", "Inherit"], 39: ["Pilgrim", "Inherit"], 40: ["Pilgrim", "Inherit"],
    41: ["Pilgrim", "Inherit"], 42: ["Pilgrim", "Inherit"], 43: ["Pilgrim", "Inherit"], 44: ["Pilgrim", "Inherit"],
    45: ["Pilgrim", "Inherit"], 46: ["Pilgrim", "Inherit"], 47: ["Pilgrim", "Inherit"], 48: ["Pilgrim", "Inherit"],
    49: ["Pilgrim", "Inherit"], 50: ["Pilgrim", "Pioneer"], 51: ["Pilgrim", "Pioneer"], 52: ["Pilgrim", "Pioneer"],
    53: ["Pilgrim", "Pioneer"], 54: ["Pilgrim", "Pioneer"], 55: ["Pilgrim", "Pioneer"], 56: ["Pilgrim", "Pioneer"],
    57: ["Pilgrim", "Pioneer"], 58: ["Pilgrim", "Pioneer"], 59: ["Pilgrim", "Heretic"], 60: ["Pilgrim", "Heretic"], 61: ["Pilgrim", "Heretic"],
    67: ["Tetra Line", "Underworld Queen"], 68: ["Tetra Line", "Unlimited"], 69: ["Tetra Line", "Unlimited"], 70: ["Tetra Line", "Unlimited"],
    71: ["Tetra Line", "Cafe Sweety"], 72: ["Tetra Line", "School Circle"], 73: ["Tetra Line", "777"], 74: ["Tetra Line", "777"],
    75: ["Tetra Line", "Talentum"], 76: ["Tetra Line", "Talentum"], 77: ["Tetra Line", "Talentum"], 78: ["Tetra Line", "Happy Zoo"],
    79: ["Tetra Line", "Prima Donna"], 80: ["Tetra Line", "Protocol"], 81: ["Tetra Line", "Maid For You"], 82: ["Missilis", "Seraphim"],
    83: ["Tetra Line", "Unlimited"], 84: ["Missilis", "Mighty Tools"], 85: ["Missilis", "Master Hand"],
    86: ["Missilis", "Matis"], 87: ["Missilis", "Matis"], 88: ["Missilis", "Matis"], 89: ["Missilis", "Matis"],
    90: ["Missilis", "Matis"], 91: ["Missilis", "Matis"], 92: ["Missilis", "Matis"],
    93: ["Missilis", "Nepenthe"], 94: ["Missilis", "Real Kindness"], 95: ["Missilis", "Recall & Release"],
    101: ["Elysion", "Absolute"], 102: ["Elysion", "A.C.P.U."],
    103: ["Elysion", "Counters"], 104: ["Elysion", "Counters"], 105: ["Elysion", "Counters"], 106: ["Elysion", "Counters"],
    107: ["Tetra Line", "Counters"], 110: ["Pilgrim", "Pioneer"], 111: ["Pilgrim", "Pioneer"],
    112: ["Tetra Line", "Unlimited"], 113: ["Missilis", "Mighty Tools"],
  },
  playConditions: { 30: { condition: "eventUnused" } },
  abilities: baseCards,
};

const set2Meta: SeriesCardMeta = {
  bp: { 13: 2500 },
  traits: { 13: ["Pilgrim", "Old Tales"] },
  abilities: set2Cards,
};

const promoMeta: SeriesCardMeta = {
  bp: { 1: 2000, 2: 1000, 3: 3000 },
  traits: { 1: ["Elysion", "Counters"], 2: ["Pilgrim", "Pioneer"], 3: ["Missilis", "Electric Shock"] },
  abilities: promoCards,
};

export function applyNikkeScript(card: Card): Card {
  if (!card.id.startsWith("NIK-")) return card;
  const [setNum, cardNum] = parseSeriesSetAndNum(card.id);
  return applySeriesRegistry(card, { 1: set1Meta, 2: set2Meta, 99: promoMeta }, setNum, cardNum);
}

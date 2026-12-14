import { optionalDraw } from "../abilityShortcuts.js";
import type { Ability, CardFilter, Condition } from "../abilityTypes.js";
import * as A from "../abilityShortcuts.js";
import type { Card } from "../card.js";
import {
  activeEnergyGen,
  applySeriesRegistry,
  bp,
  discard,
  energyBattery,
  entersActive,
  finalAp,
  front,
  key,
  mainOpt,
  names,
  other,
  parseSeriesSetAndNum,
  sac,
  stayStuck,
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
  ownFront,
  recoverFromSideline: recover,
  rest,
  selfBp,
  selfKeyword,
  sideline,
  whenAttacking,
} = A;

const mina = "Mina Ashiro";
const bakko = "Bakko";
const reno = "Reno Ichikawa";
const kikoru = "Kikoru Shinomiya";
const kafka = "Kafka Hibino";
const kaiju8 = "Kaiju No. 8";
const hoshina = "Soshiro Hoshina";
const ap1 = { ap: { min: 1, max: 1 } };
const sameLineName = (name: string): CardFilter => ({ sameLine: true, ...names(name) });
const sameLineBakko: Condition = countCond({ side: "self", zones: ["area"], filter: sameLineName(bakko) }, ">=", 1);
const energy3Char: CardFilter = { ...unit, ...other, sameLine: true, energy: { min: 3, max: 3 } };
const energy3Count = (n: number): Condition => countCond({ side: "self", zones: ["area"], filter: energy3Char }, ">=", n);
const playedFromAbility: Condition = { condition: "playedFromAbility" };

const baseCards: Record<number, Ability[]> = {
  // Yellow (1-40)
  2: [
    onPlay([
      { do: "look", n: 4, pick: { filter: names(mina, bakko), max: 1, to: "hand" }, rest: "arrange" },
      ifDid([{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }]),
    ]),
  ],
  3: [onPlay([ifThen(sameLineBakko, [oppFront({}, 0, 1), rest])])],
  4: [
    entersActive,
    onPlay([ifThen({ condition: "selfIn", zone: "energyLine" }, [key("attackFromEnergy")])]),
    mainOpt([ownField(other, 1, 1), bp()]),
    whenAttacking([ifThen(sameLineBakko, [optionalDraw()])]),
  ],
  5: [
    { condition: sameLineBakko, mods: [selfKeyword("impact", 1)] },
    onPlay([oppFront({}, 0, 1), rest]),
    mainOpt([oppFront({ state: "rested" }, 1, 1), stayStuck], [], front),
  ],
  6: [onPlay([ownField(other, 0, 1), bp(500)])],
  7: [whenAttacking(loot())],
  8: [onPlay([ifThen(playedFromAbility, [draw(1)])])],
  10: [onPlay(loot())],
  11: [
    { turn: "self", mods: [selfBp(500)] },
    whenAttacking([ownField(energy3Char, 0, 1), bp(500)]),
  ],
  12: [
    { turn: "self", condition: energy3Count(1), mods: [selfBp(500)] },
    onPlay([{ do: "playFromHand", filter: { ...unit, colors: ["Yellow"], energy: { max: 3 }, ...ap1 }, min: 0, max: 1, line: "field", active: false }]),
  ],
  13: [onPlay([ownField(other, 0, 1), key("cannotBeBlockedBy4000", SELECTED)])],
  17: [onPlay([ownField({ ...unit, ...other, energy: { max: 1 } }, 0, 1), ifDid([bounce], [bounceSelf])])],
  18: [
    { mods: [{ mod: "alsoEnergy", n: 3 }] },
    { turn: "self", condition: energy3Count(1), mods: [selfBp(500)] },
  ],
  19: [onPlay([ifThen(and({ condition: "activeTurn" }, playedFromAbility), [{ do: "apActivate", n: 1, choose: true, min: 0 }])])],
  20: [
    { condition: energy3Count(1), mods: [selfKeyword("impact", 1)] },
    whenAttacking([ifThen(energy3Count(2), [optionalDraw()]), ownField(unit, 0, 1), bp(500)]),
    { condition: energy3Count(3), mods: [selfBp(1000)] },
  ],
  22: [onPlay([ownField({ ...unit, canMoveToFront: true }, 0, 1), ifDid([{ do: "switchLines" }])])],
  23: [
    {
      turn: "opponent",
      condition: front,
      mods: [{ mod: "keyword", target: { ref: "all", side: "self", zones: ["area"], filter: names(mina) }, k: "targetTaxCharOrEvent", v: true }],
    },
  ],
  24: [
    onPlay([
      ifThen({ condition: "activeTurn" }, [
        may("Pay 1 AP to draw 1 and play a yellow character (3 or less energy)?", [{ do: "payAP" }], [
          draw(1),
          { do: "playFromHand", filter: { ...unit, colors: ["Yellow"], energy: { max: 3 }, ...ap1 }, min: 0, max: 1, line: "field", active: false },
        ]),
      ]),
    ]),
  ],
  25: [activeEnergyGen],
  28: [onPlay([ownField(other, 0, 1), bp(500), ifThen(playedFromAbility, [activateSelf])])],
  29: [onPlay(loot())],
  30: [mainOpt([oppFront({}, 1, 1), rest], [tap], front)],
  31: [
    { mods: [selfKeyword("cannotBeBlockedBy3000")] },
    onPlay([draw(1)]),
  ],
  32: [energyBattery],
  33: [
    onPlay([
      { do: "look", n: 3, pick: { filter: { ...unit, energy: { max: 3 } }, max: 1, to: "hand" }, rest: "arrange" },
      ifDid([{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }]),
    ]),
    mainAbility([tap, sac], [
      { do: "playFromHand", filter: { ...unit, colors: ["Yellow"], energy: { max: 3 }, ...ap1 }, min: 1, max: 1, line: "field", active: false },
    ]),
  ],
  34: [
    onPlay([
      act({ ref: "all", side: "self", zones: ["area"], filter: unit }, { action: "bp", n: 500, duration: "turn" }),
      draw(2),
      { do: "fromHand", min: 1, max: 1, to: "sideline", exact: true },
    ]),
  ],
  35: [onPlay([ifThen(has(mina), [oppFront({ bp: { max: 5000 } }, 1, 1), sideline], [oppFront({ bp: { max: 3000 } }, 1, 1), sideline])])],
  36: [finalAp],
  37: [onPlay([ownField(names(mina), 1, 1), bp(2000), key("attackFromEnergy", SELECTED)])],
  38: [onPlay([{ do: "playFromDeck", n: 4, filter: { ...unit, colors: ["Yellow"], energy: { max: 4 }, ...ap1 }, min: 0, max: 1, line: "field", active: false, rest: "bottom" }])],
  39: [onPlay([{ do: "look", n: 4, pick: { filter: unit, max: 2, to: "hand" }, rest: "arrange" }])],
  40: [
    onPlay([
      ifThen(
        and(has(kikoru), countCond({ side: "self", zones: ["frontLine"], filter: { ...unit, energy: { min: 3, max: 3 } } }, ">=", 1)),
        [oppFront({ bp: { max: 5000 } }, 1, 1), sideline],
        [ifThen(
          has(kikoru),
          [oppFront({ bp: { max: 4000 } }, 1, 1), sideline],
          [oppFront({ bp: { max: 2000 } }, 1, 1), sideline],
        )],
      ),
    ]),
  ],
  // Green (41-80)
  41: [onPlay(loot())],
  43: [onPlay([topOrBottomLook(2)])],
  44: [
    mainOpt(
      [ownField({ ...other, restedByAbility: true, state: "rested" }, 1, 1, "Switch a rested character to active"), activate],
      [],
      and(front, { condition: "selfState", state: "active" }),
    ),
  ],
  45: [mainAbility([tap, sac], [draw(1)])],
  47: [onPlay([ownField({ ...unit, ...other, energy: { max: 1 } }, 0, 1), ifDid([bounce], [bounceSelf])])],
  48: [onPlay([topOrBottomLook(1)])],
  50: [
    mainOpt([
      ownFront({ state: "active" }, 1, 1, "Switch active front-line character to resting"),
      ifDid([rest, act(SELF, { action: "energyGen", n: 1, duration: "turn" })]),
    ], [tap]),
  ],
  51: [onPlay([ownField(other, 0, 1), bp()])],
  52: [mainAbility([tap], [ownField(other, 1, 1), bp()])],
  54: [
    onPlay([
      ifThen(
        { condition: "activeTurn" },
        [
          chooseOne(
            mode("Switch to resting to sideline <= 4000 BP", [act(SELF, { action: "rest" }), oppFront({ bp: { max: 4000 } }, 0, 1), sideline]),
            mode("Sideline <= 3000 BP without resting", [oppFront({ bp: { max: 3000 } }, 0, 1), sideline]),
          ),
        ],
        [oppFront({ bp: { max: 3000 } }, 0, 1), sideline],
      ),
    ]),
    mainOpt([bp(1000, SELF), key("impact", SELF, 1)], [tap]),
    mainOpt([activateSelf], [discard]),
  ],
  55: [
    {
      zone: "hand",
      condition: countCond({ side: "self", zones: ["frontLine"], filter: { ...unit, state: "rested" } }, ">=", 2),
      mods: [{ mod: "costReduction", n: 2 }],
    },
    entersActive,
    onPlay([
      oppFront({}, 0, 1),
      ifDid([
        { do: "moveLine", side: "opponent", line: "energyLine" },
        key("cannotMove", SELECTED, true, "untilNextTurn"),
      ]),
    ]),
  ],
  58: [activeEnergyGen],
  59: [
    { turn: "self", mods: [selfBp(1000)] },
    mainOpt([ownFront({ canSwapWithSource: true }, 1, 1, "Swap with a front-line character"), act(SELECTED, { action: "swapLine" })], [], and({ condition: "selfIn", zone: "energyLine" }, { condition: "energyAtLeast", n: 6 })),
  ],
  61: [onPlay(loot())],
  62: [onPlay([draw(1)])],
  63: [
    onPlay([{ do: "playFromHand", filter: { ...unit, colors: ["Green"], energy: { max: 2 }, ...ap1 }, min: 0, max: 1, line: "field", active: false }]),
    mainOpt([draw(1)], [tap], front),
    mainOpt([bp(500, SELF), activateSelf], [discard]),
  ],
  65: [{ turn: "self", condition: has(reno), mods: [selfBp(500)] }],
  67: [onPlay([ownField({ ...names(hoshina), canMoveToFront: true }, 0, 1), ifDid([{ do: "switchLines" }])])],
  68: [
    onPlay([
      { do: "look", n: 4, pick: { filter: names(hoshina), max: 1, to: "hand" }, rest: "arrange" },
      ifDid([{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }]),
    ]),
  ],
  69: [mainOpt([activateSelf], [], and(front, { condition: "selfState", state: "active" }, { condition: "restedByAbility" }))],
  70: [
    onPlay([
      {
        do: "look",
        n: { count: { side: "self", zones: ["area"], filter: { ...names(hoshina), ...other } }, times: 1 },
        pick: { filter: names(hoshina), max: 1, to: "hand" },
        rest: "arrange",
      },
      ifDid([{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }]),
      ownFront({ ...names(hoshina), ...other, state: "active" }, 0, 1, "Switch another active Hoshina to resting?"),
      ifDid([rest, activateSelf]),
    ]),
  ],
  71: [
    { mods: [selfKeyword("targetTaxCharOrEvent")] },
    mainOpt([
      ownFront({ ...names(hoshina), ...other, state: "active" }, 1, 1, "Switch another active Hoshina to resting"),
      ifDid([rest, key("doubleAttack")]),
    ]),
  ],
  72: [energyBattery],
  73: [
    onPlay([
      may("Place 1 card from hand into sideline to recover Kafka/Reno?", [{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }], [
        recover({ ...names(kafka, reno), energy: { max: 3 } }, "Add Kafka or Reno (3 or less energy) from sideline"),
      ]),
    ]),
  ],
  74: [finalAp],
  75: [
    onPlay([
      ownField(unit, 1, 1),
      activate,
      ifThen({ condition: "selectedMatches", filter: names(kafka, kaiju8, mina) }, [{ do: "apActivate", n: 1, choose: true, min: 0 }]),
    ]),
  ],
  76: [
    onPlay([
      ownFront({ state: "active" }, 1, 1, "Switch an active front-line character to resting"),
      ifDid([rest, draw(3)]),
    ]),
  ],
  77: [
    onPlay([
      oppFront({}, 0, 1),
      ifDid([
        ifThen(
          A.or(has(kafka), has(kaiju8)),
          [chooseOne(
            mode("Move to energy line & draw 1", [{ do: "moveLine", side: "opponent", line: "energyLine" }, draw(1)]),
            mode("Sideline it", [sideline]),
          )],
          [{ do: "moveLine", side: "opponent", line: "energyLine" }, draw(1)],
        ),
      ]),
    ]),
  ],
  78: [
    onPlay([
      ownField(names(kafka, kaiju8), 0, 1),
      ifDid([
        bp(1000),
        chooseOne(
          mode("Impact (+1)", [key("impact", SELECTED, 1, "turn", true)]),
          mode("Damage (+1)", [key("damage", SELECTED, 1, "turn", true)]),
        ),
      ]),
      draw(1),
    ]),
  ],
  79: [
    onPlay([
      oppFront({ bp: { max: { count: { side: "self", zones: ["area"], filter: names(hoshina) }, times: 1000, plus: 3000 } } }, 1, 1),
      sideline,
    ]),
  ],
  80: [
    onPlay([
      { do: "look", n: 6, pick: { filter: unit, max: 1, to: "hand" }, rest: "arrange" },
      ifThen({ condition: "selectedMatches", filter: names(kaiju8) }, [{ do: "apActivate", n: 1, choose: true, min: 0 }]),
    ]),
  ],
};

const tables: Record<number, SeriesCardMeta> = {
  1: {
    bp: { 11: 3500, 12: 3500, 18: 3000, 20: 4000, 54: 4000, 59: 3000, 63: 3500, 65: 3500 },
    abilities: baseCards,
  },
};

export function applyKaijuNo8Script(card: Card): Card {
  const [setNum, cardNum] = parseSeriesSetAndNum(card.id);
  return applySeriesRegistry(card, tables, setNum, cardNum);
}

import type { Ability, Condition } from "../abilityTypes.js";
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
  recoverStep,
  sac,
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

const rentaro = "Rentaro Aijo";
const karane = "Karane Inda";
const nano = "Nano Eiai";
const kusuri = "Kusuri Yakuzen";
const shizuka = "Shizuka Yoshimoto";
const hakari = "Hakari Hanazono";
const hahari = "Hahari Hanazono";
const hanazono = traits("Hanazono Family");

const uniqueNonRentaroCount = (n: number): Condition =>
  countCond(
    { side: "self", zones: ["area"], filter: { ...unit, excludeNames: [rentaro] }, distinctNames: true },
    ">=",
    n,
  );

const usedEvent: Condition = A.playedEventThisTurn;
const nanoGrave5: Condition = countCond({ side: "self", zones: ["sideline"], filter: names(nano) }, ">=", 5);

const baseCards: Record<number, Ability[]> = {
  // Yellow (1-41)
  1: [
    onPlay([
      { do: "look", n: 3, pick: { filter: { ...unit, excludeNames: [rentaro] }, max: 1, to: "hand" }, rest: "arrange" },
      ifDid([{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }]),
    ]),
  ],
  2: [
    { turn: "self", condition: uniqueNonRentaroCount(3), mods: [selfBp(1000)] },
    { condition: uniqueNonRentaroCount(6), mods: [selfKeyword("impact", 1), selfKeyword("damage", 2)] },
  ],
  4: [{ turn: "self", mods: [selfBp(1000)] }],
  6: [
    onPlay([
      chooseOne(
        mode("Sideline <= 3000 BP", [oppFront({ bp: { max: 3000 } }, 0, 1), sideline]),
        mode("Draw 2 cards", [draw(2)]),
      ),
    ]),
  ],
  8: [
    onPlay([
      may("Place 1 card from hand into sideline?", [{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }], [
        chooseOne(
          mode("Switch opponent character to resting", [oppFront({}, 0, 1), rest]),
          mode("Switch another ally to active", [ownField(other, 0, 1), activate]),
        ),
      ]),
    ]),
  ],
  9: [
    onPlay([
      oppFront({ bp: { max: 4000 } }, 0, 1, "Choose up to one opponent character with 4000 or less BP to sideline"),
      ifDid([
        { do: "rememberBp" },
        sideline,
        { do: "draw", n: { if: { condition: "rememberedBpAtLeast", n: 3500 }, then: 2, else: 1 }, side: "opponent" },
      ]),
    ]),
  ],
  11: [onPlay([ownField({ ...unit, ...other, energy: { max: 1 } }, 0, 1), ifDid([bounce], [bounceSelf])])],
  12: [
    {
      zone: "hand",
      condition: countCond({ side: "self", zones: ["area"], filter: unit }, ">=", 3),
      mods: [{ mod: "costReduction", n: 1 }],
    },
  ],
  13: [onPlay(loot())],
  14: [onPlay([draw(1)])],
  15: [mainAbility([tap, sac], [ownField(other, 1, 1), bp(2000), draw(1)])],
  16: [energyBattery],
  17: [mainAbility([tap], [ownField(other, 1, 1), bp()])],
  18: [onPlay([ownField(other, 0, 1), bp(1500)])],
  20: [onPlay([topOrBottomLook(1)])],
  21: [activeEnergyGen],
  22: [onPlay([topOrBottomLook(1)])],
  24: [onPlay([draw(1), topOrBottomLook(1)])],
  25: [
    mainOpt(
      [{ do: "act", target: SELF, action: { action: "grant", mods: [{ mod: "handCostReduction", n: 1, filter: { ...unit, ...hanazono } }], duration: "turn" } }],
      [discard],
      front,
    ),
    whenAttacking([
      { do: "look", n: 1, pick: { filter: hanazono, max: 1, to: "hand" }, rest: "either", publicReveal: true },
    ]),
  ],
  27: [mainAbility([tap, sac], [ownField({ ...other, ...hanazono }, 1, 1), activate])],
  28: [{ condition: countCond({ side: "self", zones: ["area"], filter: { ...other, ...hanazono } }, ">=", 3), mods: [selfBp(1000)] }],
  29: [
    onPlay([ifThen({ condition: "selfIn", zone: "energyLine" }, [A.activateSelf])]),
    mainAbility([tap], [ownField({ ...other, ...hanazono }, 1, 1), bp(500)]),
  ],
  30: [{ turn: "self", condition: has(hakari), mods: [selfBp(500)] }],
  31: [
    entersActive,
    onPlay([{ do: "discountNextCardAp", n: 1, filter: names(hakari) }]),
    whenAttacking([ownField(hanazono, 0, 1), bp()]),
  ],
  32: [
    onPlay([
      chooseOne(
        mode("Look top 5 for non-Raid Hakari", [{ do: "look", n: 5, pick: { filter: { ...names(hakari), raid: false }, max: 1, to: "hand" }, rest: "arrange" }]),
        mode("Recover non-Raid Hakari from sideline", [recoverStep({ ...names(hakari), raid: false }, 0, 1)]),
      ),
    ]),
    { timing: "whenAttacking", oncePerTurn: true, steps: [ownField(names(hakari), 0, 1), activate] },
  ],
  33: [onPlay([{ do: "look", n: 2, pick: { filter: hanazono, max: 1, to: "hand" }, rest: "either" }])],
  34: [onPlay([ifThen(has(hakari), [oppFront({ bp: { max: 5000 } }, 1, 1), sideline], [oppFront({ bp: { max: 3000 } }, 1, 1), sideline])])],
  35: [
    onPlay([
      { do: "look", n: 3, pick: { filter: { colors: ["Yellow"] }, max: 1, to: "hand" }, rest: "arrange" },
      ifThen({ condition: "selectedMatches", filter: { energy: { max: 1 } } }, [{ do: "apActivate", n: 1, choose: true, min: 0 }]),
    ]),
  ],
  36: [
    onPlay([
      ownField(names(hakari), 1, 1, "Sideline one Hakari Hanazono"),
      ifDid([{ do: "rememberBp" }, sideline, oppFront({ bp: { max: { rememberedBp: true } } }, 0, 1), sideline]),
      draw(2),
    ]),
  ],
  37: [
    onPlay([
      {
        do: "modes",
        count: 1,
        countValue: { if: has(hahari), then: 2, else: 1 },
        modes: [
          mode("Sideline <= 5000 BP", [oppFront({ bp: { max: 5000 } }, 1, 1), sideline]),
          mode("Draw 2 cards", [draw(2)]),
          mode("Switch 1 AP to active", [{ do: "apActivate", n: 1, choose: true, min: 0 }]),
          mode("Give a character +3000 BP", [ownField(unit, 1, 1), bp(3000)]),
        ],
      },
    ]),
  ],
  38: [
    onPlay([
      {
        do: "declareEnergy",
        n: 1,
        onMatch: [ownField(unit, 0, 1), activate, bp(), { do: "apActivate", n: 1, choose: true, min: 0 }],
      },
    ]),
  ],
  39: [
    onPlay([
      chooseOne(
        mode("Sideline <= 4000 BP", [oppFront({ bp: { max: 4000 } }, 1, 1), sideline]),
        mode("Buff Karane (+2000 BP, Impact +1, Damage +1)", [
          ownField(names(karane), 1, 1),
          bp(2000),
          key("impact", SELECTED, 1, "turn", true),
          key("damage", SELECTED, 1, "turn", true),
        ]),
      ),
    ]),
  ],
  40: [onPlay([{ do: "look", n: 6, pick: { filter: { ...unit, excludeNames: [rentaro] }, max: 2, distinctNames: true, to: "hand" }, rest: "arrange" }])],
  41: [finalAp],
  // Green (42-82)
  42: [
    onPlay([
      { do: "look", n: 3, pick: { filter: { ...unit, excludeNames: [rentaro] }, max: 1, to: "hand" }, rest: "arrange" },
      ifDid([{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }]),
    ]),
  ],
  43: [
    ...[onPlay, whenAttacking].map((hook) =>
      hook([
        selectOwnFront({ ...unit, excludeNames: [rentaro] }, 0, 4, "Choose characters with unique names other than Rentaro", { distinctNames: true }),
        bp(500),
      ]),
    ),
  ],
  45: [activeEnergyGen],
  46: [onPlay([may("Your opponent may draw a card.", [], [{ do: "draw", n: 1, side: "opponent" }])])],
  48: [onPlay(loot())],
  49: [onPlay([{ do: "look", n: 2, pick: { max: 2, to: "keepTop" }, rest: "sideline" }])],
  50: [onPlay(loot())],
  51: [
    entersActive,
    { condition: nanoGrave5, mods: [selfKeyword("impact", 1)] },
    onPlay([draw(1)]),
  ],
  52: [
    whenAttacking([
      chooseOne(
        mode("+500 BP this turn", [bp(500, SELF)]),
        mode("Draw 1, discard 1", loot()),
      ),
    ]),
  ],
  53: [
    onPlay([
      draw(1),
      may("Discard 1 to discount next <=3 energy card AP by 1?", [{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }], [
        { do: "discountNextCardAp", n: 1, filter: { energy: { max: 3 } } },
      ]),
    ]),
    whenAttacking([topOrSidelineLook()]),
  ],
  55: [
    onPlay([
      { do: "look", n: 3, pick: { filter: { types: ["Event"] }, max: 1, to: "hand" }, rest: "arrange" },
      ifDid([{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }]),
    ]),
  ],
  56: [{ turn: "self", mods: [selfBp({ eventsUsed: true, times: 500 })] }],
  57: [
    onPlay([
      draw(1),
      chooseOne(
        mode("Reduce AP cost of next Event by 1", [{ do: "discountNextCardAp", n: 1, filter: { types: ["Event"] } }]),
        mode("Put 1 Event from sideline on top of deck", [recoverStep({ types: ["Event"] }, 0, 1, "Place event on top of deck", "deck")]),
      ),
    ]),
  ],
  58: [
    { condition: { condition: "sourceBp", op: ">=", n: 5000 }, mods: [selfKeyword("impact", 1)] },
    whenSidelined([
      may("Discard 1 to recover Kusuri (3 or less energy)?", [{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }], [
        recoverStep({ ...names(kusuri), energy: { max: 3 } }, 0, 1),
      ]),
    ]),
  ],
  59: [
    onPlay([
      ifThen(
        usedEvent,
        [draw(1)],
        [
          { do: "select", side: "self", zones: ["hand"], filter: { types: ["Event"] }, min: 0, max: 1, prompt: "Reveal an event card in your hand?" },
          ifDid([draw(1)]),
        ],
      ),
    ]),
    mainAbility([tap, sac], [recoverStep({ types: ["Event"], energy: { max: 2 } }, 1, 1)]),
  ],
  60: [
    { condition: { condition: "sourceBp", op: ">=", n: 4500 }, mods: [selfKeyword("impact", 1)] },
    onPlay([recoverStep({ types: ["Event"], energy: { max: 2 } }, 0, 1)]),
    whenAttacking([bp({ eventsUsed: true, times: 500 }, { ref: "all", side: "self", zones: ["frontLine"], filter: unit })]),
  ],
  61: [onPlay([ownField(other, 0, 1), bp()])],
  63: [{ timing: "whenAttacking", oncePerTurn: true, steps: [key("cannotBeBlockedByEnergy4", SELF, true, "battle")] }],
  64: [mainAbility([tap], [ownField(other, 1, 1), bp()])],
  65: [onPlay([{ do: "playFromHand", filter: { ...unit, colors: ["Green"], energy: { max: 2 }, ap: { min: 1, max: 1 } }, min: 0, max: 1, line: "field", active: false }])],
  66: [
    onPlay([
      ifThen(
        countCond({ side: "self", zones: ["hand"] }, "<", { count: { side: "opponent", zones: ["hand"] }, times: 1 }),
        [
          may("Pay 1 AP to draw until matching opponent's hand size?", [{ do: "payAP" }], [
            { do: "draw", n: 0, matchOpponentHand: true },
            { do: "lockHand" },
          ]),
        ],
      ),
    ]),
    mainOpt([ownField({ ...unit, energy: { max: 3 } }, 1, 1), bp()], [discard], front),
  ],
  67: [
    { mods: [selfKeyword("cannotBeBlockedByEnergy4")] },
    onPlay([
      oppFront({ energy: { min: 4 } }, 0, 1),
      ifDid([
        ifThen(
          and(
            countCond({ side: "self", zones: ["area"], filter: { ...unit, ...other, energy: { max: 3 } } }, ">=", 4),
            countCond({ side: "self", zones: ["hand"] }, ">=", 1),
          ),
          [chooseOne(
            mode("Discard 1 card to return it to hand", [{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }, bounce]),
            mode("Switch it to resting", [rest]),
          )],
          [rest],
        ),
      ]),
    ]),
  ],
  68: [onPlay(loot())],
  69: [{ turn: "opponent", mods: [selfBp(1000)] }],
  70: [mainOpt([bp(1000, SELF)], [discard], front)],
  71: [energyBattery],
  72: [onPlay([ownField({ ...unit, ...other, energy: { max: 1 } }, 0, 1), ifDid([bounce], [bounceSelf])])],
  74: [mainAbility([tap], [draw(1)], { condition: usedEvent })],
  75: [
    onPlay([
      ifThen(
        nanoGrave5,
        [{ do: "look", n: 9, pick: { filter: unit, max: 2, to: "hand" }, rest: "arrange" }],
        [{ do: "look", n: 4, pick: { filter: unit, max: 1, to: "hand" }, rest: "arrange" }],
      ),
    ]),
  ],
  76: [
    onPlay([
      draw(1),
      chooseOne(
        mode("Uncover opponent Raided card to sideline", [oppFront({ isRaided: true }, 0, 1), ifDid([act(SELECTED, { action: "uncoverRaid" })])]),
        mode("Return top Raided card on your field to hand", [ownField({ isRaided: true }, 0, 1), ifDid([act(SELECTED, { action: "uncoverRaidToHand" })])]),
      ),
    ]),
  ],
  77: [onPlay([ifThen(has(nano), [oppFront({ bp: { max: 5000 } }, 1, 1), sideline], [oppFront({ bp: { max: 3000 } }, 1, 1), sideline])])],
  78: [
    onPlay([
      bp(1500, { ref: "all", side: "self", zones: ["area"], filter: { ...unit, energy: { max: 3 } } }),
      ownField(names(shizuka), 0, 1),
      ifDid([key("impact", SELECTED, 1, "turn", true)]),
    ]),
  ],
  79: [
    onPlay([
      selectOwn(unit, 1, 1, "Choose a character for +1000 BP", { saveAs: "chosenChar" }),
      bp(1000),
      recoverStep({ ...unit, differentNameFromSaved: "chosenChar" }, 0, 1),
    ]),
  ],
  80: [
    onPlay([
      ownField(unit, 1, 1),
      bp(3000),
      key("snipe"),
      ifThen(has(kusuri), [
        may("Discard 1 to discount AP cost of next 2-or-less energy Event by 1?", [{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }], [
          { do: "discountNextCardAp", n: 1, filter: { types: ["Event"], energy: { max: 2 } } },
        ]),
      ]),
    ]),
  ],
  81: [
    onPlay([
      oppFront(
        {
          bp: {
            max: {
              if: has(shizuka),
              then: { count: { side: "self", zones: ["frontLine"], filter: { ...unit, energy: { max: 3 } } }, times: 1000, plus: 3000 },
              else: 3000,
            },
          },
        },
        1,
        1,
      ),
      sideline,
    ]),
  ],
  82: [finalAp],
};

const tables: Record<number, SeriesCardMeta> = {
  1: {
    bp: { 2: 4000, 4: 2000, 28: 2500, 30: 3500, 31: 4000, 52: 3500, 56: 3000, 58: 4000, 60: 3500, 66: 3000, 69: 1500, 70: 3000 },
    traits: {
      ...Object.fromEntries(Array.from({ length: 15 }, (_, i) => [19 + i, ["Hanazono Family"]])),
      ...Object.fromEntries(Array.from({ length: 6 }, (_, i) => [68 + i, ["Hanazono Family"]])),
    },
    playConditions: {
      36: and(has(karane), has(hakari)),
    },
    abilities: baseCards,
  },
};

export function applyHundredGirlfriendsScript(card: Card): Card {
  const [setNum, cardNum] = parseSeriesSetAndNum(card.id);
  return applySeriesRegistry(card, tables, setNum, cardNum);
}

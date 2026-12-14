import { optionalDraw } from "../abilityShortcuts.js";
import type { Ability, Condition, Step } from "../abilityTypes.js";
import * as A from "../abilityShortcuts.js";
import type { Card } from "../card.js";
import {
  activeEnergyGen,
  applySeriesRegistry,
  bp,
  emptyFieldDiscount,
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
  discardFromHand,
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

const narakuFaction = traits("Naraku's Faction");
const noTraits = { noTraits: true };
const naraku = "Naraku";
const sesshomaru = "Sesshomaru";
const inuyasha = "Inuyasha";
const kagome = "Kagome Higurashi";
const sango = "Sango";
const miroku = "Miroku";
const ap1 = { ap: { min: 1, max: 1 } };

const playedFromSideline: Condition = { condition: "allyPlayedFromSidelineThisTurn" };

const attachFromSidelineToNaraku: Step[] = [
  {
    do: "select",
    side: "self",
    zones: ["sideline"],
    filter: { anyOf: [narakuFaction, names("Shikon Jewel Shard")] },
    min: 0,
    max: 1,
    saveAs: "narakuMat",
    prompt: "Choose a [Naraku's Faction] or Shikon Jewel Shard card in your sideline",
  },
  ifDid([
    selectOwn(names(naraku), 0, 1, "Choose a Naraku on your field", { saveAs: "narakuHost" }),
    { do: "attachSavedFaceDown", cardKey: "narakuMat", targetKey: "narakuHost" },
  ]),
];

const narakuHostCount = (n: number): Condition =>
  countCond({ side: "self", zones: [], sourceStack: true }, ">=", n);

const baseCards: Record<number, Ability[]> = {
  // Purple (1-40)
  1: [
    onPlay([
      ownField({ ...unit, ...other, ...noTraits, canMoveToFront: true }, 0, 1, "Choose a character with no affinities to move"),
      ifDid([{ do: "switchLines" }]),
    ]),
  ],
  3: [
    onPlay([
      { do: "look", n: 4, pick: { filter: { ...unit, ...noTraits }, max: 1, to: "hand" }, rest: "arrange" },
      ifDid([{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }]),
    ]),
  ],
  5: [
    emptyFieldDiscount(2),
    onPlay([
      { do: "look", n: 2, pick: { filter: { ...unit, colors: ["Purple"], ...noTraits }, max: 1, to: "sideline" }, rest: "top" },
    ]),
  ],
  6: [{ turn: "self", condition: playedFromSideline, mods: [selfBp(1000)] }],
  7: [whenAttacking([ifThen(playedFromSideline, [optionalDraw()])])],
  8: [
    { turn: "self", condition: playedFromSideline, mods: [selfKeyword("damage", 2)] },
    onPlay([{ do: "playFromSideline", filter: { ...unit, colors: ["Purple"], energy: { max: 3 }, ...ap1, ...noTraits }, min: 0, max: 1, line: "field", active: false }]),
  ],
  9: [
    { turn: "self", condition: playedFromSideline, mods: [selfBp(500), selfKeyword("impact", 1)] },
    onPlay([{ do: "playFromSideline", filter: { ...unit, colors: ["Purple"], energy: { max: 3 }, ...ap1, ...noTraits }, min: 0, max: 1, line: "field", active: false }]),
  ],
  10: [
    onPlay([
      recoverStep({ ...unit, colors: ["Purple"], energy: { max: 4 }, ...noTraits }, 0, 1, "Add a purple character with no affinities (4 or less energy) from sideline"),
    ]),
  ],
  11: [energyBattery],
  12: [onPlay([ifThen(has(sesshomaru), [draw(1)])])],
  13: [
    { condition: countCond({ side: "self", zones: ["frontLine"], filter: names(sesshomaru) }, ">=", 1), mods: [A.energyGen()] },
    onPlay([
      ifThen({ condition: "playedFromSidelineThisTurn" }, [
        ownField(names(sesshomaru), 0, 1, "Choose a Sesshomaru to switch to active"),
        activate,
      ]),
    ]),
  ],
  14: [whenSidelined([{ do: "look", n: 3, pick: { filter: narakuFaction, max: 1, to: "hand" }, rest: "arrange" }])],
  15: [whenSidelined([draw(1)])],
  16: [onPlay(loot())],
  17: [activeEnergyGen],
  18: [
    onPlay([topOrSidelineLook()]),
    mainOpt([
      ownField({ ...narakuFaction, ...other }, 0, 1, "Choose an ally to unblock 4000+"),
      ifDid([
        key("cannotBeBlockedBy4000", SELECTED),
        ownField({ ...narakuFaction, ...other }, 1, 1, "Choose a [Naraku's Faction] card to sideline"),
        sideline,
      ]),
    ]),
  ],
  19: [
    onPlay([
      { do: "playFromSideline", filter: { ...unit, colors: ["Purple"], energy: { max: 2 }, ...ap1 }, min: 0, max: 1, line: "field", active: false },
      ifDid([act(SELECTED, { action: "sidelineAtEndOfMain" })]),
    ]),
  ],
  20: [
    onPlay([
      ownField({ ...unit, ...other, energy: { max: 1 } }, 0, 1, "Return another character with 1 or less energy"),
      ifDid([bounce], [bounceSelf]),
    ]),
  ],
  21: [
    onPlay([
      { do: "look", n: 3, pick: { filter: { anyOf: [narakuFaction, names("Kanna's Mirror")] }, max: 1, to: "hand" }, rest: "arrange" },
      ifDid([{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }]),
    ]),
  ],
  22: [
    onPlay([
      draw(1),
      chooseOne(
        mode("Place 1 card into sideline", [{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }]),
        mode("Place 1 card face down under Naraku", [
          selectOwn(names(naraku), 0, 1, "Choose a Naraku on your field", { saveAs: "narakuHost" }),
          ifDid(
            [
              { do: "fromHand", min: 1, max: 1, to: "sideline", exact: true, saveAs: "narakuCard" },
              { do: "attachSavedFaceDown", cardKey: "narakuCard", targetKey: "narakuHost" },
            ],
            [{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }],
          ),
        ]),
      ),
    ]),
    mainAbility([], attachFromSidelineToNaraku, { namedOnce: true }),
  ],
  23: [{ turn: "self", condition: { condition: "ownSidelined" }, mods: [selfBp(1000)] }],
  24: [whenSidelined([bounceSelf])],
  25: [onPlay([oppFront({}, 0, 1), bp(-1000)])],
  26: [
    { condition: { condition: "hasFaceDown" }, mods: [selfKeyword("nullifyImpact")] },
    { turn: "self", condition: { condition: "hasFaceDown" }, mods: [selfBp(1000)] },
  ],
  27: [
    mainOpt([
      oppFront({}, 0, 1),
      bp(-1000),
      activateSelf,
      key("impact", SELF, 1),
      ownField(narakuFaction, 1, 1, "Choose a [Naraku's Faction] card to sideline"),
      sideline,
    ]),
  ],
  28: [
    { condition: narakuHostCount(2), mods: [selfKeyword("returnInstead")] },
    {
      timing: "returnedToHand",
      condition: and({ condition: "sourceRaided" }, { condition: "faceDownCountAtExit", n: 3 }),
      steps: [{ do: "playFromSideline", filter: { formerRaidBase: true, energy: { max: 2 } }, min: 0, max: 1, line: "field", active: false }],
    },
    mainOpt(attachFromSidelineToNaraku),
  ],
  30: [
    onPlay([
      ifThen(
        countCond({ side: "self", zones: ["area"], filter: { ...unit, excludeTraits: ["Naraku's Faction"] } }, "==", 0),
        [
          chooseOne(
            mode("Place top card on top of deck", []),
            mode("Place top card face down under Naraku", [
              selectOwn(names(naraku), 0, 1, "Choose Naraku on your field", { saveAs: "narakuHost" }),
              ifDid([{ do: "look", n: 1, pick: { max: 1, min: 1, to: "under", underSaved: "narakuHost" }, rest: "top" }]),
            ]),
          ),
        ],
      ),
    ]),
  ],
  31: [whenSidelined([{ do: "mill", n: 2 }])],
  32: [mainAbility([tap], attachFromSidelineToNaraku)],
  33: [
    onPlay([
      draw(2),
      ifThen(has(naraku), [
        { do: "select", side: "opponent", zones: ["sideline"], filter: { types: ["Event"] }, min: 2, max: 2, chooser: "opponent", prompt: "Place 2 event cards from opponent's sideline on bottom of deck" },
        ifDid([act(SELECTED, { action: "toDeckBottom" })]),
      ]),
    ]),
  ],
  34: [finalAp],
  35: [onPlay([oppFront({}, 1, 1), bp({ count: { side: "self", zones: ["area"], filter: narakuFaction }, times: -1000 })])],
  36: [
    onPlay([
      ...loot(),
      { do: "playFromSideline", filter: { ...unit, colors: ["Purple"], energy: { max: 3 }, ...ap1, ...noTraits }, min: 0, max: 1, line: "field", active: false },
    ]),
  ],
  37: [onPlay([ifThen(has(sesshomaru), [oppFront({ bp: { max: 5000 } }, 1, 1), sideline], [oppFront({ bp: { max: 3000 } }, 1, 1), sideline])])],
  38: [onPlay([oppFront({ bp: { max: 3000 } }, 1, 1), sideline])],
  39: [
    onPlay([
      { do: "apActivate", n: 1 },
      draw(2),
      ownField(unit, 1, 1, "Sideline one character on your field"),
      sideline,
      ownField(names(naraku), 0, 1, "Place Fusion face down under Naraku?"),
      ifDid([act(SELECTED, { action: "attachSource", allowMultiple: true })]),
    ]),
  ],
  40: [finalAp],
  // Red (41-80)
  41: [
    onPlay([
      { do: "look", n: 4, pick: { filter: { types: ["Event"], colors: ["Red"] }, max: 1, to: "hand" }, rest: "arrange" },
      ifDid([{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }]),
    ]),
  ],
  43: [
    emptyFieldDiscount(2),
    mainOpt([activateSelf, bp(1000, SELF)], [], { condition: "restedByOwnAbility" }),
  ],
  44: [
    { condition: { condition: "not", cond: { condition: "hasFaceDown" } }, mods: [selfKeyword("cannotBlock")] },
    entersActive,
    mainOpt([activateSelf], [], and(front, { condition: "selfState", state: "rested" })),
    mainOpt([
      { do: "select", side: "self", zones: ["sideline"], filter: names("Tetsusaiga"), min: 0, max: 1, prompt: "Choose Tetsusaiga from your sideline" },
      ifDid([act(SELECTED, { action: "attachFaceDownToTarget" })]),
    ], [], front),
  ],
  45: [
    mainOpt([activateSelf], [], { condition: "restedByOwnAbility" }),
    whenAttacking([ifThen({ condition: "sourceBp", op: ">=", n: 4000 }, [draw(1)])]),
  ],
  46: [
    { timing: "whenUnblocked", oncePerTurn: true, steps: [draw(1)] },
    mainOpt(
      [
        activateSelf,
        ifThen(
          { condition: "playedThisTurn" },
          [chooseOne(
            mode("+1000 BP and Impact (1)", [bp(1000, SELF), key("impact", SELF, 1)]),
            mode("Double Attack", [key("doubleAttack")]),
          )],
          [bp(1000, SELF), key("impact", SELF, 1)],
        ),
      ],
      [],
      { condition: "restedByOwnAbility" },
    ),
  ],
  48: [onPlay([ownField(other, 0, 1), bp()])],
  49: [
    mainOpt(
      [
        selectOwnFront({ ...names(inuyasha), state: "active" }, 1, 1, "Switch active Inuyasha to resting"),
        ifDid([
          rest,
          chooseOne(
            mode("Switch Kikyo to active (+1000 BP)", [activateSelf, bp(1000, SELF)]),
            mode("Switch opponent character to resting", [oppFront({}, 0, 1), rest]),
          ),
        ]),
      ],
      [],
      { condition: "playedThisTurn" },
    ),
  ],
  51: [{ turn: "self", condition: { condition: "attackedName", name: sango }, mods: [selfBp(1000)] }],
  54: [
    onPlay([
      ifThen(has(kagome), [
        may("Switch Koga to active?", [], [
          activateSelf,
          {
            do: "act",
            target: SELF,
            action: {
              action: "grantAbility",
              ability: { timing: "attackPhaseEnd", turn: "self", condition: { condition: "sourceBp", op: "<=", n: 4000 }, steps: [{ do: "act", target: SELF, action: { action: "toHand" } }] },
            },
          },
        ]),
      ]),
    ]),
  ],
  55: [energyBattery],
  56: [onPlay([{ do: "look", n: 2, pick: { filter: { types: ["Event"], colors: ["Red"] }, max: 1, to: "sideline" }, rest: "top" }])],
  57: [
    onPlay([
      { do: "look", n: 3, pick: { filter: names(sango, miroku, "Kirara"), max: 1, to: "hand" }, rest: "arrange" },
      ifDid([{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }]),
    ]),
  ],
  58: [
    { turn: "self", condition: has(miroku), mods: [selfBp(1000)] },
    onPlay([{ do: "look", n: 3, pick: { filter: { types: ["Event"], colors: ["Red"] }, max: 1, to: "sideline" }, rest: "arrange" }]),
  ],
  59: [
    onPlay([
      ifThen(has(miroku), [chooseOne(mode("Draw 2 cards", [draw(2)]), mode("Draw 1 card", [draw(1)]))], [draw(1)]),
      { do: "fromHand", min: 1, max: 1, to: "sideline", exact: true },
    ]),
  ],
  60: [onPlay([ownField(other, 0, 1), bp()])],
  61: [
    emptyFieldDiscount(2),
    onPlay([topOrSidelineLook()]),
    mainAbility([tap, sac], [
      { do: "playFromSideline", filter: { ...unit, colors: ["Red"], excludeNames: ["Shippo"], energy: { max: 0 } }, min: 0, max: 1, line: "field", active: false },
    ]),
  ],
  62: [onPlay([recoverStep({ types: ["Event"], colors: ["Red"] }, 0, 1, "Add a red event from your sideline to hand")])],
  63: [onPlay(loot())],
  64: [activeEnergyGen],
  65: [
    onPlay([
      { do: "look", n: 4, pick: { filter: names(inuyasha, kagome), max: 1, to: "hand" }, rest: "arrange" },
      ifDid([{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }]),
    ]),
  ],
  66: [
    onPlay([{ do: "playFromHand", filter: { ...names(inuyasha, kagome), colors: ["Red"], energy: { max: 3 }, ...ap1 }, min: 0, max: 1, line: "field", active: false }]),
    mainOpt(
      [
        selectOwnFront({ ...names(inuyasha), state: "active" }, 1, 1, "Switch active Inuyasha to resting"),
        ifDid([rest, key("cannotBeBlockedBy4000", SELF), ownField(other, 0, 1), bp()]),
      ],
      [],
      front,
    ),
  ],
  67: [onPlay([ownField({ ...unit, ...other, energy: { max: 1 } }, 0, 1), ifDid([bounce], [bounceSelf])])],
  69: [onPlay(loot())],
  70: [
    mainOpt(
      [
        recoverStep({ types: ["Event"] }, 1, 1, "Remove an event from your sideline", "removal"),
        ifDid([key("cannotBeBlockedBy4000", SELF)]),
      ],
      [],
      and(front, has(sango)),
    ),
  ],
  71: [
    onPlay([
      recoverStep({ types: ["Event"] }, 0, 99, "Remove any number of events from your sideline", "removal", "removedEvents"),
      oppFront(
        { bp: { max: { if: has(sango), then: { count: { side: "self", zones: [], saved: "removedEvents" }, times: 500, plus: 2500 }, else: 2500 } } },
        0,
        1,
      ),
      sideline,
    ]),
  ],
  72: [onPlay([{ do: "look", n: 4, pick: { filter: names(inuyasha, kagome), max: 1, to: "hand" }, rest: "arrange" }])],
  73: [finalAp],
  74: [
    onPlay([
      draw(1),
      ownField(names(inuyasha), 0, 1),
      bp(1000),
      selectOwnFront({ ...names(inuyasha), state: "active" }, 0, 1, "Switch active Inuyasha to resting?"),
      ifDid([rest, { do: "apActivate", n: 1, choose: true, min: 0 }]),
    ]),
  ],
  75: [onPlay([ownField(unit, 0, 1), bp(2000), ifThen(has("Shippo"), [{ do: "apActivate", n: 1, choose: true, min: 0 }])])],
  76: [finalAp],
  77: [
    { zone: "hand", condition: has(miroku), mods: [{ mod: "apReduction", n: 1 }] },
    onPlay([oppFront({ bp: { max: 5000 } }, 0, 1), sideline]),
  ],
  78: [onPlay([draw(2), discardFromHand(2), ifThen(has(miroku), [{ do: "apActivate", n: 1, choose: true, min: 0 }])])],
  79: [onPlay([ifThen(has(inuyasha), [oppFront({ bp: { max: 5000 } }, 1, 1), sideline], [oppFront({ bp: { max: 3000 } }, 1, 1), sideline])])],
  80: [
    onPlay([oppFront({}, 1, 1), rest]),
    { timing: "ownDiscard", condition: has(sango), steps: [draw(1)] },
  ],
};

const tables: Record<number, SeriesCardMeta> = {
  1: {
    bp: { 6: 3000, 9: 4500, 23: 3000, 26: 3000, 43: 2000, 46: 4000, 49: 3000, 51: 3000, 58: 3000, 66: 4000 },
    traits: Object.fromEntries(Array.from({ length: 18 }, (_, i) => [14 + i, ["Naraku's Faction"]])),
    aliases: { 30: [naraku] },
    playConditions: {
      39: countCond({ side: "self", zones: ["area"], filter: unit }, ">=", 1),
      74: has(kagome),
    },
    abilities: baseCards,
  },
};

export function applyInuyashaScript(card: Card): Card {
  const [setNum, cardNum] = parseSeriesSetAndNum(card.id);
  return applySeriesRegistry(card, tables, setNum, cardNum);
}

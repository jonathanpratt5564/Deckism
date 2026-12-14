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
  pay,
  recoverStep,
  sac,
  selectOwn,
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
  selfBp,
  selfKeyword,
  sideline,
  whenAttacking,
  whenSidelined,
} = A;

const blackBulls = traits("Black Bulls");
const darkTriad = traits("Dark Triad");
const darkTriadOrDevil = traits("Dark Triad", "Devil");
const crimson = traits("Crimson Lion Kings");
const asta = "Asta";
const yuno = "Yuno";
const noelle = "Noelle Silva";
const yami = "Yami Sukehiro";
const ap1 = { ap: { min: 1, max: 1 } };

const bbOtherCount = (n: number): Condition =>
  countCond({ side: "self", zones: ["area"], filter: { ...blackBulls, ...other } }, ">=", n);
const oppColor = (...colors: ("Yellow" | "Blue" | "Green" | "Red" | "Purple")[]): Condition =>
  countCond({ side: "opponent", zones: ["area"], filter: { colors } }, ">=", 1);
const eventSideline4: Condition = countCond({ side: "self", zones: ["sideline"], filter: { types: ["Event"] } }, ">=", 4);
const energyGen6: Condition = { condition: "energyGenAtLeast", n: 6 };
const usedEvent: Condition = A.playedEventThisTurn;

const baseCards: Record<number, Ability[]> = {
  // Purple (1-33)
  1: [onPlay([oppFront({}, 0, 1), bp(-1000, SELECTED, "untilNextTurn")])],
  3: [{ turn: "opponent", condition: bbOtherCount(4), mods: [selfBp(500)] }],
  4: [
    { condition: bbOtherCount(4), mods: [selfKeyword("impact", 1)] },
    { mods: [selfKeyword("suppressNullifyImpact")] },
    whenSidelined([
      may("Place 1 [Black Bulls] card from hand into sideline to play this card's base?", [{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true, filter: blackBulls }], [
        { do: "playFromSideline", filter: { formerRaidBase: true }, min: 0, max: 1, line: "frontLine", active: false },
      ]),
    ]),
  ],
  6: [
    onPlay([
      selectOwn(blackBulls, 0, 1, "Choose a [Black Bulls] character", { saveAs: "gaucheRef" }),
      ifDid([
        chooseOne(
          mode("Play matching name from hand", [
            { do: "playFromHand", filter: { ...unit, colors: ["Purple"], energy: { max: 2 }, ...ap1, sameNameAsSaved: "gaucheRef" }, min: 0, max: 1, line: "field", active: false, saveAs: "gaucheClone" },
            ifDid([act({ ref: "saved", key: "gaucheClone" }, { action: "sidelineAtEndOfPhase" })]),
          ]),
          mode("Play matching name from sideline", [
            selectOwn({ ...unit, colors: ["Purple"], energy: { max: 2 }, ...ap1, sameNameAsSaved: "gaucheRef" }, 0, 1, "Choose from sideline", { side: "self", zones: ["sideline"], saveAs: "gaucheClone" }),
            ifDid([
              act({ ref: "saved", key: "gaucheClone" }, { action: "playRested", line: "frontLine", active: false }),
              act({ ref: "saved", key: "gaucheClone" }, { action: "sidelineAtEndOfPhase" }),
            ]),
          ]),
        ),
      ]),
    ]),
  ],
  7: [{ zone: "hand", condition: oppColor("Green", "Red"), mods: [{ mod: "costReduction", n: 1 }] }],
  8: [{ timing: "oppActivateMain", oncePerTurn: true, condition: and(front, bbOtherCount(1)), steps: [draw(1)] }],
  9: [onPlay([ownField(other, 0, 1), bp()])],
  10: [mainOpt([act(SELF, { action: "energyGen", n: 1, duration: "turn" }), act(SELF, { action: "sidelineAtEndOfMain" })], [tap])],
  11: [
    onPlay([
      { do: "look", n: 4, pick: { filter: blackBulls, max: 1, to: "hand" }, rest: "arrange" },
      ifDid([{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }]),
    ]),
  ],
  12: [
    onPlay([
      ifThen(
        bbOtherCount(6),
        [{ do: "playFromSideline", filter: { ...unit, colors: ["Purple"], energy: { max: 4 }, ...ap1, ...blackBulls }, min: 0, max: 1, line: "field", active: false, optionalRaid: true }],
        [{ do: "playFromSideline", filter: { ...unit, colors: ["Purple"], energy: { max: 2 }, ...ap1, ...blackBulls }, min: 0, max: 1, line: "field", active: false, optionalRaid: true }],
      ),
    ]),
  ],
  13: [onPlay([ownField({ ...unit, ...other, energy: { max: 1 } }, 0, 1), ifDid([bounce], [bounceSelf])])],
  14: [onPlay([ifThen(bbOtherCount(1), loot())])],
  15: [
    onPlay([ifThen(bbOtherCount(6), [oppFront({ bp: { max: 4000 } }, 0, 1), sideline])]),
    whenAttacking([ownField(blackBulls, 0, 1), bp()]),
  ],
  16: [
    { turn: "self", mods: [selfBp(1000)] },
    onPlay([ifThen(bbOtherCount(6), [activateSelf])]),
  ],
  17: [whenSidelined(loot())],
  18: [activeEnergyGen],
  19: [
    onPlay([draw(2), { do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }]),
    whenSidelined([{ do: "playFromHand", filter: { colors: ["Purple"], energy: { max: 2 }, ...ap1, ...darkTriadOrDevil }, min: 0, max: 1, line: "field", active: false }]),
  ],
  21: [whenSidelined([{ do: "look", n: 3, pick: { filter: darkTriadOrDevil, max: 1, to: "hand" }, rest: "arrange" }])],
  22: [onPlay([may("Sideline one other character to draw 2?", [ownField(other, 1, 1), sideline], [draw(2)])])],
  23: [
    mainOpt([
      may("Place 4 cards from sideline into removal?", [recoverStep({}, 4, 4, "Place 4 cards from sideline into removal", "removal")], [
        key("cannotBeBlockedBy3000", SELF),
      ]),
    ]),
    whenAttacking([draw(1)]),
    { timing: "whenBlocked", steps: [{ do: "fromHand", min: 1, max: 1, to: "sideline" }] },
  ],
  25: [onPlay([topOrSidelineLook()])],
  26: [
    mainOpt([
      may("Place 4 cards from sideline into removal?", [recoverStep({}, 4, 4, "Place 4 cards from sideline into removal", "removal")], [
        chooseOne(
          mode("Gain [Damage (2)] this turn", [key("damage", SELF, 2)]),
          mode("Gain [Double Block] & [Nullify Impact] until next turn", [
            key("doubleBlock", SELF, true, "untilNextTurn"),
            key("nullifyImpact", SELF, true, "untilNextTurn"),
          ]),
        ),
      ]),
    ]),
  ],
  27: [
    onPlay([oppFront({}, 0, 2), bp(-1000, SELECTED, "untilNextTurn")]),
    whenAttacking([{ do: "mill", n: 2 }]),
  ],
  28: [
    {
      timing: "attackPhaseEnd",
      turn: "self",
      condition: and(
        { condition: "deck", side: "self", op: "==", n: 0 },
        countCond({ side: "self", zones: ["area"], filter: darkTriad, distinctNames: true }, ">=", 3),
      ),
      steps: [{ do: "winGame" }],
    },
    {
      timing: "main",
      namedOnce: true,
      costs: [tap],
      steps: [
        recoverStep({}, 4, 4, "Place 4 cards from sideline into removal", "removal"),
        ifDid(loot()),
      ],
    },
  ],
  29: [
    onPlay([
      ifThen(
        countCond({ side: "self", zones: ["area"], filter: { traits: [], excludeTraits: ["Black Bulls"] } }, "==", 0),
        [
          chooseOne(
            mode("Draw 1", [draw(1)]),
            mode("Discard 1 [Black Bulls] to draw 2", [
              may("Place 1 [Black Bulls] from hand into sideline?", [{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true, filter: blackBulls }], [draw(2)]),
            ]),
          ),
        ],
      ),
    ]),
  ],
  30: [finalAp],
  31: [onPlay([oppFront({}, 1, 1), bp({ count: { side: "self", zones: ["area"], filter: blackBulls }, times: -1000 })])],
  32: [finalAp],
  33: [
    onPlay([
      oppFront({}, 1, 1),
      ifThen(
        has("Dante Zogratis"),
        [
          chooseOne(
            mode("-4000 BP instead", [bp(-4000, SELECTED, "untilNextTurn")]),
            mode("-3000 BP and draw 1", [bp(-3000, SELECTED, "untilNextTurn"), draw(1)]),
          ),
        ],
        [bp(-3000, SELECTED, "untilNextTurn")],
      ),
    ]),
  ],

  // Green (34-67)
  34: [
    onPlay([
      { do: "look", n: 1, saveAs: "lilyRev", publicReveal: true, rest: "keep" },
      ifThen(
        countCond({ side: "self", zones: [], saved: "lilyRev", filter: names(asta, yuno) }, ">=", 1),
        [{ do: "moveSaved", key: "lilyRev", to: "hand" }],
        [{ do: "topOrBottomSaved", key: "lilyRev" }],
      ),
    ]),
  ],
  35: [onPlay([{ do: "look", n: 3, pick: { max: 1, to: "hand" }, rest: "arrange" }, ifDid([{ do: "fromHand", min: 1, max: 1, to: "deckTop", exact: true }])])],
  36: [onPlay([ownField({ ...unit, ...other, energy: { max: 1 } }, 0, 1), ifDid([bounce], [bounceSelf])])],
  37: [{ turn: "self", condition: has(yami), mods: [selfBp(500)] }],
  38: [whenAttacking([ifThen({ condition: "sourceBp", op: ">=", n: 5000 }, [draw(1)])])],
  39: [{ condition: { condition: "sourceBp", op: ">=", n: 5000 }, mods: [selfKeyword("impact", 1)] }],
  41: [
    onPlay([
      { do: "look", n: 4, pick: { filter: { ...unit, energy: { min: 4 } }, max: 1, to: "hand" }, rest: "arrange" },
      ifDid([{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }]),
    ]),
  ],
  42: [mainOpt([ownField(other, 1, 1), activate, bp()], [], front)],
  45: [mainOpt([may("Place 1 card from hand on top of deck?", [{ do: "fromHand", min: 1, max: 1, to: "deckTop", exact: true }], [bp(1000, SELF, "untilNextTurn")])])],
  46: [
    { mods: [selfKeyword("suppressDrawTriggers")] },
    { turn: "self", condition: has(yuno), mods: [{ mod: "bp", target: { ref: "all", side: "self", zones: ["area"], filter: unit }, n: 500 }] },
    whenAttacking([
      { do: "look", n: 1, saveAs: "astaRev", publicReveal: true, rest: "keep" },
      ifThen(countCond({ side: "self", zones: [], saved: "astaRev", filter: { energy: { min: 3, max: 3 } } }, ">=", 1), [key("impact", SELF, 1)]),
      { do: "topOrBottomSaved", key: "astaRev" },
    ]),
  ],
  47: [
    onPlay([draw(1)]),
    { timing: "main", condition: front, steps: [{ do: "act", target: SELF, action: { action: "uncoverRaid" } }, oppFront({}, 0, 1), ...A.freeze] },
  ],
  48: [onPlay([ownField(other, 0, 1), bp()])],
  49: [mainOpt([act(SELF, { action: "energyGen", n: 1, duration: "turn" }), act(SELF, { action: "sidelineAtEndOfMain" })], [tap])],
  50: [onPlay(loot())],
  51: [activeEnergyGen],
  52: [
    { zone: "hand", condition: { condition: "bpAboveBase" }, mods: [{ mod: "apReduction", n: 1 }] },
    { turn: "self", mods: [selfBp(1000), selfKeyword("damage", 2)] },
  ],
  53: [
    onPlay([
      may("Pay 1 AP?", [{ do: "payAP" }], [
        chooseOne(
          mode("Uncover opponent's Raided front character", [oppFront({ isRaided: true }, 0, 1), act(SELECTED, { action: "uncoverRaid" })]),
          mode("Draw 2 cards", [draw(2)]),
        ),
      ]),
    ]),
    mainOpt([ownField(unit, 1, 1), bp()], [], front),
  ],
  54: [whenAttacking(loot())],
  57: [
    { turn: "self", condition: has(asta), mods: [selfBp(500)] },
    onPlay([may("Return 1 other character to hand to switch this to active?", [ownField(other, 1, 1), bounce], [activateSelf])]),
  ],
  58: [
    onPlay([ifThen(has(asta), [topOrBottomLook()])]),
    whenAttacking([
      { do: "look", n: 1, saveAs: "yunoRev", publicReveal: true, rest: "keep" },
      ifThen(
        countCond({ side: "self", zones: [], saved: "yunoRev", filter: { types: ["Character", "Field"], colors: ["Green"], energy: { min: 3, max: 3 }, ...ap1 } }, ">=", 1),
        [
          may("Discard 1 to play/Raid the revealed card?", [{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }], [
            { do: "playSaved", key: "yunoRev", line: "field", active: false, allowRaid: true },
          ]),
          ifThen({ condition: "not", cond: { condition: "did" } }, [{ do: "topOrBottomSaved", key: "yunoRev" }]),
        ],
        [{ do: "topOrBottomSaved", key: "yunoRev" }],
      ),
    ]),
  ],
  59: [{ zone: "hand", condition: oppColor("Purple", "Red"), mods: [{ mod: "costReduction", n: 1 }] }],
  61: [{ condition: energyGen6, mods: [selfBp(1500)] }],
  62: [{ timing: "main", condition: energyGen6, steps: [key("frontEnergy", SELF, true, "untilNextTurn")] }],
  63: [
    entersActive,
    onPlay([topOrBottomLook()]),
    mainAbility([tap], [bp(500, { ref: "all", side: "self", zones: ["area"], filter: unit })]),
  ],
  64: [finalAp],
  65: [onPlay([ownField(unit, 1, 1), activate, bp(), ifThen(has("Mereoleona Vermillion"), [draw(1)])])],
  66: [
    onPlay([
      oppFront({ bp: { max: { count: { side: "self", zones: ["area"], filter: unit }, times: 1 } } }, 1, 1), // fallback below via custom bp bound or max
    ]),
  ],
  67: [
    onPlay([
      ifThen(
        and(has(asta), has(yuno)),
        [oppFront({ bp: { max: 5000 } }, 1, 1), sideline],
        [
          ifThen(
            A.or(has(asta), has(yuno)),
            [oppFront({ bp: { max: 4000 } }, 1, 1), sideline],
            [oppFront({ bp: { max: 2000 } }, 1, 1), sideline],
          ),
        ],
      ),
    ]),
  ],

  // Red (68-109)
  68: [mainOpt([act(SELF, { action: "energyGen", n: 1, duration: "turn" }), act(SELF, { action: "sidelineAtEndOfMain" })], [tap])],
  69: [{ condition: eventSideline4, mods: [selfBp(1500)] }],
  70: [{ turn: "self", condition: eventSideline4, mods: [selfBp(500)] }],
  71: [onPlay([may("Discard 1 to add a red event (2 or less energy) from sideline?", [{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }], [recoverStep({ types: ["Event"], colors: ["Red"], energy: { max: 2 } }, 0, 1)])])],
  72: [onPlay([draw(1), { do: "fromHand", min: 1, max: 1, to: "sideline", exact: true, saveAs: "liebeCard" }, { do: "attachSelectedFaceDown", key: "liebeCard" }])],
  74: [{ condition: { condition: "hasFaceDown" }, mods: [selfBp(1000)] }],
  75: [
    {
      timing: "turnStart",
      turn: "self",
      condition: front,
      steps: [
        ifThen(
          { condition: "hasFaceDown" },
          [{ do: "spendFieldUnder", selfOnly: true, n: 1 }],
          [act(SELF, { action: "uncoverRaid" })],
        ),
      ],
    },
    onPlay([oppFront({ bp: { max: 4000 } }, 0, 1), sideline]),
  ],
  76: [
    mainAbility([tap, discard, sac], [
      { do: "playFromHand", filter: { ...unit, colors: ["Red"], energy: { max: 3 }, ...ap1, ...blackBulls }, min: 0, max: 1, line: "field", active: true, saveAs: "greyPlayed" },
      ifDid([bp(1000, { ref: "saved", key: "greyPlayed" })]),
    ]),
  ],
  77: [
    onPlay([{ do: "attachTopFaceDown" }]),
    mainOpt([{ do: "spendFieldUnder", selfOnly: true, n: 1 }, ifDid([key("doubleAttack", SELF)])], [], { condition: "hasFaceDown" }),
  ],
  79: [
    entersActive,
    onPlay([draw(1)]),
    whenAttacking([ownField(names(asta, "Liebe"), 0, 1), bp(), { do: "storeTopUnderSelected" }]),
  ],
  80: [onPlay(loot())],
  81: [onPlay([draw(1)])],
  82: [mainOpt([topOrSidelineLook()], [], and(front, usedEvent))],
  83: [
    onPlay([ifThen(usedEvent, [bp(1000, SELF), key("impact", SELF, 1)])]),
    onPlay([
      ifThen(countCond({ side: "self", zones: ["sideline"], filter: { types: ["Event"] } }, ">=", 2), [key("cannotBeBlockedBy3000", SELF)]),
      ifThen(eventSideline4, [key("mustBlock", SELF)]),
    ]),
  ],
  84: [{ condition: front, mods: [{ mod: "keyword", target: { ref: "all", side: "self", zones: ["area"], filter: { ...unit, ...other } }, k: "cannotBeChosenByEvent", v: true }] }],
  85: [
    onPlay([{ do: "attachTopFaceDown" }]),
    {
      timing: "attackPhaseEnd",
      turn: "self",
      steps: [
        may("Place 1 face-down card under this character into sideline?", [{ do: "spendFieldUnder", selfOnly: true, n: 1 }], [
          chooseOne(
            mode("Move 1 character to the other line", [ownField(unit, 1, 1), { do: "switchLines" }]),
            mode("Swap a front and energy character", [A.pickOnePerLine("Swap a front and energy character"), act(SELECTED, { action: "swapChosenPair" })]),
          ),
        ]),
      ],
    },
  ],
  86: [{ zone: "hand", condition: oppColor("Purple", "Green"), mods: [{ mod: "costReduction", n: 1 }] }],
  87: [activeEnergyGen],
  88: [
    onPlay([may("Place 1 face-down card under a character into sideline?", [{ do: "spendFieldUnder", n: 1 }], [draw(1)])]),
    whenAttacking([ownField({ ...other, ...blackBulls }, 0, 1), { do: "storeTopUnderSelected" }]),
  ],
  91: [onPlay([ownField({ ...unit, ...other, energy: { max: 1 } }, 0, 1), ifDid([bounce], [bounceSelf])])],
  92: [onPlay([{ do: "look", n: 4, pick: { filter: { colors: ["Red"], types: ["Event"] }, max: 1, to: "hand" }, rest: "arrange" }, ifDid([{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }])])],
  93: [
    onPlay([
      draw(1),
      chooseOne(
        mode("Reduce next Event (2 or less energy) AP by 1", [{ do: "discountNextCardAp", n: 1, filter: { types: ["Event"], energy: { max: 2 } } }]),
        mode("Discard 1 Event to recover red character (1 AP)", [
          may("Place 1 Event from hand into sideline?", [{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true, filter: { types: ["Event"] } }], [
            recoverStep({ ...unit, colors: ["Red"], ...ap1 }, 0, 1),
          ]),
        ]),
      ),
    ]),
  ],
  94: [
    { turn: "self", condition: has(asta), mods: [selfBp(500)] },
    onPlay([may("Place 1 card from hand into sideline to switch to active?", [{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }], [activateSelf])]),
  ],
  95: [entersActive, mainOpt([topOrSidelineLook()], [tap], has("Loropechika"))],
  96: [finalAp],
  97: [
    onPlay([
      ownField(unit, 1, 1),
      bp(2500),
      key("cannotBeBlockedBy2000", SELECTED),
      ifThen({ condition: "selectedMatches", filter: names(noelle) }, [key("mustBlock", SELECTED)]),
    ]),
  ],
  98: [
    onPlay([
      A.ownFront(unit, 1, 1),
      key("cannotBeChosenByCharacter", SELECTED, true, "untilNextTurn"),
      key("cannotBeChosenByEvent", SELECTED, true, "untilNextTurn"),
      key("cannotBeChosenByTrigger", SELECTED, true, "untilNextTurn"),
      ifThen(has(noelle), [{ do: "apActivate", n: 1, choose: true, min: 0 }]),
    ]),
  ],
  99: [
    onPlay([
      { do: "look", n: 2, pick: { max: 1, min: 1, to: "hand" }, rest: "top", saveAs: "akpRev" },
      ifThen(
        countCond({ side: "self", zones: [], saved: "akpRev", filter: { anyOf: [names(noelle, "Mimosa Vermillion", "Loropechika"), { types: ["Event"], energy: { max: 2 } }] } }, ">=", 1),
        [{ do: "apActivate", n: 1, choose: true, min: 0 }],
      ),
    ]),
  ],
  100: [onPlay([ifThen(has(asta), [oppFront({ bp: { max: 5000 } }, 1, 1), sideline], [oppFront({ bp: { max: 3000 } }, 1, 1), sideline])])],

  // Red Starter / Misc (101-113)
  101: [{ turn: "self", mods: [selfBp(1000)] }],
  103: [
    onPlay([{ do: "attachTopFaceDown" }, oppFront({}, 0, 1), act(SELECTED, { action: "loseBaseAbilities" })]),
    { timing: "whenAttacking", oncePerTurn: true, steps: [may("Place 1 face-down card under this character into sideline for [Impact (1)]?", [{ do: "spendFieldUnder", selfOnly: true, n: 1 }], [key("impact", SELF, 1)])] },
  ],
  104: [mainAbility([tap], [ownField(other, 1, 1), bp()])],
  105: [mainOpt([bp(1000, SELF)], [discard])],
  108: [
    entersActive,
    { timing: "whenUnblocked", steps: [draw(1)] },
    onPlay([ifThen(has(asta), [oppFront({}, 0, 1), { do: "moveLine", side: "opponent", line: "energyLine" }])]),
  ],
  109: [mainAbility([tap, sac], [recoverStep({ ...unit, colors: ["Red"], energy: { max: 3 } }, 0, 2)])],
  110: [{ turn: "self", condition: bbOtherCount(4), mods: [selfBp(1000)] }],
  111: [
    { condition: bbOtherCount(4), mods: [A.energyGen()] },
    mainOpt([selectOwn({ ...names("Black Bulls' Hideout"), types: ["Field"] }, 1, 1, "Choose Black Bulls' Hideout"), { do: "activateSelectedOnPlay" }], [tap, pay]),
  ],
  112: [{ turn: "self", condition: has(yuno), mods: [selfBp(500)] }],
  113: [onPlay([ifThen(has(asta), [{ do: "look", n: 2, pick: { max: 2, to: "keepTop" }, rest: "arrange" }])])],
};

// Fix BCV-1-066 ("BP <= highest BP of characters on your field") with exact evaluation
baseCards[66] = [
  onPlay([
    oppFront({ bp: { max: { maxBp: { side: "self", zones: ["area"], filter: unit } } } }, 1, 1),
    sideline,
  ]),
];
// Note: BCV-1-072 Liebe allows Raid <Asta>
baseCards[72]!.unshift({ mods: [selfKeyword("universalRaidBase")] });
// Note: BCV-1-095 Undine removes sourceAttackCount dummy and simply requires Loropechika
baseCards[95] = [entersActive, mainAbility([tap], [topOrSidelineLook()], { condition: has("Loropechika") })];

const set1Meta: SeriesCardMeta = {
  bp: {
    1: 2000, 2: 1500, 3: 3000, 4: 4000, 5: 2500, 6: 3000, 7: 3000, 8: 3500, 9: 500, 10: 1000,
    11: 3000, 12: 3000, 13: 1500, 14: 2000, 15: 4000, 16: 3000, 17: 2000, 18: 2500, 19: 3500, 20: 2000,
    21: 1000, 22: 3000, 23: 4000, 24: 1500, 25: 3000, 26: 4000, 27: 4000, 34: 2000, 35: 2500, 36: 1500,
    37: 3500, 38: 4000, 39: 4000, 40: 1500, 41: 3000, 42: 5000, 43: 2500, 44: 1500, 45: 2500, 46: 3500,
    47: 3500, 48: 500, 49: 1000, 50: 2000, 51: 2500, 52: 4000, 53: 4000, 54: 3000, 55: 2000, 56: 3000,
    57: 3000, 58: 4000, 59: 3000, 60: 2000, 61: 1500, 62: 3000, 68: 1000, 69: 1500, 70: 3500, 71: 4000,
    72: 3000, 73: 1500, 74: 3000, 75: 4000, 76: 2000, 77: 3000, 78: 2000, 79: 4000, 80: 1500, 81: 2000,
    82: 2500, 83: 4000, 84: 1000, 85: 3000, 86: 3000, 87: 2500, 88: 4000, 89: 2000, 90: 1500, 91: 1500,
    92: 3000, 93: 4000, 94: 3500, 101: 4000, 102: 2500, 103: 4000, 104: 2500, 105: 3000, 106: 2000,
    107: 3000, 108: 4000, 110: 2000, 111: 2000, 112: 3000, 113: 2000,
  },
  traits: {
    1: ["Devil"], 2: ["Black Bulls"], 3: ["Black Bulls"], 4: ["Black Bulls"], 5: ["Black Bulls"],
    6: ["Black Bulls"], 7: ["Black Bulls"], 8: ["Black Bulls"], 9: ["Black Bulls"], 10: ["Black Bulls"],
    11: ["Black Bulls"], 12: ["Black Bulls"], 13: ["Black Bulls"], 14: ["Black Bulls"], 15: ["Black Bulls"],
    16: ["Black Bulls"], 17: ["Dark Triad"], 18: ["Dark Triad"], 19: ["Dark Triad"], 20: ["Dark Triad"],
    21: ["Dark Triad"], 22: ["Dark Triad"], 23: ["Dark Triad"], 24: ["Dark Triad"], 25: ["Dark Triad"],
    26: ["Dark Triad"], 27: ["Dark Triad"], 29: ["Black Bulls"],
    37: ["Blue Rose Knights"], 38: ["Silver Eagles"], 39: ["Crimson Lion Kings"],
    40: ["Crimson Lion Kings"], 41: ["Crimson Lion Kings"], 42: ["Crimson Lion Kings"], 43: ["Crimson Lion Kings"],
    44: ["Black Bulls"], 45: ["Black Bulls"], 46: ["Black Bulls"], 47: ["Black Bulls"], 48: ["Black Bulls"],
    49: ["Black Bulls"], 50: ["Black Bulls"], 51: ["Black Bulls"], 52: ["Black Bulls"], 53: ["Black Bulls"],
    54: ["Golden Dawn"], 55: ["Golden Dawn"], 56: ["Golden Dawn"], 57: ["Golden Dawn"], 58: ["Golden Dawn"],
    59: ["Coral Peacocks"], 60: ["Purple Orcas"], 61: ["Green Praying Mantises"], 62: ["Aqua Deer"],
    72: ["Devil"], 73: ["Black Bulls"], 74: ["Black Bulls"], 75: ["Black Bulls"], 76: ["Black Bulls"],
    77: ["Black Bulls"], 78: ["Black Bulls"], 79: ["Black Bulls"], 80: ["Black Bulls"], 81: ["Black Bulls"],
    82: ["Black Bulls"], 83: ["Black Bulls"], 84: ["Black Bulls"], 85: ["Black Bulls"], 86: ["Black Bulls"],
    87: ["Black Bulls"], 88: ["Black Bulls"], 89: ["Black Bulls"],
    90: ["Golden Dawn"], 91: ["Golden Dawn"], 92: ["Golden Dawn"], 93: ["Golden Dawn"], 94: ["Golden Dawn"],
    101: ["Crimson Lion Kings"], 102: ["Black Bulls"], 103: ["Black Bulls"], 104: ["Black Bulls"],
    105: ["Black Bulls"], 106: ["Black Bulls"], 107: ["Golden Dawn"], 108: ["Golden Dawn"],
    110: ["Black Bulls"], 111: ["Black Bulls"], 112: ["Black Bulls"], 113: ["Golden Dawn"],
  },
  deckEnergyRequired: { 112: 3 },
  abilities: baseCards,
};

// Keep crimson unused warning clear if needed
void crimson;

export function applyBlackCloverScript(card: Card): Card {
  if (!card.id.startsWith("BCV-")) return card;
  const [setNum, cardNum] = parseSeriesSetAndNum(card.id);
  return applySeriesRegistry(card, { 1: set1Meta }, setNum, cardNum);
}

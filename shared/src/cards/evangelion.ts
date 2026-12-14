import { optionalDraw } from "../abilityShortcuts.js";
import type { Ability, CardFilter, Condition } from "../abilityTypes.js";
import * as A from "../abilityShortcuts.js";
import type { Card } from "../card.js";
import {
  activeEnergyGen,
  applySeriesRegistry,
  bp,
  discard,
  emptyFieldDiscount,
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

const rei = "Rei Ayanami";
const asuka = "Asuka Shikinami Langley";
const shinji = "Shinji Ikari";
const kaworu = "Kaworu Nagisa";
const mari = "Mari Makinami Illustrious";
const reiTentative = "Rei Ayanami (Tentative Name)";
const eva13 = "Evangelion 13";
const eva01Spear = "Evangelion Test Type-01 (Spear of Gaius)";
const wille = traits("WILLE");
const evaNum = (n: string): CardFilter => ({ ...unit, nameAll: ["Evangelion", n] });
const noTrigFilter: CardFilter = { noTrigger: true };
const noTrig4: Condition = countCond({ side: "self", zones: ["area"], filter: noTrigFilter }, ">=", 4);
const ap1 = { ap: { min: 1, max: 1 } };

const oppColor = (...colors: ("Yellow" | "Blue" | "Green" | "Red" | "Purple")[]): Condition =>
  countCond({ side: "opponent", zones: ["area"], filter: { colors } }, ">=", 1);

const baseCards: Record<number, Ability[]> = {
  // Yellow (1-23)
  1: [mainOpt([act(SELF, { action: "energyGen", n: 1, duration: "turn" }), act(SELF, { action: "sidelineAtEndOfMain" })], [tap])],
  2: [{ turn: "opponent", mods: [selfKeyword("cannotMove"), selfKeyword("cannotBounce"), selfKeyword("bpReductionImmune")] }],
  3: [{ turn: "self", condition: { condition: "playedCharacterWithTrigger", trigger: "get" }, mods: [selfBp(1000)] }],
  4: [onPlay([ownField(unit, 0, 1), bp()])],
  5: [
    {
      timing: "whenLeavesField",
      steps: [
        may("Place 1 card from hand into sideline to play yellow Rei Ayanami (2 or less energy) active?", [{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }], [
          { do: "playFromSideline", filter: { ...names(rei), colors: ["Yellow"], energy: { max: 2 } }, min: 0, max: 1, line: "field", active: true },
        ]),
      ],
    },
  ],
  6: [mainAbility([tap, sac], [ownField({ ...unit, colors: ["Yellow"] }, 1, 1), activate])],
  7: [activeEnergyGen],
  // EVA-1-008: Misato Get-trigger replacement is wired natively in resolveLifeTrigger
  8: [],
  10: [onPlay([ownField(unit, 0, 1), key("impact", SELECTED, 1)])],
  11: [onPlay([ownField({ ...unit, ...other, energy: { max: 1 } }, 0, 1), ifDid([bounce], [bounceSelf])])],
  12: [
    onPlay([
      may("Sideline one other character on your field?", [ownField(other, 1, 1), sideline], [
        chooseOne(
          mode("Draw 2 cards", [draw(2)]),
          mode("Draw 1 card and switch up to 1 ally to active", [draw(1), ownField(unit, 0, 1), activate]),
        ),
      ]),
    ]),
  ],
  13: [
    onPlay([
      activateSelf,
      chooseOne(
        mode("Switch up to 1 opponent front character to resting", [oppFront({}, 0, 1), rest]),
        mode("Your turn: Sideline an ally to sideline <= 5000 BP and reduce yellow <= 2E AP by 1", [
          ifThen({ condition: "activeTurn" }, [
            may("Sideline 1 character on your field?", [ownField(unit, 1, 1), sideline], [
              oppFront({ bp: { max: 5000 } }, 0, 1),
              sideline,
              { do: "discountNextCardAp", n: 1, filter: { ...unit, colors: ["Yellow"], energy: { max: 2 } } },
            ]),
          ]),
        ]),
      ),
    ]),
    mainOpt([bp(1000, SELF), key("impact", SELF, 1)], [discard, discard]),
  ],
  15: [{ zone: "hand", condition: oppColor("Purple", "Red"), mods: [{ mod: "costReduction", n: 1 }] }],
  17: [
    onPlay([
      { do: "look", n: 4, pick: { filter: { ...unit, triggers: ["get"] }, max: 1, to: "hand" }, rest: "arrange" },
      ifDid([{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }]),
    ]),
  ],
  // EVA-1-018: Draw/Active -> Get replacement wired natively in resolveLifeTrigger
  18: [
    whenAttacking([
      may("Pay 1 AP to draw 1 and switch another ally to active?", [{ do: "payAP" }], [
        draw(1),
        ownField({ ...unit, excludeNames: [mari] }, 0, 1),
        activate,
      ]),
    ]),
  ],
  19: [
    onPlay([
      may("Place 1 card from hand into sideline?", [{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }], [
        recoverStep({ ...unit, colors: ["Yellow"], energy: { max: 3 } }, 0, 1),
      ]),
    ]),
  ],
  20: [onPlay([ifThen(has(asuka), [oppFront({ bp: { max: 5000 } }, 1, 1), sideline], [oppFront({ bp: { max: 3000 } }, 1, 1), sideline])])],
  21: [
    onPlay([
      ownField(unit, 1, 1),
      activate,
      ifThen({ condition: "selectedMatches", filter: names(rei) }, [{ do: "apActivate", n: 1, choose: true, min: 0 }]),
      ifThen(countCond({ side: "self", zones: ["area"], filter: { ...names(shinji), colors: ["Red", "Purple", "Blue", "Green"] } }, ">=", 1), [draw(1)]),
    ]),
  ],
  22: [
    onPlay([
      oppFront({}, 1, 1),
      rest,
      ifThen({ condition: "selectedMatches", filter: { raid: false } }, [draw(1)]),
    ]),
  ],
  23: [finalAp],

  // Purple (24-67)
  25: [onPlay([topOrSidelineLook()])],
  26: [
    { timing: "turnStart", turn: "self", condition: countCond({ side: "self", zones: [], sourceStack: true }, ">=", 3), steps: [act(SELF, { action: "sideline" })] },
    { turn: "self", mods: [selfBp({ count: { side: "self", zones: [], sourceStack: true }, times: 500 })] },
    whenAttacking([{ do: "attachTopFaceDown" }]),
  ],
  27: [onPlay(loot())],
  28: [mainAbility([tap], [{ do: "mill", n: 1 }])],
  29: [activeEnergyGen],
  30: [
    onPlay([{ do: "spendFieldUnder", n: 1, optional: true }]),
    { timing: "main", condition: { condition: "selfIn", zone: "energyLine" }, steps: [act(SELF, { action: "toFrontLine" })] },
  ],
  31: [
    { zone: "hand", mods: [{ mod: "costReduction", n: 2 }] },
    { zone: "sideline", mods: [{ mod: "costReduction", n: 2 }] },
    { turn: "self", condition: countCond({ side: "self", zones: ["area"], filter: { ...other, energy: { min: 5 } } }, ">=", 1), mods: [selfBp(1000)] },
  ],
  32: [
    onPlay([
      chooseOne(
        mode("Play target from hand (resting)", [
          { do: "playFromHand", filter: { anyOf: [{ ...names(reiTentative, kaworu), colors: ["Purple"], energy: { max: 2 } }, { types: ["Field"], colors: ["Purple"], energy: { max: 2 } }] }, min: 0, max: 1, line: "field", active: false },
        ]),
        mode("Play target from sideline (resting) & discard 1", [
          { do: "playFromSideline", filter: { anyOf: [{ ...names(reiTentative, kaworu), colors: ["Purple"], energy: { max: 2 } }, { types: ["Field"], colors: ["Purple"], energy: { max: 2 } }] }, min: 0, max: 1, line: "field", active: false },
          ifDid([{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }]),
        ]),
      ),
    ]),
  ],
  33: [
    onPlay([draw(1), { do: "playFromHand", filter: { ...unit, colors: ["Purple"], ...ap1, raid: false }, min: 0, max: 1, line: "field", active: true }]),
    mainOpt([selectOwnFront(other, 1, 1, "Sideline another front character"), ifDid([sideline, draw(1), { do: "playFromHand", filter: { ...unit, colors: ["Purple"], ...ap1, raid: false }, min: 0, max: 1, line: "field", active: true }])], [], front),
  ],
  34: [
    { turn: "self", condition: A.sidelineHas(13), mods: [selfBp(1000), selfKeyword("damage", 2)] },
    { turn: "self", condition: A.sidelineHas(26), mods: [selfBp(1000), selfKeyword("impact", 4)] },
    mainOpt([may("Place 1 face-down card on your field into sideline to draw 1?", [{ do: "spendFieldUnder", n: 1 }], [draw(1)])], [], front),
  ],
  35: [onPlay([draw(1), { do: "select", side: "self", zones: ["area"], filter: { hasFaceDown: true }, min: 0, max: 1, prompt: "Choose a field card to strip under cards" }, ifDid([act(SELECTED, { action: "stripStack" })])])],
  36: [
    { turn: "self", mods: [selfBp(500)] },
    onPlay([draw(2), { do: "fromHand", min: 2, max: 2, to: "sideline", exact: true }]),
    whenSidelined([may("Discard 1 to play this card resting onto field?", [{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }], [act(SELF, { action: "playRested", line: "frontLine", active: false })])]),
  ],
  37: [mainOpt([act(SELF, { action: "energyGen", n: 1, duration: "turn" }), act(SELF, { action: "sidelineAtEndOfMain" })], [tap])],
  38: [
    onPlay([
      { do: "look", n: 4, pick: { filter: names(shinji, eva13, "Lilith"), max: 1, to: "hand" }, rest: "arrange" },
      ifDid([{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }]),
    ]),
  ],
  39: [
    mainAbility([tap], [ownField(other, 1, 1), bp(500)]),
    { timing: "main", namedOnce: true, condition: { condition: "selfIn", zone: "energyLine" }, steps: [selectOwn({ ...names(shinji), onLine: "energyLine", state: "rested" }, 1, 1), ifDid([activate, activateSelf])] },
  ],
  40: [onPlay([ownField({ ...unit, ...other, energy: { max: 1 } }, 0, 1), ifDid([bounce], [bounceSelf])])],
  41: [
    {
      timing: "whenSidelined",
      condition: { condition: "sourceRaided" },
      steps: [may("Uncover top Raided card instead?", [], [act(SELF, { action: "uncoverRaid" })])],
    },
    onPlay([oppFront({}, 0, 1), bp(-1000)]),
  ],
  42: [
    { mods: [selfBp({ count: { side: "self", zones: [], sourceStack: true }, times: 500 })] },
    onPlay([draw(2), { do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }]),
    mainOpt([
      oppFront({}, 1, 1),
      bp(-1000),
      ifThen({ condition: "selectedMatches", filter: { bp: { max: 0 } } }, [{ do: "attachTopFaceDown" }]),
    ], [], front),
  ],
  43: [
    {
      timing: "endAttack",
      turn: "self",
      steps: [
        may("Remove 4 [WILLE] cards from sideline to re-stand and empower?", [recoverStep(wille, 4, 4, "Place 4 [WILLE] cards into removal", "removal")], [
          activateSelf,
          bp(3000, SELF),
          key("cannotBeBlockedBy3000", SELF),
          { do: "removeRaidBaseFromSource" },
        ]),
      ],
    },
    onPlay([ifThen({ condition: "oppFrontBelowBaseCount", n: 2 }, [key("doubleAttack", SELF)])]),
  ],
  44: [onPlay([ownField(other, 0, 1), bp()])],
  45: [
    mainAbility([tap, sac], [
      ownField({ ...unit, colors: ["Purple"], energy: { min: 5 } }, 0, 1),
      ifDid([chooseOne(mode("Gain [Impact (1)]", [key("impact", SELECTED, 1)]), mode("Gain [Damage (2)]", [key("damage", SELECTED, 2)]))]),
    ]),
  ],
  46: [mainAbility([tap], [may("Place 1 [WILLE] card from hand into sideline?", [{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true, filter: wille }], [draw(1)])])],
  47: [{ zone: "hand", condition: oppColor("Yellow", "Red"), mods: [{ mod: "costReduction", n: 1 }] }],
  50: [mainOpt([may("Discard 1 [WILLE] card to give an opponent's front character -1000 BP?", [{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true, filter: wille }], [oppFront({}, 0, 1), bp(-1000)])], [], front)],
  51: [{ turn: "self", mods: [selfBp(1000)] }, onPlay([draw(1)])],
  52: [mainAbility([tap, sac], [recoverStep({ anyOf: [names(shinji), wille] }, 1, 1, "Add Shinji Ikari or [WILLE] card from sideline")])],
  53: [
    onPlay([key("mustBlock", SELF)]),
    whenSidelined([{ do: "look", n: 5, pick: { filter: { energy: { min: 5 } }, max: 2, to: "hand" }, rest: "arrange" }]),
  ],
  56: [
    mainOpt([
      ownField(wille, 1, 1),
      { do: "grantAbility", target: SELECTED, ability: { timing: "whenUnblocked", steps: [optionalDraw()] } },
    ], [], { condition: "playedThisTurn" }),
  ],
  57: [
    whenAttacking([
      may("Discard 1 to play purple Shinji Ikari (3 or less energy, 1 AP) resting?", [{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }], [
        { do: "playFromSideline", filter: { ...names(shinji), colors: ["Purple"], energy: { max: 3 }, ...ap1 }, min: 0, max: 1, line: "field", active: false },
      ]),
    ]),
  ],
  58: [
    onPlay([{ do: "attachTopFaceDown" }, { do: "attachTopFaceDown" }]),
    mainAbility([tap], [act(SELF, { action: "sideline" })], { condition: { condition: "not", cond: { condition: "hasFaceDown" } } }),
    whenSidelined([
      recoverStep(unit, 0, 1),
      ifThen({ condition: "activeTurn" }, [may("Discard 1 to switch 1 AP to active?", [{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }], [{ do: "apActivate", n: 1, choose: true, min: 0 }])]),
    ]),
  ],
  59: [finalAp],
  60: [onPlay([selectOwnFront({ state: "active" }, 1, 1, "Switch 1 active front character to resting"), ifDid([rest, draw(3)])])],
  61: [onPlay([oppFront({}, 0, 1), bp(-3000), oppFront({}, 0, 1), bp(-1000)])],
  62: [onPlay([{ do: "playFromSideline", filter: { ...names(shinji), colors: ["Purple"] }, min: 1, max: 1, line: "field", active: false }])],
  63: [
    onPlay([
      ifThen(A.or(has(shinji), has(eva01Spear)), [oppFront({ bp: { max: 5000 } }, 1, 1), sideline], [oppFront({ bp: { max: 3000 } }, 1, 1), sideline]),
      ...loot(),
    ]),
  ],
  64: [finalAp],
  65: [
    { zone: "hand", condition: A.or(has(shinji), has(eva13)), mods: [{ mod: "apReduction", n: 1 }] },
    onPlay([oppFront({ bp: { max: 5000 } }, 1, 1), sideline]),
  ],
  66: [onPlay([oppFront({}, 1, 1), bp(-1000), { do: "apActivate", n: 1, choose: true, min: 0 }])],
  67: [finalAp],

  // Red (68-109)
  68: [activeEnergyGen],
  69: [mainOpt([act(SELF, { action: "energyGen", n: 1, duration: "turn" }), act(SELF, { action: "sidelineAtEndOfMain" })], [tap])],
  70: [onPlay([{ do: "look", n: 3, pick: { max: 1, to: "sideline" }, rest: "top" }])],
  71: [mainOpt([act(SELF, { action: "energyGen", n: 1, duration: "untilNextTurn" })], [], countCond({ side: "self", zones: ["sideline"], filter: { ...names(rei), colors: ["Red"] }, distinctEnergy: true }, ">=", 2))],
  72: [mainAbility([tap], loot())],
  74: [emptyFieldDiscount(2), onPlay([topOrSidelineLook()])],
  75: [
    { timing: "main", zone: "sideline", costs: [discard, discard, pay], condition: { condition: "meetsEnergy" }, steps: [act(SELF, { action: "playRested", line: "frontLine", active: false })] },
    onPlay([may("Swap with an ally on the other line?", [ownField(other, 1, 1), act(SELECTED, { action: "swapLine" })], [])]),
  ],
  76: [{ zone: "hand", condition: oppColor("Yellow", "Purple"), mods: [{ mod: "costReduction", n: 1 }] }],
  77: [
    onPlay([ifThen(noTrig4, [draw(1)])]),
    whenSidelined([oppFront({}, 0, 1), rest]),
  ],
  78: [onPlay([may("Sideline 1 Asuka to switch to active and draw 1?", [ownField(names(asuka), 1, 1), sideline], [activateSelf, draw(1)])])],
  79: [
    { turn: "self", condition: { condition: "not", cond: { condition: "hasFaceDown" } }, mods: [selfBp(5000), selfKeyword("impact", 3)] },
    { condition: countCond({ side: "self", zones: [], sourceStack: true }, ">=", 4), mods: [selfKeyword("cannotBeChosenByTrigger")] },
    {
      timing: "endAttack",
      turn: "self",
      steps: [
        { do: "releaseStack", min: 0, max: 2, prompt: "Add up to 2 face-down cards to your hand", rest: "keep" },
        ifThen({ condition: "selectedAtLeast", n: 2 }, [activateSelf]),
      ],
    },
    onPlay([{ do: "attachOneEachEnergy", filter: { ...names(rei), colors: ["Red"] } }]),
  ],
  80: [
    {
      timing: "main",
      condition: front,
      costs: [sac],
      steps: [
        oppFront({}, 0, 1),
        sideline,
        { do: "discountNextEnergy", filter: { anyOf: [names(shinji), evaNum("01")] }, n: 1 },
        { do: "discountNextCardAp", n: 1, filter: { anyOf: [names(shinji), evaNum("01")] } },
      ],
    },
    whenSidelined([draw(2)]),
  ],
  81: [
    onPlay([
      { do: "playFromHand", filter: { ...unit, colors: ["Red"], ...noTrigFilter, energy: { max: { count: { side: "self", zones: ["area"], filter: noTrigFilter }, times: 1 } } }, min: 0, max: 1, line: "field", active: false },
      ifThen(noTrig4, [draw(2), { do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }]),
    ]),
  ],
  82: [
    {
      timing: "endAttack",
      oncePerTurn: true,
      turn: "self",
      condition: countCond({ side: "opponent", zones: ["frontLine"], filter: unit }, ">=", 1),
      steps: [
        may("Discard 2 cards without triggers to switch to active & gain +3000 BP?", [{ do: "fromHand", min: 2, max: 2, to: "sideline", exact: true, filter: noTrigFilter }], [
          activateSelf,
          bp(3000, SELF),
        ]),
      ],
    },
  ],
  83: [onPlay([ownField({ ...unit, ...other, energy: { max: 1 } }, 0, 1), ifDid([bounce], [bounceSelf])])],
  84: [onPlay(loot())],
  85: [
    onPlay([
      chooseOne(
        mode("Give another ally +1000 BP", [ownField(other, 0, 1), bp()]),
        mode("Move an ally to the other line", [ownField(unit, 0, 1), { do: "switchLines" }]),
      ),
    ]),
  ],
  87: [{ timing: "lifeNoTriggerSidelined", turn: "opponent", namedOnce: true, steps: [may("Give Asuka +2000 BP this turn?", [], [bp(2000, SELF)])] }],
  88: [
    emptyFieldDiscount(2),
    onPlay([
      { do: "look", n: 1, saveAs: "asukaRev", publicReveal: true, rest: "keep" },
      ifThen(countCond({ side: "self", zones: [], saved: "asukaRev", filter: noTrigFilter }, ">=", 1), [{ do: "moveSaved", key: "asukaRev", to: "hand" }], [{ do: "moveSaved", key: "asukaRev", to: "deckTop" }]),
    ]),
  ],
  89: [onPlay([ownField(other, 0, 1), bp()])],
  90: [onPlay([{ do: "look", n: 2, pick: { filter: { colors: ["Red"], ...noTrigFilter }, max: 1, to: "sideline" }, rest: "top" }])],
  91: [
    onPlay([
      { do: "look", n: 3, pick: { filter: { anyOf: [evaNum("02"), { ...unit, ...noTrigFilter }] }, max: 1, to: "hand" }, rest: "arrange" },
      ifDid([{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }]),
    ]),
  ],
  92: [
    { timing: "lifeNoTriggerSidelined", turn: "opponent", namedOnce: true, condition: and(A.selfIsActive, noTrig4), steps: [may("Switch Mari to resting to add that card to hand?", [act(SELF, { action: "rest" })], [recoverStep({ lastLifeSidelined: true }, 1, 1)])] },
    onPlay(loot()),
  ],
  93: [
    onPlay([{ do: "look", n: 5, pick: { filter: { anyOf: [evaNum("00"), evaNum("01")] }, max: 1, to: "hand" }, rest: "arrange" }]),
    mainOpt([{ do: "select", side: "self", zones: ["energyLine"], filter: { state: "rested" }, min: 1, max: 1, prompt: "Choose a card on your energy line to switch to active" }, activate]),
  ],
  94: [
    onPlay([
      oppFront({ bp: { max: 5000 } }, 1, 1),
      sideline,
      { do: "select", side: "self", zones: ["sideline"], filter: names(rei), min: 0, max: 1, saveAs: "e94Rei", prompt: "Choose Rei Ayanami in sideline" },
      ifDid([
        selectOwn({ ...names(shinji), noFaceDown: true }, 0, 1, "Choose Shinji Ikari with no face-down cards", { saveAs: "e94Shinji" }),
        { do: "attachSavedFaceDown", cardKey: "e94Rei", targetKey: "e94Shinji" },
      ]),
    ]),
  ],
  95: [onPlay([ifThen(A.or(has(shinji), countCond({ side: "self", zones: ["area"], filter: evaNum("01") }, ">=", 1)), [oppFront({ bp: { max: 5000 } }, 1, 1), sideline], [oppFront({ bp: { max: 3000 } }, 1, 1), sideline])])],
  96: [onPlay([ownField({ raid: true, isRaided: false }, 1, 1), activate, bp(), key("snipe", SELECTED)])],
  97: [finalAp],
  98: [onPlay([oppFront({ bp: { max: { count: { side: "self", zones: ["area"], filter: noTrigFilter }, times: 1000, plus: 2000 } } }, 1, 1), sideline])],
  99: [onPlay([draw(2), ifThen(noTrig4, [draw(1)])])],
  100: [finalAp],

  // Red Starter / Variants (101-113)
  102: [onPlay([{ do: "look", n: 2, pick: { max: 2, to: "keepTop" }, rest: "sideline" }])],
  104: [
    whenAttacking([
      {
        do: "restEnergyTotal",
        tiers: [
          { energy: 4, steps: [bp(3000, SELF)] },
          { energy: 8, steps: [key("damage", SELF, 2)] },
        ],
      },
    ]),
  ],
  105: [
    whenSidelined([
      draw(2),
      may("Discard 1 to play red Rei Ayanami (1 or less energy) resting?", [{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }], [
        { do: "playFromSideline", filter: { ...names(rei), colors: ["Red"], energy: { max: 1 } }, min: 0, max: 1, line: "field", active: false },
      ]),
    ]),
  ],
  106: [{ condition: noTrig4, mods: [selfKeyword("impact", 1)] }],
  108: [
    onPlay([may("Discard 1 to draw 2?", [{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }], [draw(2)])]),
    mainAbility([tap, sac], [draw(1)]),
  ],
  109: [
    onPlay([
      ownField({ anyOf: [names(shinji), evaNum("01")] }, 0, 1),
      bp(3000, SELECTED, "untilNextTurn"),
      may("Switch an active Rei Ayanami to resting to draw 1?", [ownField({ ...names(rei), state: "active" }, 1, 1), rest], [draw(1)]),
    ]),
  ],
  110: [whenSidelined([draw(1)])],
  111: [onPlay(loot()), mainAbility([tap], [ownField(other, 1, 1), bp()])],
  112: [
    emptyFieldDiscount(2),
    mainAbility([tap], [
      selectOwn(names(eva13), 0, 1, "Choose Evangelion 13", { saveAs: "kaworuHost" }),
      ifDid([
        act({ ref: "saved", key: "kaworuHost" }, { action: "attachSource", allowMultiple: true }),
        draw(2),
        { do: "fromHand", min: 1, max: 1, to: "sideline", exact: true },
      ]),
    ]),
  ],
  113: [
    {
      timing: "whenRaided",
      steps: [
        chooseOne(
          mode("Draw 1", [draw(1)]),
          mode("Give opponent front character -1000 BP", [oppFront({}, 0, 1), bp(-1000)]),
        ),
      ],
    },
  ],
};

// Note EVA-1-094 playCondition
const set1Meta: SeriesCardMeta = {
  bp: {
    1: 1000, 2: 4000, 3: 2000, 4: 3000, 5: 4000, 6: 500, 7: 2500, 8: 2000, 10: 3000, 11: 1500,
    12: 3000, 13: 4000, 14: 2000, 15: 3000, 16: 3000, 17: 2000, 18: 4000, 24: 1500, 25: 2500, 26: 3000,
    27: 1500, 28: 1500, 29: 2500, 30: 3500, 31: 3000, 32: 3500, 33: 5000, 34: 4000, 35: 4000, 36: 3500,
    37: 1000, 38: 2000, 39: 3000, 40: 1500, 41: 4000, 42: 4000, 43: 4000, 44: 500, 45: 1500, 46: 2500,
    47: 3000, 48: 1500, 49: 2000, 50: 3000, 51: 4000, 52: 500, 53: 4000, 54: 2000, 56: 3000, 57: 4000,
    68: 2500, 69: 1000, 70: 1500, 71: 3000, 72: 2000, 73: 1500, 74: 2000, 75: 3500, 76: 3000, 77: 4000,
    78: 4000, 79: 5000, 80: 4000, 81: 4000, 82: 4000, 83: 1500, 84: 1500, 85: 2500, 86: 2000, 87: 3000,
    88: 2000, 89: 1000, 90: 2000, 91: 2000, 92: 3000, 101: 3000, 102: 3000, 103: 2500, 104: 4000,
    105: 4000, 106: 4000, 107: 2000, 110: 1000, 111: 2000, 112: 2500, 113: 3000,
  },
  traits: {
    40: ["WILLE"], 41: ["WILLE"], 42: ["WILLE"], 43: ["WILLE"], 44: ["WILLE"], 45: ["WILLE"],
    46: ["WILLE"], 47: ["WILLE"], 48: ["WILLE"], 49: ["WILLE"], 50: ["WILLE"], 51: ["WILLE"],
    52: ["WILLE"], 53: ["WILLE"], 54: ["WILLE"], 56: ["WILLE"], 57: ["WILLE"], 113: ["WILLE"],
  },
  aliases: { 33: [eva01Spear] },
  raidTargetFilter: { 34: names(shinji, kaworu) },
  playConditions: { 94: A.or(has(shinji), countCond({ side: "self", zones: ["area"], filter: evaNum("01") }, ">=", 1)) },
  abilities: baseCards,
};

export function applyEvangelionScript(card: Card): Card {
  if (!card.id.startsWith("EVA-")) return card;
  const [setNum, cardNum] = parseSeriesSetAndNum(card.id);
  return applySeriesRegistry(card, { 1: set1Meta }, setNum, cardNum);
}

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
  sac,
  selectOwnFront,
  tap,
  topOrBottomLook,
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

const edward = "Edward Elric";
const alphonse = "Alphonse Elric";
const winry = "Winry Rockbell";
const roy = "Roy Mustang";
const riza = "Riza Hawkeye";
const olivier = "Olivier Mira Armstrong";
const ling = "Ling Yao";
const kingBradley = "King Bradley";
const kimblee = "Kimblee (Solf J. Kimblee)";
const nina = "Nina & Alexander";
const gateway = "Gateway of Truth";
const stone = "Philosopher's Stone";

const xing = traits("Xing");
const briggs = traits("Briggs");
const homunculus = traits("Homunculus");
const ap1 = { ap: { min: 1, max: 1 } };

const energyGen = (n: number): Condition => ({ condition: "energyGenAtLeast", n });
const playedAbility: Condition = { condition: "playedFromAbility" };
const oppColor = (...colors: ("Yellow" | "Blue" | "Green" | "Red" | "Purple")[]): Condition =>
  countCond({ side: "opponent", zones: ["area"], filter: { colors } }, ">=", 1);
const handAtMost = (n: number): Condition => countCond({ side: "self", zones: ["hand"] }, "<=", n);
const handEmpty: Condition = countCond({ side: "self", zones: ["hand"] }, "==", 0);
const playedAp2: Condition = { condition: "playedCardBaseApAtLeast", n: 2 };

const baseCards: Record<number, Ability[]> = {
  // Yellow (1-33)
  2: [onPlay(loot())],
  3: [
    mainAbility([tap, sac], [
      { do: "select", side: "self", zones: ["sideline"], filter: { ...names(edward), raid: false }, min: 0, max: 1, saveAs: "edBase", prompt: "Choose non-Raid Edward Elric in sideline" },
      ifDid([
        selectOwnFront({ ...names(edward), raid: true, isRaided: false }, 0, 1, "Choose non-Raided [Raid] Edward Elric on front line", { saveAs: "edHost" }),
        ifDid([{ do: "attachSavedFaceUpRaid", cardKey: "edBase", targetKey: "edHost" }, activateSelf]),
      ]),
    ]),
  ],
  4: [
    { zone: "sideline", condition: has(gateway), mods: [{ mod: "costReduction", n: 1 }] },
    onPlay([
      may("Pay 1 AP?", [{ do: "payAP" }], [
        ifThen(
          playedAbility,
          [oppFront({}, 0, 1), rest, activateSelf],
          [
            chooseOne(
              mode("Switch an opponent's front character to resting", [oppFront({}, 0, 1), rest]),
              mode("Switch this character to active", [activateSelf]),
            ),
          ],
        ),
      ]),
    ]),
  ],
  5: [
    { turn: "self", mods: [selfBp(500)] },
    mainOpt([ownField(names(edward, alphonse), 1, 1), activate], [discard], front),
  ],
  6: [onPlay([ownField({ ...unit, ...other, energy: { max: 1 } }, 0, 1), ifDid([bounce], [bounceSelf])])],
  7: [onPlay([ownField(other, 0, 1), bp()])],
  8: [
    { condition: countCond({ side: "self", zones: ["frontLine"], filter: names(edward) }, ">=", 1), mods: [A.energyGen()] },
    mainAbility([tap], [ownField(other, 1, 1), bp(500)]),
  ],
  10: [
    onPlay([
      { do: "look", n: 4, pick: { filter: names(edward, alphonse, gateway), max: 1, to: "hand" }, rest: "arrange" },
      ifDid([{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }]),
    ]),
  ],
  11: [{ condition: has(gateway), mods: [selfBp(500)] }],
  12: [
    { turn: "self", mods: [selfBp(500)] },
    onPlay([
      chooseOne(
        mode("Draw 2, discard 1", [draw(2), { do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }]),
        mode("Play Alphonse Elric from sideline and uncover Raid base", [
          ifThen({ condition: "activeTurn" }, [
            { do: "playFromSideline", filter: { ...names(alphonse), energy: { max: 3 }, ...ap1 }, min: 0, max: 1, line: "field", active: false },
            ifDid([{ do: "removeRaidBaseFromSource" }]),
          ]),
        ]),
        mode("Do neither", []),
      ),
    ]),
  ],
  13: [
    entersActive,
    onPlay([
      oppFront({}, 0, 1),
      rest,
      ifThen(energyGen(7), [bp(1000, SELF), key("impact", SELF, 1)]),
    ]),
    whenAttacking([recoverStep({}, 2, 2, "Opponent places 2 cards from sideline to bottom of deck", "deckBottom", undefined), ]),
  ],
  14: [{ zone: "hand", condition: oppColor("Blue", "Purple"), mods: [{ mod: "costReduction", n: 1 }] }],
  15: [mainOpt([act(SELF, { action: "energyGen", n: 1, duration: "turn" }), act(SELF, { action: "sidelineAtEndOfMain" })], [tap])],
  16: [
    {
      turn: "opponent",
      condition: front,
      mods: [{ mod: "keyword", target: { ref: "all", side: "self", zones: ["area"], filter: { ...unit, ...other } }, k: "targetTaxEvent", v: true }],
    },
  ],
  17: [
    onPlay([
      { do: "look", n: 3, pick: { filter: names("May Chang"), max: 1, to: "hand" }, rest: "arrange" },
      ifDid([{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }]),
    ]),
  ],
  18: [{ turn: "self", condition: energyGen(7), mods: [selfBp(1000)] }],
  20: [activeEnergyGen],
  21: [onPlay([ifThen({ condition: "selfIn", zone: "energyLine" }, [draw(1)])])],
  22: [
    onPlay([
      { do: "look", n: 4, pick: { filter: xing, max: 1, to: "hand" }, rest: "arrange" },
      ifDid([{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }]),
    ]),
  ],
  23: [
    { condition: energyGen(5), mods: [selfBp(500)] },
    { condition: energyGen(6), mods: [selfKeyword("cannotBeBlockedBy4000")] },
    onPlay([ifThen(energyGen(7), [may("Pay 1 AP to switch to active?", [{ do: "payAP" }], [activateSelf])])]),
  ],
  25: [onPlay([{ do: "playFromHand", filter: { colors: ["Yellow"], energy: { max: 2 }, ...ap1, ...xing }, min: 0, max: 1, line: "field", active: false }])],
  26: [
    onPlay([ifThen(energyGen(6), [optionalDraw()])]),
    whenAttacking([ifThen(energyGen(7), [ownField({ ...xing, ...other }, 0, 1), key("cannotBeBlockedBy4000", SELECTED)])]),
  ],
  27: [
    { mods: [selfBp(1000)] },
    onPlay([key("mustBlock", SELF)]),
    whenSidelined([
      may("Place 1 card from hand into sideline to play Ling Yao resting?", [{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }], [
        { do: "playFromSideline", filter: { ...names(ling), energy: { max: 4 }, ...ap1 }, min: 0, max: 1, line: "field", active: false },
      ]),
    ]),
  ],
  28: [
    { mods: [selfKeyword("untargetable")] },
    onPlay([ifThen(A.or(has(edward), has(alphonse)), [draw(2), { do: "fromHand", min: 2, max: 2, to: "sideline", exact: true }])]),
    mainAbility([tap], [{ do: "lifeToSideline", n: 1 }, ifDid([{ do: "look", n: 6, pick: { filter: unit, max: 1, to: "hand" }, rest: "arrange" }])]),
  ],
  29: [
    onPlay([
      ownField(unit, 1, 1),
      bp(2000),
      ifThen({ condition: "selectedMatches", filter: names(edward) }, [
        chooseOne(mode("Gain [Impact (1)]", [key("impact", SELECTED, 1)]), mode("Gain [Damage (2)]", [key("damage", SELECTED, 2)])),
      ]),
    ]),
  ],
  30: [onPlay([oppFront({ bp: { max: { count: { side: "self", zones: ["area"], filter: xing }, times: 1000 } } }, 1, 1), sideline])],
  31: [finalAp],
  32: [
    onPlay([
      ifThen(
        has(alphonse),
        [{ do: "look", n: 3, pick: { max: 3, to: "keepTop" }, rest: "arrange" }, draw(2)],
        [
          chooseOne(
            mode("Look top 3 and arrange", [{ do: "look", n: 3, pick: { max: 3, to: "keepTop" }, rest: "arrange" }]),
            mode("Draw 2 cards", [draw(2)]),
          ),
        ],
      ),
    ]),
  ],
  33: [onPlay([ifThen(has(edward), [oppFront({ bp: { max: 5000 } }, 1, 1), sideline], [oppFront({ bp: { max: 3000 } }, 1, 1), sideline])])],

  // Blue (34-67)
  35: [onPlay(loot())],
  37: [{ timing: "whenAttacksAndWins", oncePerTurn: true, steps: [draw(2)] }],
  38: [{ timing: "whenUnblocked", steps: [draw(1)] }],
  39: [activeEnergyGen],
  40: [
    onPlay([may("Add 1 card from life area to hand to switch to active?", [{ do: "lifeToHand", n: 1 }], [activateSelf])]),
    mainOpt([key("impact", SELF, 1)], [discard, discard]),
  ],
  42: [whenSidelined([{ do: "playFromHand", filter: { ...unit, colors: ["Blue"], excludeNames: ["Jean Havoc"], energy: { max: 3 }, ...ap1 }, min: 0, max: 1, line: "field", active: false }])],
  43: [{ zone: "hand", condition: oppColor("Yellow", "Purple"), mods: [{ mod: "costReduction", n: 1 }] }],
  44: [
    onPlay([
      { do: "look", n: 3, pick: { filter: names(riza, "Kain Fuery"), max: 1, to: "hand" }, rest: "arrange" },
      ifDid([{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }]),
    ]),
  ],
  45: [mainOpt([act(SELF, { action: "energyGen", n: 1, duration: "turn" }), act(SELF, { action: "sidelineAtEndOfMain" })], [tap])],
  46: [
    mainOpt([bp(1000, SELF)], [discard]),
    whenSidelined([ifThen(handAtMost(2), [draw(1)])]),
  ],
  47: [onPlay([ownField({ ...unit, ...other, energy: { max: 1 } }, 0, 1), ifDid([bounce], [bounceSelf])])],
  49: [onPlay([ifThen(has(roy), [draw(1)])])],
  50: [onPlay([topOrBottomLook(2)])],
  51: [
    onPlay([oppFront({ bp: { min: 1500 } }, 0, 1), bp(-1000), { do: "look", n: 4, pick: { max: 1, to: "keepTop" }, rest: "arrange" }]),
    mainOpt([oppFront({ bp: { min: 1500 } }, 0, 1), bp(-1000)], [], front),
  ],
  53: [onPlay([oppFront({ bp: { min: 1500 } }, 0, 1), bp(-1000)])],
  54: [
    { turn: "self", condition: handAtMost(2), mods: [selfBp(1000)] },
    whenAttacking([ifThen(handEmpty, [optionalDraw()])]),
  ],
  55: [
    { condition: handEmpty, mods: [selfKeyword("impact", 1)] },
    onPlay([draw(1)]),
    whenAttacking([
      { do: "fromHand", min: 0, max: 8, to: "sideline", saveAs: "royDiscards" },
      oppFront({ bp: { max: { count: { side: "self", zones: [], saved: "royDiscards" }, times: 1000, plus: 1000 } } }, 0, 1),
      ifDid([
        may("Place 1 more card from hand into sideline to remove instead?", [{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }], [act(SELECTED, { action: "toRemoval" })]),
        ifThen({ condition: "not", cond: { condition: "did" } }, [sideline]),
      ]),
    ]),
  ],
  56: [onPlay(loot())],
  58: [
    onPlay([
      { do: "look", n: 4, pick: { filter: briggs, max: 1, to: "hand" }, rest: "arrange" },
      ifDid([{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }]),
    ]),
  ],
  59: [{ timing: "onPlay", namedOnce: true, condition: playedAp2, steps: [{ do: "apActivate", n: 1, choose: true, min: 0 }] }],
  60: [
    onPlay([act({ ref: "all", side: "self", zones: ["area"], filter: briggs }, { action: "activate" })]),
    whenAttacking([may("Discard 1 to switch a character with 2 or more base AP to active?", [{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }], [ownField({ ap: { min: 2 } }, 0, 1), activate])]),
  ],
  61: [
    { zone: "hand", condition: countCond({ side: "self", zones: ["area"], filter: briggs }, ">=", 3), mods: [{ mod: "apReduction", n: 1 }] },
    mainOpt([
      bp(1000, SELF, "untilNextTurn"),
      key("impact", SELF, 1, "untilNextTurn"),
      { do: "grantAbility", target: SELF, ability: { timing: "opponentAttackEnd", steps: [act(SELF, { action: "sideline" }), draw(1)] } },
    ]),
  ],
  62: [{ condition: countCond({ side: "self", zones: ["area"], filter: { ...briggs, ...other } }, ">=", 3), mods: [A.energyGen()] }],
  63: [
    onPlay([{ do: "discountNextCardAp", n: 1, filter: briggs }]),
    { timing: "main", namedOnce: true, costs: [tap], condition: playedAp2, steps: [draw(1)] },
  ],
  64: [onPlay([draw(2), ifThen(countCond({ side: "self", zones: ["hand"] }, "==", 2), [draw(1)])])],
  65: [finalAp],
  66: [
    onPlay([
      oppFront({ bp: { max: 5000 } }, 1, 1),
      ifThen(
        has(olivier),
        [chooseOne(mode("Sideline it", [sideline]), mode("Rest & Freeze it", [...A.freeze]))],
        [...A.freeze],
      ),
    ]),
  ],
  67: [onPlay([ifThen(has(roy), [oppFront({ bp: { max: 5000 } }, 1, 1), sideline], [oppFront({ bp: { max: 3000 } }, 1, 1), sideline])])],

  // Purple (68-100)
  68: [onPlay([topOrBottomLook(2), ifThen({ condition: "sourceRaided" }, [draw(1)])])],
  69: [
    onPlay([
      may("Discard 2 to play or Raid Nina & Alexander from sideline?", [{ do: "fromHand", min: 2, max: 2, to: "sideline", exact: true }], [
        { do: "playFromSideline", filter: names(nina), min: 0, max: 1, line: "field", active: false, optionalRaid: true },
      ]),
    ]),
  ],
  71: [onPlay([oppFront({}, 0, 1), bp(-1000)])],
  72: [
    onPlay([
      may("Place 1 card from hand into sideline?", [{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true, saveAs: "k72Disc" }], [
        ifThen(
          countCond({ side: "self", zones: [], saved: "k72Disc", filter: names(stone) }, ">=", 1),
          [draw(2)],
          [draw(1)],
        ),
      ]),
    ]),
  ],
  73: [
    onPlay([oppFront({ bp: { max: 3000 } }, 0, 1), sideline]),
    mainOpt([may("Remove 1 Philosopher's Stone from sideline?", [recoverStep(names(stone), 1, 1, "Place Philosopher's Stone into removal", "removal")], [key("impact", SELF, 1)])]),
  ],
  74: [mainOpt([act(SELF, { action: "energyGen", n: 1, duration: "turn" }), act(SELF, { action: "sidelineAtEndOfMain" })], [tap])],
  76: [
    { mods: [selfKeyword("universalRaidBase")] },
    onPlay([ifThen(A.sidelineHas(10), [oppFront({ bp: { max: 3000 } }, 0, 1), rest])]),
  ],
  77: [
    onPlay([key("impact", SELF, 1)]),
    whenAttacking(loot()),
    whenSidelined([oppFront({}, 0, 1), rest]),
  ],
  78: [
    onPlay([
      { do: "look", n: 3, pick: { filter: homunculus, max: 1, to: "hand" }, rest: "arrange" },
      ifDid([{ do: "fromHand", min: 1, max: 1, to: "sideline", exact: true }]),
    ]),
  ],
  79: [
    entersActive,
    onPlay([oppFront({}, 0, 1), sideline]),
    { timing: "main", zone: "sideline", condition: A.sidelineHas(20), steps: [may("Discard 3 purple cards to add Father to hand?", [{ do: "fromHand", min: 3, max: 3, to: "sideline", exact: true, filter: { colors: ["Purple"] } }], [act(SELF, { action: "toHand" })])] },
  ],
  80: [whenSidelined([draw(1)])],
  81: [mainOpt([key("damage", SELF, 2), { do: "grantAbility", target: SELF, ability: { timing: "whenAttacksAndWins", steps: [draw(1)] } }], [discard])],
  83: [{ zone: "hand", condition: oppColor("Yellow", "Blue"), mods: [{ mod: "costReduction", n: 1 }] }],
  85: [onPlay([ownField({ ...unit, ...other, energy: { max: 1 } }, 0, 1), ifDid([bounce], [bounceSelf])])],
  86: [
    mainOpt([
      ownField({ anyOf: [names(kimblee), { ...unit, energy: { min: 4 } }] }, 1, 1, "Sideline Kimblee or 4+ energy ally"),
      ifDid([sideline, draw(1), bp(2000, SELF), key("impact", SELF, 1)]),
    ]),
  ],
  87: [onPlay([ownField(other, 0, 1), bp()])],
  88: [onPlay(loot())],
  89: [
    onPlay([
      { do: "look", n: 1, saveAs: "lustRev", publicReveal: true, rest: "keep" },
      ifThen(
        countCond({ side: "self", zones: [], saved: "lustRev", filter: homunculus }, ">=", 1),
        [may("Reveal & add to hand?", [], [{ do: "moveSaved", key: "lustRev", to: "hand" }]), ifThen({ condition: "not", cond: { condition: "did" } }, [chooseOne(mode("Place on top of deck", [{ do: "moveSaved", key: "lustRev", to: "deckTop" }]), mode("Place into sideline", [{ do: "moveSaved", key: "lustRev", to: "sideline" }]))])],
        [chooseOne(mode("Place on top of deck", [{ do: "moveSaved", key: "lustRev", to: "deckTop" }]), mode("Place into sideline", [{ do: "moveSaved", key: "lustRev", to: "sideline" }]))],
      ),
    ]),
  ],
  90: [
    onPlay([draw(2), { do: "fromHand", min: 2, max: 2, to: "sideline", exact: true }, ifThen(A.sidelineHas(10), [draw(1)])]),
    whenSidelined([{ do: "returnRaidBaseToHand" }]),
  ],
  92: [activeEnergyGen],
  93: [
    onPlay([bp(500, SELF), key("doubleAttack", SELF)]),
    mainOpt([oppFront({}, 1, 1), bp(-1000)], [], front),
  ],
  94: [{ condition: A.sidelineHas(20), mods: [selfKeyword("impact", 1)] }],
  95: [mainOpt([{ do: "mill", n: 1 }, ifThen(A.sidelineHas(20), [draw(1)])], [tap])],
  96: [onPlay([{ do: "guessCardInHand", cardName: nina, draw: 3, punishDiscard: 3 }])],
  97: [finalAp],
  98: [onPlay([ifThen(has(kingBradley), [oppFront({ bp: { max: 5000 } }, 1, 1), sideline], [oppFront({ bp: { max: 3000 } }, 1, 1), sideline])])],
  99: [onPlay([{ do: "mill", n: 2 }, recoverStep({ ...homunculus, colors: ["Purple"] }, 0, 1)])],
  100: [
    onPlay([
      ifThen(
        countCond({ side: "self", zones: ["area"], filter: homunculus }, ">=", 4),
        [
          chooseOne(
            mode("Sideline <= 5000 BP", [oppFront({ bp: { max: 5000 } }, 1, 1), sideline]),
            mode("Sideline <= 3000 BP and mill 2", [oppFront({ bp: { max: 3000 } }, 1, 1), sideline, { do: "mill", n: 2 }]),
          ),
        ],
        [oppFront({ bp: { max: 3000 } }, 1, 1), sideline],
      ),
    ]),
  ],

  // Starter / Variants (101-113)
  101: [
    onPlay([ifThen(playedAbility, [draw(1)])]),
    mainOpt([activateSelf, bp(500, SELF)], [discard, discard]),
  ],
  102: [onPlay([topOrBottomLook(2)])],
  103: [
    onPlay([
      may("Look at top 6 for a character or site?", [
        { do: "look", n: 6, pick: { filter: { types: ["Character", "Field"] }, max: 1, to: "hand" }, rest: "arrange" },
      ], [
        { do: "removeRaidBaseFromSource" },
      ]),
    ]),
  ],
  104: [onPlay([ownField(other, 0, 1), bp()])],
  105: [mainAbility([tap], [ownField(other, 1, 1), bp()])],
  107: [onPlay([oppFront({ bp: { max: 3000 } }, 0, 1), act(SELECTED, { action: "toRemoval" })])],
  108: [onPlay([{ do: "look", n: 4, pick: { filter: { anyOf: [{ nameIncludes: ["Elric"] }, { nameIncludes: ["Rockbell"] }] } as CardFilter, max: 1, to: "hand" }, rest: "arrange" }])],
  109: [
    onPlay([
      recoverStep(names(edward, alphonse), 0, 1),
      { do: "playFromHand", filter: { ...names(edward, alphonse), meetsEnergy: true, ...ap1 }, min: 0, max: 1, line: "field", active: false, allowRaid: true },
    ]),
  ],
  111: [{ condition: handEmpty, mods: [selfBp(1000)] }],
  112: [
    { condition: A.sidelineHas(20), mods: [selfKeyword("impact", 1)] },
    onPlay([{ do: "playFromSideline", filter: { ...homunculus, energy: { max: 2 }, ...ap1 }, min: 0, max: 1, line: "field", active: false }]),
  ],
  113: [
    onPlay([
      ownField(other, 0, 1),
      key("cannotBeChosenByTrigger", SELECTED),
    ]),
  ],
};

// Fix FMA-1-013 Scar opponent recover step cleanly without extra trailing arg, and fix FMA-1-089 look rest
baseCards[13] = [
  entersActive,
  onPlay([oppFront({}, 0, 1), rest, ifThen(energyGen(7), [bp(1000, SELF), key("impact", SELF, 1)])]),
  whenAttacking([{ do: "recover", from: "sideline", side: "opponent", min: 2, max: 2, to: "deckBottom", prompt: "Choose 2 cards from your sideline to place on the bottom of your deck" }]),
];
// Fix FMA-1-089 Lust look top 1 reveal homunculus
baseCards[89] = [
  onPlay([
    { do: "look", n: 1, saveAs: "lustRev", publicReveal: true, rest: "keep" },
    ifThen(
      countCond({ side: "self", zones: [], saved: "lustRev", filter: homunculus }, ">=", 1),
      [may("Add revealed [Homunculus] card to hand?", [], [{ do: "moveSaved", key: "lustRev", to: "hand" }]), ifThen({ condition: "not", cond: { condition: "did" } }, [{ do: "moveSaved", key: "lustRev", to: "deckTop" }])],
      [{ do: "moveSaved", key: "lustRev", to: "sideline" }],
    ),
  ]),
];
// Fix FMA-1-043 unused winry check
void winry;

const set1Meta: SeriesCardMeta = {
  bp: {
    1: 3500, 2: 1500, 3: 2500, 4: 4000, 5: 3500, 6: 1500, 7: 500, 8: 1000, 9: 1500, 10: 2000,
    11: 3000, 12: 3500, 13: 4000, 14: 3000, 15: 1000, 16: 2000, 17: 500, 18: 3000, 19: 1500, 20: 2500,
    21: 3000, 22: 1500, 23: 3000, 24: 2000, 25: 3000, 26: 4000, 27: 4000, 34: 2000, 35: 3000, 36: 4000,
    37: 4500, 38: 4000, 39: 2500, 40: 4000, 41: 2500, 42: 3500, 43: 3000, 44: 500, 45: 1000, 46: 3000,
    47: 1500, 48: 1500, 49: 2500, 50: 2000, 51: 4000, 52: 1500, 53: 3000, 54: 4000, 55: 4000, 56: 1500,
    57: 1500, 58: 2000, 59: 2500, 60: 4000, 61: 4000, 62: 2500, 68: 2000, 69: 3000, 70: 1500, 71: 2000,
    72: 3000, 73: 4000, 74: 1000, 75: 1500, 76: 2000, 77: 4000, 78: 2000, 79: 5000, 80: 2000, 81: 4000,
    82: 4000, 83: 3000, 84: 2000, 85: 1500, 86: 3000, 87: 500, 88: 1500, 89: 2500, 90: 4000, 91: 1500,
    92: 2500, 93: 4500, 94: 4000, 101: 3500, 102: 3000, 103: 4000, 104: 2500, 105: 2000, 106: 2000,
    107: 4000, 110: 4000, 111: 2000, 112: 4000, 113: 3000,
  },
  traits: {
    17: ["Xing"], 18: ["Xing"], 19: ["Xing"], 20: ["Xing"], 21: ["Xing"], 22: ["Xing"], 23: ["Xing"],
    24: ["Xing"], 25: ["Xing"], 26: ["Xing"], 27: ["Xing", "Homunculus"],
    56: ["Briggs"], 57: ["Briggs"], 58: ["Briggs"], 59: ["Briggs"], 60: ["Briggs"], 61: ["Briggs"], 62: ["Briggs"], 63: ["Briggs"],
    69: ["Human"], 70: ["Human"], 71: ["Human"], 72: ["Human"], 73: ["Human"], 74: ["Human"],
    75: ["Homunculus"], 76: ["Homunculus"], 77: ["Homunculus"], 78: ["Homunculus"], 79: ["Homunculus"],
    80: ["Homunculus"], 81: ["Homunculus"], 82: ["Homunculus"], 83: ["Homunculus"], 84: ["Homunculus"],
    85: ["Homunculus"], 86: ["Homunculus"], 87: ["Homunculus"], 88: ["Homunculus"], 89: ["Homunculus"], 90: ["Homunculus"],
    91: ["Homunculus", "Human"], 92: ["Homunculus", "Human"], 93: ["Homunculus", "Human"], 94: ["Homunculus", "Human"],
    112: ["Homunculus"], 113: ["Homunculus", "Human"],
  },
  aliases: { 84: ["Pride"], 94: [kingBradley] },
  playConditions: { 79: and(A.sidelineHas(20), { condition: "noSameCardNumberOnField" }) },
  abilities: baseCards,
};

export function applyFullmetalAlchemistScript(card: Card): Card {
  if (!card.id.startsWith("FMA-")) return card;
  const [setNum, cardNum] = parseSeriesSetAndNum(card.id);
  return applySeriesRegistry(card, { 1: set1Meta }, setNum, cardNum);
}

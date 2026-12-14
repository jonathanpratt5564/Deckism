import { Modifier } from "./card";
import type { BooleanModifier, CardColor, NumericModifier } from "./card";
import type {
    Ability, CardAction, CardFilter, Compare, Condition, ContinuousMod, CountSpec,
    Cost, KeywordName, Side, Step, TargetRef, Value, ZoneName,
} from "./abilityTypes";

// =============================================================================
// TARGETS
// =============================================================================
export const SELF: TargetRef = { ref: "self" };
export const SELECTED: TargetRef = { ref: "selected" };
export const allCards = (side: Side, zones: ZoneName[], filter?: CardFilter): TargetRef =>
    ({ ref: "all", side, zones, filter });
export const allOppFront = (filter?: CardFilter): TargetRef => allCards("opponent", ["frontLine"], filter);
export const allOwnArea = (filter?: CardFilter): TargetRef => allCards("self", ["area"], filter);

// =============================================================================
// CONDITIONS (defined first: modifiers below use them)
// =============================================================================
export const countCond = (spec: CountSpec, op: Compare, n: Value): Condition => ({ condition: "count", spec, op, n });
export const and = (...all: Condition[]): Condition => ({ condition: "and", all });
export const or = (...any: Condition[]): Condition => ({ condition: "or", any });

const finger: CardFilter = { names: ["Sukuna's Finger"] };
export const fingersInSideline: CountSpec = { side: "self", zones: ["sideline"], filter: finger };
export const fingerCount = (op: Compare, n: number): Condition => countCond(fingersInSideline, op, n);

export const deckAtMost = (n: number): Condition => ({ condition: "deck", side: "self", op: "<=", n });
export const deck15 = deckAtMost(15);

export const haveOnArea = (name: string): Condition =>
    countCond({ side: "self", zones: ["area"], filter: { names: [name] } }, ">=", 1);
export const nanamiOnField = haveOnArea("Kento Nanami");
export const yujiOnField = haveOnArea("Yuji Itadori");
export const sukunaOnFront: Condition =
    countCond({ side: "self", zones: ["frontLine"], filter: { names: ["Sukuna"] } }, ">=", 1);

export const opponentHasColor = (...colors: CardColor[]): Condition =>
    countCond({ side: "opponent", zones: ["area"], filter: { colors } }, ">=", 1);

export const cursedToolOrFourEvents: Condition = or(
    countCond({ side: "self", zones: ["sideline"], filter: { traits: ["Cursed Tool"] } }, ">=", 1),
    countCond({ side: "self", zones: ["sideline"], filter: { types: ["Event"] } }, ">=", 4),
);

export const selfOnFrontLine: Condition = { condition: "selfIn", zone: "frontLine" };
export const selfIsActive: Condition = { condition: "selfState", state: "active" };
export const didSomething: Condition = { condition: "did" };
export const meetsEnergy: Condition = { condition: "meetsEnergy" };
export const lifeIs = (op: Compare, n: number): Condition => ({ condition: "life", side: "self", op, n });

// =============================================================================
// ABILITY BUILDERS (one per timing; replaces `timing:` and `steps:` / `mods:`)
// =============================================================================
type Extra = Partial<Omit<Ability, "timing" | "steps" | "mods">>;

// Abilities printed inside the raid box require a successful raid, including keywords.
export const raidAbilities = (abilities: Ability[]): Ability[] =>
    abilities.map((ability) => ({ ...ability, requiresRaid: true }));

export const onPlay        = (steps: Step[], extra: Extra = {}): Ability => ({ timing: "onPlay", steps, ...extra });
export const whenAttacking = (steps: Step[], extra: Extra = {}): Ability => ({ timing: "whenAttacking", steps, ...extra });
export const whenSidelined = (steps: Step[], extra: Extra = {}): Ability => ({ timing: "whenSidelined", steps, ...extra }); // rename in types.ts
export const onTrigger     = (steps: Step[], extra: Extra = {}): Ability => ({ timing: "trigger", steps, ...extra });
export const mainAbility   = (costs: Cost[], steps: Step[], extra: Extra = {}): Ability => ({ timing: "main", costs, steps, ...extra });
export const continuous    = (mods: ContinuousMod[], extra: Extra = {}): Ability => ({ mods, ...extra }); // no timing = always on

// =============================================================================
// ABILITY MODIFIERS (ability in, ability out). Chain with build().
// =============================================================================
export type AbilityModifier = (a: Ability) => Ability;

export const inHand       : AbilityModifier = (a) => ({ ...a, zone: "hand" });
export const yourTurn     : AbilityModifier = (a) => ({ ...a, turn: "self" });
export const opponentTurn : AbilityModifier = (a) => ({ ...a, turn: "opponent" });
export const oncePerTurn  : AbilityModifier = (a) => ({ ...a, oncePerTurn: true });
// Chained onlyIf()s combine with "and" instead of the last one winning.
export const onlyIf = (condition: Condition): AbilityModifier => (a) =>
    ({ ...a, condition: a.condition ? and(a.condition, condition) : condition });
export const onFrontLine  : AbilityModifier = onlyIf(selfOnFrontLine);
export const ifActive     : AbilityModifier = onlyIf(selfIsActive);

/** Apply modifiers left to right. Only needed when a card has modifiers. */
export const build = (base: Ability, ...modifiers: AbilityModifier[]): Ability =>
    modifiers.reduce((ability, modify) => modify(ability), base);

// =============================================================================
// COSTS
// =============================================================================
export const costs = {
    restSelf: { cost: "restSelf" } as Cost,
    sidelineSelf: { cost: "sidelineSelf" } as Cost,
};

// =============================================================================
// VALUES
// =============================================================================
export const perFinger = (times = 1, plus = 0): Value => ({ count: fingersInSideline, times, plus });
/** base normally, atTwo with 2+ Fingers, atFour with 4+ Fingers. */
export const byFingers = (base: number, atTwo: number, atFour: number): Value =>
    ({ if: fingerCount(">=", 4), then: atFour, else: { if: fingerCount(">=", 2), then: atTwo, else: base } });
/** base normally; each tier overrides once its Finger minimum is met (list tiers in ascending order). */
export const byFingerTiers = (base: number, tiers: { min: number; value: number }[]): Value =>
    tiers.reduce<Value>(
        (otherwise, t) => ({ if: fingerCount(">=", t.min), then: t.value, else: otherwise }),
        base,
    );

// =============================================================================
// STEPS: selecting. Characters only by default; pass { types: [...] } to override.
// =============================================================================
const choose = (side: Side, zones: ZoneName[]) =>
    (filter?: CardFilter, min: Value = 0, max: Value = 1, prompt = "Choose a character"): Step =>
        ({ do: "select", side, zones, filter: { types: ["Character"], ...filter }, min, max, prompt });

export const oppFront = choose("opponent", ["frontLine"]);
export const oppField = choose("opponent", ["area"]);
export const ownFront = choose("self", ["frontLine"]);
export const ownField = choose("self", ["area"]);

// =============================================================================
// STEPS: acting on the selection (or on self)
// =============================================================================
export const act = (target: TargetRef, action: CardAction): Step => ({ do: "act", target, action });

export const bounce     = act(SELECTED, { action: "toHand" });
export const sideline   = act(SELECTED, { action: "sideline" });
export const rest       = act(SELECTED, { action: "rest" });
export const activate   = act(SELECTED, { action: "activate" });
export const toDeckBottom = act(SELECTED, { action: "toDeckBottom" });
export const freeze: Step[] = [rest, act(SELECTED, { action: "stayStuck" })]; // "rest it; it stays rested next time"
export const bpThisTurn = (n: Value): Step => act(SELECTED, { action: "bp", n, duration: "turn" });
export const allBpThisTurn = (target: TargetRef, n: Value): Step => act(target, { action: "bp", n, duration: "turn" });
export const cannotAttackUntilNextTurn: Step =
    act(SELECTED, { action: "grant", mods: [{ mod: "cannotAttack" }], duration: "untilNextTurn" });
export const grantKeywordThisTurn = (k: KeywordName, v: number | boolean = true, add = false): Step =>
    act(SELECTED, { action: "keyword", k, v, duration: "turn", add });
export const swapChosenPair = act(SELECTED, { action: "swapChosenPair" });

export const bounceSelf  = act(SELF, { action: "toHand" });
export const sidelineSelf = act(SELF, { action: "sideline" });
export const selfEnergyGen: Step = act(SELF, { action: "energyGen", n: 1, duration: "turn" });
export const selfSidelineAtEndOfMain: Step = act(SELF, { action: "sidelineAtEndOfMain" });

// =============================================================================
// STEPS: cards and zones
// =============================================================================
export const drawCards = (n: Value = 1): Step => ({ do: "draw", n });
export const discardFromHand = (n: Value = 1): Step =>
    ({ do: "fromHand", min: n, max: n, to: "sideline", prompt: "Place cards from your hand into your sideline" });
export const fromHandToDeckBottom = (n: Value = 1): Step =>
    ({ do: "fromHand", min: n, max: n, to: "deckBottom", prompt: "Place cards from your hand on the bottom of your deck" });
export const opponentDiscards = (n: Value = 1): Step =>
    ({ do: "fromHand", side: "opponent", min: n, max: n, to: "sideline", prompt: "Place cards from your hand into your sideline" });
export const mill = (n: Value = 1): Step => ({ do: "mill", n });
export const deckToLife = (n: Value = 1): Step => ({ do: "deckToLife", n });
export const drawThenDiscard = (n: Value = 1): Step[] => [drawCards(n), discardFromHand(1)];
export const apActivate = (n: Value = 1): Step => ({ do: "apActivate", n });
export const recoverFromSideline = (filter: CardFilter, prompt: string): Step =>
    ({ do: "recover", from: "sideline", filter, min: 0, max: 1, to: "hand", prompt });
export const topOrBottom = (chooser?: "opponent"): Step => ({ do: "topOrBottom", chooser });

export const lookFinger = (names: string[]): Step =>
    ({ do: "look", n: 5, pick: { filter: { names }, max: 1, to: "hand" }, rest: "arrange" });
export const lookAt = (n: number, pickFilter?: CardFilter): Step =>
    ({ do: "look", n, pick: { filter: pickFilter, max: 1, to: "hand" }, rest: "arrange" });
export const rearrangeTop = (n: number): Step => ({ do: "look", n, rest: "arrange" });

// =============================================================================
// STEPS: control flow
// =============================================================================
export const ifThen = (cond: Condition, then: Step[], otherwise?: Step[]): Step =>
    otherwise ? { do: "if", cond, then, else: otherwise } : { do: "if", cond, then };
export const ifDid = (then: Step[], otherwise?: Step[]): Step => ifThen(didSomething, then, otherwise);
export const optionalDraw = (): Step => may("Draw one card?", [], [drawCards()]);
export const may = (prompt: string, cost: Step[], then: Step[]): Step => ({ do: "may", prompt, cost, then });
export const mayMill = (n: number, then: Step[]): Step =>
    may(`Place the top ${n === 1 ? "card" : `${n} cards`} of your deck into your sideline?`, [mill(n)], then);

// =============================================================================
// CONTINUOUS MODS
// =============================================================================
export const selfBp = (n: Value): ContinuousMod => ({ mod: "bp", target: SELF, n });
export const selfKeyword = (k: KeywordName, v: number | boolean = true): ContinuousMod =>
    ({ mod: "keyword", target: SELF, k, v });
export const energyGen = (n: Value = 1): ContinuousMod => ({ mod: "energyGen", n });
export const costReduction = (n: Value): ContinuousMod => ({ mod: "costReduction", n });
export const handCostReduction = (n: number, filter?: CardFilter): ContinuousMod =>
    ({ mod: "handCostReduction", n, filter });
export const playsActive: ContinuousMod = { mod: "playsActive" };

// =============================================================================
// ADDED FOR CARDS 046-063
// =============================================================================

// Printed keywords live on the card, not in abilities:   ...keywords({ impact: 1 })
export const keywords = (k: { impact?: number; damage?: number; snipe?: boolean; nullifyImpact?: boolean; doubleBlock?: boolean }) => {
    const numericModifiers = new Map<NumericModifier, number>();
    if (k.impact !== undefined) numericModifiers.set(Modifier.Impact, k.impact);
    if (k.damage !== undefined) numericModifiers.set(Modifier.Damage, k.damage);

    const booleanModifiers = new Set<BooleanModifier>();
    if (k.snipe) booleanModifiers.add(Modifier.Snipe);
    if (k.nullifyImpact) booleanModifiers.add(Modifier.NullifyImpact);
    if (k.doubleBlock) booleanModifiers.add(Modifier.DoubleBlock);

    return { numericModifiers, booleanModifiers };
};

// ---- conditions ------------------------------------------------------------
export const sidelineHas = (n: number): Condition => countCond({ side: "self", zones: ["sideline"] }, ">=", n);
export const haveActiveOnArea = (name: string): Condition =>
    countCond({ side: "self", zones: ["area"], filter: { names: [name], state: "active" } }, ">=", 1);

// ---- "Play this card set to active" ----------------------------------------
// An onPlay step, NOT the playsActive continuous mod: a continuous mod would re-activate the card
// on every refresh, undoing any later [Switch to Resting] cost.
export const activateSelf: Step = act(SELF, { action: "activate" });
export const entersActive: Ability = onPlay([activateSelf]);

// ---- selecting -------------------------------------------------------------
/** "Your opponent returns/chooses N of THEIR characters": the opponent picks from their own front line. */
export const opponentPicksOwnFront = (count: Value, prompt: string): Step =>
    ({ do: "select", side: "opponent", zones: ["frontLine"], filter: { types: ["Character"] }, min: count, max: count, prompt, chooser: "opponent" });

/** "One other character on your front line AND one other on your energy line." */
export const pickOnePerLine = (prompt: string): Step => ({
    do: "select", side: "self", zones: ["area"], min: 2, max: 2, prompt,
    groups: [
        { types: ["Character"], other: true, onLine: "frontLine" },
        { types: ["Character"], other: true, onLine: "energyLine" },
    ],
});

// ---- deck / sideline / life ------------------------------------------------
/** "Look at the top N. Add one to your hand and place the rest into your sideline." */
export const lookKeepOneSidelineRest = (n: number): Step =>
    ({ do: "look", n, pick: { max: 1, min: 1, to: "hand" }, rest: "sideline" });

export const sidelineToRemoval = (n: number): Step =>
    ({ do: "recover", from: "sideline", min: n, max: n, to: "removal", exact: true, prompt: `Choose ${n} cards from your sideline to place in your removal area` });

export const lifeToSideline = (n: Value = 1): Step => ({ do: "lifeToSideline", n });

// ---- choices and tiers -----------------------------------------------------
export const mode = (label: string, steps: Step[]) => ({ label, steps });
export const chooseOne = (...modes: Extract<Step, {do:"modes"}>["modes"]): Step => ({ do: "modes", count: 1, modes });

/** Runs every tier whose minimum Finger count you meet (2+, 3+, 4+ ...). */
export const fingerTiers = (tiers: { min: number; steps: Step[] }[]): Step =>
    ({ do: "tieredSteps", value: perFinger(), tiers });

// =============================================================================
// ADDED FOR CARDS 064-3_013
// =============================================================================
export const playedEventThisTurn: Condition = { condition: "playedEventThisTurn" };

/** <Sukuna> the character. Characters only, because "Sukuna's Finger" also contains the name. */
export const sukunaCharacters: CardFilter = { names: ["Sukuna"], types: ["Character"] };

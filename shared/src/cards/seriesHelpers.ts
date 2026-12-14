import type { Ability, CardFilter, Condition, Cost, Duration, KeywordName, Step, TargetRef, Value } from "../abilityTypes.js";
import * as A from "../abilityShortcuts.js";
import { Modifier, type Card } from "../card.js";
import { SHARED_TRIGGERS } from "../triggers.js";

const { SELF, SELECTED, act, freeze, ifDid, onTrigger, oppFront, sideline, bounce } = A;

export function applyStandardKeywords(card: Card): void {
  const text = card.abilityText ?? "";
  const raid = text.match(/^\[Raid\] <([^>]+)>/m);
  if (raid) {
    card.raid = true;
    card.raidTarget = raid[1];
  }
  if (/^\[Nullify Impact\]/m.test(text)) card.booleanModifiers.add(Modifier.NullifyImpact);
  if (/^\[Step\]/m.test(text)) card.booleanModifiers.add(Modifier.Step);
  if (/^\[Double Block\]/m.test(text)) card.booleanModifiers.add(Modifier.DoubleBlock);
  if (/^\[Double Attack\]/m.test(text)) card.booleanModifiers.add(Modifier.DoubleAttack);
  if (/^\[Snipe\]/m.test(text)) card.booleanModifiers.add(Modifier.Snipe);
  const impact = text.match(/^\[Impact \((\d+)\)\]/m);
  if (impact) card.numericModifiers.set(Modifier.Impact, Number(impact[1]));
  const damage = text.match(/^\[Damage \((\d+)\)\]/m);
  if (damage) card.numericModifiers.set(Modifier.Damage, Number(damage[1]));
}

export function colorTriggerSteps(color: Card["color"]): Step[] {
  switch (color) {
    case "Yellow":
      return [oppFront({}, 1), ...freeze];
    case "Blue":
      return [oppFront({ bp: { max: 3500 } }, 1), bounce];
    case "Green":
      return [{ do: "playFromHand", filter: { types: ["Character"], colors: ["Green"], energy: { max: 2 }, ap: { min: 1, max: 1 } }, min: 0, max: 1, line: "field", active: true }];
    case "Red":
      return [oppFront({ bp: { max: 2500 } }, 1), sideline];
    case "Purple":
    default:
      return [
        {
          do: "select",
          side: "self",
          zones: ["sideline"],
          filter: { types: ["Character"], colors: ["Purple"], energy: { max: 2 }, ap: { min: 1, max: 1 } },
          min: 1,
          max: 1,
          prompt: "Play a purple character from your sideline",
        },
        ifDid([
          { do: "clearSlot", line: "frontLine" },
          act(SELECTED, { action: "playRested", line: "frontLine", active: true }),
        ]),
      ];
  }
}

export function attachCardTrigger(card: Card, abilities: Ability[]): Ability[] {
  const result = [...abilities];
  if (card.trigger === "color") {
    result.push(onTrigger(colorTriggerSteps(card.color)));
  } else if (card.trigger && SHARED_TRIGGERS[card.trigger]) {
    result.push(SHARED_TRIGGERS[card.trigger]!);
  }
  return result;
}

export interface SeriesCardMeta {
  bp?: Record<number, number>;
  traits?: Record<number, string[]>;
  aliases?: Record<number, string[]>;
  cannotPlayToEnergyLine?: number[];
  cannotBlock?: number[];
  cannotAttack?: number[];
  raidOnly?: number[];
  raid?: number[];
  minSidelineForFrontLine?: Record<number, number>;
  frontLineCapacityReduction?: number[];
  deckEnergyRequired?: Record<number, number>;
  raidTargetFilter?: Record<number, CardFilter>;
  playConditions?: Record<number, Condition>;
  abilities: Record<number, Ability[]>;
}

export function applySeriesRegistry(card: Card, tables: Record<number, SeriesCardMeta>, setNum: number, cardNum: number): Card {
  if (card.type === "AP") return { ...card, implemented: true };
  const table = tables[setNum];
  if (!table) return card;
  if (table.bp?.[cardNum] !== undefined) card.baseBp = table.bp[cardNum];
  if (table.deckEnergyRequired?.[cardNum] !== undefined) card.deckEnergyRequired = table.deckEnergyRequired[cardNum];
  if (table.raidTargetFilter?.[cardNum]) card.raidTargetFilter = table.raidTargetFilter[cardNum];
  if (table.traits?.[cardNum]) card.traits = table.traits[cardNum];
  if (table.aliases?.[cardNum]) card.aliases = table.aliases[cardNum];
  if (table.cannotPlayToEnergyLine?.includes(cardNum)) card.cannotPlayToEnergyLine = true;
  if (table.raidOnly?.includes(cardNum)) card.raidOnly = true;
  if (table.raid?.includes(cardNum)) card.raid = true;
  if (table.minSidelineForFrontLine?.[cardNum] !== undefined) card.minSidelineForFrontLine = table.minSidelineForFrontLine[cardNum];
  if (table.frontLineCapacityReduction?.includes(cardNum)) card.frontLineCapacityReduction = 1;
  applyStandardKeywords(card);
  const rawAbilities = [...(table.abilities[cardNum] ?? [])];
  if (table.cannotBlock?.includes(cardNum)) rawAbilities.push({ mods: [A.selfKeyword("cannotBlock")] });
  if (table.playConditions?.[cardNum]) card.playCondition = table.playConditions[cardNum];
  if (table.cannotAttack?.includes(cardNum)) {
    rawAbilities.push({ mods: [{ mod: "cannotAttack" }] });
  }
  card.abilities = attachCardTrigger(card, rawAbilities);
  card.implemented = true;
  return card;
}

export function parseSeriesSetAndNum(id: string): [number, number] {
  const bare = id.split("/").pop()!;
  const m = /^([A-Z0-9]+)-(\d+|P)-(\d+)$/.exec(bare);
  if (!m) return [0, 0];
  return [m[2] === "P" ? 99 : Number(m[2]), Number(m[3])];
}

// Concise shared DSL helpers for card scripts
export const names = (...n: string[]): CardFilter => ({ names: n });
export const traits = (...t: string[]): CardFilter => ({ traits: t });
export const unit: CardFilter = { types: ["Character"] };
export const other = { other: true } as const;
export const front = A.selfOnFrontLine;
export const yourTurn: Condition = { condition: "activeTurn" };
export const oppTurn: Condition = { condition: "not", cond: { condition: "activeTurn" } };
export const tap: Cost = { cost: "restSelf" };
export const discard: Cost = { cost: "discard" };
export const sac: Cost = { cost: "sidelineSelf" };
export const pay: Cost = { cost: "payAP" };

export const mainOpt = (steps: Step[], costs: Cost[] = [], condition?: Condition): Ability =>
  A.mainAbility(costs, steps, { oncePerTurn: true, condition });
export const bp = (n: Value = 1000, target: TargetRef = SELECTED, duration: Duration = "turn") =>
  act(target, { action: "bp", n, duration });
export const key = (
  k: KeywordName,
  target: TargetRef = SELF,
  v: number | boolean = k === "impact" ? 1 : true,
  duration: Duration = "turn",
  add = false,
): Step => act(target, { action: "keyword", k, v, duration, ...(add ? { add: true } : {}) });
export const finalAp: Ability = A.onPlay([{ do: "apActivate", n: 2, choose: true, min: 0 }]);
export const entersActive: Ability = A.entersActive;
export const stayStuck: Step = act(SELECTED, { action: "stayStuck" });
export const topOrBottomLook = (n = 1): Step => ({ do: "look", n, rest: "either" });
export const topOrSidelineLook = (): Step => ({ do: "look", n: 1, pick: { max: 1, to: "sideline" }, rest: "top" });
export const selectOwn = (
  filter: CardFilter = {},
  min: Value = 0,
  max: Value = 1,
  prompt = "Choose a character",
  extra: Partial<Extract<Step, { do: "select" }>> = {},
): Step => ({
  do: "select",
  side: "self",
  zones: ["area"],
  filter: { types: ["Character"], ...filter },
  min,
  max,
  prompt,
  ...extra,
});
export const selectOwnFront = (
  filter: CardFilter = {},
  min: Value = 0,
  max: Value = 1,
  prompt = "Choose a front-line character",
  extra: Partial<Extract<Step, { do: "select" }>> = {},
): Step => ({
  do: "select",
  side: "self",
  zones: ["frontLine"],
  filter: { types: ["Character"], ...filter },
  min,
  max,
  prompt,
  ...extra,
});
export const recoverStep = (
  filter: CardFilter = {},
  min: Value = 0,
  max: Value = 1,
  prompt = "Recover from your sideline",
  to: Extract<Step, { do: "recover" }>["to"] = "hand",
  saveAs?: string,
): Step => ({
  do: "recover",
  from: "sideline",
  filter,
  min,
  max,
  to,
  prompt,
  ...(saveAs ? { saveAs } : {}),
});
export const energyBattery: Ability = mainOpt([A.selfEnergyGen, A.selfSidelineAtEndOfMain], [tap]);
export const activeEnergyGen: Ability = { condition: A.selfIsActive, mods: [A.energyGen()] };
export const emptyFieldDiscount = (n = 1): Ability => ({
  zone: "hand",
  condition: { condition: "not", cond: A.countCond({ side: "self", zones: ["area"] }, ">=", 1) },
  mods: [{ mod: "costReduction", n }],
});

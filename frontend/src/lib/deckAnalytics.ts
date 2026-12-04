import type { Card, CardColor, CardTrigger } from "../../../shared/src/card";
import { cardsById } from "../../../shared/src/cards";
import type { DeckEntry } from "../../../shared/src/deck";
// Deck-building statistics for the main deck (AP cards are counted separately in
// the deck builder, so they aren't part of these numbers). Every copy counts:
// 4 copies of a 3-cost card add 4 to the 3-cost bar.
export type Bucket = {
  label: string;
  count: number;
  percent: number; // share of the whole deck, 0-100
};
export type DeckAnalytics = {
  totalCards: number;
  cardTypes: Bucket[];
  colors: Bucket[];
  energyCosts: Bucket[]; // every cost from the cheapest to the most expensive, gaps included
  apCosts: Bucket[];
  triggers: Bucket[];
  averageEnergyCost: number | null;
  averageApCost: number | null;
  bp: { min: number; max: number; average: number; characters: number } | null;
  energyGenerators: number; // copies that generate energy
  totalEnergyGeneration: number; // energy all of those copies generate together
  averageEnergyGeneration: number | null; // energy each generator makes on average
  unknownCards: number; // cards Deckism doesn't have data for
};
const TYPE_ORDER = ["Character", "Event", "Field", "AP"];
const COLOR_ORDER: CardColor[] = ["Red", "Blue", "Green", "Yellow", "Purple"];
const TRIGGER_LABELS: Record<CardTrigger, string> = {
  draw: "Draw",
  active: "Active",
  get: "Get",
  color: "Color",
  raid: "Raid",
  special: "Special",
  final: "Final",
};
const TRIGGER_ORDER = Object.keys(TRIGGER_LABELS) as CardTrigger[];
export const UNKNOWN_LABEL = "Unknown card";
export const NO_TRIGGER_LABEL = "No trigger";
function percentOf(count: number, total: number) {
  return total === 0 ? 0 : Math.round((count / total) * 1000) / 10;
}
// Turns { label: count } into buckets in the given order, leaving out empty labels.
function toBuckets(
  counts: Map<string, number>,
  order: string[],
  total: number,
): Bucket[] {
  const known = order.filter((label) => counts.has(label));
  const extra = [...counts.keys()].filter((label) => !order.includes(label));
  return [...known, ...extra].map((label) => {
    const count = counts.get(label) ?? 0;
    return { label, count, percent: percentOf(count, total) };
  });
}
// A bar for every whole number between the lowest and highest cost, so gaps in
// the curve (no 5-cost cards, say) show up as empty bars.
function toCurve(counts: Map<number, number>, total: number): Bucket[] {
  if (counts.size === 0) return [];
  const values = [...counts.keys()];
  const buckets: Bucket[] = [];
  for (
    let value = Math.min(...values);
    value <= Math.max(...values);
    value += 1
  ) {
    const count = counts.get(value) ?? 0;
    buckets.push({
      label: String(value),
      count,
      percent: percentOf(count, total),
    });
  }
  return buckets;
}
function add<K>(map: Map<K, number>, key: K, amount: number) {
  map.set(key, (map.get(key) ?? 0) + amount);
}
function average(sum: number, count: number) {
  return count === 0 ? null : Math.round((sum / count) * 100) / 100;
}
export function analyzeDeck(
  entries: DeckEntry[],
  lookup: (cardId: string) => Card | undefined = (cardId) => cardsById[cardId],
): DeckAnalytics {
  const types = new Map<string, number>();
  const colors = new Map<string, number>();
  const energy = new Map<number, number>();
  const ap = new Map<number, number>();
  const triggers = new Map<string, number>();
  let totalCards = 0;
  let unknownCards = 0;
  let energySum = 0;
  let energyCards = 0;
  let apSum = 0;
  let apCards = 0;
  let bpSum = 0;
  let bpCards = 0;
  let bpMin = Infinity;
  let bpMax = -Infinity;
  let energyGenerators = 0;
  let totalEnergyGeneration = 0;
  for (const entry of entries) {
    const copies =
      Number.isSafeInteger(entry.quantity) && entry.quantity > 0
        ? entry.quantity
        : 0;
    if (copies === 0) continue;
    totalCards += copies;
    const card = lookup(entry.cardId);
    if (!card) {
      unknownCards += copies;
      add(types, UNKNOWN_LABEL, copies);
      continue;
    }
    add(types, card.type, copies);
    if (card.color) add(colors, card.color, copies);
    add(
      triggers,
      card.trigger
        ? (TRIGGER_LABELS[card.trigger] ?? card.trigger)
        : NO_TRIGGER_LABEL,
      copies,
    );
    if (typeof card.baseEnergyRequired === "number") {
      add(energy, card.baseEnergyRequired, copies);
      energySum += card.baseEnergyRequired * copies;
      energyCards += copies;
    }
    if (typeof card.baseAp === "number") {
      add(ap, card.baseAp, copies);
      apSum += card.baseAp * copies;
      apCards += copies;
    }
    if (card.type === "Character" && typeof card.baseBp === "number") {
      bpSum += card.baseBp * copies;
      bpCards += copies;
      bpMin = Math.min(bpMin, card.baseBp);
      bpMax = Math.max(bpMax, card.baseBp);
    }
    if (
      typeof card.baseEnergyGeneration === "number" &&
      card.baseEnergyGeneration > 0
    ) {
      energyGenerators += copies;
      totalEnergyGeneration += card.baseEnergyGeneration * copies;
    }
  }
  return {
    totalCards,
    cardTypes: toBuckets(types, [...TYPE_ORDER, UNKNOWN_LABEL], totalCards),
    colors: toBuckets(colors, COLOR_ORDER, totalCards),
    energyCosts: toCurve(energy, totalCards),
    apCosts: toCurve(ap, totalCards),
    triggers: toBuckets(
      triggers,
      [
        ...TRIGGER_ORDER.map((trigger) => TRIGGER_LABELS[trigger]),
        NO_TRIGGER_LABEL,
      ],
      totalCards,
    ),
    averageEnergyCost: average(energySum, energyCards),
    averageApCost: average(apSum, apCards),
    bp:
      bpCards === 0
        ? null
        : {
            min: bpMin,
            max: bpMax,
            average: Math.round(bpSum / bpCards),
            characters: bpCards,
          },
    energyGenerators,
    totalEnergyGeneration,
    averageEnergyGeneration: average(totalEnergyGeneration, energyGenerators),
    unknownCards,
  };
}

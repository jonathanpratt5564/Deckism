import type { Card, CardColor, CardTrigger, CardType } from "../card";
// One card from uaEnglishCards.ts, the English card list imported from exburst.
// Kept short so the generated file stays small.
export interface ImportedCardRow {
  id: string; // card number without the set, e.g. "JJK-1-036"
  printing: string; // set + number, e.g. "UE03BT/JJK-1-036"
  name: string;
  type: CardType;
  color: CardColor | null;
  rarity?: string;
  cost?: number;
  ap?: number;
  bp?: number;
  gen?: number;
  trigger?: CardTrigger;
  abilityText?: string;
  triggerText?: string;
}
// Same image address the hand-written cards use, from the official card list.
export function officialImageUrl(printing: string) {
  return `https://www.unionarena-tcg.com/na/images/cardlist/card/${printing.replace("/", "_")}.png?v3`;
}
// Turns an imported row into a Card. Its abilities aren't programmed, so it's
// marked implemented: false (see isCardPlayable).
export function importedCardToCard(row: ImportedCardRow): Card {
  const card: Card = {
    id: row.id,
    name: row.name,
    type: row.type,
    color: row.color,
    rarity: row.rarity,
    imageUrl: officialImageUrl(row.printing),
    implemented: false,
    numericModifiers: new Map(),
    booleanModifiers: new Set(),
  };
  if (row.cost !== undefined) card.baseEnergyRequired = row.cost;
  if (row.ap !== undefined) card.baseAp = row.ap;
  if (row.bp !== undefined) card.baseBp = row.bp;
  if (row.gen !== undefined) card.baseEnergyGeneration = row.gen;
  if (row.trigger) card.trigger = row.trigger;
  if (row.abilityText) card.abilityText = row.abilityText;
  if (row.triggerText) card.triggerText = row.triggerText;
  return card;
}

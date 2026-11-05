import { validateDeck, type Deck } from "./deck.js";

export interface SavedDeck extends Deck {
  // Missing status in older clients is treated as a draft.
  isDraft?: boolean;
  slot: number;
  createdAt: string;
}

export function getDeckStatus(deck: SavedDeck): "Draft" | "Invalid" | "Complete" {
  if (deck.isDraft !== false) return "Draft";
  return validateDeck(deck).length ? "Invalid" : "Complete";
}

export function getPlayableDeckErrors(deck: SavedDeck): string[] {
  return [
    ...(deck.isDraft !== false ? ["Draft decks cannot be used for gameplay. Save this deck as complete first."] : []),
    ...validateDeck(deck),
  ];
}

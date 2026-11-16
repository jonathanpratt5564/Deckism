import { validateDeck, type Deck } from "./deck.js";

export interface DeckVersion extends Deck {
  isDraft: boolean;
  savedAt: string;
  archivedAt: string;
}

export interface SavedDeck extends Deck {
  // Missing status in older clients is treated as a draft.
  isDraft?: boolean;
  slot: number;
  createdAt: string;
}

type DeckContents = Pick<SavedDeck, "cards" | "apCardIds" | "isDraft">;

export function getDeckStatus(deck: DeckContents): "Draft" | "Invalid" | "Complete" {
  if (deck.isDraft !== false) return "Draft";
  return validateDeck(deck).length ? "Invalid" : "Complete";
}

export function getPlayableDeckErrors(deck: DeckContents): string[] {
  return [
    ...(deck.isDraft !== false ? ["Draft decks cannot be used for gameplay. Save this deck as complete first."] : []),
    ...validateDeck(deck),
  ];
}

import type { Deck } from "./deck.js";

export interface SavedDeck extends Deck {
  // Missing status in older clients is treated as a draft.
  isDraft?: boolean;
  slot: number;
  createdAt: string;
}

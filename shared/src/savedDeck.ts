import type { Deck } from "./deck.js";

export interface SavedDeck extends Deck {
  slot: number;
  createdAt: string;
}

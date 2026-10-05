// index of all our cards that can easily be grabbed/read
// Author: Jonathan Pratt

import type { Card } from "../card.js";
// cards list here


export const cards: Card[] = []; // hmm. revisit when scraping cards and figure out more

export const cardsById: Record<string, Card> = Object.fromEntries(
  cards.map((card) => [card.id, card]),
);
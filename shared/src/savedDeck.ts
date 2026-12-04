import { validateDeck, type Deck } from "./deck.js";
import { cardsById, isCardPlayable } from "./cards/index.js";

export interface DeckVersion extends Deck {
  isDraft: boolean;
  savedAt: string;
  archivedAt: string;
}

export interface SavedDeck extends Deck {
  // Missing status in older clients is treated as a draft.
  isDraft?: boolean;
  isFavorite?: boolean;
  isArchived?: boolean;
  slot: number;
  createdAt: string;
}

type DeckContents = Pick<SavedDeck, "cards" | "apCardIds" | "isDraft" | "isArchived">;

export function getDeckStatus(deck: DeckContents): "Draft" | "Invalid" | "Not playable yet" | "Complete" {  
  if (deck.isDraft !== false) return "Draft";
  if (validateDeck(deck).length) return "Invalid";
  return getUnplayableCards(deck).length ? "Not playable yet" : "Complete";
}
// Cards in the deck whose abilities aren't programmed yet (imported cards), once each.
export function getUnplayableCards(deck: Pick<DeckContents, "cards" | "apCardIds">) {
  const ids = [...deck.cards.map((entry) => entry.cardId), ...deck.apCardIds];
  const unplayable = [...new Set(ids)].map((id) => cardsById[id]).filter((card) => card && !isCardPlayable(card));
  return unplayable;
}
function describeUnplayable(deck: Pick<DeckContents, "cards" | "apCardIds">): string[] {
  const unplayable = getUnplayableCards(deck);
  if (unplayable.length === 0) return [];
  const names = unplayable.slice(0, 3).map((card) => `${card.name} (${card.id})`).join(", ");
  const more = unplayable.length > 3 ? ` and ${unplayable.length - 3} more` : "";
  return [`These cards can't be played in Deckism yet because their abilities aren't programmed: ${names}${more}.`];
}

export function getPlayableDeckErrors(deck: DeckContents): string[] {
  return [
    ...(deck.isArchived ? ["Archived decks cannot be used for gameplay. Restore this deck first."] : []),
    ...(deck.isDraft !== false ? ["Draft decks cannot be used for gameplay. Save this deck as complete first."] : []),
    ...validateDeck(deck),
    ...describeUnplayable(deck),
  ];
}

import { jjkBlueSukunaStarterDeck } from "../../shared/src/starterDecks/jjkBlueSukunaStarterDeck.ts";
import { getPlayableDeckErrors } from "../../shared/src/savedDeck.ts";

// Keep only IDs in the selection; always reload owned contents before starting play.
export function createGameDeckService(deckService) {
  const selections = new Map();
  async function inspectDeck(userId, deckId) {
    if (!deckId) throw Object.assign(new Error("Select a complete deck before playing."), { status: 400 });
    return deckId === jjkBlueSukunaStarterDeck.id
      ? structuredClone(jjkBlueSukunaStarterDeck)
      : await deckService.getDeck(userId, deckId);
  }
  async function loadDeck(userId, deckId) {
    const deck = await inspectDeck(userId, deckId);
    const errors = getPlayableDeckErrors(deck);
    if (errors.length) throw Object.assign(new Error(`Deck ${deck.name} cannot be played: ${errors.join(" ")}`), { status: 400 });
    return deck;
  }
  return {
    inspectDeck,
    selectedId(userId) { return selections.get(userId) ?? null; },
    async select(userId, deckId) {
      const deck = await loadDeck(userId, deckId);
      selections.set(userId, deck.id);
      return deck.id;
    },
    loadPlayerDeck(userId) { return loadDeck(userId, selections.get(userId)); },
  };
}

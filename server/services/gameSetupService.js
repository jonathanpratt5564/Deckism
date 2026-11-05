import { createGame, startGame } from "../../engine/src/game.ts";
import { createCardInstances } from "../../shared/src/deck.ts";
import { getPlayableDeckErrors } from "../../shared/src/savedDeck.ts";

export function createInitialGame(players) {
  const [player1, player2] = players;
  if (!player1 || !player2) {
    throw new Error("A game requires two players.");
  }

  for (const player of players) {
    if (!player.deck) throw new Error("Select a complete deck before playing.");
    const errors = getPlayableDeckErrors(player.deck);
    if (errors.length) throw new Error(`${player.username}'s deck cannot be played: ${errors.join(" ")}`);
  }
  const game = createGame(
    createCardInstances(player1.deck),
    createCardInstances(player2.deck),
  );

  //Start only the engine's implemented opening setup. Later setup decisions
  //(first-player choice, mulligans, and life draw) need server action handlers.
  startGame(game);
  return game;
}

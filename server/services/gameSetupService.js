import { createGame, startGame } from "../../engine/src/game.ts";
import { createCardInstances } from "../../shared/src/deck.ts";
import { jjkBlueSukunaStarterDeck } from "../../shared/src/starterDecks/jjkBlueSukunaStarterDeck.ts";

//This is temporary until the server has a trusted saved-deck source for each player
//Should be implemented after deck builder is done
export function createInitialGame(players) {
  const [player1, player2] = players;
  if (!player1 || !player2) {
    throw new Error("A game requires two players.");
  }

  const game = createGame(
    createCardInstances(jjkBlueSukunaStarterDeck),
    createCardInstances(jjkBlueSukunaStarterDeck),
  );

  //Start only the engine's implemented opening setup. Later setup decisions
  //(first-player choice, mulligans, and life draw) need server action handlers.
  startGame(game);
  return game;
}

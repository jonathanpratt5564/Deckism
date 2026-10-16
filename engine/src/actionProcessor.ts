import {
    activateAbility,
    resumeAbilityResolution,
    refreshContinuousEffects,
    resolveEndOfMain,
    queueEndTurnDiscard,
    beginCombat,
    evaluateCondition,
} from "./effectResolver";
import type { GameState } from "../../shared/src/gameTypes.js";
import type { MatchAction } from "../../shared/src/match.js";
import {
  resolveFirstPlayer,
  resolveMulligan,
  resolveOpeningLifeDraw,
} from "./game.js";
import {
  ap,
  draw,
  endTurn,
  move,
  play,
  startTurn,
  attack,
  raid,
} from "./gameActions.js";
import { nextPhase } from "./phases.js";

//File created by Anthony to bridge communication between the 3 systems.
//processGameAction receives the current game state, the player’s internal seat, and their requested action
//It checks whether that player can make this decision, then calls the engine’s existing resolveFirstPlayer function
//It returns success with the updated state, or failure with a reason
//The match service commits the state only on success
//Abilities pause the action flow until the designated chooser answers.

//The server maps each authenticated user to one of these internal engine seats.
export type EnginePlayerId = "player1" | "player2";

//Use the shared action type so client, server, and engine agree on the request shape.
export type GameAction = MatchAction;

//A successful result contains the state to commit; a failure includes a reason.
//Only public messages belong in events; private cards stay in player-specific projections.
export type GameActionResult =
  | { ok: true; gameState: GameState; events: string[] }
  | { ok: false; gameState: GameState; error: string; events: string[] };

//Main entry point for a requested game action.
//The match service passes a cloned state and commits it only when this function returns true.
export function processGameAction(
  gameState: GameState,
  playerId: EnginePlayerId,
  action: GameAction,
): GameActionResult {
    try {
        if (gameState.gamePhase === "gameOver") throw new Error("This game has ended.");
        refreshContinuousEffects(gameState);
        if (action?.type === "resolveEffect") {
            const discardedIds = action.choice?.targetInstanceIds;
            resumeAbilityResolution(gameState, playerId, action.choice);
            if (gameState.effects?.advanceAfterEffects && !gameState.effects.pending) {
                delete gameState.effects.advanceAfterEffects;
                if (gameState.gamePhase.startsWith("end")) {
                    endTurn(gameState[playerId], gameState, discardedIds);
                }
                nextPhase(gameState);
                if (
                    gameState.gamePhase === "drawFirstPlayer" ||
                    gameState.gamePhase === "drawSecondPlayer"
                ) {
                    startTurn(gameState, gameState[gameState.activePlayer]);
                    nextPhase(gameState);
                }
            }
            return { ok: true, gameState, events: [] };
        }
        if (gameState.effects?.pending)
            return {
                ok: false,
                gameState,
                error: "Resolve the pending ability first.",
                events: [],
            };
        if (action?.type === "activateAbility") {
            const source = [
                ...gameState[playerId].frontLine,
                ...gameState[playerId].energyLine,
            ].find((card) => card.instanceId === action.instanceId);
            if (!source) throw new Error("Choose one of your cards in the area.");
            activateAbility(gameState, playerId, source, action.abilityIndex);
            return { ok: true, gameState, events: [] };
        }
        if (action?.type === "attack") {
            if (gameState.activePlayer !== playerId || !gameState.gamePhase.startsWith("attack"))
                throw new Error("You can only attack during your attack phase.");
            const source = gameState[playerId].frontLine.find(
                (card) => card.instanceId === action.instanceId,
            );
            if (!source || source.card.type !== "Character")
                throw new Error("Choose a front line character.");
            if (!source.active || source.cannotAttack)
                throw new Error("This character cannot attack.");
            beginCombat(gameState, playerId, source, action.targetInstanceId);
            attack(source, { game: gameState, controllerId: playerId });
            return { ok: true, gameState, events: [`${source.card.name} declared an attack.`] };
        }
    } catch (error) {
        return {
            ok: false,
            gameState,
            error: error instanceof Error ? error.message : "Unable to resolve ability.",
            events: [],
        };
    }
    if (gameState.effects?.pending)
      return {
        ok: false,
        gameState,
        error: "Resolve the pending ability first.",
        events: [],
      };
    if (action?.type === "activateAbility") {
      const source = [
        ...gameState[playerId].frontLine,
        ...gameState[playerId].energyLine,
      ].find((card) => card.instanceId === action.instanceId);
      if (!source) throw new Error("Choose one of your cards in the area.");
      activateAbility(gameState, playerId, source, action.abilityIndex);
      return { ok: true, gameState, events: [] };
    }
    if (action?.type === "attack") {
      if (
        gameState.activePlayer !== playerId ||
        !gameState.gamePhase.startsWith("attack")
      )
        throw new Error("You can only attack during your attack phase.");
      const source = gameState[playerId].frontLine.find(
        (card) => card.instanceId === action.instanceId,
      );
      if (!source || source.card.type !== "Character")
        throw new Error("Choose a front line character.");
      if (!source.active || source.cannotAttack)
        throw new Error("This character cannot attack.");
      beginCombat(gameState, playerId, source, action.targetInstanceId);
      attack(source, { game: gameState, controllerId: playerId });
      return {
        ok: true,
        gameState,
        events: [`${source.card.name} declared an attack.`],
      };
    }
  } catch (error) {
    return {
      ok: false,
      gameState,
      error:
        error instanceof Error ? error.message : "Unable to resolve ability.",
      events: [],
    };
  }
  //Only the engine's active player may make the current decision.
  if (gameState.activePlayer !== playerId) {
    return {
      ok: false,
      gameState,
      error: "It is not your turn to make this decision.",
      events: [],
    };
  }

  //During setup, the deciding player chooses whether they want to go first.
  if (action?.type === "chooseFirstPlayer") {
    if (gameState.gamePhase !== "decideFirstPlayer") {
      return {
        ok: false,
        gameState,
        error: "The game is not waiting for a first-player decision.",
        events: [],
      };
    }
    if (typeof action.wantsFirst !== "boolean") {
      return {
        ok: false,
        gameState,
        error: "Choose whether you want to go first.",
        events: [],
      };
    }

    try {
      //Reuse the existing engine function to set turn order and configure opening APs.
      return {
        ok: true,
        gameState: resolveFirstPlayer(gameState, action.wantsFirst),
        events: [],
      };
    } catch (error) {
      //The caller discards the candidate state when the result is unsuccessful.
      return {
        ok: false,
        gameState,
        error:
          error instanceof Error
            ? error.message
            : "The engine could not resolve this action.",
        events: [],
      };
    }
  }

  //The first and second players mulligan in sequence; the engine advances the phase.
  if (action?.type === "mulligan") {
    if (
      gameState.gamePhase !== "mulliganFirstPlayer" &&
      gameState.gamePhase !== "mulliganSecondPlayer"
    ) {
      return {
        ok: false,
        gameState,
        error: "The game is not waiting for a mulligan decision.",
        events: [],
      };
    }
    if (typeof action.wantsMulligan !== "boolean") {
      return {
        ok: false,
        gameState,
        error: "Choose whether to mulligan your hand.",
        events: [],
      };
    }

    try {
      let updatedGame = resolveMulligan(gameState, action.wantsMulligan);
      let openingSetupCompleted = false;
      // Once the second decision is made, complete the remaining automatic setup through the engine.
      if (updatedGame.gamePhase === "drawLifeFirstPlayer") {
        updatedGame = resolveOpeningLifeDraw(updatedGame);
        // Use the existing engine draw-phase flow to begin the first regular turn.
        startTurn(updatedGame, updatedGame[updatedGame.activePlayer], {
          drawCard: false,
        });
        nextPhase(updatedGame);
        openingSetupCompleted = true;
      }

      return {
        ok: true,
        gameState: updatedGame,
        events: openingSetupCompleted
          ? [
              "Opening life cards were dealt.",
              "The first player's turn has started.",
            ]
          : [],
      };
    } catch (error) {
      return {
        ok: false,
        gameState,
        error:
          error instanceof Error
            ? error.message
            : "The engine could not resolve this action.",
        events: [],
      };
    }
  }
  // AP Draw: right after your draw phase, rest 1 AP to draw 1 more card (once per turn).
  if (action?.type === "apDraw") {
    const player = gameState[playerId];
    const hasActiveAp = player.ap.some((card) => card.faceUp && card.active);
    if (gameState.activePlayer !== playerId || !gameState.apDrawAvailable)
      return {
        ok: false,
        gameState,
        error: "You can only AP Draw right after your draw phase.",
        events: [],
      };
    if (!hasActiveAp)
      return {
        ok: false,
        gameState,
        error: "You need 1 active AP to AP Draw.",
        events: [],
      };
    if (player.deck.length === 0)
      return { ok: false, gameState, error: "Your deck is empty.", events: [] };
    ap(player, -1);
    draw(player, 1);
    delete gameState.apDrawAvailable;
    return { ok: true, gameState, events: ["Paid 1 AP to draw 1 extra card."] };
  }

  // Move one of the active player's energy-line characters to an open front-line slot.
  if (action?.type === "moveToFront") {
    const phaseOwner =
      playerId === gameState.firstPlayer ? "FirstPlayer" : "SecondPlayer";
    if (gameState.gamePhase !== `move${phaseOwner}`) {
      return {
        ok: false,
        gameState,
        error: "Characters can only move during your move phase.",
        events: [],
      };
    }
    if (
      typeof action.instanceId !== "string" ||
      action.instanceId.length === 0
    ) {
      return {
        ok: false,
        gameState,
        error: "Choose a character to move.",
        events: [],
      };
    }

    const player = gameState[playerId];
    const card = player.energyLine.find(
      (entry) => entry.instanceId === action.instanceId,
    );
    if (!card || card.card.type !== "Character") {
      return {
        ok: false,
        gameState,
        error: "That character is not in your energy line.",
        events: [],
      };
    }
    if (player.frontLine.length >= 4) {
      return {
        ok: false,
        gameState,
        error: "Your front line is full.",
        events: [],
      };
    }

    try {
      move(card, player.energyLine, player.frontLine, "top");
      return {
        ok: true,
        gameState,
        events: [
          `${card.card.name} moved from the energy line to the front line.`,
        ],
      };
    } catch (error) {
      return {
        ok: false,
        gameState,
        error:
          error instanceof Error
            ? error.message
            : "The engine could not move this character.",
        events: [],
      };
    }
  }

  // Play a card from hand, paying its current AP and energy requirements.
  if (action?.type === "playCharacter" || action?.type === "playCard") {
    const phaseOwner =
      playerId === gameState.firstPlayer ? "FirstPlayer" : "SecondPlayer";
    if (gameState.gamePhase !== `main${phaseOwner}`) {
      return {
        ok: false,
        gameState,
        error: "Characters can only be played during your main phase.",
        events: [],
      };
    }
    if (
      action.type === "playCharacter" &&
      action.line !== "frontLine" &&
      action.line !== "energyLine"
    ) {
      return {
        ok: false,
        gameState,
        error: "Choose a valid line for this character.",
        events: [],
      };
    }
    if (
      typeof action.instanceId !== "string" ||
      action.instanceId.length === 0
    ) {
      return {
        ok: false,
        gameState,
        error: "Choose a character to play.",
        events: [],
      };
    }

    const player = gameState[playerId];
    const card = player.hand.find(
      (entry) => entry.instanceId === action.instanceId,
    );
    if (
      !card ||
      (action.type === "playCharacter" && card.card.type !== "Character") ||
      card.card.type === "AP"
    ) {
      return {
        ok: false,
        gameState,
        error: "That card is not in your hand or cannot be played.",
        events: [],
      };
    }
    if (
      card.card.playCondition &&
      !evaluateCondition(card.card.playCondition, {
        game: gameState,
        source: card,
        controllerId: playerId,
      })
    ) {
      return {
        ok: false,
        gameState,
        error: "This card's play condition is not met.",
        events: [],
      };
    }
    const target =
      action.type === "playCard" && action.raidTargetId
        ? [...player.frontLine, ...player.energyLine].find(
            (card) => card.instanceId === action.raidTargetId,
          )
        : undefined;
    if (
      action.type === "playCard" &&
      action.raidTargetId &&
      (!target || !card.card.raid || target.card.name !== card.card.raidTarget)
    )
      return {
        ok: false,
        gameState,
        error: "Invalid raid target.",
        events: [],
      };
    const selectedLine =
      card.card.type === "Field" ? "energyLine" : action.line;
    const destination =
      card.card.type === "Event"
        ? player.event
        : selectedLine === "frontLine"
          ? player.frontLine
          : selectedLine === "energyLine"
            ? player.energyLine
            : target?.location;
    if (!destination)
      return { ok: false, gameState, error: "Choose a line.", events: [] };
    if (!target && destination !== player.event && destination.length >= 4)
      return { ok: false, gameState, error: "That line is full.", events: [] };
    const activeAp = player.ap.filter(
      (entry) => entry.faceUp && entry.active,
    ).length;
    const availableEnergy = player.energyLine.reduce(
      (total, entry) => total + entry.energyGeneration,
      0,
    );
    if (activeAp < card.apCost) {
      return {
        ok: false,
        gameState,
        error: "You do not have enough active AP to play this character.",
        events: [],
      };
    }
    if (availableEnergy < card.energyRequired) {
      return {
        ok: false,
        gameState,
        error: "You do not have enough energy to play this character.",
        events: [],
      };
    }

    try {
      const previousPhase = gameState.gamePhase;
      let drawPhaseResolved = false;
      if (previousPhase.startsWith("end")) {
        if (gameState[playerId].hand.length > 8) {
          queueEndTurnDiscard(gameState, playerId);
          if (gameState.effects?.pending) {
            gameState.effects.advanceAfterEffects = true;
            return { ok: true, gameState, events: [] };
          }
        }
        endTurn(gameState[playerId], gameState);
      }
      if (previousPhase.startsWith("main")) {
        resolveEndOfMain(gameState);
        if (gameState.effects?.pending) {
          gameState.effects.advanceAfterEffects = true;
          return { ok: true, gameState, events: [] };
        }
      }
      nextPhase(gameState);
      try {
       ap(player, -card.apCost);
       if (target) raid(gameState, playerId, card, target);
      else
        play(card, player.hand, destination, false, {
        game: gameState,
        controllerId: playerId,
        });
      return {
        ok: true,
        gameState,
        events: [
          `${card.card.name} was played${card.card.type === "Event" ? "." : ` to the ${destination === player.frontLine ? "front line" : "energy line"}.`}`,
        ],
      };
    } catch (error) {
      return {
        ok: false,
        gameState,
        error:
          error instanceof Error
            ? error.message
            : "The engine could not play this character.",
        events: [],
      };
    }
  }

  // Let the active player pass the current regular phase using the engine's phase flow.
  if (action?.type === "advancePhase") {
    const phaseOwner =
      playerId === gameState.firstPlayer ? "FirstPlayer" : "SecondPlayer";
    const canAdvance = ["move", "main", "attack", "end"].some(
      (phase) => gameState.gamePhase === `${phase}${phaseOwner}`,
    );
    if (!canAdvance) {
      return {
        ok: false,
        gameState,
        error: "The current phase cannot be advanced by this action.",
        events: [],
      };
    }

    try {
      const previousPhase = gameState.gamePhase;
      let drawPhaseResolved = false;
      // AP Draw is only offered in the first phase after drawing; leaving it ends the chance.
      +delete gameState.apDrawAvailable;
      if (previousPhase.startsWith("end")) {
        endTurn(gameState[playerId], gameState);
      }
      if (previousPhase.startsWith("main")) {
        resolveEndOfMain(gameState);
        if (gameState.effects?.pending) {
          gameState.effects.advanceAfterEffects = true;
          return { ok: true, gameState, events: [] };
        }
      }
      nextPhase(gameState);

      // Draw phases are automatic: resolve the draw, then enter move or main phase.
      if (
        gameState.gamePhase === "drawFirstPlayer" ||
        gameState.gamePhase === "drawSecondPlayer"
      ) {
        const drawer = gameState[gameState.activePlayer];
        const handBefore = drawer.hand.length;
        startTurn(gameState, drawer);
        // Only offer AP Draw if a card was actually drawn (not on the very first turn).
        if (drawer.hand.length > handBefore) gameState.apDrawAvailable = true;
        drawPhaseResolved = true;
        nextPhase(gameState);
      }

      return {
        ok: true,
        gameState,
        events: [
          ...(drawPhaseResolved ? ["Draw phase resolved."] : []),
          `Advanced from ${previousPhase} to ${gameState.gamePhase}.`,
        ],
      };
    } catch (error) {
      return {
        ok: false,
        gameState,
        error:
          error instanceof Error
            ? error.message
            : "The engine could not advance this phase.",
        events: [],
      };
    }
  }

  //Reject action kinds until the corresponding engine operation is implemented.
  return {
    ok: false,
    gameState,
    error: "This action is not supported by the game engine yet.",
    events: [],
  };
}

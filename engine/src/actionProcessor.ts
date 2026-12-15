import {
  totalEnergy, hasName, queueTriggeredAbilities, resolveAbilityQueue, playPrice, activateAbility,
  canRaidTarget,
  recordExtraDraw,
  resumeAbilityResolution,
  refreshContinuousEffects,
  resolveEndOfMain,
  resolveEndOfPhaseStart,
  queueEndTurnDiscard, queuePhaseMove,
  beginCombat,
  evaluateCondition,
  runtime,
} from "./effectResolver";
import { canPlaceOnFrontLine, canMoveInPhase, frontLineCapacity } from "./boardRules";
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
  play,
  startTurn,
  gameOver,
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

function resolveTurnDraw(game: GameState): boolean {
  if (game.gamePhase !== "drawFirstPlayer" && game.gamePhase !== "drawSecondPlayer") return false;
  const player = game[game.activePlayer];
  // An empty deck loses only when the required start-phase draw fails.
  if (!player.deck.length && game.turn > 1) {
    gameOver(game, game.activePlayer === "player1" ? "player2" : "player1");
    return false;
  }
  const handSize = player.hand.length;
  startTurn(game, player);
  for (const card of [...player.frontLine, ...player.energyLine])
    queueTriggeredAbilities(game, game.activePlayer, card, "turnStart");
  resolveAbilityQueue(game);
  const canApDraw =
    player.hand.length > handSize &&
    player.ap.some((card) => card.faceUp && card.active) &&
    player.deck.length > 0;
  if (canApDraw) {
    game.apDrawAvailable = true;
  } else if (game.effects?.pending) {
    game.effects.advanceAfterEffects = true;
  } else {
    nextPhase(game);
  }
  return true;
}

function resolveStartOfEndPhase(game: GameState): void {
  if (!game.gamePhase.startsWith("end")) return;
  const playerId = game.activePlayer;
  // Also clears heldThroughAttack when main -> end skips an empty attack phase.
  for (const card of [...game[playerId].frontLine, ...game[playerId].energyLine])
    delete card.heldThroughAttack;
  resolveEndOfPhaseStart(game);
  if (game.effects?.pending) return;
  for (const card of [...game[playerId].frontLine, ...game[playerId].energyLine])
    queueTriggeredAbilities(game, playerId, card, "endPhaseStart");
  for (const card of game[playerId].hand)
    queueTriggeredAbilities(game, playerId, card, "endPhaseStart");
  resolveAbilityQueue(game);
}

function resolveStartOfAttackPhase(game: GameState): void {
  if (!game.gamePhase.startsWith("attack")) return;
  const playerId = game.activePlayer;
  for (const card of [...game[playerId].frontLine, ...game[playerId].energyLine, ...game[playerId].hand])
    queueTriggeredAbilities(game, playerId, card, "attackPhaseStart");
  resolveAbilityQueue(game);
}

//Main entry point for a requested game action.
//The match service passes a cloned state and commits it only when this function returns true.
export function processGameAction(
  gameState: GameState,
  playerId: EnginePlayerId,
  action: GameAction,
): GameActionResult {
  try {
    if (gameState.gamePhase === "gameOver")
      throw new Error("This game has ended.");
    delete gameState.effects?.lifeReveals;
    refreshContinuousEffects(gameState);
    if (action?.type === "resolveEffect") {
      let drawPhaseResolved = false;
      const discardedIds = action.choice?.targetInstanceIds;
      resumeAbilityResolution(gameState, playerId, action.choice);
      if (
        gameState.effects?.advanceAfterEffects &&
        !gameState.effects.pending
      ) {
        delete gameState.effects.advanceAfterEffects;
        if (gameState.gamePhase.startsWith("end")) {
          endTurn(gameState[playerId], gameState, discardedIds);
        }
        nextPhase(gameState);
        resolveStartOfAttackPhase(gameState);
        resolveStartOfEndPhase(gameState);
        drawPhaseResolved = resolveTurnDraw(gameState);
      }
      return { ok: true, gameState, events: drawPhaseResolved ? ["Draw phase resolved."] : [] };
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
        ...gameState[playerId].sideline,
        ...gameState[playerId].hand,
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
      const source = [...gameState[playerId].frontLine, ...gameState[playerId].energyLine].find(
        (card) => card.instanceId === action.instanceId,
      );
      if (!source || source.card.type !== "Character")
        throw new Error("Choose a character on your field.");
      if (!gameState[playerId].frontLine.includes(source) && !source.effectiveKeywords?.attackFromEnergy)
        throw new Error("This character cannot attack from the energy line.");
      if (!source.active || source.cannotAttack)
        throw new Error("This character cannot attack.");
      if (runtime(gameState).attackRestrictions?.some(
        restriction => restriction.playerId === playerId &&
          restriction.turn === gameState.turn &&
          !restriction.names.some(name => hasName(source, name)),
      ))
        throw new Error("This character cannot attack this turn.");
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
    const freeExtraDraw = player.frontLine.some(card => card.card.providesFreeExtraDraw);
    const drawPhase = playerId === gameState.firstPlayer ? "drawFirstPlayer" : "drawSecondPlayer";
    if (gameState.activePlayer !== playerId || gameState.gamePhase !== drawPhase || !gameState.apDrawAvailable)
      return {
        ok: false,
        gameState,
        error: "You can only AP Draw during your draw phase.",
        events: [],
      };
    if (!hasActiveAp && !freeExtraDraw)
      return {
        ok: false,
        gameState,
        error: "You need 1 active AP to AP Draw.",
        events: [],
      };
    if (player.deck.length === 0)
      return { ok: false, gameState, error: "Your deck is empty.", events: [] };
    if (!freeExtraDraw) ap(player, -1);
    draw(player, 1);
    recordExtraDraw(gameState, playerId);
    delete gameState.apDrawAvailable;
    nextPhase(gameState); // draw phase is done: go on to move or main phase
    return {
      ok: true,
      gameState,
      events: [
        freeExtraDraw ? "Performed a free extra draw." : "Paid 1 AP to draw 1 extra card.",
        `Advanced to ${gameState.gamePhase}.`,
      ],
    };
  }

  // Move one of the active player's energy-line characters to an open front-line slot.
  if (action?.type === "moveToFront" || action?.type === "moveToEnergy") {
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
    const backward = action.type === "moveToEnergy";
    if (!backward && gameState.effects?.restrictedMoves?.some(
      restriction =>
        restriction.playerId === playerId &&
        restriction.turn === gameState.turn &&
        restriction.direction === "toFront",
    )) {
      return {
        ok: false,
        gameState,
        error: "You cannot move characters from your energy line to your front line this turn.",
        events: [],
      };
    }
    const origin = backward ? player.frontLine : player.energyLine;
    const card = origin.find(entry => entry.instanceId === action.instanceId);
    if (!card || !canMoveInPhase(gameState, playerId, card)) {
      return {
        ok: false, gameState,
        error: backward ? "Choose a front-line character with Step." : "That character is not in your energy line.",
        events: [],
      };
    }
    try {
      queuePhaseMove(gameState, playerId, card);
      return {
        ok: true,
        gameState,
        events: [
          gameState.effects?.pending ? "Choose how to move." : `${card.card.name} moved to the ${backward ? "energy" : "front"} line.`,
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
      (!target || !canRaidTarget(gameState, playerId, card, target))
    )
      return {
        ok: false,
        gameState,
        error: "Invalid raid target.",
        events: [],
      };
    const selectedLine =
      card.card.type === "Field" ? "energyLine" : action.line;
    if (selectedLine === "frontLine" && card.card.cannotPlayToFrontLine)
      return {
        ok: false,
        gameState,
        error: "This card cannot be played onto the front line.",
        events: [],
      };
    if (selectedLine === "energyLine" && card.card.cannotPlayToEnergyLine)
      return {
        ok: false,
        gameState,
        error: "This card cannot be played onto the energy line.",
        events: [],
      };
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
    if (!target && destination === player.frontLine && frontLineCapacity(player, card) <= 0)
      return { ok: false, gameState, error: "Your front line cannot hold any characters.", events: [] };
    if (
      !target &&
      destination === player.frontLine &&
      card.card.minSidelineForFrontLine !== undefined &&
      !card.baseAbilitiesLostUntil &&
      player.sideline.length < card.card.minSidelineForFrontLine
    )
      return { ok: false, gameState, error: "Your sideline does not meet this card's front line requirement.", events: [] };
    const activeAp = player.ap.filter(
      (entry) => entry.faceUp && entry.active,
    ).length;
    const availableEnergy = totalEnergy(player);
    if (gameState.effects?.handLock?.[playerId] === gameState.turn || (!target && card.card.raidOnly))
      return { ok: false, gameState, error: "This card cannot be played this way.", events: [] };
    const price = playPrice(gameState, playerId, card, !!target, target);
    if (activeAp < price.ap) {
      return {
        ok: false,
        gameState,
        error: "You do not have enough active AP to play this character.",
        events: [],
      };
    }
    if (availableEnergy < price.energy) {
      return {
        ok: false,
        gameState,
        error: "You do not have enough energy to play this character.",
        events: [],
      };
    }

    try {
      ap(player, -price.ap);
      if (card.card.traits?.includes("Specified Slot") && gameState.effects?.nextSpecifiedSlotDiscount?.[playerId] === gameState.turn)
        delete gameState.effects.nextSpecifiedSlotDiscount[playerId];
      if (!hasName(card, "Satoru Gojo") && gameState.effects?.nextNonGojoDiscount) delete gameState.effects.nextNonGojoDiscount[playerId];
      if (card.card.name === "Ken Kaneki" && (card.card.baseEnergyRequired ?? 0) >= 5 && gameState.effects?.nextKenDiscount)
        delete gameState.effects.nextKenDiscount[playerId];
      if (card.card.faceDownTargetDiscount) card.requiresFaceDownTarget = availableEnergy < card.energyRequired;
      if (target) raid(gameState, playerId, card, target);
      else if (
        card.card.type !== "Event" &&
        (selectedLine === "frontLine"
          ? !canPlaceOnFrontLine(player, card)
          : selectedLine === "energyLine"
            ? player.energyLine.length >= 4
            : false) &&
        selectedLine
      ) {
        runtime(gameState).queue.push({
          sourceInstanceId: card.instanceId,
          controllerId: playerId,
          abilityIndex: -1,
          ability: {},
          steps: [
            { do: "clearSlot", line: selectedLine, enteringId: card.instanceId },
            { do: "playClearedHandCard", line: selectedLine },
          ],
          selected: [],
          saved: {},
          did: false,
        });
        resolveAbilityQueue(gameState);
        return {
          ok: true,
          gameState,
          events: [
            `Choose a card on your ${selectedLine === "frontLine" ? "front line" : "energy line"} to move to removal for ${card.card.name}.`,
          ],
        };
      } else
        play(card, player.hand, destination, false, {
          game: gameState,
          controllerId: playerId,
        });
      const eventText = /[a-z]/i.test(card.card.abilityText ?? "")
        ? card.card.abilityText
        : "";
      const playedEvent =
        card.card.type === "Event"
          ? `Event played: ${card.card.name}${eventText ? ` - ${eventText}` : "."}`
          : `${card.card.name} was played to the ${destination === player.frontLine ? "front line" : "energy line"}.`;
      return {
        ok: true,
        gameState,
        events: [playedEvent],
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
    const canAdvance = ["draw", "move", "main", "attack", "end"].some(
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
      // Passing the draw phase gives up the option to spend AP on an extra card.
      delete gameState.apDrawAvailable;
      if (previousPhase.startsWith("end")) {
        if (gameState[playerId].hand.length > (gameState[playerId].maxHandSize ?? 8)) {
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
      if (previousPhase.startsWith("attack")) {
        const defender = playerId === "player1" ? "player2" : "player1";
        for(const card of [...gameState[playerId].frontLine,...gameState[playerId].energyLine])
          delete card.heldThroughAttack;
        for (const card of [...gameState[defender].frontLine, ...gameState[defender].energyLine])
          queueTriggeredAbilities(gameState, defender, card, "opponentAttackEnd");
        for (const seat of [playerId, defender] as const) {
          for (const card of [...gameState[seat].frontLine, ...gameState[seat].energyLine, ...gameState[seat].event])
            queueTriggeredAbilities(gameState, seat, card, "attackPhaseEnd");
        }
        const scheduled = (gameState.effects?.attackPhaseEndSteps ?? []).filter((s) => s.turn === gameState.turn);
        if (scheduled.length && gameState.effects) {
          gameState.effects.attackPhaseEndSteps = (gameState.effects.attackPhaseEndSteps ?? []).filter((s) => s.turn !== gameState.turn);
          for (const entry of scheduled)
            gameState.effects.queue.push({ sourceInstanceId: entry.sourceId, controllerId: entry.controllerId, abilityIndex: -1, ability: {}, steps: [...entry.steps], selected: [], saved: {}, did: false });
        }
        resolveAbilityQueue(gameState);
        if (gameState.effects?.pending) {
          gameState.effects.advanceAfterEffects = true;
          return { ok: true, gameState, events: [] };
        }
      }
      nextPhase(gameState);
      resolveStartOfAttackPhase(gameState);

      if (gameState.gamePhase.startsWith("end") && !previousPhase.startsWith("end")) {
        resolveStartOfEndPhase(gameState);
        if (gameState.effects?.pending) {
          return { ok: true, gameState, events: [] };
        }
      }

      const drawPhaseResolved = resolveTurnDraw(gameState);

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

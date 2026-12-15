import { totalEnergy, getArmedEffects } from "../../engine/src/effectResolver.ts";
import { isStarterDeckId } from "../../shared/src/starterDecks/index.ts";
import { getLegalGameActions } from "../../engine/src/legalActions.ts";
import { calculateMatchReward } from "./matchRewards.ts";
import { randomUUID } from "node:crypto";
import { getPlayableDeckErrors } from "../../shared/src/savedDeck.ts";

const MAX_PLAYERS = 2;
// A disconnected player gets 60 seconds to reconnect, then the regular
// 60-second timeout before auto-conceding (120 seconds total).
const DISCONNECT_GRACE_MS = 30 * 1000;
const PLAY_TIMER_MS = 60 * 1000;
const MAX_DISCONNECT_COUNT = 5;
// Ranked searches begin near a player's hidden MMR and widen their window over time.
const RANKED_INITIAL_RANGE = 100;
const RANKED_RANGE_STEP = 100;
const RANKED_RANGE_INTERVAL_MS = 5 * 1000;
const RANKED_MATCHMAKING_POLL_MS = 1000;
const DEFAULT_RANKED_RATING = 1000;

// Match-history deck columns reference saved deck UUIDs. Built-in decks have no row.
function savedDeckId(id) {
  return isStarterDeckId(id) ? null : (id ?? null);
}
// What the match summary shows about each deck. Saved with the result because
// the deck can be edited or deleted later, and the starter deck isn't stored.
function deckSnapshot(deck) {
  if (!deck || !Array.isArray(deck.cards)) return null;
  return {
    id: deck.id ?? null,
    name: deck.name ?? "Deck",
    cards: deck.cards.map(({ cardId, quantity }) => ({ cardId, quantity })),
    apCardIds: [...(deck.apCardIds ?? [])],
  };
}
// Counted while the match is played (see processPlayerAction).
function emptyPlayerStats() {
  return { cardsPlayed: 0, attacks: 0, abilitiesUsed: 0 };
}
// Each player's stats for the match summary: the counters above, plus what's
// left on their side of the board when the match ends.
function finalPlayerStats(match, participant) {
  const side = participant?.enginePlayerId
    ? match.gameState?.[participant.enginePlayerId]
    : null;
  return {
    ...emptyPlayerStats(),
    ...(participant?.stats ?? {}),
    lifeLeft: Array.isArray(side?.life) ? side.life.length : null,
    cardsOnField: side
      ? (side.frontLine?.length ?? 0) + (side.energyLine?.length ?? 0)
      : null,
  };
}

async function calculateAndStoreMatchRewards(
  match,
  winner,
  loser,
  wasConceded,
  awardMatchPoints,
) {
  const endingRound = match.gameState?.round ?? match.round ?? 0;
  match.rewards = new Map();
  await Promise.all(
    match.players.map(async (participant) => {
      const isWinner = participant.id === winner?.id;
      const reward = calculateMatchReward({
        mode: match.matchType,
        outcome: isWinner ? "victory" : "defeat",
        endingRound,
        wasConceded,
      });
      if (!awardMatchPoints) {
        match.rewards.set(participant.id, { ...reward, balance: null });
        return;
      }
      const { data, error } = await awardMatchPoints(
        match.id,
        participant.id,
        reward.points,
      );
      if (error) throw error;
      const saved = Array.isArray(data) ? data[0] : data;
      if (!saved || !Number.isInteger(saved.points_balance)) {
        throw new Error("The points award did not return the saved balance.");
      }
      match.rewards.set(participant.id, {
        ...reward,
        balance: saved.points_balance,
      });
    }),
  );
}

function createLogger(initialEntries = []) {
  const entries = initialEntries.map((entry, index) => ({
    id: entry.id ?? index + 1,
    turn: entry.turn ?? 0,
    text: entry.text ?? entry.message ?? "",
    message: entry.message ?? `Turn ${entry.turn ?? 0} - ${entry.text ?? ""}`,
  }));

  return {
    append(turn, text) {
      const entry = {
        id: entries.length + 1,
        turn,
        text,
        message: `Turn ${turn} - ${text}`,
      };
      entries.push(entry);
      return entry;
    },
    entries() {
      return entries.map((entry) => ({ ...entry }));
    },
  };
}

function labelCard(card) {
  if (!card?.cardId) return "";
  return card.cardName ? `${card.cardId} (${card.cardName})` : card.cardId;
}

function labelCards(cards = []) {
  return cards.map(labelCard).filter(Boolean).join(", ");
}

function formatPublicEvent(event) {
  switch (event.type) {
    case "turnStart":
      return `${event.player}'s turn begins.`;
    case "draw": {
      const count = Number(event.count ?? 1);
      return `${event.player} drew ${count === 1 ? "1 card" : `${count} cards`}.`;
    }
    case "play":
      return `${event.player} played ${labelCard(event.card)} to the ${event.lineName}.`;
    case "move":
      return `${event.player} moved ${labelCard(event.card)} to the ${event.lineName}.`;
    case "attack":
      return event.target
        ? `${event.player} attacked ${labelCard(event.target)} with ${labelCard(event.attacker)}.`
        : `${event.player} attacked with ${labelCard(event.attacker)}.`;
    case "damage":
      return `${event.player} took ${event.amount} damage.`;
    case "reveal":
      return `${event.player} revealed ${labelCards(event.cards)} from ${event.reason ?? "an effect"}.`;
    case "effect":
      return `${labelCard(event.card)} [${event.timing}]: ${event.effectText ?? "Effect resolved."}`;
    case "publicMove":
      return `${event.player} moved ${labelCard(event.card)} from ${event.from} to ${event.to}.`;
    default:
      return null;
  }
}

// Never expose hidden IDs (including instance IDs) to the opponent or spectators.
export function underView(stack, own = false) {
  const hidden = stack?.filter(card => !card.faceUp);
  if (!hidden?.length) return {};
  return {
    underCount: hidden.length,
    ...(own && { privateUnder: hidden.map(c => ({ instanceId: c.instanceId, cardId: c.card.id })) }),
  };
}

function toApView(cards) {
  return cards.map(({ card, faceUp, active }) => ({
    faceUp,
    active,
    ...(faceUp && { cardId: card.id }),
  }));
}
// The replay saved to match_results and served by /matches/:id/replay.
// Both places use this so the Replay page always gets the same shape.
function buildReplay(match) {
  return {
    entries: match.logEntries.slice(1).map((entry, index) => ({
      ...entry,
      snapshot: match.replaySnapshots?.[index + 1] ?? replaySnapshot(match),
    })),
    initial: match.replaySnapshots?.[0] ?? replaySnapshot(match),
  };
}

function replaySnapshot(match) {
  const game = match.gameState;
  if (!game) return null;
  const side = (id) => {
    const player = game[id];
    return {
      name:
        match.players.find((entry) => entry.enginePlayerId === id)?.username ??
        "Player",
      hand: [],
      handCount: player.hand.length,
      deckCount: player.deck.length,
      lifeCount: player.life.length,
      frontLine: player.frontLine.map((card) => ({
        ...underView(card.stackedInstances),
        instanceId: card.instanceId,
        cardId: card.card.id,
        bp: card.bp,
        gen: card.energyGeneration,
        active: card.active,
        apCost: card.apCost,
        energyRequired: card.energyRequired,
        keywords: card.effectiveKeywords,
        cannotAttack: card.cannotAttack,
      })),
      energyLine: player.energyLine.map((card) => ({
        ...underView(card.stackedInstances),
        instanceId: card.instanceId,
        cardId: card.card.id,
        bp: card.bp,
        gen: card.energyGeneration,
        active: card.active,
        apCost: card.apCost,
        energyRequired: card.energyRequired,
        keywords: card.effectiveKeywords,
        cannotAttack: card.cannotAttack,
      })),
      energyActive: totalEnergy(player, true),
      energyTotal: totalEnergy(player),
      ap: toApView(player.ap),
      sideline: player.sideline.map((card) => ({
        instanceId: card.instanceId,
        cardId: card.card.id,
      })),
      sidelineCount: player.sideline.length,
      removal: player.removal.map((card) => ({
        instanceId: card.instanceId,
        cardId: card.card.id,
      })),
      removalCount: player.removal.length,
    };
  };
  return {
    turn: game.turn,
    phase: game.gamePhase,
    yourTurn: false,
    matchType: match.matchType,
    sidelines: game.player1.sideline.length,
    discards: game.player1.removal.length,
    log: [],
    abilitiesUsed: [],
    you: side("player1"),
    opponent: side("player2"),
  };
}

export class MatchService {
  constructor(
    onMatchChanged,
    disconnectGraceMs = DISCONNECT_GRACE_MS,
    {
      createGameState = /** @type {typeof import("./gameSetupService.js").createInitialGame | null} */ (
        null
      ),
      processGameAction = /** @type {typeof import("../../engine/src/actionProcessor.ts").processGameAction | null} */ (
        null
      ),
      playTimerMs,
      maxDisconnectCount,
      awardMatchPoints = null,
      applyRankedResult = null,
      saveMatchResult = null,
      loadMatchReplay = null,
      loadPlayerDeck = null,
      loadRankedRating = null,
      onSearchFailed = null,
      loadReadyDeck = null,
      onReadyChanged = null,
    } = {},
  ) {
    this.matches = new Map();
    this.socketMatch = new Map();
    this.userMatch = new Map();
    // Keep public matchmaking isolated so players only meet within their selected mode.
    this.publicQueues = { casual: [], ranked: [] };
    this.queuedUser = new Map();
    this.startingUsers = new Set();
    this.pendingSearch = new Map();
    this.userReadyCheck = new Map();
    this.loadReadyDeck = loadReadyDeck;
    this.onReadyChanged = onReadyChanged;
    this.loadPlayerDeck = loadPlayerDeck;
    this.loadRankedRating = loadRankedRating;
    this.onSearchFailed = onSearchFailed;
    this.rankedQueueProcessing = false;
    // Recheck every second so a window expands as soon as each five-second step passes.
    this.rankedQueueTimer = this.loadRankedRating
      ? setInterval(
          () => void this.processRankedQueue(),
          RANKED_MATCHMAKING_POLL_MS,
        )
      : null;
    this.rankedQueueTimer?.unref?.();
    this.onMatchChanged = onMatchChanged;
    this.disconnectGraceMs = disconnectGraceMs;
    this.createGameState = createGameState;
    this.processGameAction = processGameAction;
    this.playTimerMs = playTimerMs ?? PLAY_TIMER_MS;
    this.maxDisconnectCount = maxDisconnectCount ?? MAX_DISCONNECT_COUNT;
    this.awardMatchPoints = awardMatchPoints;
    this.applyRankedResult = applyRankedResult;
    this.saveMatchResult = saveMatchResult;
    this.loadMatchReplay = loadMatchReplay;
  }

  getMatchState(match) {
    const logEntries = (match.logEntries ?? []).map((entry) => ({ ...entry }));
    return {
      id: match.id,
      matchId: match.id,
      status:
        match.status ??
        (match.players.length === MAX_PLAYERS ? "ready" : "waiting"),
      matchType: match.matchType ?? "private",
      tournamentCode: match.tournamentCode ?? null,
      turn: match.gameState?.turn ?? match.turn ?? 1,
      round: match.gameState?.round ?? match.round ?? 1,
      phase: match.gameState?.gamePhase ?? match.phase ?? "setup",
      players: match.players.map((player) => ({
        id: player.id,
        username: player.username,
        connected:
          player.socketIds.size > 0 ||
          Boolean(match.rematchSocketIds?.get(player.id)?.size),
        disconnectDeadlineAt: player.disconnectDeadlineAt ?? null,
        disconnectCount: player.disconnectCount ?? 0,
        noGracePeriod: this.isDisconnectTimerDisabled(player),
      })),
      rematchRequestedBy: [...(match.rematchRequests ?? [])],
      logEntries,
      log: logEntries.map((entry) => entry.message),
      result: match.result,
    };
  }

  appendLog(match, text, turn = match.gameState?.turn ?? match.turn ?? 1) {
    const logger = createLogger(match.logEntries);
    logger.append(turn, text);
    match.logEntries = logger.entries();
    match.replaySnapshots ??= [];
    match.replaySnapshots.push(replaySnapshot(match));
  }

  appendReplayableLog(
    match,
    text,
    turn = match.gameState?.turn ?? match.turn ?? 1,
  ) {
    const logger = createLogger(match.logEntries);
    logger.append(turn, text);
    match.logEntries = logger.entries();
    match.replaySnapshots ??= [];
    match.replaySnapshots.push(replaySnapshot(match));
  }

  getPlayerGameView(match, userId) {
    //Build player-specific projections
    const player = match.players.find((entry) => entry.id === userId);
    if (!player || !match.gameState) return null;

    const legalActions = getLegalGameActions(
      match.gameState,
      player.enginePlayerId,
    );
    const ownState = match.gameState[player.enginePlayerId];
    const opponentPlayerId =
      player.enginePlayerId === "player1" ? "player2" : "player1";
    const opponentState = match.gameState[opponentPlayerId];
    const opponent = match.players.find((entry) => entry.id !== player.id);
    const toBoardView = (cards, ownerId, own = false) =>
      cards.map((cardInstance) => {
        const {
          instanceId,
          stackedInstances,
          card,
          bp,
          energyGeneration,
          active,
          effectiveKeywords,
          cannotAttack,
          apCost,
          energyRequired,
        } = cardInstance;
        const armedEffects = getArmedEffects(
          match.gameState,
          ownerId,
          cardInstance,
        );
        const frozen = Boolean(
          cardInstance.frozen ||
          cardInstance.heldThroughAttack ||
          cardInstance.heldByFront?.length ||
          cardInstance.readyLockedBy?.length,
        );
        return {
          ...underView(stackedInstances, own),
          ...(armedEffects.length && { armedEffects }),
          ...(frozen && { frozen: true }),
          apCost,
          energyRequired,
          keywords: effectiveKeywords,
          cannotAttack,
          instanceId,
          cardId: card.id,
          bp,
          gen: energyGeneration,
          active,
        };
      });
    const energyTotals = (player) => ({ energyActive: totalEnergy(player, true), energyTotal: totalEnergy(player) });

    const pending = match.gameState.effects?.pending;
    let activeEffect;
    if (pending && pending.abilityIndex >= 0) {
      const publicZones = (state) => [
        ...state.frontLine,
        ...state.energyLine,
        ...state.event,
        ...state.sideline,
        ...state.removal,
      ];
      const ownZones = [...ownState.hand, ...ownState.life, ...publicZones(ownState)];
      const visibleCards =
        pending.choiceController === player.enginePlayerId
          ? [...ownZones, ...publicZones(opponentState)]
          : [...publicZones(ownState), ...publicZones(opponentState)];
      const sourceCard = visibleCards.find(
        (card) => card.instanceId === pending.sourceInstanceId,
      );
      activeEffect = {
        ...(sourceCard?.card?.id && { sourceCardId: sourceCard.card.id }),
        actor:
          pending.choiceController === player.enginePlayerId
            ? "you"
            : "opponent",
        message: pending.message ?? "Resolving ability",
      };
    }

    const combat = match.gameState.effects?.combat;
    let activeAttack;
    if (combat) {
      const attackerState = match.gameState[combat.controllerId];
      const defenderState = match.gameState[combat.defenderId];
      const attacker = [
        ...(attackerState?.frontLine ?? []),
        ...(attackerState?.energyLine ?? []),
      ].find((card) => card.instanceId === combat.attackerId);
      if (attacker) {
        const snipeTarget = combat.snipeTargetId
          ? (defenderState?.frontLine ?? []).find(
              (card) => card.instanceId === combat.snipeTargetId,
            )
          : undefined;
        activeAttack = {
          side:
            combat.controllerId === player.enginePlayerId ? "you" : "opponent",
          instanceId: attacker.instanceId,
          cardId: attacker.card.id,
          bp: attacker.bp,
          baseBp: attacker.card.baseBp ?? attacker.bp,
          keywords: attacker.effectiveKeywords,
          ...(snipeTarget?.card?.name && {
            snipeTargetName: snipeTarget.card.name,
          }),
        };
      }
    }

    return {
      // Only explicit public reveals cross seats. Never include private choice IDs.
      ...(match.gameState.effects?.pending?.publicReveal && {
        revealedUnder: match.gameState.effects.pending.revealedCards?.map(c => c.cardId),
      }),
      // The pending prompt can contain a private hand or looked-at deck cards.
      // Only the designated chooser receives it, including on reconnect.
      pendingEffect:
        match.gameState.effects?.pending?.choiceController ===
        player.enginePlayerId
          ? structuredClone(match.gameState.effects.pending)
          : undefined,
      activeEffect,
      activeAttack,
      waitingForEffect: !!match.gameState.effects?.pending,
      legalActions:
        match.status === "completed"
          ? { plays: [], moves: [], abilities: [], attacks: [] }
          : legalActions,
      availableAbilities:
        match.status === "completed" ? [] : legalActions.abilities,
      version: match.gameVersion,
      phase: match.gameState.gamePhase,
      turn: match.gameState.turn,
      yourTurn: match.gameState.activePlayer === player.enginePlayerId,
      turnDeadlineAt: match.playDeadlineAt ?? null,
      opponentDisconnectDeadlineAt: opponent?.disconnectDeadlineAt ?? null,
      canChooseFirstPlayer:
        match.gameState.gamePhase === "decideFirstPlayer" &&
        match.gameState.activePlayer === player.enginePlayerId,
      canMulligan:
        (match.gameState.gamePhase === "mulliganFirstPlayer" ||
          match.gameState.gamePhase === "mulliganSecondPlayer") &&
        match.gameState.activePlayer === player.enginePlayerId,
      reward: match.rewards?.get(player.id),
      rankedProgress: match.rankedProgress?.get(player.id),
      // Send the user's entire hand, but only public board cards for either player.
      you: {
        name: player.username,
        hand: ownState.hand.map(
          ({
            instanceId,
            card,
            bp,
            energyGeneration,
            active,
            apCost,
            energyRequired,
          }) => ({
            apCost,
            energyRequired,
            instanceId,
            cardId: card.id,
            bp,
            gen: energyGeneration,
            active,
          }),
        ),
        deckCount: ownState.deck.length,
        lifeCount: ownState.life.length,
        ap: toApView(ownState.ap),
        frontLine: toBoardView(ownState.frontLine, player.enginePlayerId, true),
        energyLine: toBoardView(ownState.energyLine, player.enginePlayerId, true),
        ...energyTotals(ownState),
        sideline: ownState.sideline.map((card) => ({
          instanceId: card.instanceId,
          cardId: card.card.id,
        })),
        sidelineCount: ownState.sideline.length,
        removal: ownState.removal.map((card) => ({
          instanceId: card.instanceId,
          cardId: card.card.id,
        })),
        removalCount: ownState.removal.length,
      },
      opponent: {
        name: opponent?.username ?? "Opponent",
        handCount: opponentState.hand.length,
        deckCount: opponentState.deck.length,
        lifeCount: opponentState.life.length,
        ap: toApView(opponentState.ap),
        frontLine: toBoardView(opponentState.frontLine, opponentPlayerId),
        energyLine: toBoardView(opponentState.energyLine, opponentPlayerId),
        ...energyTotals(opponentState),
        sideline: opponentState.sideline.map((card) => ({
          instanceId: card.instanceId,
          cardId: card.card.id,
        })),
        sidelineCount: opponentState.sideline.length,
        removal: opponentState.removal.map((card) => ({
          instanceId: card.instanceId,
          cardId: card.card.id,
        })),
        removalCount: opponentState.removal.length,
      },
    };
  }

  //Used to clean up info before sending
  publishChange(match, joinSocketIds = [], leaveSocketIds = [], events = [], lifeReveals = []) {
    this.onMatchChanged?.({
      match: this.getMatchState(match),
      joinSocketIds,
      leaveSocketIds,
      //Each connected account gets only the view created for that account above
      gameUpdates: match.players.flatMap((player) => {
        if (!player.socketIds.size || !match.gameState) return [];
        return [
          {
            matchId: match.id,
            socketIds: [...player.socketIds],
            view: this.getPlayerGameView(match, player.id),
            events,
            ...(lifeReveals.length && { lifeReveals }),
          },
        ];
      }),
    });
  }

  processPlayerAction(userId, request) {
    //userId comes from the authenticated socket, not from client-controlled request data.
    const match = this.matches.get(request?.matchId);
    const player = match?.players.find((entry) => entry.id === userId);
    if (!match || !player) {
      return Promise.resolve({
        ok: false,
        requestId: request?.requestId ?? "",
        version: -1,
        error: "You are not a participant in this match.",
      });
    }

    //All actions for a match run in order, including calls that arrive in the same event-loop turn.
    const previous = match.actionQueue ?? Promise.resolve();
    const current = previous.then(() =>
      this.applyPlayerAction(match, player, request),
    );
    match.actionQueue = current.catch(() => {});
    return current;
  }

  async applyPlayerAction(match, player, request) {
    const requestId = request?.requestId;
    const reject = (error) => ({
      ok: false,
      requestId: typeof requestId === "string" ? requestId : "",
      version: match.gameVersion,
      error,
      view: this.getPlayerGameView(match, player.id),
      events: [],
    });

    if (
      typeof requestId !== "string" ||
      requestId.length === 0 ||
      requestId.length > 128
    ) {
      return reject("A valid request ID is required.");
    }

    match.actionResults ??= new Map();
    //A retried request gets its original result instead of applying the action twice
    const cached = match.actionResults.get(`${player.id}:${requestId}`);
    if (cached) return cached;

    // Reject stale clients before asking the engine to change anything
    if (!Number.isSafeInteger(request.expectedVersion))
      return reject("A valid match version is required.");
    if (request.expectedVersion !== match.gameVersion)
      return this.rememberAction(
        match,
        player.id,
        requestId,
        reject("This action is based on an old match state."),
      );
    if (!match.gameState || !this.processGameAction)
      return this.rememberAction(
        match,
        player.id,
        requestId,
        reject("Game actions are not available yet."),
      );
    if (match.status !== "ready")
      return this.rememberAction(
        match,
        player.id,
        requestId,
        reject("This match is not active."),
      );

    try {
      //Engine mutators change their input
      //Work on a clone so rejected actions cannot partially commit.
      const candidate = structuredClone(match.gameState);
      const result = await this.processGameAction(
        candidate,
        player.enginePlayerId,
        request.action,
      );
      if (result?.ok === false) {
        return this.rememberAction(
          match,
          player.id,
          requestId,
          reject(result.error ?? "The engine rejected this action."),
        );
      }

      match.gameState = result?.gameState ?? candidate;
      //The state and version advance together only after the engine reports success
      match.gameVersion += 1;
      // Stats for the match summary.
      player.stats ??= emptyPlayerStats();
      const actionType = request.action?.type;
      if (actionType === "playCard" || actionType === "playCharacter")
        player.stats.cardsPlayed += 1;
      else if (actionType === "attack") player.stats.attacks += 1;
      else if (actionType === "activateAbility")
        player.stats.abilitiesUsed += 1;
      for (const event of result?.events ?? []) {
        this.appendReplayableLog(match, event);
      }
      const leaveSocketIds = [];
      if (match.gameState.gamePhase === "gameOver" && match.gameState.winner) {
        const winner = match.players.find(
          (entry) => entry.enginePlayerId === match.gameState.winner,
        );
        const loser = match.players.find((entry) => entry !== winner);

        match.result = {
          winnerId: winner.id,
          loserId: loser.id,
          reason: "life",
        };

        await calculateAndStoreMatchRewards(
          match,
          winner,
          loser,
          false,
          this.awardMatchPoints,
        );
        await this.updateRankedProgress(match, winner, loser);

        match.status = "completed";
        this.appendLog(match, `${winner.username} won the match.`);
        match.replaySnapshots.push(replaySnapshot(match));
        if (this.saveMatchResult) await this.persistMatchResult(match);
        for (const participant of match.players) {
          this.clearDisconnectTimer(participant);
          this.clearPlayTimer(participant);
          this.userMatch.delete(participant.id);
          for (const socketId of participant.socketIds) {
            this.socketMatch.delete(socketId);
            leaveSocketIds.push(socketId);
          }
        }
        this.clearPlayTimer(match);
      } else {
        this.syncPlayTimer(match);
      }
      const response = {
        ok: true,
        requestId,
        version: match.gameVersion,
        view: this.getPlayerGameView(match, player.id),
        events: result?.events ?? [],
        lifeReveals: match.gameState.effects?.lifeReveals ?? [],
      };
      this.rememberAction(match, player.id, requestId, response);
      this.publishChange(match, [], leaveSocketIds, response.events, response.lifeReveals);
      return response;
    } catch (error) {
      return this.rememberAction(
        match,
        player.id,
        requestId,
        reject(error.message || "The engine rejected this action."),
      );
    }
  }

  rememberAction(match, userId, requestId, response) {
    match.actionResults.set(`${userId}:${requestId}`, response);
    //Keep retry protection bounded so old acknowledgements do not grow without limit.
    if (match.actionResults.size > 100) {
      const oldestKey = match.actionResults.keys().next().value;
      match.actionResults.delete(oldestKey);
    }
    return response;
  }

  attachSocket(match, socketId, userId, username) {
    let player = match.players.find((entry) => entry.id === userId);
    if (!player) {
      player = {
        id: userId,
        username,
        socketIds: new Set(),
        disconnectCount: 0,
        disconnectTimerDisabled: false,
        standardPlayTimerOnly: false,
      };
      match.players.push(player);
    }

    player.username = username;
    this.clearDisconnectTimer(player);
    player.socketIds.add(socketId);
    this.socketMatch.set(socketId, match.id);
    this.userMatch.set(userId, match.id);
    this.syncPlayTimer(match);
  }

  createMatch(owner) {
    return this.createMatchForPlayers([
      { id: owner.id ?? "player1", username: owner.username, socketIds: [] },
      { id: "player2", username: "Waiting for opponent", socketIds: [] },
    ]);
  }

  async preparePlayersForMatch(players) {
    return Promise.all(
      players.map(async (player) => ({
        ...player,
        ...(this.loadPlayerDeck
          ? { deck: await this.loadPlayerDeck(player.id) }
          : {}),
      })),
    );
  }

  // Reload selected decks and reserve players while storage validation is pending.
  async startMatchForPlayers(
    players,
    matchType = "private",
    tournamentCode = null,
  ) {
    if (players.some((player) => this.userReadyCheck.has(player.id))) {
      throw new Error("A player is in a pre-match ready check.");
    }
    if (players.some((player) => this.startingUsers.has(player.id))) {
      throw new Error("A match is already starting for a player.");
    }
    for (const player of players) this.startingUsers.add(player.id);
    try {
      const prepared = await this.preparePlayersForMatch(players);
      return this.createMatchForPlayers(prepared, matchType, tournamentCode);
    } finally {
      for (const player of players) this.startingUsers.delete(player.id);
    }
  }

  // tournamentCode links each bracket match back to its lobby when the match ends.
  createMatchForPlayers(
    players,
    matchType = "private",
    tournamentCode = null,
    matchId = randomUUID(),
  ) {
    if (
      players.length !== MAX_PLAYERS ||
      new Set(players.map(({ id }) => id)).size !== MAX_PLAYERS
    ) {
      throw new Error("A match requires two different players.");
    }

    for (const player of players) {
      const readyCheck = this.userReadyCheck.get(player.id);
      if (readyCheck && readyCheck.id !== matchId) {
        throw new Error("A player is in a pre-match ready check.");
      }
      if (this.userMatch.has(player.id)) {
        throw new Error("A player is already in a match.");
      }
      if (this.queuedUser.has(player.id)) {
        throw new Error("A player is already searching for a public match.");
      }
      for (const socketId of player.socketIds) {
        if (this.socketMatch.has(socketId)) {
          throw new Error("A player connection is already in a match.");
        }
      }
    }

    const logger = createLogger();
    logger.append(1, "Match created.");
    const match = {
      id: matchId,
      status: "ready",
      matchType,
      tournamentCode,
      players: [],
      //Version 0 is the initial engine state successful actions increment it.
      gameVersion: 0,
      //Used to recognize duplicate requests.
      actionResults: new Map(),
      logEntries: logger.entries(),
      startedAt: new Date().toISOString(),
    }; //make matchID
    //Keep engine state private to the server. getMatchState exposes only match metadata
    match.gameState = this.createGameState?.(players) ?? null;
    // The initial public state is captured before any player actions.
    match.replaySnapshots = [replaySnapshot(match)].filter(Boolean);
    this.matches.set(match.id, match);

    const joinSocketIds = [];
    for (const [index, player] of players.entries()) {
      for (const socketId of player.socketIds) {
        this.attachSocket(match, socketId, player.id, player.username);
        joinSocketIds.push(socketId);
      }
      //Preserve the mapping needed to associate authenticated users with engine turns
      let matchPlayer = match.players.find((entry) => entry.id === player.id);
      if (!matchPlayer) {
        matchPlayer = {
          id: player.id,
          username: player.username,
          socketIds: new Set(),
          disconnectCount: 0,
          disconnectTimerDisabled: false,
          standardPlayTimerOnly: false,
        };
        match.players.push(matchPlayer);
      }
      matchPlayer.enginePlayerId = index === 0 ? "player1" : "player2";
      // Keep the selected deck ID with the participant so completed-match
      // persistence can later power per-deck profile statistics.
      matchPlayer.deckId = player.deck?.id ?? null;
      matchPlayer.deckSnapshot = deckSnapshot(player.deck);
      matchPlayer.stats = emptyPlayerStats();
      matchPlayer.disconnectCount ??= 0;
      matchPlayer.disconnectTimerDisabled ??= false;
      matchPlayer.standardPlayTimerOnly ??= false;
    }

    if (match.gameState) {
      this.syncPlayTimer(match);
    }

    this.publishChange(match, joinSocketIds);
    return this.getMatchState(match);
  }

  getMatch(matchId) {
    const match = this.matches.get(matchId);
    return match ? this.getMatchState(match) : null;
  }

  recordEvent(matchId, event) {
    const match = this.matches.get(matchId);
    if (!match) return null;

    const text = formatPublicEvent(event);
    if (!text) return { error: "Unsupported public match event." };

    const logger = createLogger(match.logEntries);
    const entry = logger.append(event.turn ?? match.turn ?? 1, text);
    match.logEntries = logger.entries();
    match.updatedAt = new Date().toISOString();
    this.publishChange(match);

    return { view: this.getMatchState(match), entry };
  }

  readyCheckState(check) {
    return {
      id: check.id,
      mode: check.mode,
      revision: check.revision,
      cancelled: check.cancelled,
      players: check.players.map((player) => ({
        id: player.id,
        username: player.username,
        deck: deckSnapshot(player.deck),
        ready: player.ready,
        connected: player.socketIds.size > 0,
      })),
    };
  }

  publishReadyCheck(check) {
    const state = this.readyCheckState(check);
    this.onReadyChanged?.(
      state,
      check.players.flatMap((player) => [...player.socketIds]),
    );
    return state;
  }

  createReadyCheck(entries, mode) {
    if (
      entries.some(
        ({ userId }) =>
          this.userMatch.has(userId) ||
          this.userReadyCheck.has(userId) ||
          this.startingUsers.has(userId) ||
          this.queuedUser.has(userId),
      )
    ) {
      throw new Error(
        "Both players must be available to enter the ready check.",
      );
    }
    const check = {
      id: randomUUID(),
      mode,
      revision: 0,
      players: entries.map(
        ({ userId, username, socketId, socketIds = [socketId], deck }) => ({
          id: userId,
          username,
          socketIds: new Set(socketIds),
          deck,
          ready: false,
        }),
      ),
    };
    for (const player of check.players)
      this.userReadyCheck.set(player.id, check);
    return this.publishReadyCheck(check);
  }

  readyParticipant(id, userId) {
    const check = this.userReadyCheck.get(userId);
    if (!check || check.id !== id)
      throw new Error("This ready check is no longer available.");
    return {
      check,
      player: check.players.find((entry) => entry.id === userId),
    };
  }

  joinReadyCheck(id, userId, socketId) {
    const { check, player } = this.readyParticipant(id, userId);
    const reconnecting = player.socketIds.size === 0;
    clearTimeout(player.readyDisconnectTimer);
    player.socketIds.add(socketId);
    return reconnecting
      ? this.publishReadyCheck(check)
      : this.readyCheckState(check);
  }

  resetReadyCheck(check) {
    check.revision++;
    for (const player of check.players) player.ready = false;
  }

  replaceReadyDeck(check, player, deck) {
    const key = (value) =>
      JSON.stringify([
        deckSnapshot(value),
        value?.isDraft !== false,
        Boolean(value?.isArchived),
      ]);
    if (key(player.deck) === key(deck)) return false;
    player.deck = structuredClone(deck);
    this.resetReadyCheck(check);
    this.publishReadyCheck(check);
    return true;
  }

  async selectReadyDeck(id, userId, deckId) {
    const { check, player } = this.readyParticipant(id, userId);
    if (typeof deckId !== "string" || !deckId)
      throw new Error("Select a deck first.");
    if (check.selecting)
      throw new Error("A deck selection is already updating.");
    check.selecting = true;
    try {
      const deck = await this.loadReadyDeck(userId, deckId);
      this.readyParticipant(id, userId);
      this.replaceReadyDeck(check, player, deck);
      return this.readyCheckState(check);
    } finally {
      check.selecting = false;
    }
  }

  async setReady(id, userId, ready, revision) {
    const { check, player } = this.readyParticipant(id, userId);
    if (typeof ready !== "boolean") throw new Error("Choose a ready status.");
    if (!ready) {
      player.confirmation = null;
      player.ready = false;
      return { preMatch: this.publishReadyCheck(check) };
    }
    if (check.selecting || check.revision !== revision)
      throw new Error(
        "Deck selections changed. Review both decks and try again.",
      );
    if (!player.deck)
      throw new Error("Select a complete deck before confirming.");

    const confirmation = {};
    player.confirmation = confirmation;
    const deck = this.loadReadyDeck
      ? await this.loadReadyDeck(userId, player.deck.id)
      : player.deck;
    this.readyParticipant(id, userId);
    if (
      player.confirmation !== confirmation ||
      check.selecting ||
      check.revision !== revision
    ) {
      throw new Error(
        "The ready check changed. Review both decks and try again.",
      );
    }
    if (this.replaceReadyDeck(check, player, deck)) {
      const errors = getPlayableDeckErrors(deck);
      throw new Error(
        errors.length
          ? errors.join(" ")
          : "Your deck was updated. Review it and confirm again.",
      );
    }
    const errors = getPlayableDeckErrors(deck);
    if (errors.length) throw new Error(errors.join(" "));
    if (check.players.some((entry) => entry.socketIds.size === 0))
      throw new Error("Wait for your opponent to reconnect.");
    player.ready = true;
    if (check.players.some((entry) => !entry.ready))
      return { preMatch: this.publishReadyCheck(check) };

    try {
      const match = this.createMatchForPlayers(
        check.players,
        check.mode,
        null,
        check.id,
      );
      this.removeReadyCheck(check);
      return { match };
    } catch (error) {
      this.resetReadyCheck(check);
      this.publishReadyCheck(check);
      throw error;
    }
  }

  removeReadyCheck(check) {
    for (const player of check.players) {
      clearTimeout(player.readyDisconnectTimer);
      this.userReadyCheck.delete(player.id);
    }
  }

  cancelReadyCheck(id, userId, message = "A player left the ready check.") {
    const { check } = this.readyParticipant(id, userId);
    check.cancelled = message;
    this.removeReadyCheck(check);
    this.publishReadyCheck(check);
  }

  leaveReadySocket(socketId, userId) {
    const check = this.userReadyCheck.get(userId);
    const player = check?.players.find((entry) => entry.id === userId);
    if (!player?.socketIds.delete(socketId) || player.socketIds.size > 0)
      return;
    this.resetReadyCheck(check);
    this.publishReadyCheck(check);
    player.readyDisconnectTimer = setTimeout(() => {
      this.cancelReadyCheck(
        check.id,
        userId,
        "A player disconnected from the ready check.",
      );
    }, this.disconnectGraceMs);
    player.readyDisconnectTimer.unref?.();
  }

  async findPublicMatch(socketId, userId, username, mode = "casual") {
    if (!Object.hasOwn(this.publicQueues, mode))
      throw new Error("Choose casual or ranked matchmaking.");
    if (this.startingUsers.has(userId))
      throw new Error("Your match is already starting.");
    const readyCheck = this.userReadyCheck.get(userId);
    if (readyCheck)
      return {
        queued: false,
        preMatch: this.joinReadyCheck(readyCheck.id, userId, socketId),
      };
    const search = {};
    this.pendingSearch.set(socketId, search);
    let rating = DEFAULT_RANKED_RATING;
    let deck;
    try {
      if (this.loadPlayerDeck)
        deck = structuredClone(await this.loadPlayerDeck(userId));
      // Snapshot the server-owned rating when this ranked search begins.
      if (mode === "ranked" && this.loadRankedRating) {
        rating = Number(await this.loadRankedRating(userId));
        if (!Number.isFinite(rating))
          throw new Error("Could not load your ranked rating.");
      }
    } finally {
      if (this.pendingSearch.get(socketId) === search)
        this.pendingSearch.delete(socketId);
      else search.cancelled = true;
    }
    if (search.cancelled) return { queued: false, cancelled: true };
    if (
      this.startingUsers.has(userId) ||
      this.userReadyCheck.has(userId) ||
      this.userMatch.has(userId) ||
      this.socketMatch.has(socketId)
    ) {
      throw new Error("Your account is already in a match.");
    }

    const existingEntry = this.queuedUser.get(userId);
    if (existingEntry?.mode === mode) return { queued: true };
    if (existingEntry) {
      // A new mode selection replaces this player's previous queue entry.
      this.publicQueues[existingEntry.mode] = this.publicQueues[
        existingEntry.mode
      ].filter((entry) => entry !== existingEntry);
      this.queuedUser.delete(userId);
    }

    const queue = this.publicQueues[mode];
    const entry = {
      socketId,
      userId,
      username,
      mode,
      enqueuedAt: Date.now(),
      rating,
      deck,
    };
    const opponentIndex =
      mode === "ranked"
        ? this.findRankedOpponentIndex(queue, entry)
        : queue.findIndex((queued) => queued.userId !== userId);
    if (opponentIndex === -1) {
      queue.push(entry);
      this.queuedUser.set(userId, entry);
      return { queued: true };
    }

    const [opponent] = queue.splice(opponentIndex, 1);
    this.queuedUser.delete(opponent.userId);
    try {
      return {
        queued: false,
        preMatch: this.createReadyCheck([opponent, entry], mode),
      };
    } catch (error) {
      this.onSearchFailed?.(opponent.socketId, error.message);
      throw error;
    }
  }

  rankedRange(entry, now = Date.now()) {
    // Each full five seconds of waiting adds another 100 MMR to either side.
    const waitedMs = Math.max(0, now - entry.enqueuedAt);
    const expansions = Math.floor(waitedMs / RANKED_RANGE_INTERVAL_MS);
    return RANKED_INITIAL_RANGE + expansions * RANKED_RANGE_STEP;
  }

  findRankedOpponentIndex(queue, candidate, now = Date.now()) {
    let bestIndex = -1;
    let bestGap = Infinity;
    for (let index = 0; index < queue.length; index += 1) {
      const opponent = queue[index];
      const gap = Math.abs(opponent.rating - candidate.rating);
      // Both players must have waited long enough to accept the rating gap.
      const sharedRange = Math.min(
        this.rankedRange(opponent, now),
        this.rankedRange(candidate, now),
      );
      if (gap <= sharedRange && gap < bestGap) {
        bestIndex = index;
        bestGap = gap;
      }
    }
    return bestIndex;
  }

  findRankedPair(now = Date.now()) {
    const queue = this.publicQueues.ranked;
    let bestPair = null;
    let bestGap = Infinity;
    for (let first = 0; first < queue.length; first += 1) {
      for (let second = first + 1; second < queue.length; second += 1) {
        const gap = Math.abs(queue[first].rating - queue[second].rating);
        const sharedRange = Math.min(
          this.rankedRange(queue[first], now),
          this.rankedRange(queue[second], now),
        );
        if (gap <= sharedRange && gap < bestGap) {
          bestPair = [first, second];
          bestGap = gap;
        }
      }
    }
    return bestPair;
  }

  async processRankedQueue() {
    if (this.rankedQueueProcessing) return;
    this.rankedQueueProcessing = true;
    try {
      let pair;
      // Pair the closest eligible players already waiting, even if no new search arrives.
      while ((pair = this.findRankedPair())) {
        const queue = this.publicQueues.ranked;
        const [firstIndex, secondIndex] = pair;
        const [second] = queue.splice(secondIndex, 1);
        const [first] = queue.splice(firstIndex, 1);
        for (const entry of [first, second]) {
          if (this.queuedUser.get(entry.userId) === entry)
            this.queuedUser.delete(entry.userId);
        }
        try {
          this.createReadyCheck([first, second], "ranked");
        } catch (error) {
          for (const entry of [first, second])
            this.onSearchFailed?.(entry.socketId, error.message);
        }
      }
    } finally {
      this.rankedQueueProcessing = false;
    }
  }

  reconnectMatch(socketId, userId, username, requestedMatchId) {
    const matchId = this.userMatch.get(userId);
    const match = matchId ? this.matches.get(matchId) : null;
    if (match && match.status !== "completed") {
      if (requestedMatchId && requestedMatchId !== match.id) {
        throw new Error("You are not a participant in this match.");
      }

      this.attachSocket(match, socketId, userId, username);
      this.publishChange(match, [socketId]);
      return this.getMatchState(match);
    }

    //A completed match can still be reopened to request a rematch.
    const completedMatch = requestedMatchId
      ? this.matches.get(requestedMatchId)
      : null;
    const completedPlayer = completedMatch?.players.find(
      (entry) => entry.id === userId,
    );
    if (completedMatch?.status === "completed" && completedPlayer) {
      completedMatch.rematchSocketIds ??= new Map();
      const socketIds =
        completedMatch.rematchSocketIds.get(userId) ?? new Set();
      socketIds.add(socketId);
      completedMatch.rematchSocketIds.set(userId, socketIds);
      completedPlayer.username = username;
      return this.getMatchState(completedMatch);
    }

    throw new Error("You do not have an active match to reconnect to.");
  }

  async forfeitUser(userId, reason = "resigned") {
    const matchId = this.userMatch.get(userId);
    const match = matchId ? this.matches.get(matchId) : null;
    if (!match) throw new Error("You are not in an active match.");
    if (match.status === "completed")
      throw new Error("This match has already ended.");

    const forfeitingPlayer = match.players.find(
      (player) => player.id === userId,
    );
    if (!forfeitingPlayer)
      throw new Error("You are not a participant in this match.");

    const winner = match.players.find((player) => player.id !== userId);
    match.result = {
      winnerId: winner?.id ?? null,
      loserId: userId,
      reason,
    };
    await calculateAndStoreMatchRewards(
      match,
      winner,
      forfeitingPlayer,
      true,
      this.awardMatchPoints,
    );
    await this.updateRankedProgress(match, winner, forfeitingPlayer);
    match.status = "completed";
    match.rematchSocketIds = new Map(
      match.players.map((player) => [player.id, new Set(player.socketIds)]),
    );
    match.rematchRequests = new Set();
    this.appendLog(
      match,
      reason === "disconnect_timeout"
        ? `${forfeitingPlayer.username} forfeited after disconnecting.`
        : reason === "play_timeout"
          ? `${forfeitingPlayer.username} forfeited after running out of turn time.`
          : `${forfeitingPlayer.username} conceded.`,
    );
    if (this.saveMatchResult) await this.persistMatchResult(match);

    const leaveSocketIds = [];
    for (const player of match.players) {
      this.clearDisconnectTimer(player);
      this.clearPlayTimer(player);
      for (const socketId of player.socketIds) {
        if (this.socketMatch.get(socketId) === match.id) {
          this.socketMatch.delete(socketId);
          leaveSocketIds.push(socketId);
        }
      }
      this.userMatch.delete(player.id);
    }
    this.clearPlayTimer(match);

    // Publish final rewards and rating changes before clearing the recipients.
    this.publishChange(match, [], leaveSocketIds);
    for (const player of match.players) player.socketIds.clear();
    return this.getMatchState(match);
  }

  async requestRematch(matchId, userId, socketId) {
    const match = this.matches.get(matchId);
    if (!match || match.status !== "completed") {
      throw new Error("A rematch can only be requested after the match ends.");
    }
    if (match.matchType === "tournament") {
      throw new Error("Tournament matches cannot be rematched.");
    }

    const player = match.players.find((entry) => entry.id === userId);
    if (!player) throw new Error("You are not a participant in this match.");
    if (!socketId)
      throw new Error(
        "A connected player session is required to request a rematch.",
      );

    const existing = this.joinRematchReadyCheck(matchId, userId, socketId);
    if (existing)
      return {
        started: true,
        previousMatchId: match.id,
        preMatch: existing,
        socketIds: [socketId],
      };

    match.rematchSocketIds ??= new Map();
    const playerSockets = match.rematchSocketIds.get(userId) ?? new Set();
    playerSockets.add(socketId);
    match.rematchSocketIds.set(userId, playerSockets);
    match.rematchRequests ??= new Set();
    match.rematchRequests.add(userId);

    const opponent = match.players.find((entry) => entry.id !== userId);
    if (match.rematchRequests.size < match.players.length) {
      return {
        started: false,
        opponentSocketIds: [
          ...(match.rematchSocketIds.get(opponent?.id) ?? []),
        ],
      };
    }

    const rematchPlayers = match.players.map((entry) => ({
      userId: entry.id,
      username: entry.username,
      socketIds: [...(match.rematchSocketIds.get(entry.id) ?? [])],
      deck: entry.deckSnapshot
        ? { ...structuredClone(entry.deckSnapshot), isDraft: false }
        : null,
    }));
    const preMatch = this.createReadyCheck(rematchPlayers, match.matchType);
    match.rematchMatchId = preMatch.id;
    match.rematchRequests.clear();

    return {
      started: true,
      previousMatchId: match.id,
      preMatch,
      socketIds: rematchPlayers.flatMap((entry) => entry.socketIds),
    };
  }

  joinRematchReadyCheck(matchId, userId, socketId) {
    const id = this.matches.get(matchId)?.rematchMatchId;
    if (id && this.userReadyCheck.get(userId)?.id === id) {
      return this.joinReadyCheck(id, userId, socketId);
    }
    return null;
  }

  hasOpponentRequestedRematch(matchId, userId) {
    const match = this.matches.get(matchId);
    return [...(match?.rematchRequests ?? [])].some(
      (requesterId) => requesterId !== userId,
    );
  }

  hasRequestedRematch(matchId, userId) {
    return this.matches.get(matchId)?.rematchRequests?.has(userId) ?? false;
  }

  // The callback is injected so the match service stays testable without Supabase.
  async persistMatchResult(match) {
    if (!this.saveMatchResult || !match.result?.winnerId) return;
    const winner = match.players.find(
      (player) => player.id === match.result.winnerId,
    );
    const loser = match.players.find(
      (player) => player.id === match.result.loserId,
    );
    if (!winner || !loser)
      throw new Error("Completed match is missing a participant.");

    const finalReplaySnapshot = replaySnapshot(match);
    const finalReplayEntries = match.logEntries
      .slice(1)
      .map((entry, index, entries) => ({
        ...entry,
        snapshot:
          index === entries.length - 1
            ? finalReplaySnapshot
            : (match.replaySnapshots?.[index + 1] ?? finalReplaySnapshot),
      }));

    await this.saveMatchResult({
      id: match.id,
      matchType: match.matchType,
      winnerId: winner.id,
      loserId: loser.id,
      winnerDeckId: savedDeckId(winner.deckId),
      loserDeckId: savedDeckId(loser.deckId),
      resultReason: match.result.reason,
      completedAt: new Date().toISOString(),
      startedAt: match.startedAt ?? null,
      turnCount: Number.isInteger(match.gameState?.turn)
        ? match.gameState.turn
        : null,
      winnerDeck: winner.deckSnapshot ?? null,
      loserDeck: loser.deckSnapshot ?? null,
      winnerStats: finalPlayerStats(match, winner),
      loserStats: finalPlayerStats(match, loser),
      replay: buildReplay(match),
    });
  }

  async getReplay(matchId, viewerId) {
    const live = this.matches.get(matchId);
    if (
      live?.status === "completed" &&
      live.players.some((player) => player.id === viewerId)
    ) {
      return { id: live.id, ...buildReplay(live) };
    }
    if (!this.loadMatchReplay) return null;
    return this.loadMatchReplay(matchId, viewerId);
  }

  async updateRankedProgress(match, winner, loser) {
    if (
      match.matchType !== "ranked" ||
      !this.applyRankedResult ||
      !winner ||
      !loser
    )
      return;
    match.rankedProgress = await this.applyRankedResult({
      matchId: match.id,
      winnerId: winner.id,
      loserId: loser.id,
      resultReason: match.result?.reason ?? "life",
    });
  }

  //Keep completed-match rematch invitations current after a socket disconnects.
  leaveRematchSocket(socketId) {
    for (const match of this.matches.values()) {
      for (const [userId, socketIds] of match.rematchSocketIds ?? []) {
        socketIds.delete(socketId);
        if (socketIds.size === 0) match.rematchRequests?.delete(userId);
      }
    }
  }
  //--- Helpers ----------------------------------------------------------------

  getActivePlayer(match) {
    if (!match?.gameState || !match.players) return null;
    return (
      match.players.find(
        (entry) => entry.enginePlayerId === match.gameState.activePlayer,
      ) ?? null
    );
  }

  isDisconnectTimerDisabled(player) {
    return (player?.disconnectCount ?? 0) >= this.maxDisconnectCount;
  }

  //--- Disconnect grace timer ------------------------------------------------
  // A short window (default 20 s) before the play timer starts after a
  // disconnect.  Skipped entirely once a player has disconnected ≥ 5 times.

  clearDisconnectTimer(player) {
    if (player.disconnectTimer) clearTimeout(player.disconnectTimer);
    player.disconnectTimer = null;
    player.disconnectDeadlineAt = null;
  }

  startDisconnectTimer(match, player) {
    this.clearDisconnectTimer(player);
    const graceMs = this.isDisconnectTimerDisabled(player)
      ? 0
      : this.disconnectGraceMs;
    player.disconnectDeadlineAt = Date.now() + graceMs + this.playTimerMs;

    // ≥ 5 disconnects → no grace period, play timer starts right away.
    if (this.isDisconnectTimerDisabled(player)) {
      this.startPlayTimer(match, player);
      return;
    }

    // Pause the normal play timer while the grace period runs.
    this.clearPlayTimer(match);

    player.disconnectTimer = setTimeout(() => {
      player.disconnectTimer = null;
      if (player.socketIds.size === 0 && match.status !== "completed") {
        // Grace period ended and still disconnected → start the full play timer.
        // When *that* fires they auto-concede.
        this.startPlayTimer(match, player);
      }
    }, this.disconnectGraceMs);
    player.disconnectTimer.unref?.();
  }

  //--- Play timer (60 s per turn) --------------------------------------------

  clearPlayTimer(matchOrPlayer) {
    if (!matchOrPlayer) return;
    if (matchOrPlayer.playTimer) {
      clearTimeout(matchOrPlayer.playTimer);
      matchOrPlayer.playTimer = null;
    }
    if (Array.isArray(matchOrPlayer.players))
      matchOrPlayer.playDeadlineAt = null;
  }

  /** Start (or restart) the play timer for the given player inside `match`. */
  startPlayTimer(match, player) {
    const target = player ?? this.getActivePlayer(match);
    if (!target || match.status === "completed") return;

    this.clearPlayTimer(match);
    this.clearPlayTimer(target);

    const timer = setTimeout(() => {
      match.playTimer = null;
      target.playTimer = null;
      match.playDeadlineAt = null;
      if (match.status !== "completed") {
        if (target.socketIds.size === 0) {
          void this.forfeitUser(target.id, "disconnect_timeout").catch(
            (error) => {
              console.error(
                "Could not persist disconnect timeout rewards:",
                error,
              );
            },
          );
        } else {
          void this.skipTimedOutTurn(match, target).catch((error) => {
            console.error("Could not skip timed-out turn:", error);
          });
        }
      }
    }, this.playTimerMs);
    timer.unref?.();

    match.playTimer = timer;
    target.playTimer = timer;
    match.playDeadlineAt = Date.now() + this.playTimerMs;
  }

  async skipTimedOutTurn(match, player) {
    // Pass each remaining phase through the normal engine action path so turn
    // cleanup, draws and effects use the same rules as a manual phase advance.
    try {
      for (let step = 0; step < 8; step += 1) {
        if (
          match.status !== "ready" ||
          match.gameState?.activePlayer !== player.enginePlayerId
        )
          return;

        const phase = match.gameState.gamePhase;
        const action =
          phase === "decideFirstPlayer"
            ? { type: "chooseFirstPlayer", wantsFirst: false }
            : phase.startsWith("mulligan")
              ? { type: "mulligan", wantsMulligan: false }
              : { type: "advancePhase" };
        const result = await this.processPlayerAction(player.id, {
          matchId: match.id,
          requestId: randomUUID(),
          expectedVersion: match.gameVersion,
          action,
        });

        if (
          !result.ok ||
          match.gameState?.activePlayer !== player.enginePlayerId
        )
          return;
        // A phase effect or end-of-turn discard needs a player choice. Leave that
        // prompt available and let its normal timer run instead of guessing.
        if (
          match.gameState.gamePhase === phase ||
          match.gameState.effects?.pending
        )
          return;
      }
    } finally {
      if (
        match.status === "ready" &&
        match.gameState?.activePlayer === player.enginePlayerId &&
        !match.playTimer
      )
        this.startPlayTimer(match, player);
    }
  }

  /**
   * Called after every successful action and on reconnect.
   * Ensures the active player has a running play timer.
   */
  syncPlayTimer(match) {
    if (!match || match.status !== "ready" || !match.gameState) {
      this.clearPlayTimer(match);
      for (const p of match?.players ?? []) this.clearPlayTimer(p);
      return;
    }
    const active = this.getActivePlayer(match);
    if (!active) return;
    this.startPlayTimer(match, active);
  }

  //--- Queue helpers ---------------------------------------------------------

  cancelPublicSearch(socketId, userId) {
    const pending = this.pendingSearch.delete(socketId);
    const entry = this.queuedUser.get(userId);
    if (!entry || entry.socketId !== socketId) return pending;

    this.queuedUser.delete(userId);
    this.publicQueues[entry.mode] = this.publicQueues[entry.mode].filter(
      (queued) => queued !== entry,
    );
    return true;
  }

  //--- Socket lifecycle ------------------------------------------------------

  leaveSocket(socketId) {
    this.pendingSearch.delete(socketId);
    const queuedUserId = [...this.queuedUser.entries()].find(
      ([, entry]) => entry.socketId === socketId,
    )?.[0];
    if (queuedUserId) this.cancelPublicSearch(socketId, queuedUserId);

    const matchId = this.socketMatch.get(socketId);
    if (!matchId) return;

    this.socketMatch.delete(socketId);
    const match = this.matches.get(matchId);
    const player = match?.players.find((entry) =>
      entry.socketIds.has(socketId),
    );
    if (!match || !player) return;

    player.socketIds.delete(socketId);
    if (player.socketIds.size === 0 && match.status !== "completed") {
      // Track how many times this player has disconnected this match.
      player.disconnectCount = (player.disconnectCount ?? 0) + 1;
      this.startDisconnectTimer(match, player);
    }
    this.publishChange(match);
  }
}

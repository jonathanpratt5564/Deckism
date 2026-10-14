import { randomUUID } from "node:crypto";

const MAX_PLAYERS = 2;
const DISCONNECT_FORFEIT_MS = 2 * 60 * 1000;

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

export class MatchService {
  constructor(onMatchChanged, disconnectGraceMs = DISCONNECT_FORFEIT_MS) {
    this.matches = new Map();
    this.socketMatch = new Map();
    this.userMatch = new Map();
    this.publicQueue = [];
    this.queuedUser = new Map();
    this.onMatchChanged = onMatchChanged;
    this.disconnectGraceMs = disconnectGraceMs;
  }

  getMatchState(match) {
    const logEntries = (match.logEntries ?? []).map((entry) => ({ ...entry }));
    return {
      id: match.id,
      matchId: match.id,
      status: match.status ?? (match.players.length === MAX_PLAYERS ? "ready" : "waiting"),
      matchType: match.matchType ?? "private",
      turn: match.turn ?? 1,
      phase: match.phase ?? "setup",
      players: match.players.map(({ id, username, socketIds }) => ({
        id,
        username,
        connected: socketIds.size > 0,
      })),
      logEntries,
      log: logEntries.map((entry) => entry.message),
      result: match.result,
    };
  }

  publishChange(match, joinSocketIds = [], leaveSocketIds = []) {
    this.onMatchChanged?.({
      match: this.getMatchState(match),
      joinSocketIds,
      leaveSocketIds,
    });
  }

  attachSocket(match, socketId, userId, username) {
    let player = match.players.find((entry) => entry.id === userId);
    if (!player) {
      player = { id: userId, username, socketIds: new Set() };
      match.players.push(player);
    }

    player.username = username;
    this.clearDisconnectTimer(player);
    player.socketIds.add(socketId);
    this.socketMatch.set(socketId, match.id);
    this.userMatch.set(userId, match.id);
  }

  createMatch(owner) {
    return this.createMatchForPlayers([
      { id: owner.id ?? "player1", username: owner.username, socketIds: [] },
      { id: "player2", username: "Waiting for opponent", socketIds: [] },
    ]);
  }

  createMatchForPlayers(players, matchType = "private") {
    if (players.length !== MAX_PLAYERS || new Set(players.map(({ id }) => id)).size !== MAX_PLAYERS) {
      throw new Error("A match requires two different players.");
    }

    for (const player of players) {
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
      id: randomUUID(),
      status: "ready",
      matchType,
      turn: 1,
      phase: "setup",
      players: [],
      logEntries: logger.entries(),
    };
    this.matches.set(match.id, match);

    const joinSocketIds = [];
    for (const player of players) {
      for (const socketId of player.socketIds) {
        this.attachSocket(match, socketId, player.id, player.username);
        joinSocketIds.push(socketId);
      }
      if (player.socketIds.length === 0) {
        match.players.push({ id: player.id, username: player.username, socketIds: new Set() });
      }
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

  findPublicMatch(socketId, userId, username, mode = "casual") {
    if (this.userMatch.has(userId) || this.socketMatch.has(socketId)) {
      throw new Error("Your account is already in a match.");
    }

    const existingEntry = this.queuedUser.get(userId);
    if (existingEntry) return { queued: true };

    const opponentIndex = this.publicQueue.findIndex(
      (entry) => entry.userId !== userId && entry.mode === mode
    );
    if (opponentIndex === -1) {
      const entry = { socketId, userId, username, mode };
      this.publicQueue.push(entry);
      this.queuedUser.set(userId, entry);
      return { queued: true };
    }

    const [opponent] = this.publicQueue.splice(opponentIndex, 1);
    this.queuedUser.delete(opponent.userId);
    const match = this.createMatchForPlayers([
      { id: opponent.userId, username: opponent.username, socketIds: [opponent.socketId] },
      { id: userId, username, socketIds: [socketId] },
    ], mode);
    return { queued: false, match };
  }

  reconnectMatch(socketId, userId, username) {
    const matchId = this.userMatch.get(userId);
    const match = matchId ? this.matches.get(matchId) : null;
    if (!match) throw new Error("You do not have an active match to reconnect to.");
    if (match.status === "completed") throw new Error("This match has already ended.");

    this.attachSocket(match, socketId, userId, username);
    this.publishChange(match, [socketId]);
    return this.getMatchState(match);
  }

  forfeitUser(userId, reason = "resigned") {
    const matchId = this.userMatch.get(userId);
    const match = matchId ? this.matches.get(matchId) : null;
    if (!match) throw new Error("You are not in an active match.");
    if (match.status === "completed") throw new Error("This match has already ended.");

    const forfeitingPlayer = match.players.find((player) => player.id === userId);
    if (!forfeitingPlayer) throw new Error("You are not a participant in this match.");

    const winner = match.players.find((player) => player.id !== userId);
    match.status = "completed";
    match.result = {
      winnerId: winner?.id ?? null,
      loserId: userId,
      reason,
    };

    const leaveSocketIds = [];
    for (const player of match.players) {
      this.clearDisconnectTimer(player);
      for (const socketId of player.socketIds) {
        if (this.socketMatch.get(socketId) === match.id) {
          this.socketMatch.delete(socketId);
          leaveSocketIds.push(socketId);
        }
      }
      this.userMatch.delete(player.id);
      player.socketIds.clear();
    }

    this.publishChange(match, [], leaveSocketIds);
    return this.getMatchState(match);
  }

  clearDisconnectTimer(player) {
    if (player.disconnectTimer) clearTimeout(player.disconnectTimer);
    player.disconnectTimer = null;
  }

  startDisconnectTimer(match, player) {
    this.clearDisconnectTimer(player);
    player.disconnectTimer = setTimeout(() => {
      player.disconnectTimer = null;
      if (player.socketIds.size === 0 && match.status !== "completed") {
        this.forfeitUser(player.id, "disconnect_timeout");
      }
    }, this.disconnectGraceMs);
    player.disconnectTimer.unref?.();
  }

  cancelPublicSearch(socketId, userId) {
    const entry = this.queuedUser.get(userId);
    if (!entry || entry.socketId !== socketId) return false;

    this.queuedUser.delete(userId);
    this.publicQueue = this.publicQueue.filter((queued) => queued !== entry);
    return true;
  }

  leaveSocket(socketId) {
    const queuedUserId = [...this.queuedUser.entries()].find(
      ([, entry]) => entry.socketId === socketId
    )?.[0];
    if (queuedUserId) this.cancelPublicSearch(socketId, queuedUserId);

    const matchId = this.socketMatch.get(socketId);
    if (!matchId) return;

    this.socketMatch.delete(socketId);
    const match = this.matches.get(matchId);
    const player = match?.players.find((entry) => entry.socketIds.has(socketId));
    if (!match || !player) return;

    player.socketIds.delete(socketId);
    if (player.socketIds.size === 0 && match.status !== "completed") {
      this.startDisconnectTimer(match, player);
    }
    this.publishChange(match);
  }
}

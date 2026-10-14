import { randomUUID } from "node:crypto";

const MAX_PLAYERS = 2;
const DISCONNECT_FORFEIT_MS = 2 * 60 * 1000;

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
    //Keep internal socket bookkeeping out of the data sent to clients
    return {
      id: match.id, //Created match id
      status: match.status ?? (match.players.length === MAX_PLAYERS ? "ready" : "waiting"),
      matchType: match.matchType ?? "private",
      players: match.players.map(({ id, username, socketIds }) => ({
        id,
        username,
        connected: socketIds.size > 0,
      })), //Player info remade to send only needed
      result: match.result,
    };
  }

  //Used to clean up info before sending
  publishChange(match, joinSocketIds = [], leaveSocketIds = []) {
    this.onMatchChanged?.({
      match: this.getMatchState(match), //Useses state from above (avoids info that clients shouldnt ahve)
      joinSocketIds,
      leaveSocketIds,
    });
  }

  attachSocket(match, socketId, userId, username) {
    //Find players/deal with multitab connection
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

  createMatchForPlayers(players, matchType = "private") { //Helper to create match
    //Same creation for public matchmaking and private lobby
    //Validate everyone before attaching any sockets so partial matches aren't made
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

    const match = { id: randomUUID(), status: "ready", matchType, players: [] }; //make matchID
    this.matches.set(match.id, match);
    const joinSocketIds = [];
    for (const player of players) {
      for (const socketId of player.socketIds) {
        this.attachSocket(match, socketId, player.id, player.username);
        joinSocketIds.push(socketId);
      }
    }
    this.publishChange(match, joinSocketIds);
    return this.getMatchState(match);
  }

  //Find match via matchmaker
  findPublicMatch(socketId, userId, username, mode = "casual") {
    if (this.userMatch.has(userId) || this.socketMatch.has(socketId)) {
      throw new Error("Your account is already in a match.");
    }

    const existingEntry = this.queuedUser.get(userId);
    if (existingEntry) return { queued: true }; //Saftey probs won't happen

    const opponentIndex = this.publicQueue.findIndex(
      (entry) => entry.userId !== userId && entry.mode === mode
    );
    if (opponentIndex === -1) {
      //No opponent. Waiting/leave this player queued for the next request.
      const entry = { socketId, userId, username, mode };
      this.publicQueue.push(entry);
      this.queuedUser.set(userId, entry);
      return { queued: true };
    }

    const [opponent] = this.publicQueue.splice(opponentIndex, 1); //Remove opponet to prevent matching twice
    this.queuedUser.delete(opponent.userId);
    const match = this.createMatchForPlayers([
      { id: opponent.userId, username: opponent.username, socketIds: [opponent.socketId] },
      { id: userId, username, socketIds: [socketId] },
    ], mode);
    return { queued: false, match };
  }

  //Reconnect the user if the user leaves during match
  reconnectMatch(socketId, userId, username) {
    const matchId = this.userMatch.get(userId);
    const match = matchId ? this.matches.get(matchId) : null;
    if (!match) throw new Error("You do not have an active match to reconnect to.");
    if (match.status === "completed") throw new Error("This match has already ended.");

    this.attachSocket(match, socketId, userId, username);
    this.publishChange(match, [socketId]);
    return this.getMatchState(match);
  }

  //If user chooses to forfeit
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

  //Starts a 2 min countdown that auto forfeits after the 2 mins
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

  //Cancel search
  cancelPublicSearch(socketId, userId) {
    const entry = this.queuedUser.get(userId);
    if (!entry || entry.socketId !== socketId) return false;

    this.queuedUser.delete(userId);
    this.publicQueue = this.publicQueue.filter((queued) => queued !== entry);
    return true;
  }

  leaveSocket(socketId) {
    //A disconnected searcher should not be in queue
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
    //Keep the participant and match record so the same account can reconnect
    if (player.socketIds.size === 0 && match.status !== "completed") {
      this.startDisconnectTimer(match, player);
    }
    this.publishChange(match);
  }
}

import { randomInt } from "node:crypto";

const PRIVATE_MAX_PLAYERS = 2;
const DEFAULT_TOURNAMENT_MAX_PLAYERS = 8;
const MAX_TOURNAMENT_PLAYERS = 20;
const CODE_LENGTH = 6;
const CODE_CHARACTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export class LobbyService {
  constructor(onLobbyChanged) {
    this.lobbies = new Map();       //lobby code -> lobby
    this.socketLobby = new Map();   //socket ID -> lobby code
    this.userLobby = new Map();     //user ID -> lobby code
    this.onLobbyChanged = onLobbyChanged;
  }

  generateLobbyCode(type = "private") { //generate Code for lobby
    let code;

    do {
      // The lowercase prefix tells players which kind of lobby the code opens.
      code = type === "tournament" ? "t" : "p";

      for (let i = 1; i < CODE_LENGTH; i++) {
        code += CODE_CHARACTERS[
          randomInt(CODE_CHARACTERS.length)
        ];
      }
    } while (this.lobbies.has(code));

    return code;
  }

  getLobbyState(lobby) {
    return {
      code: lobby.code,
      type: lobby.type,
      maxPlayers: lobby.maxPlayers,
      hostId: lobby.hostId,
      tournamentRound: lobby.tournament?.round ?? 0,
      tournamentStarted: lobby.tournament?.started ?? false,
      tournamentChampionId: lobby.tournament?.championId ?? null,
      members: [...lobby.members.entries()].map(
        ([userId, member]) => ({
          id: userId,
          username: member.username,
          isHost: userId === lobby.hostId,
          eliminated: Boolean(member.eliminated),
          bye: lobby.tournament?.byeUserId === userId,
        })
      ),
    };
  }

  getLobbyForUser(userId) {
    //Used by private match start to verify the host and collect both players sockets
    const code = this.userLobby.get(userId);
    const lobby = code ? this.lobbies.get(code) : null;
    if (!lobby) return null;

    return {
      code: lobby.code,
      type: lobby.type,
      maxPlayers: lobby.maxPlayers,
      hostId: lobby.hostId,
      members: [...lobby.members.entries()].map(([id, member]) => ({
        id,
        username: member.username,
        socketIds: [...member.socketIds],
      })),
    };
  }

  publishChange(
    code,
    lobby,
    { joinSocketIds = [], leaveSocketIds = [], kickedSocketIds = [] } = {}
  ) {
    this.onLobbyChanged?.({
      code,
      lobby: lobby ? this.getLobbyState(lobby) : null,
      joinSocketIds,
      leaveSocketIds,
      kickedSocketIds,
    });
  }

  addSocket(lobby, socketId, userId, username) {
    let member = lobby.members.get(userId);

    if (!member) {
      member = {
        username,
        socketIds: new Set(),
        eliminated: false,
      };

      lobby.members.set(userId, member);
    }

    member.socketIds.add(socketId);
    this.socketLobby.set(socketId, lobby.code);
    this.userLobby.set(userId, lobby.code);
  }

  createLobby(
    socketId,
    userId,
    username,
    type = "private",
    requestedMaxPlayers = DEFAULT_TOURNAMENT_MAX_PLAYERS,
  ) {
    // Enforce the tournament size on the server, even if a client skips the UI limit.
    if (type === "tournament" &&
      (!Number.isInteger(requestedMaxPlayers) || requestedMaxPlayers < 2 || requestedMaxPlayers > MAX_TOURNAMENT_PLAYERS)) {
      throw new Error(`Tournament size must be between 2 and ${MAX_TOURNAMENT_PLAYERS} players.`);
    }
    //A second tab for the same account uses its existing info
    const existingCode = this.userLobby.get(userId);

    if (existingCode) {
      const existingLobby = this.lobbies.get(existingCode);

      if (existingLobby) {
        if (existingLobby.type !== type) {
          throw new Error("Your account is already in another lobby. Leave it first.");
        }
        this.addSocket(
          existingLobby,
          socketId,
          userId,
          username
        );

        this.publishChange(existingCode, existingLobby, {
          joinSocketIds: [socketId],
        });

        return this.getLobbyState(existingLobby);
      }

      this.userLobby.delete(userId);
    }

    //Avoid stale membership if used in another lobby.
    this.leaveLobby(socketId);

    const code = this.generateLobbyCode(type);

    const lobby = {
      code,
      type,
      // Tournament capacity includes the host; private matches always have two seats.
      maxPlayers: type === "tournament" ? requestedMaxPlayers : PRIVATE_MAX_PLAYERS,
      hostId: userId,
      members: new Map(),
    };

    this.lobbies.set(code, lobby);
    this.addSocket(lobby, socketId, userId, username);

    this.publishChange(code, lobby, {
      joinSocketIds: [socketId],
    });

    return this.getLobbyState(lobby);
  }

  joinLobby(socketId, userId, username, rawCode) {
    const submittedCode =
      typeof rawCode === "string"
        ? rawCode.trim()
        : "";
    // Keep the prefix lowercase and normalize the rest so codes ignore capitalization.
    const code = submittedCode
      ? `${submittedCode[0].toLowerCase()}${submittedCode.slice(1).toUpperCase()}`
      : "";

    const lobby = this.lobbies.get(code);

    if (!lobby) {
      throw new Error("Lobby not found.");
    }

    const existingCode = this.userLobby.get(userId);

    //Already a member of this lobby, attach this connection.
    if (existingCode === code && lobby.members.has(userId)) {
      this.addSocket(lobby, socketId, userId, username);

      this.publishChange(code, lobby, {
        joinSocketIds: [socketId],
      });

      return this.getLobbyState(lobby);
    }

    //One account cannot occupy slots in different lobbies.
    if (existingCode && existingCode !== code) {
      throw new Error(
        "Your account is already in another lobby. Leave it first."
      );
    }

    // Started tournaments accept returning players but never new entrants.
    if (lobby.type === "tournament" && lobby.tournament?.started && !lobby.members.has(userId)) {
      throw new Error("This tournament has already started.");
    }

    if (lobby.members.size >= lobby.maxPlayers && !lobby.members.has(userId)) {
      throw new Error("Lobby is full.");
    }

    this.leaveLobby(socketId);

    this.addSocket(lobby, socketId, userId, username);

    this.publishChange(code, lobby, {
      joinSocketIds: [socketId],
    });

    return this.getLobbyState(lobby);
  }

  shufflePlayers(players) {
    // Fisher-Yates gives every player an equal chance at each pairing and bye.
    const shuffled = [...players];
    for (let index = shuffled.length - 1; index > 0; index--) {
      const swapIndex = randomInt(index + 1);
      [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
    }
    return shuffled;
  }

  pairTournamentRound(lobby, playerIds) {
    const shuffled = this.shufflePlayers(playerIds);
    // An odd field gets one randomly selected bye into the next round.
    const byeUserId = shuffled.length % 2 ? shuffled.pop() : null;
    const pairings = [];
    for (let index = 0; index < shuffled.length; index += 2) {
      pairings.push([
        this.getTournamentPlayer(lobby, shuffled[index]),
        this.getTournamentPlayer(lobby, shuffled[index + 1]),
      ]);
    }
    return { pairings, byeUserId };
  }

  getTournamentPlayer(lobby, userId) {
    const member = lobby.members.get(userId);
    return {
      id: userId,
      username: member.username,
      socketIds: [...member.socketIds],
    };
  }

  startTournament(hostId) {
    const code = this.userLobby.get(hostId);
    const lobby = code ? this.lobbies.get(code) : null;
    if (!lobby || lobby.type !== "tournament") throw new Error("Join a tournament lobby before starting it.");
    if (lobby.hostId !== hostId) throw new Error("Only the tournament host can start it.");
    if (lobby.tournament?.started) throw new Error("This tournament has already started.");

    const players = [...lobby.members.entries()]
      .filter(([, member]) => !member.eliminated)
      .map(([userId]) => userId);
    if (players.length < 2) throw new Error("At least two players are required to start a tournament.");
    if (players.some((userId) => lobby.members.get(userId).socketIds.size === 0)) {
      throw new Error("All tournament players must be connected to start.");
    }

    // Lock the roster and record enough round state to advance matches as they finish.
    const { pairings, byeUserId } = this.pairTournamentRound(lobby, players);
    lobby.tournament = {
      started: true,
      round: 1,
      remainingMatches: pairings.length,
      winners: byeUserId ? [byeUserId] : [],
      byeUserId,
      completedMatchIds: new Set(),
      championId: null,
    };
    this.publishChange(code, lobby);
    return { code, lobby: this.getLobbyState(lobby), pairings };
  }

  recordTournamentMatch(code, matchId, winnerId, loserId) {
    const lobby = this.lobbies.get(code);
    const tournament = lobby?.tournament;
    if (!lobby || lobby.type !== "tournament" || !tournament?.started ||
      tournament.completedMatchIds.has(matchId)) return null;

    const winner = lobby.members.get(winnerId);
    const loser = lobby.members.get(loserId);
    if (!winner || !loser || winner.eliminated || loser.eliminated) return null;

    // Ignore duplicate completion notifications so a result advances the bracket once.
    tournament.completedMatchIds.add(matchId);
    loser.eliminated = true;
    tournament.winners.push(winnerId);
    tournament.remainingMatches -= 1;

    let nextRound = null;
    if (tournament.remainingMatches === 0) {
      if (tournament.winners.length === 1) {
        tournament.championId = tournament.winners[0];
        tournament.byeUserId = null;
      } else {
        tournament.round += 1;
        const { pairings, byeUserId } = this.pairTournamentRound(lobby, tournament.winners);
        tournament.winners = byeUserId ? [byeUserId] : [];
        tournament.remainingMatches = pairings.length;
        tournament.byeUserId = byeUserId;
        nextRound = { code, pairings };
      }
    }

    this.publishChange(code, lobby);
    return nextRound;
  }

  leaveLobby(socketId) {
    const code = this.socketLobby.get(socketId);

    if (!code) return;

    const lobby = this.lobbies.get(code);
    this.socketLobby.delete(socketId);

    if (!lobby) return;

    //Find the account associated with this connection.
    let userId;

    for (const [id, member] of lobby.members) {
      if (member.socketIds.has(socketId)) {
        userId = id;
        break;
      }
    }

    if (!userId) return;

    const member = lobby.members.get(userId);
    member.socketIds.delete(socketId);

    //Another tab is still connected as this account.
    if (member.socketIds.size > 0) {
      this.publishChange(code, lobby, {
        leaveSocketIds: [socketId],
      });

      return;
    }

    // Keep the roster entry after the tournament starts so eliminated players stay visible.
    if (lobby.type === "tournament" && lobby.tournament?.started) {
      this.userLobby.delete(userId);
      this.publishChange(code, lobby, { leaveSocketIds: [socketId] });
      return;
    }

    //The account's last connection has left.
    lobby.members.delete(userId);
    this.userLobby.delete(userId);

    if (lobby.members.size === 0) {
      this.lobbies.delete(code);

      this.publishChange(code, null, {
        leaveSocketIds: [socketId],
      });

      return;
    }

    if (lobby.hostId === userId) {
      lobby.hostId = lobby.members.keys().next().value;
    }

    this.publishChange(code, lobby, {
      leaveSocketIds: [socketId],
    });
  }

  leaveAccount(userId) {
    const code = this.userLobby.get(userId);
    if (!code) return;

    const lobby = this.lobbies.get(code);
    this.userLobby.delete(userId);
    if (!lobby) return;

    const socketIds = [...(lobby.members.get(userId)?.socketIds ?? [])];
    for (const id of socketIds) this.socketLobby.delete(id);
    if (lobby.type === "tournament" && lobby.tournament?.started) {
      lobby.members.get(userId)?.socketIds.clear();
      this.publishChange(code, lobby, { leaveSocketIds: socketIds });
      return;
    }
    lobby.members.delete(userId);

    if (lobby.members.size === 0) {
      this.lobbies.delete(code);
      this.publishChange(code, null, { leaveSocketIds: socketIds });
      return;
    }

    if (lobby.hostId === userId) {
      lobby.hostId = lobby.members.keys().next().value;
    }

    this.publishChange(code, lobby, { leaveSocketIds: socketIds });
  }

  kickMember(hostId, targetUserId) {
    const code = this.userLobby.get(hostId);
    const lobby = code ? this.lobbies.get(code) : null;

    if (!lobby) throw new Error("Join a private lobby before kicking a player.");
    if (lobby.type === "tournament" && lobby.tournament?.started) {
      throw new Error("Players cannot be removed after the tournament starts.");
    }
    if (lobby.hostId !== hostId) throw new Error("Only the lobby host can kick players.");
    if (targetUserId === hostId) throw new Error("The host cannot kick themselves.");

    const member = lobby.members.get(targetUserId);
    if (!member) throw new Error("That player is no longer in the lobby.");

    const socketIds = [...member.socketIds];
    for (const socketId of socketIds) this.socketLobby.delete(socketId);
    this.userLobby.delete(targetUserId);
    lobby.members.delete(targetUserId);

    this.publishChange(code, lobby, {
      leaveSocketIds: socketIds,
      kickedSocketIds: socketIds,
    });
  }

  updateUsername(userId, username) {
    //Find the user's current lobby and update
    const code = this.userLobby.get(userId);
    const lobby = code ? this.lobbies.get(code) : null;
    const member = lobby?.members.get(userId);
    if (!lobby || !member) return;

    member.username = username;
    //Broadcast the refreshed lobby state to everyone in that lobby
    this.publishChange(code, lobby);
  }
}

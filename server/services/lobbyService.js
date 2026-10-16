import { randomInt } from "node:crypto";

const MAX_PLAYERS = 2;
const CODE_LENGTH = 6;
const CODE_CHARACTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export class LobbyService {
  constructor(onLobbyChanged) {
    this.lobbies = new Map();       //lobby code -> lobby
    this.socketLobby = new Map();   //socket ID -> lobby code
    this.userLobby = new Map();     //user ID -> lobby code
    this.onLobbyChanged = onLobbyChanged;
  }

  generateLobbyCode() { //generate Code for lobby
    let code;

    do {
      code = "";

      for (let i = 0; i < CODE_LENGTH; i++) {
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
      maxPlayers: MAX_PLAYERS,
      hostId: lobby.hostId,
      members: [...lobby.members.entries()].map(
        ([userId, member]) => ({
          id: userId,
          username: member.username,
          isHost: userId === lobby.hostId,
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
      };

      lobby.members.set(userId, member);
    }

    member.socketIds.add(socketId);
    this.socketLobby.set(socketId, lobby.code);
    this.userLobby.set(userId, lobby.code);
  }

  createLobby(socketId, userId, username) {
    //A second tab for the same account uses its existing info
    const existingCode = this.userLobby.get(userId);

    if (existingCode) {
      const existingLobby = this.lobbies.get(existingCode);

      if (existingLobby) {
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

    const code = this.generateLobbyCode();

    const lobby = {
      code,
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
    const code =
      typeof rawCode === "string"
        ? rawCode.trim().toUpperCase()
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

    if (lobby.members.size >= MAX_PLAYERS) {
      throw new Error("Lobby is full.");
    }

    this.leaveLobby(socketId);

    this.addSocket(lobby, socketId, userId, username);

    this.publishChange(code, lobby, {
      joinSocketIds: [socketId],
    });

    return this.getLobbyState(lobby);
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

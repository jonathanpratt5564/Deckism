import "dotenv/config";
import express from "express";
import http from "node:http";
import { Server } from "socket.io";
import { authenticate, requireAuth } from "./auth.js";
import { LobbyService } from "./services/lobbyService.js";

const app = express();
const server = http.createServer(app);

const io = new Server(server, {
  cors: { origin: process.env.CLIENT_ORIGIN },
});

app.get("/me", requireAuth, (req, res) => {
  res.json(req.user);
});

// Authenticate each socket connection.
io.use(async (socket, next) => {
  try {
    socket.user = await authenticate(
      socket.handshake.auth.token
    );
    next();
  } catch (error) {
    console.warn("Socket auth failed:", error.message);
    next(new Error("unauthorized"));
  }
});

// Connect the lobby service to Socket.IO.
// The service decides when a lobby update occurs.

const lobbyService = new LobbyService((change) => {
  const room = `lobby:${change.code}`;

  // Remove connections that left this lobby.
  for (const socketId of change.leaveSocketIds) {
    io.sockets.sockets.get(socketId)?.leave(room);
  }

  // Add connections that joined this lobby.
  for (const socketId of change.joinSocketIds) {
    io.sockets.sockets.get(socketId)?.join(room);
  }

  // Tell remaining members when the lobby state changes.
  if (change.lobby) {
    io.to(room).emit("lobby:updated", change.lobby);
  }
});

function reply(callback, result) {
  if (typeof callback === "function") {
    callback(result);
  }
}

io.on("connection", (socket) => {
  console.log(`${socket.user.username} connected`);

  socket.on("lobby:create", (callback) => {
    try {
      const lobby = lobbyService.createLobby(
        socket.id,
        socket.user.id,
        socket.user.username
      );

      reply(callback, { ok: true, lobby });
    } catch (error) {
      console.error("Create lobby failed:", error);

      reply(callback, {
        ok: false,
        error: "Could not create lobby.",
      });
    }
  });

  socket.on("lobby:join", (code, callback) => {
    try {
      const lobby = lobbyService.joinLobby(
        socket.id,
        socket.user.id,
        socket.user.username,
        code
      );

      reply(callback, { ok: true, lobby });
    } catch (error) {
      reply(callback, {
        ok: false,
        error: error.message || "Could not join lobby.",
      });
    }
  });

  socket.on("lobby:leave", (callback) => {
    lobbyService.leaveAccount(socket.user.id);
    reply(callback, { ok: true });
  });

  socket.on("disconnect", () => {
    lobbyService.leaveLobby(socket.id);
    console.log(`${socket.user.username} disconnected`);
  });
});


server.listen(3000, () => {
  console.log("listening on port 3000");
});

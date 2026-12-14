import "dotenv/config";
import express from "express";
import http from "node:http";
import { Server } from "socket.io";
import { authenticate, invalidateAuthCache, requireAuth, supabaseAdmin } from "./auth.js";
import { LobbyService } from "./services/lobbyService.js";
import { MatchService } from "./services/matchService.js";
import { applyRankedMatchResult } from "./services/rankedService.js";
import { handleTournamentMatchChange } from "./services/tournamentMatchHandler.js";
import { createInitialGame } from "./services/gameSetupService.js";
import { processGameAction } from "../engine/src/actionProcessor.ts";
import { registerMatchActionHandler } from "./services/matchSocketHandlers.js";
import { getProfile, updateProfile } from "./services/profileService.js";
import { createGameDeckService } from "./services/gameDeckService.js";
import { createDeckService } from "./services/deckService.js";
import { createDeckRouter } from "./services/deckRoutes.js";
import { createClientCors } from "./services/clientCors.js";
import { createCosmeticService } from "./services/cosmeticService.js";
import { createGachaService } from "./services/gachaService.js";
import { createPublicProfileService } from "./services/publicProfileService.js";
import { createFriendService } from "./services/friendService.js";
import { createCommunityDeckService } from "./services/communityDeckService.js";
import { createGuestAccountCleanup } from "./services/guestAccountCleanup.js";
import { createUserSettingsService } from "./services/userSettingsService.js";
import { createAccountService } from "./services/accountService.js";
import { cardsById } from "../shared/src/cards/index.ts";

const app = express();
const deckService = createDeckService(supabaseAdmin);
const gameDeckService = createGameDeckService(deckService);
const cosmeticService = createCosmeticService(supabaseAdmin);
const gachaService = createGachaService(supabaseAdmin);
const onlineUserSocketCounts = new Map();
const publicProfileService = createPublicProfileService(supabaseAdmin, {
  isOnline: (userId) => (onlineUserSocketCounts.get(userId) ?? 0) > 0,
});
const userSettingsService = createUserSettingsService(supabaseAdmin);
const friendService = createFriendService(supabaseAdmin, {
  isOnline: (userId) => (onlineUserSocketCounts.get(userId) ?? 0) > 0,
});
const communityDeckService = createCommunityDeckService(supabaseAdmin, deckService);
const guestSocketCounts = new Map();
const guestAccountCleanup = createGuestAccountCleanup(supabaseAdmin, {
  isOnline: (userId) => (guestSocketCounts.get(userId) ?? 0) > 0,
});
const GUEST_CLEANUP_INTERVAL_MS = 15 * 60 * 1000;

function matchResultRow(result) {
  return {
    id: result.id,
    match_type: result.matchType,
    winner_id: result.winnerId,
    loser_id: result.loserId,
    winner_deck_id: result.winnerDeckId,
    loser_deck_id: result.loserDeckId,
    result_reason: result.resultReason,
    completed_at: result.completedAt,
    started_at: result.startedAt ?? null,
    turn_count: result.turnCount ?? null,
    winner_deck: result.winnerDeck ?? null,
    loser_deck: result.loserDeck ?? null,
    winner_stats: result.winnerStats ?? null,
    loser_stats: result.loserStats ?? null,
    replay: result.replay ?? null,
  };
}

async function saveMatchResult(result) {
  const { error } = await supabaseAdmin
    .from("match_results")
    .upsert(matchResultRow(result), {
      onConflict: "id",
      ignoreDuplicates: true,
    });
  if (error) throw new Error(`Could not save match result: ${error.message}`);
}

function matchStatistics(rows, userId, deckId) {
  const matches = (rows ?? []).filter(
    (row) =>
      !deckId ||
      (row.winner_id === userId && row.winner_deck_id === deckId) ||
      (row.loser_id === userId && row.loser_deck_id === deckId),
  );
  const wins = matches.filter((row) => row.winner_id === userId).length;
  const deckUsage = new Map();
  for (const row of rows ?? []) {
    const playedDeckId =
      row.winner_id === userId
        ? row.winner_deck_id
        : row.loser_id === userId
          ? row.loser_deck_id
          : null;
    if (playedDeckId) {
      deckUsage.set(playedDeckId, (deckUsage.get(playedDeckId) ?? 0) + 1);
    }
  }
  const mostUsedDeckId =
    [...deckUsage.entries()].sort(
      ([, firstUses], [, secondUses]) => secondUses - firstUses,
    )[0]?.[0] ?? null;
  return {
    matchesPlayed: matches.length,
    wins,
    losses: matches.length - wins,
    winRate:
      matches.length === 0 ? 0 : Math.round((wins / matches.length) * 100),
    mostUsedDeckId,
  };
}

async function loadUserMatchResults(userId) {
  const { data, error } = await supabaseAdmin
    .from("match_results")
    .select(
      "id, match_type, winner_id, loser_id, winner_deck_id, loser_deck_id, result_reason, completed_at",
    )
    .or(`winner_id.eq.${userId},loser_id.eq.${userId}`)
    .order("completed_at", { ascending: false });
  if (error) throw new Error(`Could not load match results: ${error.message}`);
  return data ?? [];
}

async function sweepExpiredGuests() {
  try {
    await guestAccountCleanup.sweep();
  } catch (error) {
    console.error("Guest account cleanup failed:", error);
  }
}

const guestCleanupTimer = setInterval(
  sweepExpiredGuests,
  GUEST_CLEANUP_INTERVAL_MS,
);
guestCleanupTimer.unref?.();

//Allow client calls, including preflight requests for deck saves.
app.use(createClientCors(process.env.CLIENT_ORIGIN));

app.use(express.json());
const server = http.createServer(app);

const io = new Server(server, {
  cors: { origin: process.env.CLIENT_ORIGIN },
});

app.get("/api/health", (_req, res) => {
  res.status(200).json({ status: "ok" });
});

// Bounded in-memory LRU cache + in-flight dedup for relayed card images.
const CARD_IMAGE_CACHE_MAX_ENTRIES = 300;
const CARD_IMAGE_CACHE_MAX_BYTES = 25 * 1024 * 1024;
const cardImageCache = new Map();
let cardImageCacheBytes = 0;
const inFlightCardImages = new Map();

function getCachedCardImage(cardId) {
  const entry = cardImageCache.get(cardId);
  if (!entry) return null;
  // Refresh LRU order.
  cardImageCache.delete(cardId);
  cardImageCache.set(cardId, entry);
  return entry;
}

function setCachedCardImage(cardId, entry) {
  const existing = cardImageCache.get(cardId);
  if (existing) {
    cardImageCacheBytes -= existing.body.length;
    cardImageCache.delete(cardId);
  }
  while (
    cardImageCache.size >= CARD_IMAGE_CACHE_MAX_ENTRIES ||
    (cardImageCacheBytes + entry.body.length > CARD_IMAGE_CACHE_MAX_BYTES && cardImageCache.size > 0)
  ) {
    const oldestKey = cardImageCache.keys().next().value;
    if (oldestKey === undefined) break;
    const evicted = cardImageCache.get(oldestKey);
    if (evicted) cardImageCacheBytes -= evicted.body.length;
    cardImageCache.delete(oldestKey);
  }
  if (entry.body.length <= CARD_IMAGE_CACHE_MAX_BYTES) {
    cardImageCache.set(cardId, entry);
    cardImageCacheBytes += entry.body.length;
  }
}

// Union Arena sends Cross-Origin-Resource-Policy: same-site, which prevents
// its otherwise public artwork from being used in an <img> on this app. Relay
// only known catalog IDs rather than accepting arbitrary remote URLs.
app.get("/card-images/:cardId", async (req, res) => {
  const cardId = req.params.cardId;
  const card = cardsById[cardId];
  if (!card?.imageUrl) return res.sendStatus(404);

  const etag = `W/"${cardId}"`;
  if (req.headers["if-none-match"] === etag) {
    res.setHeader("Cache-Control", "public, max-age=86400");
    res.setHeader("ETag", etag);
    return res.sendStatus(304);
  }

  const cached = getCachedCardImage(cardId);
  if (cached) {
    res.setHeader("Content-Type", cached.contentType);
    res.setHeader("Cache-Control", "public, max-age=86400");
    res.setHeader("ETag", etag);
    return res.send(cached.body);
  }

  try {
    let pending = inFlightCardImages.get(cardId);
    if (!pending) {
      pending = (async () => {
        const upstream = await fetch(card.imageUrl);
        if (!upstream.ok) return { status: 502 };
        const contentType = upstream.headers.get("content-type") ?? "image/png";
        if (!contentType.startsWith("image/")) return { status: 502 };
        const body = Buffer.from(await upstream.arrayBuffer());
        const entry = { contentType, body };
        setCachedCardImage(cardId, entry);
        return { status: 200, ...entry };
      })();
      inFlightCardImages.set(cardId, pending);
      pending.finally(() => inFlightCardImages.delete(cardId));
    }
    const result = await pending;
    if (result.status !== 200) return res.sendStatus(result.status);
    res.setHeader("Content-Type", result.contentType);
    res.setHeader("Cache-Control", "public, max-age=86400");
    res.setHeader("ETag", etag);
    res.send(result.body);
  } catch (error) {
    console.error("Could not relay card image:", error);
    res.sendStatus(502);
  }
});

app.get("/me", requireAuth, (req, res) => {
  res.json(req.user);
});

// Guest accounts are temporary. Delete only the authenticated guest's own
// Supabase user when they explicitly sign out; disconnects can be temporary.
app.delete("/guest-account", requireAuth, async (req, res) => {
  if (!req.user.isGuest) {
    return res
      .status(403)
      .json({ error: "Only guest accounts can be deleted here." });
  }

  try {
    lobbyService.leaveAccount(req.user.id);
    const { error } = await supabaseAdmin.auth.admin.deleteUser(req.user.id);
    if (error) throw error;
    res.sendStatus(204);
  } catch (error) {
    sendError(res, error, "Could not delete guest account.");
  }
});

// Delete the authenticated account and its associated Supabase data.
app.delete("/account", requireAuth, async (req, res) => {
  try {
    await accountService.deleteAccount(req.user.id);
    res.sendStatus(204);
  } catch (error) {
    sendError(res, error, "Could not delete account.");
  }
});

// Email changes are applied immediately during development, matching the
// project's signup flow where email confirmation is disabled.
app.patch("/account/email", requireAuth, async (req, res) => {
  if (req.user.isGuest) {
    return res.status(403).json({ error: "Guest accounts cannot change email." });
  }

  try {
    res.json(await accountService.updateEmail(req.user.id, req.body?.email));
  } catch (error) {
    sendError(res, error, "Could not update email.");
  }
});

app.use("/decks", createDeckRouter(deckService, requireAuth));

//Sends an error the client can show; hides unexpected server errors
function sendError(res, error, fallback) {
  console.error(fallback, error);
  res
    .status(error.status ?? 500)
    .json({ error: error.status ? error.message : fallback });
}

//Every cosmetic the player owns, and which one of each type is equipped
app.get("/cosmetics", requireAuth, async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  try {
    res.json(await cosmeticService.listInventory(req.user.id));
  } catch (error) {
    sendError(res, error, "Could not load cosmetics.");
  }
});

app.get("/cosmetics/shop", requireAuth, async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  try {
    res.json({ items: await cosmeticService.listShop(req.user.id) });
  } catch (error) {
    console.error("Could not load the cosmetic shop.", error);
    if (
      error.message?.includes("cosmetics.price") ||
      error.message?.includes("column cosmetics.price")
    ) {
      return res.status(503).json({
        error:
          "The cosmetic shop database migration has not been applied. Apply Supabase migration 20261105_cosmetic_shop.sql.",
      });
    }
    sendError(res, error, "Could not load the cosmetic shop.");
  }
});

app.post("/cosmetics/purchase", requireAuth, async (req, res) => {
  try {
    res.json(await cosmeticService.purchase(req.user.id, req.body?.cosmeticId));
  } catch (error) {
    sendError(res, error, "Could not purchase cosmetic.");
  }
});

//Equip an owned cosmetic: { type: "avatar" | "banner" | "board" | "card_back", cosmeticId }
app.post("/cosmetics/equip", requireAuth, async (req, res) => {
  try {
    res.json(await cosmeticService.equip(req.user.id, req.body ?? {}));
  } catch (error) {
    sendError(res, error, "Could not equip cosmetic.");
  }
});

//Gacha packs that are open right now, with prizes, odds, and this player's pity
app.get("/gacha/packs", requireAuth, async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  try {
    res.json({ packs: await gachaService.listPacks(req.user.id) });
  } catch (error) {
    sendError(res, error, "Could not load the gacha.");
  }
});

//Open 1 or 10 cards from a pack: { count: 1 | 10 }. New prizes go to the player's inventory.
app.post("/gacha/packs/:packId/open", requireAuth, async (req, res) => {
  try {
    res.json(
      await gachaService.openPack(
        req.user.id,
        req.params.packId,
        req.body?.count,
      ),
    );
  } catch (error) {
    sendError(res, error, "Could not open the pack.");
  }
});
app.get("/users/search", requireAuth, async (req, res) => {
  try {
    res.json({
      players: await publicProfileService.searchPlayers(req.query.q),
    });
  } catch (error) {
    sendError(res, error, "Could not search players.");
  }
});

app.get("/friends", requireAuth, async (req, res) => {
  try {
    res.json(await friendService.getSocial(req.user.id));
  } catch (error) {
    sendError(res, error, "Could not load friends.");
  }
});
app.post("/friends/requests", requireAuth, async (req, res) => {
  try {
    res.status(201).json(await friendService.sendRequest(req.user.id, req.body?.userId));
  } catch (error) {
    sendError(res, error, "Could not send friend request.");
  }
});
app.post("/friends/requests/:userId/accept", requireAuth, async (req, res) => {
  try {
    res.json(await friendService.acceptRequest(req.user.id, req.params.userId));
  } catch (error) {
    sendError(res, error, "Could not accept friend request.");
  }
});
app.delete("/friends/requests/:userId", requireAuth, async (req, res) => {
  try {
    await friendService.dismissRequest(req.user.id, req.params.userId);
    res.status(204).end();
  } catch (error) {
    sendError(res, error, "Could not remove friend request.");
  }
});
app.delete("/friends/:userId", requireAuth, async (req, res) => {
  try {
    await friendService.removeFriend(req.user.id, req.params.userId);
    res.status(204).end();
  } catch (error) {
    sendError(res, error, "Could not remove friend.");
  }
});

app.get("/community-decks", requireAuth, async (req, res) => {
  try {
    res.json({ decks: await communityDeckService.list(req.query) });
  } catch (error) {
    sendError(res, error, "Could not load community decks.");
  }
});
app.get("/community-decks/mine", requireAuth, async (req, res) => {
  try {
    res.json({ decks: await communityDeckService.listMine(req.user.id, req.query) });
  } catch (error) {
    sendError(res, error, "Could not load your published decks.");
  }
});
app.get("/community-decks/:id", requireAuth, async (req, res) => {
  try {
    res.json({ deck: await communityDeckService.get(req.params.id) });
  } catch (error) {
    sendError(res, error, "Could not load community deck.");
  }
});
app.post("/community-decks", requireAuth, async (req, res) => {
  try {
    const deck = await communityDeckService.publish(req.user.id, req.body?.deckId);
    res.status(201).json({ deck });
  } catch (error) {
    sendError(res, error, "Could not publish deck.");
  }
});
app.delete("/community-decks/:id", requireAuth, async (req, res) => {
  try {
    await communityDeckService.unpublish(req.user.id, req.params.id);
    res.sendStatus(204);
  } catch (error) {
    sendError(res, error, "Could not remove published deck.");
  }
});

//Any player's public profile: name, description, and equipped cosmetics (no email)
app.get("/users/:userId/profile", requireAuth, async (req, res) => {
  try {
    res.json(
      await publicProfileService.getPublicProfile(
        req.params.userId,
        req.user.id,
      ),
    );
  } catch (error) {
    sendError(res, error, "Could not load player profile.");
  }
});
app.get("/leaderboard/ranked", requireAuth, async (_req, res) => {
  try {
    res.json(await publicProfileService.getRankedLeaderboard(_req.user.id, _req.query));
  } catch (error) {
    sendError(res, error, "Could not load ranked leaderboard.");
  }
});
//For getting profile info ie. username, avatar, avalible cosmetics (owned) etc
app.get("/profile", requireAuth, async (req, res) => {
  try {
    const profile = await getProfile(req.user.id, { summary: req.query.summary === "1" });
    res.json(profile);
  } catch (error) {
    console.error("Could not load profile:", error);
    res.status(500).json({ error: "Could not load profile." });
  }
});

app.patch("/profile", requireAuth, async (req, res) => {
  try {
    //Supplies the account ID and clients cannot choose whose row to edit.
    const profile = await updateProfile(req.user.id, req.body ?? {});
    invalidateAuthCache(req.user.id);
    //If the user is already in a lobby, update their displayed name
    lobbyService.updateUsername(req.user.id, profile.username);
    res.json(profile);
  } catch (error) {
    console.error("Could not update profile:", error);
    res.status(error.status ?? 500).json({
      error: error.status ? error.message : "Could not update profile.",
    });
  }
});
  	
  	//Sound, gameplay and tutorial preferences saved to the account.
  	app.get("/settings/preferences", requireAuth, async (req, res) => {
  	  try {
  	    res.setHeader("Cache-Control", "no-store");
  	    res.json(await userSettingsService.getSettings(req.user.id));
  	  } catch (error) {
  	    sendError(res, error, "Could not load settings.");
  	  }
  	});
  	
  	app.patch("/settings/preferences", requireAuth, async (req, res) => {
  	  try {
  	    res.json(await userSettingsService.updateSettings(req.user.id, req.body ?? {}));
  	  } catch (error) {
	    sendError(res, error, "Could not save settings.");
    }
    });

app.get("/profile/match-history", requireAuth, async (req, res) => {
  try {
    res.json({
      matches: await publicProfileService.getMatchHistory(
        req.user.id,
        req.query.limit,
      ),
    });
  } catch (error) {
    sendError(res, error, "Could not load match history.");
  }
});
// Another player's match history, shown on their public profile.
app.get("/users/:userId/match-history", requireAuth, async (req, res) => {
  try {
    res.json({
      matches: await publicProfileService.getPlayerMatchHistory(
        req.params.userId,
        req.user.id,
        req.query.limit,
      ),
    });
  } catch (error) {
    sendError(res, error, "Could not load match history.");
  }
});
// The full summary of one finished match.
app.get("/matches/:matchId/summary", requireAuth, async (req, res) => {
  try {
    res.json(
      await publicProfileService.getMatchSummary(
        req.params.matchId,
        req.user.id,
      ),
    );
  } catch (error) {
    sendError(res, error, "Could not load the match summary.");
  }
});

app.get("/matches/:matchId/replay", requireAuth, async (req, res) => {
  try {
    const replay = await matchService.getReplay(req.params.matchId, req.user.id);
    if (!replay) return res.status(404).json({ error: "Replay unavailable." });
    res.json(replay);
  } catch (error) {
    sendError(res, error, "Could not load the match replay.");
  }
});

app.get("/profile/statistics", requireAuth, async (req, res) => {
  try {
    const deckId =
      typeof req.query.deckId === "string" ? req.query.deckId : null;
    if (deckId) await deckService.getDeck(req.user.id, deckId);
    res.json(
      matchStatistics(
        await loadUserMatchResults(req.user.id),
        req.user.id,
        deckId,
      ),
    );
  } catch (error) {
    sendError(res, error, "Could not load statistics.");
  }
});

//Authenticate each socket connection
io.use(async (socket, next) => {
  try {
    socket.user = await authenticate(socket.handshake.auth.token);
    next();
  } catch (error) {
    console.warn("Socket auth failed:", error.message);
    next(new Error("unauthorized"));
  }
});

//Connect the lobby service to Socket.IO
//The service decides when a lobby update occurs
const lobbyService = new LobbyService((change) => {
  const room = `lobby:${change.code}`;

  // Remove connections that left this lobby
  for (const socketId of change.leaveSocketIds) {
    io.sockets.sockets.get(socketId)?.leave(room);
  }

  for (const socketId of change.kickedSocketIds) {
    io.to(socketId).emit("lobby:kicked", { code: change.code });
  }

  // Add connections that joined this lobby
  for (const socketId of change.joinSocketIds) {
    io.sockets.sockets.get(socketId)?.join(room);
  }

  // Tell remaining members when the lobby state changes
  if (change.lobby) {
    io.to(room).emit("lobby:updated", change.lobby);
  }
});

const accountService = createAccountService(supabaseAdmin, {
  leaveAccount: (userId) => lobbyService.leaveAccount(userId),
});

//Connect users to a match
const matchService = new MatchService(
  (change) => {
    const room = `match:${change.match.id}`; //Groups users

    //Join users before broadcasting so they receive this update too
    //Prevent disconnect user before queue from crashing and adds connected user back
    for (const socketId of change.joinSocketIds) {
      io.sockets.sockets.get(socketId)?.join(room);
    }

    io.to(room).emit("match:updated", change.match);

    //Let participants receive the final update before removing them from the room
    for (const socketId of change.leaveSocketIds) {
      io.sockets.sockets.get(socketId)?.leave(room);
    }

    //Engine state views are sent directly to each player's connected sockets.
    for (const update of change.gameUpdates) {
      for (const socketId of update.socketIds) {
        io.to(socketId).emit("match:gameUpdated", update);
      }
    }

    // Completed bracket matches eliminate one player and may create the next round.
    void handleTournamentMatchChange(change, lobbyService, matchService).catch(
      (error) => {
        io.to(`lobby:${change.match.tournamentCode}`).emit(
          "match:startFailed",
          { error: error.message },
        );
      },
    );
  },
  undefined,
  {
    createGameState: createInitialGame,
    loadPlayerDeck: (userId) => gameDeckService.loadPlayerDeck(userId),
    loadReadyDeck: (userId, deckId) => gameDeckService.inspectDeck(userId, deckId),
    onReadyChanged: (preMatch, socketIds) => {
      for (const socketId of socketIds) io.to(socketId).emit("match:readyUpdated", preMatch);
    },
    // Hidden MMR is used for matchmaking; displayed rank points are not the match rating.
    loadRankedRating: async (userId) => {
      const { data, error } = await supabaseAdmin
        .from("profiles")
        .select("hidden_mmr")
        .eq("id", userId)
        .single();
      if (error || !data) {
        throw new Error(
          `Could not load ranked rating${error ? `: ${error.message}` : "."}`,
        );
      }
      return Number(data.hidden_mmr);
    },
    onSearchFailed: (socketId, error) =>
      io.to(socketId).emit("match:searchFailed", { error }),
    processGameAction,
    awardMatchPoints: async (matchId, playerId, points) =>
      supabaseAdmin.rpc("award_match_points", {
        p_match_id: matchId,
        p_player_id: playerId,
        p_points: points,
      }),
    applyRankedResult: (result) => applyRankedMatchResult(supabaseAdmin, result),
    saveMatchResult,
    loadMatchReplay: async (matchId, viewerId) => {
      const summary = await publicProfileService.getMatchSummary(matchId, viewerId);
      if (!summary) return null;
      const { data, error } = await supabaseAdmin
        .from("match_results")
        .select("replay")
        .eq("id", matchId)
        .maybeSingle();
      if (error) throw new Error(`Could not load replay: ${error.message}`);
      return data?.replay ? { id: matchId, ...data.replay } : null;
    },
  },
); //Create and process authoritative game state for each match.

app.get("/game-deck", requireAuth, (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.json({ selectedDeckId: gameDeckService.selectedId(req.user.id) });
});
app.put("/game-deck", requireAuth, async (req, res) => {
  try {
    if (
      matchService.userMatch.has(req.user.id) ||
      matchService.userReadyCheck.has(req.user.id) ||
      matchService.queuedUser.has(req.user.id) ||
      matchService.startingUsers.has(req.user.id)
    ) {
      return res.status(409).json({
        error: "Leave matchmaking or finish your match before changing decks.",
      });
    }
    const selectedDeckId = await gameDeckService.select(
      req.user.id,
      req.body?.deckId,
    );
    res.json({ selectedDeckId });
  } catch (error) {
    sendError(res, error, "Could not select deck.");
  }
});

//Allow for replys/callbacks to client instead of repeating checks/fails
function reply(callback, result) {
  if (typeof callback === "function") {
    callback(result);
  }
}

//Io listens and connects users
io.on("connection", (socket) => {
  onlineUserSocketCounts.set(
    socket.user.id,
    (onlineUserSocketCounts.get(socket.user.id) ?? 0) + 1,
  );
  if (socket.user.isGuest) {
    guestSocketCounts.set(
      socket.user.id,
      (guestSocketCounts.get(socket.user.id) ?? 0) + 1,
    );
    void guestAccountCleanup.markOnline(socket.user);
  }
  console.log(`${socket.user.username} connected`);

  //Create lobby
  socket.on("lobby:create", (callback) => {
    try {
      const lobby = lobbyService.createLobby(
        socket.id,
        socket.user.id,
        socket.user.username,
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

  // Create a tournament room with a client-selected capacity (defaulted by the service).
  socket.on("tournament:create", (requestedMaxPlayers, callback) => {
    if (typeof requestedMaxPlayers === "function") {
      callback = requestedMaxPlayers;
      requestedMaxPlayers = undefined;
    }
    try {
      const lobby = lobbyService.createLobby(
        socket.id,
        socket.user.id,
        socket.user.username,
        "tournament",
        requestedMaxPlayers,
      );
      reply(callback, { ok: true, lobby });
    } catch (error) {
      reply(callback, {
        ok: false,
        error: error.message || "Could not create tournament.",
      });
    }
  });

  // Only an available, connected roster can be shuffled into the first round.
  socket.on("tournament:start", async (callback) => {
    try {
      const lobby = lobbyService.getLobbyForUser(socket.user.id);
      if (!lobby || lobby.type !== "tournament") {
        throw new Error("Join a tournament lobby before starting it.");
      }
      if (
        lobby.members.some(
          (player) =>
            matchService.userMatch.has(player.id) ||
            matchService.userReadyCheck.has(player.id) ||
            matchService.queuedUser.has(player.id),
        )
      ) {
        throw new Error(
          "Every player must be available before the tournament starts.",
        );
      }
      if (lobby.hostId !== socket.user.id)
        throw new Error("Only the tournament host can start it.");
      const prepared = await matchService.preparePlayersForMatch(lobby.members);
      const current = lobbyService.getLobbyForUser(socket.user.id);
      if (
        !current ||
        current.code !== lobby.code ||
        current.members.map((p) => p.id).join() !==
          lobby.members.map((p) => p.id).join()
      ) {
        throw new Error("The tournament roster changed. Try starting again.");
      }
      if (
        current.members.some(
          (player) =>
            matchService.userMatch.has(player.id) ||
            matchService.userReadyCheck.has(player.id) ||
            matchService.queuedUser.has(player.id) ||
            matchService.startingUsers.has(player.id),
        )
      ) {
        throw new Error(
          "Every player must be available before the tournament starts.",
        );
      }
      const decks = new Map(prepared.map((player) => [player.id, player.deck]));
      // Commit all first-round games synchronously after the whole roster passes validation.
      const tournament = lobbyService.startTournament(socket.user.id);
      for (const pairing of tournament.pairings) {
        matchService.createMatchForPlayers(
          pairing.map((player) => ({ ...player, deck: decks.get(player.id) })),
          "tournament",
          tournament.code,
        );
      }
      reply(callback, { ok: true, lobby: tournament.lobby });
    } catch (error) {
      reply(callback, {
        ok: false,
        error: error.message || "Could not start tournament.",
      });
    }
  });

  //Join lobby
  socket.on("lobby:join", (code, callback) => {
    try {
      const lobby = lobbyService.joinLobby(
        socket.id,
        socket.user.id,
        socket.user.username,
        code,
      );

      reply(callback, { ok: true, lobby });
    } catch (error) {
      reply(callback, {
        ok: false,
        error: error.message || "Could not join lobby.",
      });
    }
  });

  //Leave lobby
  socket.on("lobby:leave", (callback) => {
    lobbyService.leaveAccount(socket.user.id);
    reply(callback, { ok: true });
  });

  socket.on("lobby:kick", (targetUserId, callback) => {
    try {
      lobbyService.kickMember(socket.user.id, targetUserId);
      reply(callback, { ok: true });
    } catch (error) {
      reply(callback, {
        ok: false,
        error: error.message || "Could not kick player.",
      });
    }
  });

  // Public searches either join the queue or return the pair's ready check.
  socket.on("match:find", async (mode, callback) => {
    try {
      if (mode !== "casual" && mode !== "ranked") {
        throw new Error("Choose casual or ranked matchmaking.");
      }
      const result = await matchService.findPublicMatch(
        socket.id,
        socket.user.id,
        socket.user.username,
        mode,
      );
      reply(callback, { ok: true, ...result });
    } catch (error) {
      reply(callback, {
        ok: false,
        error: error.message || "Could not search for a match.",
      });
    }
  });

  //Remove player from the public queue.
  socket.on("match:cancelSearch", (callback) => {
    const cancelled = matchService.cancelPublicSearch(
      socket.id,
      socket.user.id,
    );
    reply(callback, { ok: true, cancelled });
  });

  socket.on("match:readyGet", (request, callback) => {
    try {
      const id = request?.id ?? matchService.userReadyCheck.get(socket.user.id)?.id;
      if (id && matchService.userMatch.get(socket.user.id) === id) {
        const match = matchService.reconnectMatch(socket.id, socket.user.id, socket.user.username, id);
        return reply(callback, { ok: true, match });
      }
      const preMatch = matchService.joinReadyCheck(id, socket.user.id, socket.id);
      reply(callback, { ok: true, preMatch });
    } catch (error) {
      reply(callback, { ok: false, error: error.message });
    }
  });

  socket.on("match:readySelect", async (request, callback) => {
    try {
      const preMatch = await matchService.selectReadyDeck(request?.id, socket.user.id, request?.deckId);
      reply(callback, { ok: true, preMatch });
    } catch (error) {
      reply(callback, { ok: false, error: error.message });
    }
  });

  socket.on("match:readySet", async (request, callback) => {
    try {
      const result = await matchService.setReady(request?.id, socket.user.id, request?.ready, request?.revision);
      reply(callback, { ok: true, ...result });
    } catch (error) {
      reply(callback, { ok: false, error: error.message });
    }
  });

  socket.on("match:readyLeave", (request, callback) => {
    try {
      matchService.cancelReadyCheck(request?.id, socket.user.id);
      reply(callback, { ok: true });
    } catch (error) {
      reply(callback, { ok: false, error: error.message });
    }
  });

  //Private queue/only a host can start a match for a full two-player lobby.
  socket.on("match:startPrivate", async (callback) => {
    try {
      //Uses the authenticated user ID
      const lobby = lobbyService.getLobbyForUser(socket.user.id);
      if (!lobby)
        throw new Error("Join a private lobby before starting a match.");
      if (lobby.type === "tournament")
        throw new Error("Tournament brackets are not available yet.");
      if (lobby.hostId !== socket.user.id)
        throw new Error("Only the lobby host can start the match.");
      if (lobby.members.length !== 2)
        throw new Error("The lobby needs two players to start a match.");

      const match = await matchService.startMatchForPlayers(lobby.members);
      reply(callback, { ok: true, match });
    } catch (error) {
      reply(callback, {
        ok: false,
        error: error.message || "Could not start private match.",
      });
    }
  });

  //Restore a disconnected player during the grace period
  socket.on("match:reconnect", (request, callback) => {
    if (typeof request === "function") {
      callback = request;
      request = {};
    }
    try {
      const preMatch = matchService.joinRematchReadyCheck(request?.matchId, socket.user.id, socket.id);
      if (preMatch) return reply(callback, { ok: true, preMatch });
      const match = matchService.reconnectMatch(
        socket.id,
        socket.user.id,
        socket.user.username,
        request?.matchId,
      );
      const gameView = matchService.getPlayerGameView(
        matchService.matches.get(match.id),
        socket.user.id,
      );
      reply(callback, {
        ok: true,
        match,
        gameView,
        opponentRequestedRematch: matchService.hasOpponentRequestedRematch(
          match.id,
          socket.user.id,
        ),
        rematchRequested: matchService.hasRequestedRematch(
          match.id,
          socket.user.id,
        ),
      });
    } catch (error) {
      reply(callback, {
        ok: false,
        error: error.message || "Could not reconnect to match.",
      });
    }
  });

  //Process a player's intent against the server-held engine state.
  registerMatchActionHandler(socket, matchService);

  //End the match early when a player concedes
  socket.on("match:forfeit", async (callback) => {
    try {
      const match = await matchService.forfeitUser(socket.user.id);
      const gameView = matchService.getPlayerGameView(
        matchService.matches.get(match.id),
        socket.user.id,
      );
      reply(callback, { ok: true, match, gameView });
    } catch (error) {
      reply(callback, {
        ok: false,
        error: error.message || "Could not forfeit match.",
      });
    }
  });

  // Both participants must accept the rematch before opening its ready check.
  socket.on("match:rematchRequest", async ({ matchId } = {}, callback) => {
    try {
      const result = await matchService.requestRematch(
        matchId,
        socket.user.id,
        socket.id,
      );
      if (result.started) {
        for (const socketId of result.socketIds) {
          if (io.sockets.sockets.has(socketId)) {
            io.to(socketId).emit("match:rematchStarted", {
              previousMatchId: result.previousMatchId,
              preMatch: result.preMatch,
            });
          }
        }
        reply(callback, { ok: true, waiting: false, preMatch: result.preMatch });
        return;
      }

      for (const socketId of result.opponentSocketIds) {
        if (io.sockets.sockets.has(socketId)) {
          io.to(socketId).emit("match:rematchRequested", {
            matchId,
            username: socket.user.username,
          });
        }
      }
      reply(callback, { ok: true, waiting: true });
    } catch (error) {
      reply(callback, {
        ok: false,
        error: error.message || "Could not request a rematch.",
      });
    }
  });

  // GUI: emit match:get with matchId when opening or reloading the match screen.
  socket.on("match:get", (matchId, callback) => {
    const match = matchService.getMatch(matchId);
    if (!match)
      return reply(callback, { ok: false, error: "Match not found." });
    socket.join(`match:${match.id}`);
    reply(callback, { ok: true, match });
  });

  //Handle disconnect
  socket.on("disconnect", () => {
    lobbyService.leaveLobby(socket.id);
    matchService.leaveSocket(socket.id);
    matchService.leaveReadySocket(socket.id, socket.user.id);
    matchService.leaveRematchSocket(socket.id);
    const remainingConnections = Math.max(
      0,
      (onlineUserSocketCounts.get(socket.user.id) ?? 1) - 1,
    );
    if (remainingConnections === 0)
      onlineUserSocketCounts.delete(socket.user.id);
    else onlineUserSocketCounts.set(socket.user.id, remainingConnections);
    if (socket.user.isGuest) {
      const remaining = Math.max(
        0,
        (guestSocketCounts.get(socket.user.id) ?? 1) - 1,
      );
      if (remaining === 0) guestSocketCounts.delete(socket.user.id);
      else guestSocketCounts.set(socket.user.id, remaining);

      // Allow a quick reconnect to reuse the account before starting its offline window.
      setTimeout(() => {
        if (!guestSocketCounts.has(socket.user.id)) {
          void guestAccountCleanup.markOffline(socket.user);
        }
      }, 2000).unref?.();
    }
    console.log(`${socket.user.username} disconnected`);
  });
});

async function initializeGuestAccounts() {
  try {
    // Mark guests left online by a prior process as offline after a restart.
    await guestAccountCleanup.markUntrackedGuestsOffline();
    await sweepExpiredGuests();
  } catch (error) {
    console.error("Could not initialize guest account cleanup:", error);
  }
}

function startServer() {
  const port = Number(process.env.PORT) || 3000;
  server.listen(port, "0.0.0.0", () => {
    console.log(`listening on port ${port}`);
  });
  // Keep remote guest cleanup from delaying Render's server readiness.
  void initializeGuestAccounts();
}

void startServer();

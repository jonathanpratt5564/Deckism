// npm run test:socket
// - Separates casual and ranked queues, and moves a player to the new queue when they change modes.
// - Checks tournament and private lobby codes, tournament capacity, random pairing, byes, elimination, and
//   bracket advancement after a match result.
// - Checks starting hands, first-player choice, both mulligans, and life setup. Opponent views hide hands
//   and life card identities.
// - Reuses the authoritative response for duplicate concurrent requests without advancing the game version
//   twice.
// - Rejects unsupported, wrong-phase, and stale requests without committing.
// - Rejects replaying a card already played and moving a card outside the energy line.
// - Commits a legal play and move through authenticated sockets, including AP spend, energy changes, hand and
//   deck counts, and both clients' board updates.
// - Checks phase advancement, turn handoff, draw counts, next-round state, and synchronized game versions.

import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";
import { createRequire } from "node:module";
import http from "node:http";
import { move } from "../../../engine/src/gameActions.ts";
import { jjkBlueSukunaStarterDeck } from "../../../shared/src/starterDecks/jjkBlueSukunaStarterDeck.ts";
import { createInitialGame } from "../../../server/services/gameSetupService.js";
import { processGameAction } from "../../../engine/src/actionProcessor.ts";
import { MatchService } from "../../../server/services/matchService.js";
import { LobbyService } from "../../../server/services/lobbyService.js";
import { handleTournamentMatchChange } from "../../../server/services/tournamentMatchHandler.js";
import { registerMatchActionHandler } from "../../../server/services/matchSocketHandlers.js";

const requireFromServer = createRequire(new URL("../../../server/package.json", import.meta.url));
const { Server } = requireFromServer("socket.io");
const { io: createClient } = requireFromServer("socket.io-client");

test("casual and ranked matchmaking stay in separate queues", async () => {
  const matchService = new MatchService(() => {});

  assert.deepEqual(
    await matchService.findPublicMatch("casual-1", "casual-player", "Casual", "casual"),
    { queued: true },
  );
  assert.deepEqual(
    await matchService.findPublicMatch("ranked-1", "ranked-player", "Ranked", "ranked"),
    { queued: true },
  );

  const rankedResult = await matchService.findPublicMatch(
    "ranked-2",
    "ranked-player-2",
    "Ranked 2",
    "ranked",
  );
  assert.equal(rankedResult.queued, false);
  assert.equal(rankedResult.preMatch.mode, "ranked");
  assert.deepEqual(
    rankedResult.preMatch.players.map((player) => player.id),
    ["ranked-player", "ranked-player-2"],
  );

  const casualResult = await matchService.findPublicMatch(
    "casual-2",
    "casual-player-2",
    "Casual 2",
    "casual",
  );
  assert.equal(casualResult.queued, false);
  assert.equal(casualResult.preMatch.mode, "casual");
  assert.deepEqual(
    casualResult.preMatch.players.map((player) => player.id),
    ["casual-player", "casual-player-2"],
  );
});

test("searching in another mode moves the player to that mode's queue", async () => {
  const matchService = new MatchService(() => {});
  await matchService.findPublicMatch("player-1", "player-1", "Player 1", "casual");
  await matchService.findPublicMatch("player-2", "player-2", "Player 2", "ranked");

  const movedPlayer = await matchService.findPublicMatch(
    "player-1",
    "player-1",
    "Player 1",
    "ranked",
  );

  assert.equal(movedPlayer.queued, false);
  assert.equal(movedPlayer.preMatch.mode, "ranked");
  assert.deepEqual(
    movedPlayer.preMatch.players.map((player) => player.id),
    ["player-2", "player-1"],
  );
  assert.deepEqual(matchService.publicQueues.casual, []);
  assert.deepEqual(matchService.publicQueues.ranked, []);
});

test("tournament lobby codes identify the mode and enforce the selected capacity", () => {
  const lobbyService = new LobbyService();
  const created = lobbyService.createLobby("socket-1", "player-1", "Player 1", "tournament", 3);

  assert.match(created.code, /^t[A-Z2-9]{5}$/);
  assert.equal(created.type, "tournament");
  assert.equal(created.maxPlayers, 3);
  assert.equal(
    lobbyService.joinLobby("socket-2", "player-2", "Player 2", created.code.toUpperCase()).code,
    created.code,
  );
  lobbyService.joinLobby("socket-3", "player-3", "Player 3", created.code);
  assert.throws(
    () => lobbyService.joinLobby("socket-4", "player-4", "Player 4", created.code),
    /Lobby is full/,
  );
  assert.throws(
    () => lobbyService.createLobby("socket-x", "player-x", "Player X", "tournament", 21),
    /between 2 and 20/,
  );

  const privateLobby = lobbyService.createLobby("private-socket", "private-host", "Private Host");
  assert.match(privateLobby.code, /^p[A-Z2-9]{5}$/);
  assert.equal(privateLobby.maxPlayers, 2);
});

test("tournament randomly pairs each round, advances a bye, and eliminates match losers", () => {
  const lobbyService = new LobbyService();
  const players = Array.from({ length: 5 }, (_, index) => ({
    id: `tournament-player-${index + 1}`,
    socketId: `tournament-socket-${index + 1}`,
    username: `Tournament Player ${index + 1}`,
  }));
  const lobby = lobbyService.createLobby(
    players[0].socketId,
    players[0].id,
    players[0].username,
    "tournament",
    players.length,
  );
  for (const player of players.slice(1)) {
    lobbyService.joinLobby(player.socketId, player.id, player.username, lobby.code);
  }

  const firstRound = lobbyService.startTournament(players[0].id);
  assert.equal(firstRound.lobby.tournamentStarted, true);
  assert.equal(firstRound.lobby.tournamentRound, 1);
  assert.equal(firstRound.pairings.length, 2);
  const initialByeId = firstRound.lobby.members.find((member) => member.bye)?.id;
  assert.ok(initialByeId, "one randomly selected player should receive the odd-player bye");

  const pairedIds = firstRound.pairings.flatMap((pairing) => pairing.map((player) => player.id));
  assert.equal(new Set(pairedIds).size, 4);
  assert.equal(pairedIds.includes(initialByeId), false);
  assert.deepEqual(new Set([...pairedIds, initialByeId]), new Set(players.map((player) => player.id)));

  const [firstPair, secondPair] = firstRound.pairings;
  assert.equal(
    lobbyService.recordTournamentMatch(lobby.code, "round-1-match-1", firstPair[0].id, firstPair[1].id),
    null,
    "the next round should wait for every current match",
  );
  // Repeated result notifications must not count the same match twice.
  lobbyService.recordTournamentMatch(lobby.code, "round-1-match-1", firstPair[0].id, firstPair[1].id);
  const secondRound = lobbyService.recordTournamentMatch(
    lobby.code,
    "round-1-match-2",
    secondPair[0].id,
    secondPair[1].id,
  );
  assert.equal(secondRound.pairings.length, 1);
  let state = lobbyService.getLobbyState(lobbyService.lobbies.get(lobby.code));
  assert.equal(state.tournamentRound, 2);
  assert.equal(state.members.filter((member) => member.eliminated).length, 2);
  assert.equal(state.members.find((member) => member.id === initialByeId).eliminated, false);

  const [thirdRoundPair] = secondRound.pairings[0];
  const thirdRound = lobbyService.recordTournamentMatch(
    lobby.code,
    "round-2-match-1",
    thirdRoundPair.id,
    secondRound.pairings[0][1].id,
  );
  assert.equal(thirdRound.pairings.length, 1);
  state = lobbyService.getLobbyState(lobbyService.lobbies.get(lobby.code));
  assert.equal(state.tournamentRound, 3);
  assert.equal(state.members.filter((member) => member.eliminated).length, 3);

  const [finalPair] = thirdRound.pairings[0];
  const finalResult = lobbyService.recordTournamentMatch(
    lobby.code,
    "round-3-final",
    finalPair.id,
    thirdRound.pairings[0][1].id,
  );
  assert.equal(finalResult, null);
  state = lobbyService.getLobbyState(lobbyService.lobbies.get(lobby.code));
  assert.equal(state.tournamentChampionId, finalPair.id);
  assert.equal(state.members.filter((member) => member.eliminated).length, 4);
  assert.equal(state.members.find((member) => member.id === finalPair.id).eliminated, false);
});

test("a real tournament match result advances the lobby bracket", async () => {
  const lobbyService = new LobbyService();
  const lobby = lobbyService.createLobby("winner-socket", "bracket-winner", "Winner", "tournament", 2);
  lobbyService.joinLobby("loser-socket", "bracket-loser", "Loser", lobby.code);
  let matchService;
  matchService = new MatchService((change) =>
    handleTournamentMatchChange(change, lobbyService, matchService),
  );

  const started = lobbyService.startTournament("bracket-winner");
  const createdMatch = matchService.createMatchForPlayers(started.pairings[0], "tournament", lobby.code);
  assert.equal(createdMatch.matchType, "tournament");
  assert.equal(createdMatch.tournamentCode, lobby.code);

  await matchService.forfeitUser("bracket-loser");
  const state = lobbyService.getLobbyState(lobbyService.lobbies.get(lobby.code));
  assert.equal(state.tournamentChampionId, "bracket-winner");
  assert.equal(state.members.find((member) => member.id === "bracket-loser").eliminated, true);
  assert.equal(state.members.find((member) => member.id === "bracket-winner").eliminated, false);
});

function emitAction(socket, request) {
  return new Promise((resolve) => socket.emit("match:action", request, resolve));
}

async function advancePhase(socket, matchId, requestId, expectedVersion, firstClient, secondClient) {
  const firstUpdate = once(firstClient, "match:gameUpdated");
  const secondUpdate = once(secondClient, "match:gameUpdated");
  const response = await emitAction(socket, {
    matchId,
    requestId,
    expectedVersion,
    action: { type: "advancePhase" },
  });
  const [[first], [second]] = await Promise.all([firstUpdate, secondUpdate]);
  return { response, firstView: first.view, secondView: second.view };
}

test("authenticated socket action commits through the engine and rejects stale or unsupported actions", async (t) => {
  const httpServer = http.createServer();
  const ioServer = new Server(httpServer);
  ioServer.use((socket, next) => {
    socket.user = { id: socket.handshake.auth.userId };
    next();
  });

  const matchService = new MatchService((change) => {
    for (const update of change.gameUpdates) {
      for (const socketId of update.socketIds) {
        ioServer.to(socketId).emit("match:gameUpdated", update);
      }
    }
  }, 1000, {
    createGameState: (players) => createInitialGame(players.map((player) => ({ ...player, deck: { ...jjkBlueSukunaStarterDeck, isDraft: false } }))),
    processGameAction,
  });

  ioServer.on("connection", (socket) => registerMatchActionHandler(socket, matchService));
  httpServer.listen(0, "127.0.0.1");
  await once(httpServer, "listening");
  const address = httpServer.address();
  assert.ok(address && typeof address === "object");

  const firstClient = createClient(`http://127.0.0.1:${address.port}`, {
    auth: { userId: "player-one" },
    reconnection: false,
  });
  const secondClient = createClient(`http://127.0.0.1:${address.port}`, {
    auth: { userId: "player-two" },
    reconnection: false,
  });
  t.after(async () => {
    firstClient.disconnect();
    secondClient.disconnect();
    await new Promise((resolve) => ioServer.close(resolve));
  });

  const firstConnected = once(firstClient, "connect");
  const secondConnected = once(secondClient, "connect");
  firstClient.connect();
  secondClient.connect();
  await Promise.all([firstConnected, secondConnected]);

  const firstViewUpdate = once(firstClient, "match:gameUpdated");
  const secondViewUpdate = once(secondClient, "match:gameUpdated");
  const publicMatch = matchService.createMatchForPlayers([
    { id: "player-one", username: "One", socketIds: [firstClient.id] },
    { id: "player-two", username: "Two", socketIds: [secondClient.id] },
  ], "casual");
  const [[firstUpdate], [secondUpdate]] = await Promise.all([firstViewUpdate, secondViewUpdate]);
  const firstView = firstUpdate.view;
  const secondView = secondUpdate.view;

  assert.equal(firstView.you.hand.length, 7);
  assert.equal(secondView.you.hand.length, 7);
  assert.equal("hand" in firstView.opponent, false);
  assert.equal("hand" in secondView.opponent, false);
  assert.equal(firstView.version, 0);
  assert.equal(secondView.version, 0);

  const internalMatch = matchService.matches.get(publicMatch.id);
  const activePlayer = internalMatch.players.find(
    (player) => player.enginePlayerId === internalMatch.gameState.activePlayer,
  );
  const activeClient = activePlayer.id === "player-one" ? firstClient : secondClient;
  const inactiveClient = activeClient === firstClient ? secondClient : firstClient;
  const activeView = activeClient === firstClient ? firstView : secondView;

  const nextFirstView = once(firstClient, "match:gameUpdated");
  const nextSecondView = once(secondClient, "match:gameUpdated");
  const chooseFirstRequest = {
    matchId: publicMatch.id,
    requestId: "choose-first-1",
    expectedVersion: 0,
    action: { type: "chooseFirstPlayer", wantsFirst: true },
  };
  const [success, concurrentRetry] = await Promise.all([
    emitAction(activeClient, chooseFirstRequest),
    emitAction(activeClient, chooseFirstRequest),
  ]);
  const [[firstAfterActionUpdate], [secondAfterActionUpdate]] = await Promise.all([nextFirstView, nextSecondView]);
  const firstAfterAction = firstAfterActionUpdate.view;
  const secondAfterAction = secondAfterActionUpdate.view;

  assert.equal(success.ok, true);
  assert.equal(success.version, 1);
  assert.equal(success.view.phase, "mulliganFirstPlayer");
  assert.equal(firstAfterAction.version, 1);
  assert.equal(secondAfterAction.version, 1);
  assert.notEqual(firstAfterAction.you.hand[0].instanceId, secondAfterAction.you.hand[0].instanceId);
  assert.equal(activeView.canChooseFirstPlayer, true);
  assert.equal(activeClient === firstClient ? firstAfterAction.canMulligan : secondAfterAction.canMulligan, true);
  assert.deepEqual(concurrentRetry, success);
  assert.equal(matchService.matches.get(publicMatch.id).gameVersion, 1);

  const firstMulliganUpdate = once(firstClient, "match:gameUpdated");
  const secondMulliganUpdate = once(secondClient, "match:gameUpdated");
  const firstMulligan = await emitAction(activeClient, {
    matchId: publicMatch.id,
    requestId: "mulligan-first-1",
    expectedVersion: 1,
    action: { type: "mulligan", wantsMulligan: true },
  });
  await Promise.all([firstMulliganUpdate, secondMulliganUpdate]);
  assert.equal(firstMulligan.ok, true);
  assert.equal(firstMulligan.version, 2);
  assert.equal(firstMulligan.view.phase, "mulliganSecondPlayer");
  assert.equal(firstMulligan.view.yourTurn, false);
  assert.equal(firstMulligan.view.you.hand.length, 7);
  assert.equal(firstMulligan.view.you.deckCount, 43);

  const secondMulliganUpdate1 = once(firstClient, "match:gameUpdated");
  const secondMulliganUpdate2 = once(secondClient, "match:gameUpdated");
  const secondMulligan = await emitAction(inactiveClient, {
    matchId: publicMatch.id,
    requestId: "mulligan-second-1",
    expectedVersion: 2,
    action: { type: "mulligan", wantsMulligan: false },
  });
  const [[firstAfterLifeUpdate], [secondAfterLifeUpdate]] = await Promise.all([
    secondMulliganUpdate1,
    secondMulliganUpdate2,
  ]);
  const firstPlayerView = (activeClient === firstClient ? firstAfterLifeUpdate : secondAfterLifeUpdate).view;
  const secondPlayerView = (activeClient === firstClient ? secondAfterLifeUpdate : firstAfterLifeUpdate).view;
  assert.equal(secondMulligan.ok, true);
  assert.equal(secondMulligan.version, 3);
  assert.equal(secondMulligan.view.phase, "mainFirstPlayer");
  assert.equal(secondMulligan.view.you.lifeCount, 7);
  assert.equal(secondMulligan.view.you.deckCount, 36);
  assert.match(secondMulligan.events[0], /life cards were dealt/);
  assert.equal(firstPlayerView.phase, "mainFirstPlayer");
  assert.equal(firstPlayerView.yourTurn, true);
  assert.equal(firstPlayerView.you.hand.length, 7);
  assert.equal(firstPlayerView.you.deckCount, 36);
  assert.equal(firstPlayerView.you.lifeCount, 7);
  assert.equal(secondPlayerView.phase, "mainFirstPlayer");
  assert.equal(secondPlayerView.yourTurn, false);
  assert.equal(secondPlayerView.you.hand.length, 7);
  assert.equal(secondPlayerView.you.deckCount, 36);
  assert.equal(secondPlayerView.you.lifeCount, 7);
  assert.equal(firstPlayerView.opponent.lifeCount, 7);
  assert.equal(secondPlayerView.opponent.lifeCount, 7);
  assert.equal("life" in firstPlayerView.you, false);
  assert.equal("life" in firstPlayerView.opponent, false);

  // Set up simple supported cards so the test can exercise play and movement actions.
  const gameState = matchService.matches.get(publicMatch.id).gameState;
  const firstPlayerState = gameState[gameState.firstPlayer];
  const plainCharacter = firstPlayerState.hand.find((card) => card.card.id === "JJK-1-106")
    ?? firstPlayerState.deck.find((card) => card.card.id === "JJK-1-106");
  assert.ok(plainCharacter, "The starter deck should contain the no-effect character used by this test.");
  if (!firstPlayerState.hand.includes(plainCharacter)) {
    move(plainCharacter, plainCharacter.location, firstPlayerState.hand, "top");
  }
  const firstHandBeforePlay = firstPlayerState.hand.length;
  const firstDeckBeforePlay = firstPlayerState.deck.length;

  const secondPlayerState = gameState[gameState.secondPlayer];
  const energyCharacter = secondPlayerState.hand.find((card) => card.card.type === "Character")
    ?? secondPlayerState.deck.find((card) => card.card.type === "Character");
  assert.ok(energyCharacter, "The starter deck should contain a character for the move scenario.");
  move(energyCharacter, energyCharacter.location, secondPlayerState.energyLine, "top");
  const secondHandAfterFixture = secondPlayerState.hand.length;
  const secondDeckAfterFixture = secondPlayerState.deck.length;

  const unsupported = await emitAction(activeClient, {
    matchId: publicMatch.id,
    requestId: "unsupported-1",
    expectedVersion: 3,
    action: { type: "unsupportedAction" },
  });
  assert.equal(unsupported.ok, false);
  assert.match(unsupported.error, /not supported/);
  assert.equal(unsupported.version, 3);

  const wrongPhase = await emitAction(activeClient, {
    matchId: publicMatch.id,
    requestId: "mulligan-out-of-phase-1",
    expectedVersion: 3,
    action: { type: "mulligan", wantsMulligan: false },
  });
  assert.equal(wrongPhase.ok, false);
  assert.match(wrongPhase.error, /not waiting for a mulligan/);
  assert.equal(wrongPhase.version, 3);

  const stale = await emitAction(inactiveClient, {
    matchId: publicMatch.id,
    requestId: "stale-1",
    expectedVersion: 0,
    action: { type: "chooseFirstPlayer", wantsFirst: false },
  });
  assert.equal(stale.ok, false);
  assert.match(stale.error, /old match state/);
  assert.equal(stale.version, 3);
  assert.equal(matchService.matches.get(publicMatch.id).gameVersion, 3);

  const playUpdate1 = once(firstClient, "match:gameUpdated");
  const playUpdate2 = once(secondClient, "match:gameUpdated");
  const played = await emitAction(activeClient, {
    matchId: publicMatch.id,
    requestId: "play-character-1",
    expectedVersion: 3,
    action: { type: "playCharacter", instanceId: plainCharacter.instanceId, line: "energyLine" },
  });
  const [[firstAfterPlay], [secondAfterPlay]] = await Promise.all([playUpdate1, playUpdate2]);
  assert.equal(played.ok, true);
  assert.equal(played.version, 4);
  assert.equal(played.view.you.hand.length, firstHandBeforePlay - 1);
  assert.equal(played.view.you.deckCount, firstDeckBeforePlay);
  assert.equal(played.view.you.energyLine.some((card) => card.instanceId === plainCharacter.instanceId), true);
  assert.equal(played.view.you.energyTotal, plainCharacter.energyGeneration);
  assert.equal(played.view.you.energyActive, 0);
  assert.equal(played.view.you.ap.some((card) => card.faceUp && card.active), false);
  const opponentAfterPlay = activeClient === firstClient ? secondAfterPlay.view : firstAfterPlay.view;
  assert.equal(opponentAfterPlay.opponent.energyLine.some((card) => card.instanceId === plainCharacter.instanceId), true);

  const repeatedPlay = await emitAction(activeClient, {
    matchId: publicMatch.id,
    requestId: "play-character-repeat-1",
    expectedVersion: 4,
    action: { type: "playCharacter", instanceId: plainCharacter.instanceId, line: "energyLine" },
  });
  assert.equal(repeatedPlay.ok, false);
  assert.match(repeatedPlay.error, /not in your hand/);
  assert.equal(repeatedPlay.version, 4);

  const firstPhase = await advancePhase(activeClient, publicMatch.id, "phase-main-1", 4, firstClient, secondClient);
  assert.equal(firstPhase.response.ok, true);
  assert.equal(firstPhase.response.version, 5);
  assert.equal(firstPhase.response.view.phase, "endFirstPlayer");
  assert.equal(firstPhase.firstView.version, 5);
  assert.equal(firstPhase.secondView.version, 5);

  const secondPhase = await advancePhase(activeClient, publicMatch.id, "phase-end-1", 5, firstClient, secondClient);
  assert.equal(secondPhase.response.ok, true);
  assert.equal(secondPhase.response.version, 6);
  assert.equal(secondPhase.response.view.phase, "drawSecondPlayer");

  const secondMovePhase = await advancePhase(inactiveClient, publicMatch.id, "phase-draw-2", 6, firstClient, secondClient);
  assert.equal(secondMovePhase.response.ok, true);
  assert.equal(secondMovePhase.response.version, 7);
  assert.equal(secondMovePhase.response.view.phase, "moveSecondPlayer");
  const firstSeatAfterTurn = activeClient === firstClient ? secondMovePhase.firstView : secondMovePhase.secondView;
  const secondSeatAfterTurn = activeClient === firstClient ? secondMovePhase.secondView : secondMovePhase.firstView;
  assert.equal(firstSeatAfterTurn.yourTurn, false);
  assert.equal(secondSeatAfterTurn.yourTurn, true);
  assert.equal(secondSeatAfterTurn.you.hand.length, secondHandAfterFixture + 1);
  assert.equal(secondSeatAfterTurn.you.deckCount, secondDeckAfterFixture - 1);

  const secondMoveUpdate1 = once(firstClient, "match:gameUpdated");
  const secondMoveUpdate2 = once(secondClient, "match:gameUpdated");
  const moved = await emitAction(inactiveClient, {
    matchId: publicMatch.id,
    requestId: "move-to-front-1",
    expectedVersion: 7,
    action: { type: "moveToFront", instanceId: energyCharacter.instanceId },
  });
  const [[firstAfterMove], [secondAfterMove]] = await Promise.all([secondMoveUpdate1, secondMoveUpdate2]);
  assert.equal(moved.ok, true);
  assert.equal(moved.version, 8);
  assert.equal(moved.view.phase, "moveSecondPlayer");
  assert.equal(moved.view.you.energyLine.some((card) => card.instanceId === energyCharacter.instanceId), false);
  assert.equal(moved.view.you.frontLine.some((card) => card.instanceId === energyCharacter.instanceId), true);
  const firstPlayerAfterMove = activeClient === firstClient ? firstAfterMove.view : secondAfterMove.view;
  const secondPlayerAfterMove = activeClient === firstClient ? secondAfterMove.view : firstAfterMove.view;
  assert.equal(firstPlayerAfterMove.opponent.frontLine.some((card) => card.instanceId === energyCharacter.instanceId), true);
  assert.equal(secondPlayerAfterMove.you.frontLine.some((card) => card.instanceId === energyCharacter.instanceId), true);

  const invalidMove = await emitAction(inactiveClient, {
    matchId: publicMatch.id,
    requestId: "move-to-front-invalid-1",
    expectedVersion: 8,
    action: { type: "moveToFront", instanceId: energyCharacter.instanceId },
  });
  assert.equal(invalidMove.ok, false);
  assert.match(invalidMove.error, /not in your energy line/);
  assert.equal(invalidMove.version, 8);

  const thirdPhase = await advancePhase(inactiveClient, publicMatch.id, "phase-move-2", 8, firstClient, secondClient);
  assert.equal(thirdPhase.response.ok, true);
  assert.equal(thirdPhase.response.version, 9);
  assert.equal(thirdPhase.response.view.phase, "mainSecondPlayer");

  const fourthPhase = await advancePhase(inactiveClient, publicMatch.id, "phase-main-2", 9, firstClient, secondClient);
  assert.equal(fourthPhase.response.ok, true);
  assert.equal(fourthPhase.response.version, 10);
  assert.equal(fourthPhase.response.view.phase, "endSecondPlayer");

  const fifthPhase = await advancePhase(inactiveClient, publicMatch.id, "phase-end-2", 10, firstClient, secondClient);
  assert.equal(fifthPhase.response.ok, true);
  assert.equal(fifthPhase.response.version, 11);
  assert.equal(fifthPhase.response.view.phase, "drawFirstPlayer");

  const firstMovePhase = await advancePhase(activeClient, publicMatch.id, "phase-draw-1", 11, firstClient, secondClient);
  assert.equal(firstMovePhase.response.ok, true);
  assert.equal(firstMovePhase.response.version, 12);
  assert.equal(firstMovePhase.response.view.phase, "moveFirstPlayer");
  assert.equal(firstMovePhase.response.view.turn, 3);
  const firstSeatAfterRound = activeClient === firstClient ? firstMovePhase.firstView : firstMovePhase.secondView;
  const secondSeatAfterRound = activeClient === firstClient ? firstMovePhase.secondView : firstMovePhase.firstView;
  assert.equal(firstSeatAfterRound.yourTurn, true);
  assert.equal(firstSeatAfterRound.you.hand.length, firstHandBeforePlay);
  assert.equal(firstSeatAfterRound.you.deckCount, firstDeckBeforePlay - 1);
  assert.equal(secondSeatAfterRound.yourTurn, false);
  assert.equal(matchService.matches.get(publicMatch.id).gameVersion, 12);
});

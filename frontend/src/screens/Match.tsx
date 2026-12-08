import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import type { MatchAction, LegalGameActions } from "../../../shared/src/match";
import type { LifeReveal } from "../../../shared/src/effectTypes";
import { getLegalGameActions } from "../../../engine/src/legalActions";
import { MatchBoard, type MatchOutcome } from "../game/MatchBoard";
import type {
  MatchView,
  MatchPrompt,
  SideView,
  PlayerLook,
} from "../game/matchView";
import { usePublicProfiles, type PublicProfile } from "../lib/publicProfile";
import {
  createPracticeMatch,
  performAction,
  pendingEffect,
} from "../game/localEngine";
import { fetchPointsBalance } from "../lib/points";
import { matchSummaryText } from "../lib/matchShare";
import {
  socket,
  type MatchActionReply,
  type MatchActionRequest,
  type MatchGameUpdate,
  type MatchGameView,
  type MatchReply,
  type ServerMatchState,
} from "../lib/socket";

const noActions: LegalGameActions = {
  plays: [],
  moves: [],
  abilities: [],
  attacks: [],
};
function onlineBoard(view: MatchGameView, match: ServerMatchState): MatchView {
  const side = (
    player: MatchGameView["you"] | MatchGameView["opponent"],
  ): SideView => ({
    ...player,
    hand: "hand" in player ? player.hand : [],
    handCount: "hand" in player ? player.hand.length : player.handCount,
  });
  return {
    turn: view.turn,
    phase: view.phase,
    yourTurn: view.yourTurn,
    turnDeadlineAt: view.turnDeadlineAt,
    opponentDisconnectDeadlineAt: view.opponentDisconnectDeadlineAt,
    matchType: match.matchType,
    sidelines: view.you.sidelineCount,
    discards: view.you.removalCount,
    log: match.log,
    abilitiesUsed: [],
    you: side(view.you),
    opponent: side(view.opponent),
  };
}
function choicePrompt(view: MatchGameView): MatchPrompt | undefined {
  const prompt = view.pendingEffect;
  return prompt
    ? {
        ...prompt,
        status:
          prompt.status === "requiresTarget"
            ? "requiresTarget"
            : "requiresChoice",
        message: prompt.message ?? "Resolve ability",
      }
    : undefined;
}
function outcomeFor(
  match: ServerMatchState,
  view: MatchGameView,
): MatchOutcome | undefined {
  const result = match.result;
  if (!result) return undefined;
  const players = match.players ?? [];
  const me = players.filter(
    (player) => player.username === view.you.name,
  );
  if (me.length !== 1 || !result.winnerId) {
    const winner = players.find(
      (player) => player.id === result.winnerId,
    );
    return {
      outcome: "ended",
      detail: winner ? `${winner.username} won.` : "The match has ended.",
    };
  }
  const won = me[0].id === result.winnerId;
  const reasons: Record<string, [string, string]> = {
    life: ["Your opponent ran out of life.", "You ran out of life."],
    resigned: ["Your opponent conceded.", "You conceded."],
    disconnect_timeout: [
      "Your opponent disconnected.",
      "You were disconnected for too long.",
    ],
    play_timeout: [
      "Your opponent ran out of turn time.",
      "You ran out of turn time.",
    ],
  };
  const [winText, loseText] = reasons[result.reason] ?? [
    "You won.",
    "You lost.",
  ];
  return {
    outcome: won ? "victory" : "defeat",
    detail: won ? winText : loseText,
  };
}

function fallbackRewardFor(
  match: ServerMatchState,
  view: MatchGameView,
): NonNullable<MatchGameView["reward"]> | undefined {
  const result = match.result;
  const player = match.players?.find(
    (entry) => entry.username === view.you.name,
  );
  if (!result || !player || !result.winnerId) return undefined;

  const outcome = player.id === result.winnerId ? "victory" : "defeat";
  const rates = { ranked: 20, casual: 10, tournament: 1, private: 1 } as const;
  const caps = {
    ranked: 200,
    casual: 100,
    tournament: 10,
    private: 10,
  } as const;
  const mode = match.matchType;
  const modeRate = rates[mode];
  const modeCap = caps[mode];
  const endingRound = Math.max(0, match.round);
  const victorySchmeckles = Math.min(endingRound * modeRate, modeCap);
  const wasConceded = result.reason !== "life";
  const points =
    wasConceded && endingRound <= 1
      ? 0
      : outcome === "victory"
        ? victorySchmeckles
        : Math.floor(victorySchmeckles * 0.75);

  return {
    points,
    balance: null,
    mode,
    modeRate,
    modeCap,
    endingRound,
    victorySchmeckles,
    outcome,
    defeatRate: 0.75,
    wasConceded,
  };
}

function lookOf(profile: PublicProfile | undefined): PlayerLook | undefined {
  if (!profile) return undefined;
  return {
    avatarUrl: profile.avatar?.imageUrl || undefined,
    bannerUrl: profile.banner?.imageUrl || undefined,
    boardUrl: profile.board?.imageUrl || undefined,
    cardBackUrl: profile.cardBack?.imageUrl || undefined,
  };
}

// `viewerId` is the signed-in player's ID, used to load everyone's equipped cosmetics.
function Match({ viewerId }: { viewerId?: string }) {
  const navigate = useNavigate();
  const { matchId } = useParams<{ matchId: string }>();
  const [practice, setPractice] = useState(createPracticeMatch);
  const [practiceError, setPracticeError] = useState("");
  const [serverMatch, setServerMatch] = useState<ServerMatchState | null>(null);
  const [serverView, setServerView] = useState<MatchGameView | null>(null);
  const [connection, setConnection] = useState("connecting");
  const [serverError, setServerError] = useState("");
  const [busy, setBusy] = useState(false);
  const [forfeiting, setForfeiting] = useState(false);
  const [rematchRequested, setRematchRequested] = useState(false);
  const [opponentRequestedRematch, setOpponentRequestedRematch] =
    useState(false);
  const [lifeReveals, setLifeReveals] = useState<LifeReveal[]>([]);
  const seenLifeReveals = useRef(new Set<number>());
  const addLifeReveals = useCallback((reveals: LifeReveal[] = []) => {
    const fresh = reveals.filter(({ id }) => {
      if (seenLifeReveals.current.has(id)) return false;
      seenLifeReveals.current.add(id);
      return true;
    });
    if (fresh.length) setLifeReveals((current) => [...current, ...fresh]);
  }, []);
  const dismissLifeReveal = useCallback((id: number) => {
    setLifeReveals((current) => current.filter((reveal) => reveal.id !== id));
  }, []);
  const resetPractice = () => {
    seenLifeReveals.current.clear();
    setLifeReveals([]);
    setPractice(createPracticeMatch());
    setPracticeError("");
  };
  const [currentBalance, setCurrentBalance] = useState<number | null>(null);
  const inFlight = useRef(false);
  const activeMatchId = useRef(matchId);
  const opponentId = matchId
    ? serverMatch?.players?.find((player) => player.id !== viewerId)?.id
    : undefined;
  const profiles = usePublicProfiles([viewerId, opponentId]);
  const looks = {
    you: lookOf(viewerId ? profiles[viewerId] : undefined),
    opponent: lookOf(opponentId ? profiles[opponentId] : undefined),
  };

  useEffect(() => {
    if (serverMatch?.status !== "completed") return;
    let current = true;
    fetchPointsBalance()
      .then((balance) => {
        if (current) setCurrentBalance(balance);
      })
      .catch((error: unknown) =>
        console.error("Could not load final schmeckles balance:", error),
      );
    return () => {
      current = false;
    };
  }, [serverMatch?.id, serverMatch?.status]);

  useEffect(() => {
    activeMatchId.current = matchId;
    inFlight.current = false;
    seenLifeReveals.current.clear();
    setLifeReveals([]);
    setBusy(false);
    setServerView(null);
    setServerMatch(null);
    setRematchRequested(false);
    setOpponentRequestedRematch(false);
    setServerError("");
    if (!matchId) return;
    let disposed = false;
    const updateView = (view?: MatchGameView) => {
      if (!disposed && view)
        setServerView((current) =>
          !current || view.version >= current.version ? view : current,
        );
    };
    const onMatch = (match: ServerMatchState) => {
      // A winner can be assigned the next bracket match while still on this screen.
      if (
        !disposed &&
        match.matchType === "tournament" &&
        match.status === "ready" &&
        match.id !== matchId
      ) {
        navigate(`/match/${match.id}`);
        return;
      }
      if (!disposed && match.id === matchId) {
        setServerMatch(match);
        setConnection("connected");
      }
    };
    const onGame = (update: MatchGameUpdate) => {
      if (disposed || (update.matchId && update.matchId !== matchId)) return;
      updateView(update.view);
      addLifeReveals(update.lifeReveals);
    };
    const reconnect = () => {
      setConnection("connecting");
      socket.emit("match:reconnect", { matchId }, (reply: MatchReply) => {
        if (disposed) return;
        if (reply.ok && reply.preMatch) {
          navigate(`/pre-match/${reply.preMatch.id}`, { replace: true });
          return;
        }
        if (!reply.ok || !reply.match) {
          setConnection("error");
          setServerError(reply.error ?? "Could not reconnect to this match.");
          return;
        }
        onMatch(reply.match);
        updateView(reply.gameView);
        setRematchRequested(reply.rematchRequested ?? false);
        setOpponentRequestedRematch(reply.opponentRequestedRematch ?? false);
        setServerError("");
      });
    };
    const disconnected = () => {
      setConnection("disconnected");
      inFlight.current = false;
      setBusy(false);
    };
    const failed = (error: Error) => {
      setConnection("error");
      setServerError(
        error.message === "unauthorized"
          ? "Your session is no longer authorized."
          : "Could not reach the match server.",
      );
    };
    const rematchStarted = (payload: {
      previousMatchId: string;
      preMatch: NonNullable<MatchReply["preMatch"]>;
    }) => {
      if (payload.previousMatchId === matchId)
        navigate(`/pre-match/${payload.preMatch.id}`, { replace: true });
    };
    const rematchRequestedByOpponent = (payload: { matchId: string }) => {
      if (payload.matchId === matchId) setOpponentRequestedRematch(true);
    };
    socket.on("match:updated", onMatch);
    socket.on("match:gameUpdated", onGame);
    socket.on("connect", reconnect);
    socket.on("disconnect", disconnected);
    socket.on("connect_error", failed);
    socket.on("match:rematchStarted", rematchStarted);
    socket.on("match:rematchRequested", rematchRequestedByOpponent);
    if (socket.connected) reconnect();
    else socket.connect();
    return () => {
      disposed = true;
      socket.off("match:updated", onMatch);
      socket.off("match:gameUpdated", onGame);
      socket.off("connect", reconnect);
      socket.off("disconnect", disconnected);
      socket.off("connect_error", failed);
      socket.off("match:rematchStarted", rematchStarted);
      socket.off("match:rematchRequested", rematchRequestedByOpponent);
    };
  }, [addLifeReveals, matchId, navigate]);

  // Online clicks send commands only. The board changes when the server acknowledges them.
  function sendAction(action: MatchAction) {
    if (
      !matchId ||
      !serverView ||
      connection !== "connected" ||
      inFlight.current ||
      serverMatch?.status !== "ready"
    )
      return;
    inFlight.current = true;
    setBusy(true);
    setServerError("");
    const request: MatchActionRequest = {
      matchId,
      requestId: crypto.randomUUID(),
      expectedVersion: serverView.version,
      action,
    };
    socket.emit("match:action", request, (reply: MatchActionReply) => {
      if (activeMatchId.current !== request.matchId) return;
      inFlight.current = false;
      setBusy(false);
      if (reply.view)
        setServerView((current) =>
          !current || reply.view!.version >= current.version
            ? reply.view!
            : current,
        );
      if (!reply.ok) setServerError(reply.error ?? "The action was rejected.");
      else addLifeReveals(reply.lifeReveals);
    });
  }
  function concede() {
    setForfeiting(true);
    setServerError("");
    socket.emit("match:forfeit", (reply: MatchReply) => {
      setForfeiting(false);
      if (reply.ok && reply.match) {
        setServerMatch(reply.match);
        if (reply.gameView) setServerView(reply.gameView);
      } else setServerError(reply.error ?? "Could not forfeit match.");
    });
  }
  function requestRematch() {
    if (
      !matchId ||
      serverMatch?.status !== "completed" ||
      connection !== "connected" ||
      rematchRequested
    )
      return;
    setRematchRequested(true);
    setServerError("");
    socket.emit("match:rematchRequest", { matchId }, (reply: MatchReply) => {
      if (!reply.ok) {
        setRematchRequested(false);
        setServerError(reply.error ?? "Could not request a rematch.");
      } else if (reply.preMatch) {
        navigate(`/pre-match/${reply.preMatch.id}`, { replace: true });
      }
    });
  }
  if (!matchId) {
    const game = practice.engineState!;
    return (
      <MatchBoard
        view={practice}
        lifeReveal={lifeReveals[0]}
        onLifeRevealDone={dismissLifeReveal}
        legal={getLegalGameActions(game, game.activePlayer)}
        prompt={pendingEffect(practice)?.prompt}
        waitingForEffect={!!game.effects?.pending}
        controlOpponent={!practice.yourTurn}
        looks={looks}
        canAct
        error={practiceError}
        completed={practice.phase === "gameOver"}
        result={
          practice.phase === "gameOver"
            ? {
                outcome: "ended",
                detail:
                  game.winner === "player1"
                    ? "You won the practice game."
                    : "Your opponent won the practice game.",
              }
            : undefined
        }
        finishedActions={
          <div className="prompt-actions">
            <button
              className="mbtn primary"
              onClick={resetPractice}
            >
              Play again
            </button>
            <button className="mbtn" onClick={() => navigate("/")}>
              Return to Home
            </button>
          </div>
        }
        onAction={(action) => {
          const chooser =
            action.type === "resolveEffect"
              ? game.effects?.pending?.choiceController
              : game.activePlayer;
          const result = performAction(practice, action, chooser);
          if (result.error) setPracticeError(result.error);
          else {
            setPractice(result.view);
            addLifeReveals(result.view.engineState?.effects?.lifeReveals);
            setPracticeError("");
          }
        }}
        onConcede={() => navigate("/")}
        onReset={resetPractice}
      />
    );
  }
  const rematch = (
    <>
      <button className="mbtn" onClick={() => navigate(`/matches/${matchId}/replay`)}>Watch Replay</button>
      {serverMatch?.matchType !== "tournament" &&
        opponentRequestedRematch &&
        !rematchRequested && (
          <p className="rematch-note" role="status">
            Your opponent wants a rematch!
          </p>
        )}
      {serverMatch?.matchType !== "tournament" &&
        rematchRequested &&
        !opponentRequestedRematch && (
          <p className="rematch-note waiting" role="status">
            Rematch requested. Waiting for your opponent to accept...
          </p>
        )}
      <div className="prompt-actions">
        <button className="mbtn" onClick={() => navigate(`/replay/${matchId}`)}>View replay</button>
        <button className="mbtn" onClick={() => navigate(`/matches/${matchId}`)}>Match summary</button>
        {serverMatch?.matchType !== "tournament" && (
          <button
            className="mbtn primary"
            onClick={requestRematch}
            disabled={connection !== "connected" || rematchRequested}
          >
            {rematchRequested
              ? opponentRequestedRematch
                ? "Starting rematch..."
                : "Waiting for opponent..."
              : opponentRequestedRematch
                ? "Accept rematch"
                : "Request rematch"}
          </button>
        )}
        <button
          className="mbtn"
          onClick={() =>
            navigate(
              serverMatch?.tournamentCode
                ? `/lobby/${serverMatch.tournamentCode}`
                : "/",
            )
          }
        >
          {serverMatch?.tournamentCode
            ? "Return to Tournament"
            : "Return to Home"}
        </button>
      </div>
    </>
  );
  if (!serverView || !serverMatch || serverMatch.id !== matchId)
    return (
      <div className="match">
        <main className="match-session">
          <section className="panel">
            <div className="panel-title">Match connection</div>
            <p>
              {serverError ||
                (connection === "connecting"
                  ? "Connecting to your match..."
                  : "Waiting for match state...")}
            </p>
            <button className="mbtn" onClick={() => socket.connect()}>
              Reconnect
            </button>
            <button className="mbtn" onClick={() => navigate("/")}>
              Return to Home
            </button>
          </section>
        </main>
      </div>
    );
  const displayReward =
    serverView.reward ?? fallbackRewardFor(serverMatch, serverView);
  const hasSetupActions =
    serverView.canChooseFirstPlayer ||
    serverView.canMulligan ||
    serverView.phase === "decideFirstPlayer" ||
    serverView.phase.startsWith("mulligan") ||
    connection === "disconnected";
  const setup = hasSetupActions ? (
    <>
      {serverView.canChooseFirstPlayer && (
        <div className="prompt-actions">
          <button
            className="mbtn primary"
            disabled={busy || connection !== "connected"}
            onClick={() =>
              sendAction({ type: "chooseFirstPlayer", wantsFirst: true })
            }
          >
            Choose to go first
          </button>
          <button
            className="mbtn"
            disabled={busy || connection !== "connected"}
            onClick={() =>
              sendAction({ type: "chooseFirstPlayer", wantsFirst: false })
            }
          >
            Choose to go second
          </button>
        </div>
      )}
      {serverView.canMulligan && (
        <div className="prompt-actions">
          <button
            className="mbtn primary"
            disabled={busy || connection !== "connected"}
            onClick={() =>
              sendAction({ type: "mulligan", wantsMulligan: true })
            }
          >
            Mulligan hand
          </button>
          <button
            className="mbtn"
            disabled={busy || connection !== "connected"}
            onClick={() =>
              sendAction({ type: "mulligan", wantsMulligan: false })
            }
          >
            Keep hand
          </button>
        </div>
      )}
      {serverView.phase === "decideFirstPlayer" &&
        !serverView.canChooseFirstPlayer && (
          <p className="hint waiting">
            Waiting for your opponent to choose who goes first...
          </p>
        )}
      {serverView.phase.startsWith("mulligan") && !serverView.canMulligan && (
        <p className="hint waiting">
          Waiting for your opponent to decide on a mulligan...
        </p>
      )}
      {connection === "disconnected" && (
        <button className="mbtn" onClick={() => socket.connect()}>
          Reconnect
        </button>
      )}
    </>
  ) : null;
  return (
    <MatchBoard
      key={matchId}
      view={onlineBoard(serverView, serverMatch)}
      lifeReveal={lifeReveals[0]}
      onLifeRevealDone={dismissLifeReveal}
      legal={serverView.legalActions ?? noActions}
      prompt={
        serverMatch.status === "completed"
          ? undefined
          : choicePrompt(serverView)
      }
      waitingForEffect={
        serverMatch.status !== "completed" && serverView.waitingForEffect
      }
      canAct={
        connection === "connected" &&
        !busy &&
        !forfeiting &&
        serverMatch.status === "ready"
      }
      error={serverError}
      status={
        connection !== "connected"
          ? connection
          : busy
            ? "Resolving action..."
            : undefined
      }
      onAction={sendAction}
      onConcede={concede}
      extraActions={setup}
      completed={serverMatch.status === "completed"}
      result={outcomeFor(serverMatch, serverView)}
      reward={displayReward}
      rankedProgress={serverView.rankedProgress}
      currentBalance={currentBalance}
      finishedActions={rematch}
      looks={looks}
      summary={matchSummaryText(serverMatch.log)}
    />
  );
}
export default Match;

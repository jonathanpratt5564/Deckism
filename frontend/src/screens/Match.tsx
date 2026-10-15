import { EffectPrompt } from "../game/EffectPrompt";
import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { cardsById } from "../../../shared/src/cards/index";
import {
    placeholderMatch,
    type MatchChoice,
    type MatchView,
    type SideView,
    type SlotView,
} from "../game/matchView";
import {
    socket,
    type MatchActionReply,
    type MatchActionRequest,
    type MatchGameUpdate,
    type MatchGameView,
    type MatchReply,
    type ServerMatchState,
} from "../lib/socket";
import {
    abilityPrompt,
    pendingEffect,
    apAvailable,
    legalDestinations,
    nextPhase,
    playCard,
    submitChoice,
    type EngineResult,
    type Line,
    type PendingEffect,
    canMoveToFront,
    moveToFront,
} from "../game/localEngine";
import "./Match.css";

interface Highlights {
    selectedId: string | null;
    targeting: boolean;
    targetIds: string[];
    pickedIds: string[];
    dropLines: Line[];
    movableIds: string[];
}

type Hover = (id: string | null) => void;

function CardArt({ cardId, className }: { cardId: string; className: string }) {
    const card = cardsById[cardId];
    const [broken, setBroken] = useState(false);

    if (!card?.imageUrl || broken) {
        return <span className="cname">{card?.name ?? cardId}</span>;
    }
    return (
        <img
            className={className}
            src={card.imageUrl}
            alt={card.name}
            referrerPolicy="no-referrer"
            draggable={false}
            onError={() => setBroken(true)}
        />
    );
}

function CardSlot({
    slot,
    kind,
    hl,
    onClick,
    onHover,
}: {
    slot: SlotView;
    kind: "card" | "energy";
    hl: Highlights;
    onClick: (slot: SlotView) => void;
    onHover: Hover;
}) {
    const base = cardsById[slot.cardId]?.baseBp ?? slot.bp;
    let cls = "mslot " + kind;
    if (!slot.active) cls += " rested";
    if (hl.selectedId === slot.instanceId) cls += " selected";
    else if (hl.movableIds.includes(slot.instanceId)) cls += " movable";
    if (hl.targeting) {
        if (hl.pickedIds.includes(slot.instanceId)) cls += " picked";
        else if (hl.targetIds.includes(slot.instanceId)) cls += " target";
        else cls += " dim";
    }

    return (
        <div
            className={cls}
            onClick={() => onClick(slot)}
            onMouseEnter={() => onHover(slot.instanceId)}
            onMouseLeave={() => onHover(null)}
        >
            <CardArt key={slot.cardId} cardId={slot.cardId} className="cart" />
            {kind === "card" ? (
                <span className={"cbp" + (slot.bp < base ? " down" : slot.bp > base ? " up" : "")}>
                    {slot.bp}
                </span>
            ) : (
                <span className="cbp">+{slot.gen} Energy</span>
            )}
        </div>
    );
}

function CardLine({
    cards,
    kind,
    hl,
    canDrop,
    onCard,
    onHover,
    onDrop,
}: {
    cards: SlotView[];
    kind: "card" | "energy";
    hl: Highlights;
    canDrop: boolean;
    onCard: (slot: SlotView) => void;
    onHover: Hover;
    onDrop: () => void;
}) {
    return (
        <div className="cards">
            {cards.map((c) => (
                <CardSlot
                    key={c.instanceId}
                    slot={c}
                    kind={kind}
                    hl={hl}
                    onClick={onCard}
                    onHover={onHover}
                />
            ))}
            {Array.from({ length: Math.max(0, 4 - cards.length) }).map((_, i) => (
                <div
                    key={"e" + i}
                    className={"mslot empty " + kind + (canDrop ? " drop" : "")}
                    onClick={canDrop ? onDrop : undefined}
                />
            ))}
        </div>
    );
}

function Profile({ side, mine }: { side: SideView; mine: boolean }) {
    return (
        <div className="pinfo">
            <div className="phead">
                <div className="avatar">TM</div>
                <div>
                    <div className="nm">{side.name}</div>
                    <div className="st">
                        Hand {side.handCount} - Deck {side.deckCount}
                    </div>
                </div>
            </div>

            <div className="plife">
                {Array.from({ length: 7 }).map((_, i) => (
                    <span
                        key={i}
                        className={
                            "pip " + (mine ? "you" : "op") + (i < side.lifeCount ? "" : " off")
                        }
                    />
                ))}
            </div>

            <div className="pstat">
                <span>Energy</span>
                <strong>
                    {side.energyActive}/{side.energyTotal}
                </strong>
            </div>

            <div className="pstat">
                <span>AP</span>
                <strong>
                    {apAvailable(side)}/{side.ap.filter((a) => a.faceUp).length}
                </strong>
            </div>
            <div className="aprow">
                {side.ap.map((a, i) => {
                    let cls = "apcard";
                    if (!a.faceUp) cls += " down";
                    else if (!a.active) cls += " rested";
                    return (
                        <div key={i} className="apslot">
                            <div className={cls}>{a.faceUp ? "AP" : ""}</div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}

function Band({
    side,
    mine,
    hl,
    onCard,
    onHover,
    onDrop,
}: {
    side: SideView;
    mine: boolean;
    hl: Highlights;
    onCard: (slot: SlotView) => void;
    onHover: Hover;
    onDrop: (line: Line) => void;
}) {
    const front = (
        <CardLine
            cards={side.frontLine}
            kind="card"
            hl={hl}
            onCard={onCard}
            onHover={onHover}
            canDrop={mine && hl.dropLines.includes("frontLine")}
            onDrop={() => onDrop("frontLine")}
        />
    );
    const energy = (
        <CardLine
            cards={side.energyLine}
            kind="energy"
            hl={hl}
            onCard={onCard}
            onHover={onHover}
            canDrop={mine && hl.dropLines.includes("energyLine")}
            onDrop={() => onDrop("energyLine")}
        />
    );

    return (
        <div className="band">
            <Profile side={side} mine={mine} />

            <div className="rows">
                {mine ? (
                    <>
                        {front}
                        {energy}
                    </>
                ) : (
                    <>
                        {energy}
                        {front}
                    </>
                )}
            </div>

            <div className="deckbox">
                <div className="big">{side.deckCount}</div>DECK
            </div>
        </div>
    );
}

// Adapt the server's privacy-filtered state to the board's existing display shape.
function toOnlineBoardView(
    serverView: MatchGameView,
    matchType: string,
    events: string[],
): MatchView {
    const toSide = (side: MatchGameView["you"] | MatchGameView["opponent"]): SideView => {
        const hand = "hand" in side ? side.hand : [];
        return {
            name: side.name,
            handCount: "hand" in side ? hand.length : side.handCount,
            hand,
            deckCount: side.deckCount,
            lifeCount: side.lifeCount,
            frontLine: side.frontLine,
            energyLine: side.energyLine,
            energyActive: side.energyActive,
            energyTotal: side.energyTotal,
            ap: side.ap,
        };
    };

    return {
        turn: serverView.turn,
        phase: serverView.phase,
        yourTurn: serverView.yourTurn,
        matchType,
        sidelines: serverView.you.sidelineCount + serverView.opponent.sidelineCount,
        discards: serverView.you.removalCount + serverView.opponent.removalCount,
        log: events,
        abilitiesUsed: [],
        you: toSide(serverView.you),
        opponent: toSide(serverView.opponent),
    };
}

function Match() {
    const navigate = useNavigate();
    const { matchId } = useParams<{ matchId: string }>();
    const [match, setMatch] = useState<MatchView>(() => placeholderMatch());
    const [serverMatch, setServerMatch] = useState<ServerMatchState | null>(null);
    const [serverGameView, setServerGameView] = useState<MatchGameView | null>(null);
    const [serverEvents, setServerEvents] = useState<string[]>([]);
    const [showDrawPhase, setShowDrawPhase] = useState(false);
    const [selectedServerHandCardId, setSelectedServerHandCardId] = useState<string | null>(null);
    const [connectionStatus, setConnectionStatus] = useState<
        "connecting" | "connected" | "disconnected" | "error"
    >("connecting");
    const [serverError, setServerError] = useState("");
    const [forfeiting, setForfeiting] = useState(false);
    const [rematchRequested, setRematchRequested] = useState(false);
    const [opponentRequestedRematch, setOpponentRequestedRematch] = useState(false);
    const [selected, setSelected] = useState<string | null>(null);
    const [hovered, setHovered] = useState<string | null>(null);
    const [pending, setPending] = useState<PendingEffect | null>(null);
    const [picked, setPicked] = useState<string[]>([]);
    const [error, setError] = useState("");
    const [isLogOpen, setIsLogOpen] = useState(false);
    const logBottomRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        logBottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [match.log.length]);

    useEffect(() => {
        if (!matchId) return;

        let disposed = false;
        const onMatchUpdated = (updated: ServerMatchState) => {
            if (updated.id !== matchId) return;
            setServerMatch(updated);
            setConnectionStatus("connected");
            setServerError("");
        };
        const onGameUpdated = (updated: MatchGameUpdate) => {
            setServerGameView((current) =>
                !current || updated.view.version >= current.version ? updated.view : current,
            );
            setServerEvents(updated.events);
        };
        const reconnectToMatch = () => {
            setConnectionStatus("connecting");
            socket.emit("match:reconnect", { matchId }, (reply: MatchReply) => {
                if (disposed) return;
                if (!reply.ok || !reply.match) {
                    setConnectionStatus("error");
                    setServerError(reply.error ?? "Could not reconnect to this match.");
                    return;
                }
                setServerMatch(reply.match);
                setServerGameView(reply.gameView ?? null);
                setOpponentRequestedRematch(reply.opponentRequestedRematch ?? false);
                setRematchRequested(reply.rematchRequested ?? false);
                setConnectionStatus("connected");
                setServerError("");
            });
        };
        const onDisconnect = () => setConnectionStatus("disconnected");
        const onConnectError = (err: Error) => {
            setConnectionStatus("error");
            setServerError(
                err.message === "unauthorized"
                    ? "Your session is no longer authorized."
                    : "Could not reach the match server.",
            );
        };

        const onRematchStarted = (payload: {
            previousMatchId: string;
            match: ServerMatchState;
        }) => {
            if (payload.previousMatchId !== matchId) return;
            navigate(`/match/${payload.match.id}`)
        };

        const onOpponentRequestedRematch = (payload: {
            matchId: string;
            username: string;
        }) => {
            if (payload.matchId !== matchId) return;
            setOpponentRequestedRematch(true);
        };

        socket.on("match:updated", onMatchUpdated);
        socket.on("match:gameUpdated", onGameUpdated);
        socket.on("connect", reconnectToMatch);
        socket.on("disconnect", onDisconnect);
        socket.on("connect_error", onConnectError);
        socket.on("match:rematchStarted", onRematchStarted);
        socket.on("match:rematchRequested", onOpponentRequestedRematch);

        if (socket.connected) reconnectToMatch();
        else socket.connect();

        return () => {
            disposed = true;
            socket.off("match:updated", onMatchUpdated);
            socket.off("match:gameUpdated", onGameUpdated);
            socket.off("connect", reconnectToMatch);
            socket.off("disconnect", onDisconnect);
            socket.off("connect_error", onConnectError);
            socket.off("match:rematchStarted", onRematchStarted);
            socket.off("match:rematchRequested", onOpponentRequestedRematch);
        };
    }, [matchId, navigate]);

    useEffect(() => {
        setRematchRequested(false);
        setOpponentRequestedRematch(false);
        setShowDrawPhase(false);
    }, [matchId]);

    useEffect(() => {
        if (!serverEvents.includes("Draw phase resolved.")) {
            setShowDrawPhase(false);
            return;
        }

        setShowDrawPhase(true);
        const timer = window.setTimeout(() => setShowDrawPhase(false), 700);
        return () => window.clearTimeout(timer);
    }, [serverEvents]);

    function forfeitServerMatch() {
        setForfeiting(true);
        setServerError("");
        socket.emit("match:forfeit", (reply: MatchReply) => {
            setForfeiting(false);
            if (!reply.ok || !reply.match) {
                setServerError(reply.error ?? "Could not forfeit match.");
                return;
            }
            setServerMatch(reply.match);
        });
    }

    function requestRematch() {
        if (!matchId || serverMatch?.status !== "completed" || connectionStatus !== "connected") return;

        setRematchRequested(true);
        setServerError("");

        socket.emit(
            "match:rematchRequest",
            { matchId },
            (reply: MatchReply) => {
                if (!reply.ok) {
                    setRematchRequested(false);
                    setServerError(reply.error ?? "Could not request a rematch.");
                }
            },
        );
    }

    function renderRematchActions() {
        return (
            <div className="prompt-actions">
                <button
                    className="mbtn primary"
                    onClick={requestRematch}
                    disabled={connectionStatus !== "connected" || rematchRequested}
                >
                    {rematchRequested
                        ? opponentRequestedRematch ? "Starting rematch..." : "Waiting for opponent..."
                        : opponentRequestedRematch ? "Accept rematch" : "Request rematch"}
                </button>
                <button className="mbtn" onClick={() => navigate("/lobbies")}>Return to Play</button>
            </div>
        );
    }

    function sendServerAction(action: MatchActionRequest["action"]) {
        if (!matchId || !serverGameView || connectionStatus !== "connected") return;
        const request: MatchActionRequest = {
            matchId,
            requestId: crypto.randomUUID(),
            expectedVersion: serverGameView.version,
            action,
        };
        setServerError("");
        socket.emit("match:action", request, (reply: MatchActionReply) => {
            if (reply.view) {
                setServerGameView((current) =>
                    !current || reply.view!.version >= current.version ? reply.view! : current,
                );
            }
            if (!reply.ok) setServerError(reply.error ?? "The action was rejected.");
            else {
                setServerEvents(reply.events ?? []);
                if (action.type === "playCharacter" || action.type === "playCard")
                    setSelectedServerHandCardId(null);
            }
        });
    }

    if (matchId) {
        const onlineView = serverGameView
            ? toOnlineBoardView(
                  serverGameView,
                  serverMatch?.matchType ?? "Online match",
                  serverMatch?.log ?? serverEvents,
              )
            : null;
        const selectedServerHandCard = serverGameView?.you.hand.find(
            (card) => card.instanceId === selectedServerHandCardId,
        );
        const noHighlights: Highlights = {
            selectedId: null,
            targeting: false,
            targetIds: [],
            pickedIds: [],
            dropLines: [],
            movableIds: [],
        };
        const statusText =
            connectionStatus === "connected"
                ? "Connected"
                : connectionStatus === "disconnected"
                  ? "Reconnecting..."
                  : connectionStatus === "error"
                    ? "Connection error"
                    : "Connecting...";

        return (
            <div className="match">
                <div className="topbar">
                    <div className="tb-left">
                        <span className="brand">DECKISM</span>
                        <span className="tag">{serverMatch?.matchType ?? "Online match"}</span>
                        {onlineView && (
                            <span className="badge">
                                {onlineView.yourTurn ? "Your turn" : "Opponent's turn"}
                            </span>
                        )}
                    </div>
                    <div className="tb-right">
                        {onlineView && (
                            <span className="badge">Sidelines {onlineView.sidelines}</span>
                        )}
                        {onlineView && (
                            <span className="badge">Discards {onlineView.discards}</span>
                        )}
                        {connectionStatus !== "connected" && (
                            <span className="badge" role="status">
                                {statusText}
                            </span>
                        )}
                    </div>
                </div>
                {!onlineView || !serverGameView ? (
                    <main className="match-session">
                        <section className="panel">
                            <div className="panel-title">Match connection</div>
                            <p>Match ID: {matchId}</p>
                            {!serverMatch && <p>Loading match...</p>}
                            {serverMatch && (
                                <>
                                    <p>Match status: {serverMatch.status}</p>
                                    {serverGameView && (
                                        <section className="match-game-status" aria-live="polite">
                                            <p>
                                                Phase: {serverGameView.phase} · Version{" "}
                                                {serverGameView.version}
                                            </p>
                                            <p>
                                                {serverGameView.yourTurn
                                                    ? "Your decision"
                                                    : "Waiting for opponent"}
                                            </p>
                                            <p>
                                                Your hand:{" "}
                                                {serverGameView.you.hand
                                                    .map(
                                                        (card) =>
                                                            cardsById[card.cardId]?.name ??
                                                            card.cardId,
                                                    )
                                                    .join(", ")}
                                            </p>
                                            <p>
                                                Opponent hand: {serverGameView.opponent.handCount}{" "}
                                                cards
                                            </p>
                                            {serverEvents.map((event, index) => (
                                                <p key={`${serverGameView.version}-${index}`}>
                                                    {event}
                                                </p>
                                            ))}
                                            {serverGameView.canChooseFirstPlayer && (
                                                <div className="prompt-actions">
                                                    <button
                                                        className="mbtn primary"
                                                        onClick={() =>
                                                            sendServerAction({
                                                                type: "chooseFirstPlayer",
                                                                wantsFirst: true,
                                                            })
                                                        }
                                                    >
                                                        Choose to go first
                                                    </button>
                                                    <button
                                                        className="mbtn"
                                                        onClick={() =>
                                                            sendServerAction({
                                                                type: "chooseFirstPlayer",
                                                                wantsFirst: false,
                                                            })
                                                        }
                                                    >
                                                        Choose to go second
                                                    </button>
                                                </div>
                                            )}
                                            {serverGameView.canMulligan && (
                                                <div className="prompt-actions">
                                                    <button
                                                        className="mbtn primary"
                                                        onClick={() =>
                                                            sendServerAction({
                                                                type: "mulligan",
                                                                wantsMulligan: true,
                                                            })
                                                        }
                                                    >
                                                        Mulligan hand
                                                    </button>
                                                    <button
                                                        className="mbtn"
                                                        onClick={() =>
                                                            sendServerAction({
                                                                type: "mulligan",
                                                                wantsMulligan: false,
                                                            })
                                                        }
                                                    >
                                                        Keep hand
                                                    </button>
                                                </div>
                                            )}
                                        </section>
                                    )}
                                    <ul className="match-players">
                                        {serverMatch.players.map((player) => (
                                            <li key={player.id}>
                                                {player.username} -{" "}
                                                {player.connected ? "Connected" : "Disconnected"}
                                            </li>
                                        ))}
                                    </ul>
                                    {serverMatch.status === "completed" && (
                                        <p>
                                            {serverMatch.result?.winnerId
                                                ? `${serverMatch.players.find((player) => player.id === serverMatch.result?.winnerId)?.username ?? "A player"} won.`
                                                : "The match ended."}
                                            {serverMatch.result?.reason === "disconnect_timeout" &&
                                                " The opponent disconnected for more than two minutes."}
                                            {serverMatch.result?.reason === "resigned" &&
                                                " A player forfeited."}
                                        </p>
                                    )}
                                </>
                            )}
                            {serverError && <p className="prompt-error">{serverError}</p>}
                            <div className="prompt-actions">
                                {connectionStatus === "disconnected" && (
                                    <button className="mbtn" onClick={() => socket.connect()}>
                                        Reconnect
                                    </button>
                                )}
                                {serverMatch?.status !== "completed" && (
                                    <button
                                        className="mbtn"
                                        onClick={forfeitServerMatch}
                                        disabled={forfeiting || connectionStatus !== "connected"}
                                    >
                                        {forfeiting ? "Forfeiting..." : "Concede"}
                                    </button>
                                )}
                            </>
                        )}
                        {serverError && <p className="prompt-error">{serverError}</p>}
                        {serverMatch?.status === "completed" ? renderRematchActions() : (
                            <div className="prompt-actions">
                                {connectionStatus === "disconnected" && (
                                    <button className="mbtn" onClick={() => socket.connect()}>Reconnect</button>
                                )}
                                <button
                                    className="mbtn"
                                    onClick={forfeitServerMatch}
                                    disabled={forfeiting || connectionStatus !== "connected"}
                                >
                                    {forfeiting ? "Forfeiting..." : "Concede"}
                                </button>
                            </div>
                        )}
                    </section>
                    <p className="match-session-note">The server connection is active. Game actions will be enabled when server-side gameplay is connected.</p>
                </main> : (
                    <>
                        <div className="phasebar">
                            {["draw", "move", "main", "attack", "end"].map((phase) => (
                                <span
                                    key={phase}
                                    className={
                                        "ph" +
                                        ((
                                            showDrawPhase
                                                ? phase === "draw"
                                                : onlineView.phase.startsWith(phase)
                                        )
                                            ? " on"
                                            : "")
                                    }
                                >
                                    {phase[0].toUpperCase() + phase.slice(1)}
                                </span>
                            ))}
                            <span className="ph turn">
                                Turn {onlineView.turn} · v{serverGameView.version}
                            </span>
                        </div>
                        <div className="main">
                            <div className="board">
                                <div className="arena">
                                    <Band
                                        side={onlineView.opponent}
                                        mine={false}
                                        hl={noHighlights}
                                        onCard={() => {}}
                                        onHover={() => {}}
                                        onDrop={() => {}}
                                    />
                                    <div className="combat">Combat Area</div>
                                    <Band
                                        side={onlineView.you}
                                        mine={true}
                                        hl={noHighlights}
                                        onCard={(slot) => {
                                            if (
                                                !serverGameView.yourTurn ||
                                                !serverGameView.phase.startsWith("move")
                                            )
                                                return;
                                            if (
                                                !onlineView.you.energyLine.some(
                                                    (card) => card.instanceId === slot.instanceId,
                                                )
                                            )
                                                return;
                                            sendServerAction({
                                                type: "moveToFront",
                                                instanceId: slot.instanceId,
                                            });
                                        }}
                                        onHover={() => {}}
                                        onDrop={() => {}}
                                    />
                                </div>
                                <div className="bottom">
                                    <div className="hand">
                                        {onlineView.you.hand.map((card) => (
                                            <div
                                                key={card.instanceId}
                                                className={
                                                    "hcard" +
                                                    (selectedServerHandCardId === card.instanceId
                                                        ? " selected"
                                                        : "")
                                                }
                                                onClick={() =>
                                                    setSelectedServerHandCardId(
                                                        selectedServerHandCardId === card.instanceId
                                                            ? null
                                                            : card.instanceId,
                                                    )
                                                }
                                            >
                                                <CardArt cardId={card.cardId} className="cart" />
                                                <span className="cbp">{card.bp}</span>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            </div>
                            <aside className="sidebar">
                                <section className="panel">
                                    <div className="panel-title">Server match</div>
                                    {serverGameView.pendingEffect && (
                                        <EffectPrompt
                                            key={JSON.stringify(serverGameView.pendingEffect)}
                                            prompt={serverGameView.pendingEffect}
                                            onSubmit={(choice) =>
                                                sendServerAction({ type: "resolveEffect", choice })
                                            }
                                        />
                                    )}
                                    {serverGameView.waitingForEffect &&
                                        !serverGameView.pendingEffect && (
                                            <p>Waiting for the opponent to resolve an ability.</p>
                                        )}
                                    {!serverGameView.waitingForEffect &&
                                        serverGameView.yourTurn &&
                                        serverGameView.phase.startsWith("main") &&
                                        serverGameView.availableAbilities?.map((ability) => (
                                            <button
                                                key={`${ability.instanceId}:${ability.abilityIndex}`}
                                                className="mbtn"
                                                onClick={() =>
                                                    sendServerAction({
                                                        type: "activateAbility",
                                                        instanceId: ability.instanceId,
                                                        abilityIndex: ability.abilityIndex,
                                                    })
                                                }
                                            >
                                                {ability.label}
                                            </button>
                                        ))}
                                    {!serverGameView.waitingForEffect &&
                                        serverGameView.yourTurn &&
                                        serverGameView.phase.startsWith("attack") &&
                                        serverGameView.you.frontLine
                                            .filter(
                                                (card) =>
                                                    card.active &&
                                                    !card.cannotAttack &&
                                                    card.keywords?.snipe,
                                            )
                                            .flatMap((attacker) =>
                                                serverGameView.opponent.frontLine
                                                    .filter(
                                                        (target) =>
                                                            cardsById[target.cardId]?.type ===
                                                            "Character",
                                                    )
                                                    .map((target) => (
                                                        <button
                                                            key={`${attacker.instanceId}:${target.instanceId}`}
                                                            className="mbtn"
                                                            onClick={() =>
                                                                sendServerAction({
                                                                    type: "attack",
                                                                    instanceId: attacker.instanceId,
                                                                    targetInstanceId:
                                                                        target.instanceId,
                                                                })
                                                            }
                                                        >
                                                            Snipe {cardsById[target.cardId]?.name}{" "}
                                                            with {cardsById[attacker.cardId]?.name}
                                                        </button>
                                                    )),
                                            )}
                                    {!serverGameView.waitingForEffect &&
                                        serverGameView.yourTurn &&
                                        serverGameView.phase.startsWith("attack") &&
                                        serverGameView.you.frontLine
                                            .filter((card) => card.active && !card.cannotAttack)
                                            .map((card) => (
                                                <button
                                                    key={card.instanceId}
                                                    className="mbtn"
                                                    onClick={() =>
                                                        sendServerAction({
                                                            type: "attack",
                                                            instanceId: card.instanceId,
                                                        })
                                                    }
                                                >
                                                    Attack with {cardsById[card.cardId]?.name}
                                                </button>
                                            ))}
                                    <p>
                                        Phase: {onlineView.phase} · Version {serverGameView.version}
                                    </p>
                                    <p>
                                        {onlineView.yourTurn
                                            ? "Your decision"
                                            : "Waiting for opponent"}
                                    </p>
                                    {onlineView.yourTurn && onlineView.phase.startsWith("move") && (
                                        <p>
                                            Click a character in your energy line to move it to the
                                            front line.
                                        </p>
                                    )}
                                    {onlineView.yourTurn && onlineView.phase.startsWith("main") && (
                                        <>
                                            <p>
                                                Select a character in your hand, then choose where
                                                to play it.
                                            </p>
                                            {selectedServerHandCard &&
                                                !serverGameView.waitingForEffect && (
                                                    <div className="prompt-actions">
                                                        {cardsById[selectedServerHandCard.cardId]
                                                            ?.type !== "Character" && (
                                                            <button
                                                                className="mbtn"
                                                                onClick={() =>
                                                                    sendServerAction({
                                                                        type: "playCard",
                                                                        instanceId:
                                                                            selectedServerHandCard.instanceId,
                                                                    })
                                                                }
                                                            >
                                                                Play event or field
                                                            </button>
                                                        )}
                                                        {cardsById[selectedServerHandCard.cardId]
                                                            ?.raid &&
                                                            [
                                                                ...serverGameView.you.frontLine,
                                                                ...serverGameView.you.energyLine,
                                                            ]
                                                                .filter(
                                                                    (card) =>
                                                                        cardsById[card.cardId]
                                                                            ?.name ===
                                                                        cardsById[
                                                                            selectedServerHandCard
                                                                                .cardId
                                                                        ]?.raidTarget,
                                                                )
                                                                .map((target) => (
                                                                    <button
                                                                        key={target.instanceId}
                                                                        className="mbtn"
                                                                        onClick={() =>
                                                                            sendServerAction({
                                                                                type: "playCard",
                                                                                instanceId:
                                                                                    selectedServerHandCard.instanceId,
                                                                                raidTargetId:
                                                                                    target.instanceId,
                                                                            })
                                                                        }
                                                                    >
                                                                        Raid onto{" "}
                                                                        {
                                                                            cardsById[target.cardId]
                                                                                ?.name
                                                                        }
                                                                    </button>
                                                                ))}
                                                        <button
                                                            className="mbtn"
                                                            onClick={() =>
                                                                sendServerAction({
                                                                    type: "playCard",
                                                                    instanceId:
                                                                        selectedServerHandCard.instanceId,
                                                                    line: "frontLine",
                                                                })
                                                            }
                                                            disabled={
                                                                connectionStatus !== "connected"
                                                            }
                                                        >
                                                            Play to front line
                                                        </button>
                                                        <button
                                                            className="mbtn"
                                                            onClick={() =>
                                                                sendServerAction({
                                                                    type: "playCard",
                                                                    instanceId:
                                                                        selectedServerHandCard.instanceId,
                                                                    line: "energyLine",
                                                                })
                                                            }
                                                            disabled={
                                                                connectionStatus !== "connected"
                                                            }
                                                        >
                                                            Play to energy line
                                                        </button>
                                                    </div>
                                                )}
                                        </>
                                    )}
                                    <p>Opponent hand: {serverGameView.opponent.handCount} cards</p>
                                    {serverMatch?.status === "completed" && (
                                        <p>
                                            {serverMatch.result?.winnerId
                                                ? `${serverMatch.players.find((player) => player.id === serverMatch.result?.winnerId)?.username ?? "A player"} won.`
                                                : "The match ended."}
                                            {serverMatch.result?.reason === "disconnect_timeout" &&
                                                " The opponent disconnected for more than two minutes."}
                                            {serverMatch.result?.reason === "resigned" &&
                                                " A player forfeited."}
                                        </p>
                                    )}
                                    {serverGameView.canChooseFirstPlayer && (
                                        <div className="prompt-actions">
                                            <button
                                                className="mbtn primary"
                                                onClick={() =>
                                                    sendServerAction({
                                                        type: "chooseFirstPlayer",
                                                        wantsFirst: true,
                                                    })
                                                }
                                            >
                                                Choose to go first
                                            </button>
                                            <button
                                                className="mbtn"
                                                onClick={() =>
                                                    sendServerAction({
                                                        type: "chooseFirstPlayer",
                                                        wantsFirst: false,
                                                    })
                                                }
                                            >
                                                Choose to go second
                                            </button>
                                        </div>
                                    )}
                                    {serverGameView.canMulligan && (
                                        <div className="prompt-actions">
                                            <button
                                                className="mbtn primary"
                                                onClick={() =>
                                                    sendServerAction({
                                                        type: "mulligan",
                                                        wantsMulligan: true,
                                                    })
                                                }
                                            >
                                                Mulligan hand
                                            </button>
                                            <button
                                                className="mbtn"
                                                onClick={() =>
                                                    sendServerAction({
                                                        type: "mulligan",
                                                        wantsMulligan: false,
                                                    })
                                                }
                                            >
                                                Keep hand
                                            </button>
                                        </div>
                                    )}
                                    {serverGameView.yourTurn &&
                                        ["move", "main", "attack", "end"].some((phase) =>
                                            serverGameView.phase.startsWith(phase),
                                        ) &&
                                        !serverGameView.waitingForEffect &&
                                        serverMatch?.status === "ready" && (
                                            <div className="prompt-actions">
                                                <button
                                                    className="mbtn primary"
                                                    onClick={() =>
                                                        sendServerAction({ type: "advancePhase" })
                                                    }
                                                    disabled={connectionStatus !== "connected"}
                                                >
                                                    {serverGameView.phase.startsWith("end")
                                                        ? "End turn"
                                                        : "Continue phase"}
                                                </button>
                                            </div>
                                        )}
                                    {serverError && <p className="prompt-error">{serverError}</p>}
                                    <div className="prompt-actions">
                                        {connectionStatus === "disconnected" && (
                                            <button
                                                className="mbtn"
                                                onClick={() => socket.connect()}
                                            >
                                                Reconnect
                                            </button>
                                        )}
                                        {serverMatch?.status !== "completed" && (
                                            <button
                                                className="mbtn"
                                                onClick={forfeitServerMatch}
                                                disabled={
                                                    forfeiting || connectionStatus !== "connected"
                                                }
                                            >
                                                {forfeiting ? "Forfeiting..." : "Concede"}
                                            </button>
                                        )}
                                        {serverMatch?.status === "completed" && (
                                            <button
                                                className="mbtn primary"
                                                onClick={() => navigate("/lobbies")}
                                            >
                                                Return to Play
                                            </button>
                                        </div>
                                    )}
                                {serverError && <p className="prompt-error">{serverError}</p>}
                                {serverMatch?.status === "completed" ? renderRematchActions() : (
                                    <div className="prompt-actions">
                                        {connectionStatus === "disconnected" && <button className="mbtn" onClick={() => socket.connect()}>Reconnect</button>}
                                        <button className="mbtn" onClick={forfeitServerMatch} disabled={forfeiting || connectionStatus !== "connected"}>
                                            {forfeiting ? "Forfeiting..." : "Concede"}
                                        </button>
                                    </div>
                                )}
                            </section>
                            <details className="panel match-player-status">
                                <summary>Player connections</summary>
                                <ul>
                                    {serverMatch?.players.map((player) => (
                                        <li key={player.id}>
                                            {player.username}: {player.connected ? "Connected" : "Disconnected"}
                                        </li>
                                    ))}
                                </ul>
                            </details>
                            <section className="panel log">
                                <div className="panel-title">Match Log</div>
                                <ul className="log-list">
                                    {[...onlineView.log].reverse().map((entry, index) => <li key={index}>{entry}</li>)}
                                </ul>
                            </section>
                        </aside>
                    </div>
                                        )}
                                    </div>
                                </section>
                                <details className="panel match-player-status">
                                    <summary>Player connections</summary>
                                    <ul>
                                        {serverMatch?.players.map((player) => (
                                            <li key={player.id}>
                                                {player.username}:{" "}
                                                {player.connected ? "Connected" : "Disconnected"}
                                            </li>
                                        ))}
                                    </ul>
                                </details>
                                <section className="panel log">
                                    <div className="panel-title">Match Log</div>
                                    <ul className="log-list">
                                        {[...onlineView.log].reverse().map((entry, index) => (
                                            <li key={index}>{entry}</li>
                                        ))}
                                    </ul>
                                </section>
                            </aside>
                        </div>
                    </>
                )}
            </div>
        );
    }

    const me = match.you;
    const prompt = pending?.prompt;
    const targeting = prompt?.status === "requiresTarget";

    const allSlots = [
        ...me.hand,
        ...me.frontLine,
        ...me.energyLine,
        ...match.opponent.frontLine,
        ...match.opponent.energyLine,
    ];
    const selectedHand = me.hand.find((c) => c.instanceId === selected);
    const movableIds = pending
        ? []
        : me.energyLine.filter((s) => canMoveToFront(match, s.instanceId)).map((s) => s.instanceId);
    const selectedMover = selected !== null && movableIds.includes(selected) ? selected : null;

    let dropLines: Line[] = [];
    if (!pending && selectedHand) dropLines = legalDestinations(match, selectedHand);
    else if (!pending && selectedMover) dropLines = ["frontLine"];

    const inspected = allSlots.find((s) => s.instanceId === (hovered ?? selected));
    const card = inspected ? cardsById[inspected.cardId] : undefined;

    const hl: Highlights = {
        selectedId: selected,
        targeting,
        targetIds: prompt?.targetInstanceIds ?? [],
        pickedIds: picked,
        dropLines,
        movableIds,
    };

    function apply(result: EngineResult) {
        if (result.error) {
            setError(result.error);
            return;
        }
        setMatch(result.view);
        setPending(result.pending);
        setPicked([]);
        setError("");
    }

    function send(choice: MatchChoice) {
        if (pending) apply(submitChoice(match, pending, choice));
    }

    function clickBoardCard(slot: SlotView, mine: boolean) {
        if (targeting) {
            if (!prompt?.targetInstanceIds?.includes(slot.instanceId)) return;
            const max = prompt.maximumTargets ?? 1;
            setPicked((p) => {
                if (p.includes(slot.instanceId)) return p.filter((id) => id !== slot.instanceId);
                if (max === 1) return [slot.instanceId];
                return p.length < max ? [...p, slot.instanceId] : p;
            });
            return;
        }
        if (pending) return;

        setSelected(slot.instanceId);
        if (mine) {
            const ask = abilityPrompt(match, slot.instanceId);
            if (ask) {
                setPending(ask);
                setError("");
            }
        }
    }

    function clickHandCard(slot: SlotView) {
        if (pending) return;
        setSelected(selected === slot.instanceId ? null : slot.instanceId);
    }

    function dropOn(line: Line) {
        if (!selected) return;
        if (selectedMover) apply(moveToFront(match, selected));
        else apply(playCard(match, selected, line));
        setSelected(null);
    }

    function endPhase() {
        if (pending) return;
        const next = nextPhase(match);
        setMatch(next);
        setPending(pendingEffect(next));
        setSelected(null);
    }

    let hint = "";
    if (!pending && selectedHand) {
        const name = cardsById[selectedHand.cardId]?.name ?? "This card";
        hint =
            dropLines.length > 0
                ? `Click a glowing slot to play ${name}.`
                : `${name} can't be played right now.`;
    }
    if (!pending && selectedMover) {
        const mover = me.energyLine.find((s) => s.instanceId === selectedMover);
        hint = `Click a glowing front-line slot to move ${mover ? cardsById[mover.cardId]?.name : "this card"} up.`;
    }

    const phases = [
        { key: "draw", label: "Draw" },
        { key: "move", label: "Move" },
        { key: "main", label: "Main" },
        { key: "attack", label: "Attack" },
        { key: "end", label: "End" },
    ];

    return (
        <div className="match">
            <div className="topbar">
                <div className="tb-left">
                    <span className="brand">DECKISM</span>
                    <span className="tag">{match.matchType}</span>
                    <span className="badge">
                        {match.yourTurn ? "Your turn" : "Opponent's turn"}
                    </span>
                </div>
                <div className="tb-right">
                    <span className="badge">Sidelines {match.sidelines}</span>
                    <span className="badge">Discards {match.discards}</span>
                </div>
            </div>

            <div className="phasebar">
                {phases.map((p) => (
                    <span
                        key={p.key}
                        className={"ph" + (match.phase.startsWith(p.key) ? " on" : "")}
                    >
                        {p.label}
                    </span>
                ))}
                <span className="ph turn">Turn {match.turn}</span>
            </div>

            <div className="main">
                <div className="board">
                    <div className="arena">
                        <Band
                            side={match.opponent}
                            mine={false}
                            hl={hl}
                            onCard={(s) => clickBoardCard(s, false)}
                            onHover={setHovered}
                            onDrop={dropOn}
                        />
                        <div className="combat">Combat Area</div>
                        <Band
                            side={me}
                            mine={true}
                            hl={hl}
                            onCard={(s) => clickBoardCard(s, true)}
                            onHover={setHovered}
                            onDrop={dropOn}
                        />
                    </div>

                    <div className="bottom">
                        <div className="hand">
                            {me.hand.map((c) => {
                                let cls = "hcard";
                                if (selected === c.instanceId) cls += " selected";
                                else if (!pending && legalDestinations(match, c).length > 0)
                                    cls += " playable";
                                return (
                                    <div
                                        key={c.instanceId}
                                        className={cls}
                                        onClick={() => clickHandCard(c)}
                                        onMouseEnter={() => setHovered(c.instanceId)}
                                        onMouseLeave={() => setHovered(null)}
                                    >
                                        <CardArt
                                            key={c.cardId}
                                            cardId={c.cardId}
                                            className="cart"
                                        />
                                        <span className="cbp">{c.bp}</span>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </div>

                <aside className="sidebar">
                    {prompt && (
                        <EffectPrompt
                            key={JSON.stringify(prompt)}
                            prompt={prompt}
                            onSubmit={send}
                        />
                    )}
                    {error && <p className="prompt-error">{error}</p>}

                    {hint && <p className="hint">{hint}</p>}

                    <section className={"panel inspect" + (card ? "" : " empty")}>
                        <div className="panel-title">Card Inspect</div>
                        {inspected && card ? (
                            <>
                                <div className="inspect-card">
                                    <CardArt
                                        key={card.id}
                                        cardId={card.id}
                                        className="inspect-img"
                                    />
                                </div>
                                <div className="inspect-name">{card.name}</div>
                                <div className="inspect-stats">
                                    <span>BP {inspected.bp}</span>
                                    <span>AP {card.baseAp ?? 0}</span>
                                    <span>Energy {card.baseEnergyRequired ?? 0}</span>
                                </div>
                                {card.abilityText && card.abilityText !== "-" && (
                                    <p className="inspect-effect">{card.abilityText}</p>
                                )}
                                {card.triggerText && card.triggerText !== "-" && (
                                    <p className="inspect-effect trigger">{card.triggerText}</p>
                                )}
                            </>
                        ) : (
                            <div className="inspect-text">
                                Hover or click a card to see its details.
                            </div>
                        )}
                    </section>

                    <section className="panel log">
                        <div className="panel-title log-header">
                            <span>Match Log</span>
                            <button
                                className="log-toggle-btn"
                                onClick={() => setIsLogOpen(true)}
                                title="Open full scrollable match log"
                            >
                                Open Log
                            </button>
                        </div>
                        <ul className="log-list">
                            {match.log.map((entry, i) => (
                                <li key={i}>{entry}</li>
                            ))}
                            <div ref={logBottomRef} />
                        </ul>
                    </section>

                    <div className="ctrls">
                        <button className="mbtn primary" onClick={endPhase} disabled={!!pending}>
                            End Phase
                        </button>
                        <button className="mbtn" onClick={() => navigate("/")}>
                            Concede
                        </button>
                    </div>
                </aside>
            </div>

            {isLogOpen && (
                <div className="log-modal-overlay" onClick={() => setIsLogOpen(false)}>
                    <div className="log-modal" onClick={(e) => e.stopPropagation()}>
                        <div className="log-modal-header">
                            <span className="log-modal-title">Match Action Log</span>
                            <button className="log-toggle-btn" onClick={() => setIsLogOpen(false)}>
                                Close
                            </button>
                        </div>
                        <ul className="log-modal-list">
                            {match.log.map((entry, i) => (
                                <li key={i}>{entry}</li>
                            ))}
                        </ul>
                        <div className="ctrls">
                            <button className="mbtn primary" onClick={() => setIsLogOpen(false)}>
                                Done
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

export default Match;

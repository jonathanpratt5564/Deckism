import DeckSelector from "../components/DeckSelector";
import { useState, useEffect, useRef } from "react";
import { socket, type LobbyReply, type MatchReply, type ServerMatchState } from "../lib/socket";
import { useLocation, useNavigate } from "react-router-dom";
import "./Lobbies.css"
import type { PreMatchState } from "../../../shared/src/match";

function Lobbies() {
    const navigate = useNavigate();
    const location = useLocation();
    const [queuing, setqueuing] = useState<null | "casual" | "ranked">(null);
    const [joinCode, setJoinCode] = useState("");
    const [lobbyMode, setLobbyMode] = useState<"private" | "tournament">("private");
    const [tournamentSize, setTournamentSize] = useState("8");
    const [joinErr, setJoinErr] = useState(() =>
        typeof location.state?.message === "string" ? location.state.message : ""
    );
    const [matchErr, setMatchErr] = useState("");
    const [socketConnected, setSocketConnected] = useState(socket.connected);
    const [activeMatch, setActiveMatch] = useState<ServerMatchState | null>(null);
    const [confirmForfeit, setConfirmForfeit] = useState(false);
    const [deckReady, setDeckReady] = useState(false);
    const queuedRef = useRef(false);

    useEffect(() => {
        socket.emit("lobby:leave");
    }, []);

    useEffect(() => () => {
        if (queuedRef.current) socket.emit("match:cancelSearch");
    }, []);

    useEffect(() => {
        const onConnect = () => {
            setSocketConnected(true);
            setMatchErr("");
        };
        const onDisconnect = () => setSocketConnected(false);
        const onConnectError = () => {
            setSocketConnected(false);
            setMatchErr("Could not reach the match server.");
        };

        socket.on("connect", onConnect);
        socket.on("disconnect", onDisconnect);
        socket.on("connect_error", onConnectError);
        if (!socket.connected) socket.connect();

        return () => {
            socket.off("connect", onConnect);
            socket.off("disconnect", onDisconnect);
            socket.off("connect_error", onConnectError);
        };
    }, []);

    useEffect(() => {
        if (!socketConnected) return;
        let cancelled = false;
        socket.emit("match:readyGet", {}, (reply: MatchReply) => {
            if (!cancelled && reply.preMatch) navigate(`/pre-match/${reply.preMatch.id}`, { replace: true });
        });
        socket.emit("match:reconnect", {}, (reply: MatchReply) => {
            if (!cancelled && reply.ok && reply.match && reply.match.status !== "completed") {
                setActiveMatch(reply.match);
            }
        });
        return () => {
            cancelled = true;
        };
    }, [socketConnected, navigate]);

    function forfeitActiveMatch() {
        if (!confirmForfeit) {
            setConfirmForfeit(true);
            return;
        }
        socket.emit("match:forfeit", (res: MatchReply) => {
            setConfirmForfeit(false);
            if (res.ok) setActiveMatch(null);
            else setMatchErr(res.error ?? "Could not forfeit the match.");
        });
    }

    useEffect(() => {
        const onMatchUpdated = (match: ServerMatchState) => {
            if (!queuedRef.current) return;
            queuedRef.current = false;
            setqueuing(null);
            navigate(`/match/${match.id}`);
        };
        const onDisconnect = () => {
            if (!queuedRef.current) return;
            queuedRef.current = false;
            setqueuing(null);
            setMatchErr("Connection lost. You were dequeued.");
        };

        const onSearchFailed = ({ error }: { error: string }) => {
            queuedRef.current = false;
            setqueuing(null);
            setMatchErr(error);
        };
        const onReadyUpdated = (preMatch: PreMatchState) => {
            if (preMatch.cancelled) return;
            queuedRef.current = false;
            setqueuing(null);
            navigate(`/pre-match/${preMatch.id}`, { replace: true });
        };
        socket.on("match:searchFailed", onSearchFailed);
        socket.on("match:readyUpdated", onReadyUpdated);
        socket.on("match:updated", onMatchUpdated);
        socket.on("disconnect", onDisconnect);
        return () => {
            socket.off("match:searchFailed", onSearchFailed);
            socket.off("match:readyUpdated", onReadyUpdated);
            socket.off("match:updated", onMatchUpdated);
            socket.off("disconnect", onDisconnect);
        };
    }, [navigate]);

    function findMatch(mode: "casual" | "ranked") {
        setMatchErr("");
        if (!deckReady) { setMatchErr("Select a complete, valid deck before playing."); return; }
        if (!socket.connected) {
            setMatchErr("Attempting to connect.");
            socket.connect();
            return;
        }
        setqueuing(mode);
        queuedRef.current = true;

        socket.emit("match:find", mode, (res: MatchReply) => {
            if (!res.ok) {
                queuedRef.current = false;
                setqueuing(null);
                setMatchErr(res.error ?? "Could not search for a match.");
                return;
            }

            if (res.match) {
                queuedRef.current = false;
                setqueuing(null);
                navigate(`/match/${res.match.id}`);
            }
            if (res.preMatch && queuedRef.current) {
                setqueuing(null);
                navigate(`/pre-match/${res.preMatch.id}`, { replace: true });
            }
            if (!res.queued) queuedRef.current = false;
        });
    }

    function cancelSearch() {
        socket.emit("match:cancelSearch", (res: MatchReply) => {
            queuedRef.current = false;
            setqueuing(null);
            if (!res.ok) setMatchErr(res.error ?? "Could not cancel matchmaking.");
        });
    }

    function handleCreateLobby() {
        setJoinErr("");
        const parsedTournamentSize = Number(tournamentSize);
        // Keep transient typing flexible, but validate the final tournament size before sending it.
        if (lobbyMode === "tournament" &&
            (!Number.isInteger(parsedTournamentSize) || parsedTournamentSize < 2 || parsedTournamentSize > 20)) {
            setJoinErr("Tournament size must be between 2 and 20 players.");
            return;
        }
        const onCreated = (res: LobbyReply) => {
            if (res.ok && res.lobby) navigate(`/lobby/${res.lobby.code}`);
            else setJoinErr(res.error ?? "Could not create lobby.");
        };
        if (lobbyMode === "tournament") socket.emit("tournament:create", parsedTournamentSize, onCreated);
        else socket.emit("lobby:create", onCreated);
    }

    function handleJoinLobby() {
        const code = joinCode.trim().toUpperCase();

        if (code.length !== 6) {
            setJoinErr("Enter a valid 6 character lobby code");
            return;
        }

        socket.emit("lobby:join", code, (res: LobbyReply) => {
            // Catch mode mismatches before routing to a lobby of the other type.
            if (res.ok && res.lobby?.type === lobbyMode) navigate(`/lobby/${code}`);
            else if (res.ok) setJoinErr(`That code belongs to a ${res.lobby?.type ?? "different"} lobby.`);
            else setJoinErr(res.error ?? "Could not join lobby.");
        });
    }

    return (
        <div className="lobbies">
            <h1 className="lobby-title">PLAY</h1>



            <div className="lobby-box">
                {activeMatch && (
                    <div className="rejoin-banner" role="status">
                        <div className="rejoin-text">
                            <strong>MATCH IN PROGRESS</strong>
                            <span>You're still in a {activeMatch.matchType} match.</span>
                        </div>
                        <div className="rejoin-actions">
                            <button
                                className="queue-button"
                                onClick={() => navigate(`/match/${activeMatch.id}`)}
                            >
                                REJOIN
                            </button>
                            <button className="cancel-button" onClick={forfeitActiveMatch}>
                                {confirmForfeit ? "CONFIRM FORFEIT" : "FORFEIT"}
                            </button>
                        </div>
                    </div>
                )} 
                <DeckSelector onReady={setDeckReady} disabled={!!queuing || !!activeMatch} />
                <div className="queue-grid">
                    <button className = {"queue-button" + (queuing === "casual" ? " active" : "")} onClick={() => findMatch("casual")} disabled={!deckReady || !!queuing || !socketConnected || !!activeMatch}>CASUAL</button>
                    <button className = {"queue-button" + (queuing === "ranked" ? " active" : "")} onClick={() => findMatch("ranked")} disabled={!deckReady || !!queuing || !socketConnected || !!activeMatch}>RANKED</button>
                    <button className="queue-button practice" onClick={() => navigate("/match")}>LOCAL EFFECT PRACTICE</button>
                </div>

                <section className="private-lobby lobby-mode-panel">
                    <div className="lobby-mode-switch" role="group" aria-label="Lobby type">
                        <button
                            type="button"
                            className={`lobby-mode-button${lobbyMode === "private" ? " selected" : ""}`}
                            aria-pressed={lobbyMode === "private"}
                            onClick={() => { setLobbyMode("private"); setJoinErr(""); }}
                        >
                            PRIVATE LOBBY
                        </button>
                        <button
                            type="button"
                            className={`lobby-mode-button${lobbyMode === "tournament" ? " selected" : ""}`}
                            aria-pressed={lobbyMode === "tournament"}
                            onClick={() => { setLobbyMode("tournament"); setJoinErr(""); }}
                        >
                            TOURNAMENT
                        </button>
                    </div>

                    {lobbyMode === "tournament" && (
                        <>
                            <p className="tournament-description">Choose a total size from 2 to 20 players, including yourself.</p>
                            <label className="tournament-size-label" htmlFor="tournament-size">LOBBY SIZE</label>
                            <input
                                id="tournament-size"
                                className="tournament-size-input"
                                type="text"
                                inputMode="numeric"
                                pattern="[0-9]*"
                                value={tournamentSize}
                                onChange={(event) => {
                                    if (/^\d*$/.test(event.target.value)) {
                                        setTournamentSize(event.target.value);
                                    }
                                }}
                                onBlur={() => {
                                    const value = Number(tournamentSize);
                                    if (!Number.isInteger(value) || value < 2) setTournamentSize("2");
                                    else if (value > 20) setTournamentSize("20");
                                }}
                            />
                        </>
                    )}

                    <button className="queue-button" onClick={handleCreateLobby}>
                        {lobbyMode === "tournament" ? "CREATE TOURNAMENT" : "CREATE LOBBY"}
                    </button>
                    <div className="join-lobby">
                        <input
                            value={joinCode}
                            maxLength={6}
                            aria-label={lobbyMode === "tournament" ? "Tournament code" : "Lobby code"}
                            placeholder={lobbyMode === "tournament" ? "Enter tournament code" : "Enter lobby code"}
                            onChange={(event) => {
                                setJoinCode(event.target.value.toUpperCase());
                                setJoinErr("");
                            }}
                        />
                        <button className="queue-button" onClick={handleJoinLobby}>
                            {lobbyMode === "tournament" ? "JOIN TOURNAMENT" : "JOIN LOBBY"}
                        </button>
                    </div>
                    {joinErr && <p className="lobby-error">{joinErr}</p>}
                </section>

                {queuing && (
                    <div className="queue-status">
                        <div className="spinner" />
                        <div className="queue-text">Searching for {queuing === "casual" ? "casual" : "ranked"} match...</div>
                    <div className="queue-eta">
                        {queuing === "ranked"
                            ? "Rating range expands by 100 every 5 seconds."
                            : "Estimated queue: ~30s"}
                    </div>
                    <button className="cancel-button" onClick={cancelSearch}>CANCEL</button>
                    </div>
                )}
                {matchErr && <p className="lobby-error">{matchErr}</p>}
            </div>
        <button className="back-button" onClick={() => navigate("/")}>BACK</button>
        </div>
    );}

export default Lobbies;

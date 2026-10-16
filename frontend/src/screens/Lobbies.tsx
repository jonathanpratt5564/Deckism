import { useState, useEffect, useRef } from "react";
import { socket, type LobbyReply, type MatchReply, type ServerMatchState } from "../lib/socket";
import { useLocation, useNavigate } from "react-router-dom";
import "./Lobbies.css"

function Lobbies() {
    const navigate = useNavigate();
    const location = useLocation();
    const [queuing, setqueuing] = useState<null | "casual" | "ranked">(null);
    const [joinCode, setJoinCode] = useState("");
    const [joinErr, setJoinErr] = useState(() =>
        typeof location.state?.message === "string" ? location.state.message : ""
    );
    const [matchErr, setMatchErr] = useState("");
    const [socketConnected, setSocketConnected] = useState(socket.connected);
    const [activeMatch, setActiveMatch] = useState<ServerMatchState | null>(null);
    const [confirmForfeit, setConfirmForfeit] = useState(false);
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
        socket.emit("match:reconnect", {}, (reply: MatchReply) => {
            if (!cancelled && reply.ok && reply.match && reply.match.status !== "completed") {
                setActiveMatch(reply.match);
            }
        });
        return () => {
            cancelled = true;
        };
    }, [socketConnected]);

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
        if (!queuing) return;

        const onMatchUpdated = (match: ServerMatchState) => {
            queuedRef.current = false;
            setqueuing(null);
            navigate(`/match/${match.id}`);
        };
        const onDisconnect = () => {
            queuedRef.current = false;
            setqueuing(null);
            setMatchErr("Connection lost. You were dequeued.");
        };

        socket.on("match:updated", onMatchUpdated);
        socket.on("disconnect", onDisconnect);
        return () => {
            socket.off("match:updated", onMatchUpdated);
            socket.off("disconnect", onDisconnect);
        };
    }, [queuing, navigate]);

    function findMatch(mode: "casual" | "ranked") {
        setMatchErr("");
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
        socket.emit("lobby:create", (res: LobbyReply) => {
            if (res.ok && res.lobby) navigate(`/lobby/${res.lobby.code}`);
            else setJoinErr(res.error ?? "Could not create lobby.");
        });
    }

    function handleJoinLobby() {
        const code = joinCode.trim().toUpperCase();

        if (code.length !== 6) {
            setJoinErr("Enter a valid 6 character lobby code");
            return;
        }

        socket.emit("lobby:join", code, (res: LobbyReply) => {
            if (res.ok) navigate(`/lobby/${code}`);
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
                <div className="queue-grid">
                    <button className = {"queue-button" + (queuing === "casual" ? " active" : "")} onClick={() => findMatch("casual")} disabled={!!queuing || !socketConnected || !!activeMatch}>CASUAL</button>
                    <button className = {"queue-button" + (queuing === "ranked" ? " active" : "")} onClick={() => findMatch("ranked")} disabled={!!queuing || !socketConnected || !!activeMatch}>RANKED</button>
                    <button className="queue-button practice" onClick={() => navigate("/match")}>LOCAL EFFECT PRACTICE</button>
                </div>

                <section
                    className="private-lobby"
                    style={{
                        display: "flex",
                        flexDirection: "column",
                        gap: "1rem",
                    }}
                >
                    <h2 style={{ margin: "0 0 0.25rem", textAlign: "center" }}>
                        PRIVATE LOBBY
                    </h2>

                <button className="queue-button" onClick={handleCreateLobby}>
                    CREATE LOBBY
                </button>

                <div className="join-lobby">
                    <input
                        value={joinCode}
                        maxLength={6}
                        placeholder="Enter lobby code"
                        onChange={(event) => {
                            setJoinCode(event.target.value.toUpperCase());
                            setJoinErr("");
                        }}
                    />
                    <button className="queue-button" onClick={handleJoinLobby}>
                        JOIN LOBBY
                    </button>
                </div>
                {joinErr && <p className="lobby-error">{joinErr}</p>}
            </section>

                {queuing && (
                    <div className="queue-status">
                        <div className="spinner" />
                        <div className="queue-text">Searching for {queuing === "casual" ? "casual" : "ranked"} match...</div>
                    <div className="queue-eta">Estimated queue: ~30s</div>
                    <button className="cancel-button" onClick={cancelSearch}>CANCEL</button>
                    </div>
                )}
                {matchErr && <p className="lobby-error">{matchErr}</p>}
            </div>
        <button className="back-button" onClick={() => navigate("/")}>BACK</button>
        </div>
    );}

export default Lobbies;

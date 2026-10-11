import { useState, useEffect } from "react";
import { socket, type LobbyReply } from "../lib/socket";
import { useNavigate } from "react-router-dom";
import "./Lobbies.css"

function Lobbies() {
    const navigate = useNavigate();
    const [queuing, setqueuing] = useState<null | "casual" | "ranked">(null);
    const [joinCode, setJoinCode] = useState("");
    const [joinErr, setJoinErr] = useState("");

    useEffect(() => {
        socket.emit("lobby:leave");
    }, []);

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
                <div className="queue-grid">
                    <button className = {"queue-button" + (queuing === "casual" ? " active" : "")} onClick={() => setqueuing("casual")}>CASUAL</button>
                    <button className = {"queue-button" + (queuing === "ranked" ? " active" : "")} onClick={() => setqueuing("ranked")}>RANKED</button>
                    <button className="queue-button practice" onClick={() => navigate("/match")}>PRACTICE VS BOT</button>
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
                    <button className="cancel-button" onClick={() => setqueuing(null)}>CANCEL</button>
                    </div>
                )}
            </div>
        <button className="back-button" onClick={() => navigate("/")}>BACK</button>
        </div>
    );}

export default Lobbies;

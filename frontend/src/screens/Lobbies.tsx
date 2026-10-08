import { useState } from "react";
import { useNavigate } from "react-router-dom";
import "./Lobbies.css"

function createLobbyCode(length = 4) {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    let code = '';
    for (let i = 0; i < length; i++) {
        const randomIndex = Math.floor(Math.random() * chars.length);
        code += chars[randomIndex];
    }
    return code;
}

function Lobbies() {
    const navigate = useNavigate();
    const [queuing, setqueuing] = useState<null | "casual" | "ranked">(null);
    const [joinCode, setJoinCode] = useState("");
    const [joinErr, setJoinErr] = useState("");

    function handleCreateLobby() {
        const code = createLobbyCode(6);
        navigate(`/lobby/${code}`)
    }

    function handleJoinLobby() {
        const code = joinCode.trim().toUpperCase();

        if (code.length !== 6) {
            setJoinErr("Enter a valid 6 character lobby code");
            return;
        }

        navigate(`/lobby/${code}`)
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

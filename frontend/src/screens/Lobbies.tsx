import { useState } from "react";
import { useNavigate } from "react-router-dom";
import "./Lobbies.css"

function Lobbies() {
    const navigate = useNavigate();
    const [queuing, setqueuing] = useState<null | "casual" | "ranked">(null);

    return (
        <div className="lobbies">
            <h1 className="lobby-title">PLAY</h1>

            <div className="lobby-box"> 
                <div className="queue-grid">
                    <button className = {"queue-button" + (queuing === "casual" ? " active" : "")} onClick={() => setqueuing("casual")}>CASUAL</button>
                    <button className = {"queue-button" + (queuing === "ranked" ? " active" : "")} onClick={() => setqueuing("ranked")}>RANKED</button>
                    <button className="queue-button practice" onClick={() => navigate("/match")}>PRACTICE VS BOT</button>
                </div>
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
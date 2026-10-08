import { useNavigate, useParams } from "react-router-dom";

const fakePlayers = [
    { id: "1", name: "Michael", isHost: true },
    { id: "2", name: "Ant", isHost: false }
];


function Lobby() {
    const navigate = useNavigate();
    const {code} = useParams();

    // to view/test from non-host pov change fakePlayers[0] to [1]
    const currentPlayer = fakePlayers[0];

    async function copyLobbyCode() {
        if (code) await navigator.clipboard.writeText(code);
    }

    return (
        <main>
            <h1>PRIVATE LOBBY</h1>

            <div className="lobby-code">
                <span>LOBBY CODE: <strong>{code}</strong></span>
                <button onClick={copyLobbyCode}>COPY</button>
            </div>

            <h2>PLAYERS</h2>
            <ul>
                {fakePlayers.map((player) => (
                    <li key={player.id}>
                        {player.name} {player.isHost && "(HOST)"}
                    </li>
                ))}
            </ul>

            <p>Waiting for the host to start the match...</p>

            {currentPlayer.isHost && (
                <button
                    className="queue-button"
                    onClick={() => navigate("/match")}
                >
                    START MATCH
                </button>
            )}
        </main>
    );
}

export default Lobby;


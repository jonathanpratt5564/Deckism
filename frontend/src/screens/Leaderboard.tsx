import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiFetch } from "../lib/api";
import "./Leaderboard.css";

type RankedPlayer = {
  place: number;
  id: string;
  username: string;
  rankedPoints: number;
  tier: number;
  tierName: string;
  tierImageUrl: string;
};

function Leaderboard() {
  const navigate = useNavigate();
  const [players, setPlayers] = useState<RankedPlayer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let isCurrent = true;
    apiFetch("/leaderboard/ranked")
      .then((response) => response.json() as Promise<{ players?: RankedPlayer[] }>)
      .then((result) => {
        if (isCurrent) setPlayers(result.players ?? []);
      })
      .catch((loadError: unknown) => {
        if (isCurrent) {
          setError(loadError instanceof Error ? loadError.message : "Could not load leaderboard.");
        }
      })
      .finally(() => {
        if (isCurrent) setLoading(false);
      });
    return () => { isCurrent = false; };
  }, []);

  return (
    <main className="ranked-leaderboard-screen">
      <section className="ranked-leaderboard-card" aria-labelledby="ranked-leaderboard-title">
        <header className="ranked-leaderboard-heading">
          <div>
            <span className="ranked-leaderboard-kicker">RANKED LADDER</span>
            <h1 id="ranked-leaderboard-title">TOP 100 PLAYERS</h1>
          </div>
          <button className="ranked-leaderboard-back" type="button" onClick={() => navigate(-1)}>
            BACK
          </button>
        </header>

        {loading ? (
          <p className="ranked-leaderboard-state">Loading ranked players...</p>
        ) : error ? (
          <p className="ranked-leaderboard-state error" role="alert">{error}</p>
        ) : players.length === 0 ? (
          <p className="ranked-leaderboard-state">No placed players are on the leaderboard yet.</p>
        ) : (
          <div className="ranked-leaderboard-scroll">
            <table className="ranked-leaderboard-table">
              <thead>
                <tr><th scope="col">#</th><th scope="col">PLAYER</th><th scope="col">RANK</th><th scope="col">RANK POINTS</th></tr>
              </thead>
              <tbody>
                {players.map((player) => (
                  <tr key={player.id}>
                    <td className="ranked-leaderboard-place">{player.place}</td>
                    <td>
                      <button className="ranked-leaderboard-player" type="button" onClick={() => navigate(`/players/${player.id}`)}>
                        {player.username}
                      </button>
                    </td>
                    <td>
                      <span className="ranked-leaderboard-tier">
                        {player.tierImageUrl && <img src={player.tierImageUrl} alt="" />}
                        <span>{player.tierName}</span>
                      </span>
                    </td>
                    <td className="ranked-leaderboard-points">{player.rankedPoints.toLocaleString()} RP</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}

export default Leaderboard;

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
const LEADERBOARD_PAGE_SIZE = 5;

function Leaderboard() {
  const navigate = useNavigate();
  const [players, setPlayers] = useState<RankedPlayer[]>([]);
  const [viewer, setViewer] = useState<(RankedPlayer & { nearby: RankedPlayer[] }) | null>(null);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [initialCount, setInitialCount] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [pageError, setPageError] = useState("");

  useEffect(() => {
    let isCurrent = true;
    apiFetch(`/leaderboard/ranked?offset=0&limit=${LEADERBOARD_PAGE_SIZE}`)
      .then((response) => response.json() as Promise<{ players?: RankedPlayer[]; total?: number; viewer?: (RankedPlayer & { nearby: RankedPlayer[] }) | null }>)
      .then((result) => {
        if (isCurrent) {
          setPlayers(result.players ?? []);
          setInitialCount(result.players?.length ?? 0);
          setTotal(result.total ?? 0);
          setViewer(result.viewer ?? null);
        }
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

  async function showMore() {
    setLoadingMore(true);
    setPageError("");
    try {
      const response = await apiFetch(`/leaderboard/ranked?offset=${players.length}&limit=${LEADERBOARD_PAGE_SIZE}`);
      const result = await response.json() as { players?: RankedPlayer[]; total?: number };
      setPlayers((current) => [...current, ...(result.players ?? [])]);
      setTotal(result.total ?? total);
    } catch (loadError) {
      setPageError(loadError instanceof Error ? loadError.message : "Could not load more players.");
    } finally {
      setLoadingMore(false);
    }
  }

  return (
    <main className="ranked-leaderboard-screen">
      <section className="ranked-leaderboard-card" aria-labelledby="ranked-leaderboard-title">
        <header className="ranked-leaderboard-heading">
          <div>
            <h1 id="ranked-leaderboard-title">RANKED LEADERBOARD</h1>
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
        {!loading && !error && viewer && (
          <section className="ranked-viewer" aria-label="Your ranked position">
            <h2>YOUR RANK</h2><p>#{viewer.place} · {viewer.tierName} · {viewer.rankedPoints.toLocaleString()} RP</p>
            <div>{viewer.nearby.map((player) => <span key={player.id} className={player.id === viewer.id ? "current" : ""}>#{player.place} {player.username} · {player.rankedPoints.toLocaleString()} RP</span>)}</div>
          </section>
        )}
        {pageError && <p className="ranked-leaderboard-state error" role="alert">{pageError}</p>}
        {!loading && !error && (players.length < total || players.length > initialCount) && (
          <div className="ranked-leaderboard-pagination">
            {players.length < total && (
              <button type="button" disabled={loadingMore} onClick={() => void showMore()}>SHOW MORE</button>
            )}
            {players.length > initialCount && (
              <button type="button" disabled={loadingMore} onClick={() => {
                setPlayers((current) => current.slice(0, initialCount));
                setPageError("");
              }}>SHOW LESS</button>
            )}
          </div>
        )}
      </section>
    </main>
  );
}

export default Leaderboard;

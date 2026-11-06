import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiFetch } from "../lib/api";
import "./Account.css";
import "./Community.css";

function Community() {
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [players, setPlayers] = useState<{ id: string; username: string; isPrivate: boolean; online: boolean | null; avatar: { imageUrl: string } | null }[]>([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    const term = query.trim();
    if (term.length < 2) {
      setPlayers([]);
      return;
    }
    const controller = new AbortController();
    setSearching(true);
    apiFetch(`/users/search?q=${encodeURIComponent(term)}`, { signal: controller.signal })
      .then((response) => response.json())
      .then((result: { players?: typeof players }) => {
        if (!controller.signal.aborted) setPlayers(result.players ?? []);
      })
      .catch(() => {
        if (!controller.signal.aborted) setPlayers([]);
      })
      .finally(() => {
        if (!controller.signal.aborted) setSearching(false);
      });
    return () => controller.abort();
  }, [query]);

  return (
    <main className="account-screen community-screen">
      <div className="account-content">
        <section className="community-search" aria-labelledby="player-search-title">
          <h1 id="player-search-title">PLAYER SEARCH</h1>
          <label htmlFor="player-search">SEARCH</label>
          <input
            id="player-search"
            type="search"
            value={query}
            placeholder="Search players..."
            onChange={(event) => setQuery(event.target.value)}
          />
          <section className="player-results" aria-label="Player search results">
            <h2>RESULTS</h2>
            {query.trim().length < 2 ? (
              <p>Type at least two characters to search.</p>
            ) : searching ? (
              <p>Searching players...</p>
            ) : players.length === 0 ? (
              <p>No public players found.</p>
            ) : (
              <ol className="player-result-list">
                {players.map((player) => (
                  <li key={player.id}>
                    <button type="button" onClick={() => navigate(`/players/${player.id}`)}>
                      {player.avatar ? (
                        <img src={player.avatar.imageUrl} alt="" />
                      ) : (
                        <span className="player-result-avatar" aria-hidden="true" />
                      )}
                      <span>{player.username}</span>
                      {player.isPrivate ? (
                        <span className="private">PRIVATE</span>
                      ) : (
                        <span className={player.online ? "online" : "offline"}>
                          {player.online ? "ONLINE" : "OFFLINE"}
                        </span>
                      )}
                    </button>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </section>
      </div>
      <button className="account-home community-home" type="button" onClick={() => navigate("/")}>
        HOME
      </button>
    </main>
  );
}

export default Community;

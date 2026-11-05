import { useState } from "react";
import { useNavigate } from "react-router-dom";
import "./Account.css";
import "./Community.css";

function Community() {
  const navigate = useNavigate();
  const [query, setQuery] = useState("");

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
            <p>{query ? "Player search will appear here." : "Type a player name to search."}</p>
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

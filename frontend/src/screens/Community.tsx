import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiFetch } from "../lib/api";
import { recentOpponents, type MatchHistoryItem } from "../lib/matchSummary";
import "./Account.css";
import "./Community.css";

type RecentOpponent = ReturnType<typeof recentOpponents>[number];
// Everyone you've played, once each, newest first. Clicking someone opens their profile.
function RecentOpponents() {
  const navigate = useNavigate();
  const [opponents, setOpponents] = useState<RecentOpponent[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let isCurrent = true;
    apiFetch("/profile/match-history?limit=100")
      .then((response) => response.json())
      .then((result: { matches?: MatchHistoryItem[] }) => {
        if (isCurrent) setOpponents(recentOpponents(result.matches ?? []));
      })
      .catch((loadError: unknown) => {
        if (isCurrent)
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Could not load your recent opponents.",
          );
      });
    return () => {
      isCurrent = false;
    };
  }, []);
  return (
    <section
      className="player-results recent-opponents"
      aria-labelledby="recent-opponents-title"
    >
      <h2 id="recent-opponents-title">RECENT OPPONENTS</h2>
      {error ? (
        <p role="alert">{error}</p>
      ) : opponents === null ? (
        <p>Loading recent opponents...</p>
      ) : opponents.length === 0 ? (
        <p>You haven't played anyone yet.</p>
      ) : (
        <ol className="player-result-list">
          {opponents.map((opponent) => (
            <li key={opponent.id}>
              <button
                type="button"
                onClick={() => navigate(`/players/${opponent.id}`)}
              >
                {opponent.avatarUrl ? (
                  <img src={opponent.avatarUrl} alt="" />
                ) : (
                  <span className="player-result-avatar" aria-hidden="true" />
                )}
                <span className="recent-opponent-name">
                  <span>{opponent.username}</span>
                  <time dateTime={opponent.lastPlayedAt}>
                    Last played{" "}
                    {new Date(opponent.lastPlayedAt).toLocaleDateString()}
                  </time>
                </span>
                <span
                  className={`recent-opponent-result ${opponent.lastResult}`}
                >
                  {opponent.lastResult === "win" ? "YOU WON" : "YOU LOST"}
                </span>
              </button>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function Community() {
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [players, setPlayers] = useState<
    {
      id: string;
      username: string;
      isPrivate: boolean;
      online: boolean | null;
      avatar: { imageUrl: string } | null;
    }[]
  >([]);
  const [searching, setSearching] = useState(false);
  const [showOpponents, setShowOpponents] = useState(false);
  const [outgoingRequests, setOutgoingRequests] = useState<
    typeof players
  >([]);
  const [friends, setFriends] = useState<typeof players>([]);
  const [friendToRemove, setFriendToRemove] = useState<
    (typeof players)[number] | null
  >(null);
  const [showRequests, setShowRequests] = useState(false);

  useEffect(() => {
    const term = query.trim();
    if (term.length < 2) {
      setPlayers([]);
      return;
    }
    const controller = new AbortController();
    setSearching(true);
    apiFetch(`/users/search?q=${encodeURIComponent(term)}`, {
      signal: controller.signal,
    })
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
        <div className="community-layout">
          <section
            className="community-search"
            aria-labelledby="player-search-title"
          >
          <div className="community-heading">
            <h1 id="player-search-title">PLAYER SEARCH</h1>
            <button
              className="recent-opponents-button"
              type="button"
              aria-expanded={showOpponents}
              aria-controls="recent-opponents-panel"
              onClick={() => setShowOpponents((current) => !current)}
            >
              {showOpponents ? "HIDE RECENT OPPONENTS" : "RECENT OPPONENTS"}
            </button>
          </div>
          {showOpponents && (
            <div id="recent-opponents-panel">
              <RecentOpponents />
            </div>
          )}
          <label htmlFor="player-search">SEARCH</label>
          <input
            id="player-search"
            type="search"
            value={query}
            placeholder="Search players..."
            onChange={(event) => setQuery(event.target.value)}
          />
          <section
            className="player-results"
            aria-label="Player search results"
          >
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
                      <div className="player-result-row">
                        <button
                          className="player-profile-button"
                          type="button"
                          onClick={() => navigate(`/players/${player.id}`)}
                        >
                          {player.avatar ? (
                            <img src={player.avatar.imageUrl} alt="" />
                          ) : (
                            <span
                              className="player-result-avatar"
                              aria-hidden="true"
                            />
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
                        <button
                          className={`friend-request-button${
                            outgoingRequests.some((request) => request.id === player.id)
                              ? " requested"
                              : ""
                          }`}
                          type="button"
                          aria-label={
                            outgoingRequests.some((request) => request.id === player.id)
                              ? `Cancel friend request to ${player.username}`
                              : `Send friend request to ${player.username}`
                          }
                          onClick={() =>
                            setOutgoingRequests((current) =>
                              current.some((request) => request.id === player.id)
                                ? current.filter((request) => request.id !== player.id)
                                : [...current, player],
                            )
                          }
                        >
                          {outgoingRequests.some((request) => request.id === player.id) ? "×" : "+"}
                        </button>
                      </div>
                  </li>
                ))}
              </ol>
            )}
          </section>
          </section>
          <aside className="friends-panel" aria-labelledby="friends-title">
            <div className="friends-heading">
              <h2 id="friends-title">
                {showRequests ? "FRIEND REQUESTS" : "FRIENDS"}
              </h2>
            </div>
            <div className="friends-content">
              {showRequests ? (
                <>
                  <section className="request-section" aria-labelledby="outgoing-title">
                    <h3 id="outgoing-title">OUTGOING</h3>
                    {outgoingRequests.length === 0 ? (
                      <p>No outgoing requests.</p>
                    ) : (
                      <ul className="request-list">
                        {outgoingRequests.map((player) => (
                            <li key={player.id}>
                              {player.avatar ? (
                                <img src={player.avatar.imageUrl} alt="" />
                              ) : (
                                <span className="player-result-avatar" aria-hidden="true" />
                              )}
                              <span>{player.username}</span>
                              <button
                                className="friend-request-button requested"
                                type="button"
                                aria-label={`Cancel friend request to ${player.username}`}
                                onClick={() =>
                                  setOutgoingRequests((current) =>
                                    current.filter((request) => request.id !== player.id),
                                  )
                                }
                              >
                                ×
                              </button>
                            </li>
                          ))}
                      </ul>
                    )}
                  </section>
                  <section className="request-section incoming-requests" aria-labelledby="incoming-title">
                    <h3 id="incoming-title">INCOMING</h3>
                    <p>No incoming requests.</p>
                  </section>
                </>
              ) : (
                friends.length === 0 ? (
                  <div className="friends-empty-state">
                    <p>No friends yet.</p>
                    <small>Search for a player to start building your friends list.</small>
                  </div>
                ) : (
                  <ul className="friend-list">
                    {friends.map((friend) => (
                      <li key={friend.id}>
                        {friend.avatar ? (
                          <img src={friend.avatar.imageUrl} alt="" />
                        ) : (
                          <span className="player-result-avatar" aria-hidden="true" />
                        )}
                        <span>{friend.username}</span>
                        <button
                          className="remove-friend-button"
                          type="button"
                          aria-label={`Remove ${friend.username} as a friend`}
                          onClick={() => setFriendToRemove(friend)}
                        >
                          −
                        </button>
                      </li>
                    ))}
                  </ul>
                )
              )}
            </div>
            <button
              className="friend-requests-toggle"
              type="button"
              onClick={() => setShowRequests((current) => !current)}
            >
              {showRequests ? "BACK TO FRIENDS" : "VIEW FRIEND REQUESTS"}
            </button>
          </aside>
        </div>
      </div>
      {friendToRemove && (
        <div
          className="community-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="remove-friend-title"
        >
          <div className="community-dialog">
            <h2 id="remove-friend-title">Remove friend?</h2>
            <p>Remove {friendToRemove.username} from your friends list?</p>
            <div className="community-dialog-actions">
              <button type="button" onClick={() => setFriendToRemove(null)}>
                Keep friend
              </button>
              <button
                className="danger"
                type="button"
                onClick={() => {
                  setFriends((current) =>
                    current.filter((friend) => friend.id !== friendToRemove.id),
                  );
                  setFriendToRemove(null);
                }}
              >
                Remove friend
              </button>
            </div>
          </div>
        </div>
      )}
      <button
        className="account-home community-home"
        type="button"
        onClick={() => navigate("/")}
      >
        HOME
      </button>
    </main>
  );
}

export default Community;

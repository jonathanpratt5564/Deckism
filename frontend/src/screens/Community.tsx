import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiFetch } from "../lib/api";
import { recentOpponents, type MatchHistoryItem } from "../lib/matchSummary";
import "./Account.css";
import "./Community.css";

type RecentOpponent = ReturnType<typeof recentOpponents>[number];
type Player = {
  id: string;
  username: string;
  isPrivate: boolean;
  online: boolean | null;
  avatar: { imageUrl: string } | null;
};

type SocialData = { friends?: Player[]; outgoing?: Player[]; incoming?: Player[] };
type CommunityDeck = {
  id: string; ownerId: string; name: string; cards: { cardId: string; quantity: number }[];
  apCardIds: string[]; publishedAt: string; author: string;
};
const COMMUNITY_PAGE_SIZE = 12;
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
  const [players, setPlayers] = useState<Player[]>([]);
  const [searching, setSearching] = useState(false);
  const [showOpponents, setShowOpponents] = useState(false);
  const [outgoingRequests, setOutgoingRequests] = useState<Player[]>([]);
  const [incomingRequests, setIncomingRequests] = useState<Player[]>([]);
  const [friends, setFriends] = useState<Player[]>([]);
  const [friendToRemove, setFriendToRemove] = useState<Player | null>(null);
  const [showRequests, setShowRequests] = useState(false);
  const [socialError, setSocialError] = useState("");
  const [actingOn, setActingOn] = useState<string | null>(null);
  const [communityDecks, setCommunityDecks] = useState<CommunityDeck[]>([]);
  const [myCommunityDeckIds, setMyCommunityDeckIds] = useState<Set<string>>(new Set());
  const [communityOffset, setCommunityOffset] = useState(0);
  const [communityLoading, setCommunityLoading] = useState(true);
  const [communityError, setCommunityError] = useState("");

  async function loadCommunityDecks(offset = 0) {
    setCommunityLoading(true);
    setCommunityError("");
    try {
      const response = await apiFetch(`/community-decks?offset=${offset}&limit=${COMMUNITY_PAGE_SIZE}`);
      const result = await response.json() as { decks?: CommunityDeck[] };
      const next = result.decks ?? [];
      setCommunityDecks((current) => offset === 0 ? next : [...current, ...next]);
      setCommunityOffset(offset + next.length);
    } catch (error) {
      setCommunityError(error instanceof Error ? error.message : "Could not load community decks.");
    } finally {
      setCommunityLoading(false);
    }
  }

  useEffect(() => {
    void loadCommunityDecks();
    apiFetch("/community-decks/mine")
      .then((response) => response.json() as Promise<{ decks?: CommunityDeck[] }>)
      .then((result) => setMyCommunityDeckIds(new Set((result.decks ?? []).map((deck) => deck.id))))
      .catch(() => setMyCommunityDeckIds(new Set()));
  }, []);

  async function unpublishCommunityDeck(deck: CommunityDeck) {
    setActingOn(deck.id);
    try {
      await apiFetch(`/community-decks/${deck.id}`, { method: "DELETE" });
      setCommunityDecks((current) => current.filter((currentDeck) => currentDeck.id !== deck.id));
      setMyCommunityDeckIds((current) => { const next = new Set(current); next.delete(deck.id); return next; });
    } catch (error) {
      setCommunityError(error instanceof Error ? error.message : "Could not remove published deck.");
    } finally {
      setActingOn(null);
    }
  }

  useEffect(() => {
    let isCurrent = true;
    apiFetch("/friends")
      .then((response) => response.json())
      .then((data: SocialData) => {
        if (!isCurrent) return;
        setFriends(data.friends ?? []);
        setOutgoingRequests(data.outgoing ?? []);
        setIncomingRequests(data.incoming ?? []);
      })
      .catch((error: unknown) => {
        if (isCurrent) setSocialError(error instanceof Error ? error.message : "Could not load friends.");
      });
    return () => { isCurrent = false; };
  }, []);

  async function changeSocial(player: Player, path: string, options: RequestInit, onSuccess: () => void) {
    setActingOn(player.id);
    setSocialError("");
    try {
      await apiFetch(path, options);
      onSuccess();
    } catch (error) {
      setSocialError(error instanceof Error ? error.message : "Could not update friends.");
    } finally {
      setActingOn(null);
    }
  }

  function sendRequest(player: Player) {
    void changeSocial(player, "/friends/requests", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: player.id }),
    }, () => setOutgoingRequests((current) => [...current, player]));
  }

  function cancelOrDenyRequest(player: Player) {
    void changeSocial(player, `/friends/requests/${player.id}`, { method: "DELETE" }, () => {
      setOutgoingRequests((current) => current.filter((request) => request.id !== player.id));
      setIncomingRequests((current) => current.filter((request) => request.id !== player.id));
    });
  }

  function acceptRequest(player: Player) {
    void changeSocial(player, `/friends/requests/${player.id}/accept`, { method: "POST" }, () => {
      setIncomingRequests((current) => current.filter((request) => request.id !== player.id));
      setFriends((current) => [...current, player]);
    });
  }

  function removeFriend(player: Player) {
    void changeSocial(player, `/friends/${player.id}`, { method: "DELETE" }, () => {
      setFriends((current) => current.filter((friend) => friend.id !== player.id));
      setFriendToRemove(null);
    });
  }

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
        <section className="community-share-codes" aria-labelledby="community-share-title">
          <h2 id="community-share-title">SHARED MATCHES</h2>
          {(["match", "replay"] as const).map((type) => (
            <form key={type} onSubmit={(event) => {
              event.preventDefault();
              const code = String(new FormData(event.currentTarget).get("code") ?? "").trim();
              if (code) navigate(`/${type}-code/${encodeURIComponent(code)}`);
            }}>
              <label htmlFor={`view-${type}-code`}>View {type}</label>
              <input id={`view-${type}-code`} name="code" placeholder={type === "match" ? "Match code" : "Replay code"} />
              <button type="submit" aria-label={`Open ${type}`}>Open</button>
            </form>
          ))}
        </section>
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
                          onClick={() => outgoingRequests.some((request) => request.id === player.id) ? cancelOrDenyRequest(player) : sendRequest(player)}
                          disabled={actingOn === player.id}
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
              {socialError && <p className="community-error" role="alert">{socialError}</p>}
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
                                onClick={() => cancelOrDenyRequest(player)}
                                disabled={actingOn === player.id}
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
                    {incomingRequests.length === 0 ? <p>No incoming requests.</p> : (
                      <ul className="request-list">
                        {incomingRequests.map((player) => (
                          <li key={player.id}>
                            {player.avatar ? <img src={player.avatar.imageUrl} alt="" /> : <span className="player-result-avatar" aria-hidden="true" />}
                            <span>{player.username}</span>
                            <span className="request-actions">
                              <button type="button" className="friend-request-button accept-request-button" aria-label={`Accept friend request from ${player.username}`} onClick={() => acceptRequest(player)} disabled={actingOn === player.id}>+</button>
                              <button type="button" className="remove-friend-button deny-request-button" aria-label={`Deny friend request from ${player.username}`} onClick={() => cancelOrDenyRequest(player)} disabled={actingOn === player.id}>−</button>
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                </>
              ) : (
                friends.length === 0 ? (
                  <div className="friends-empty-state">
                    <p>No friends yet.</p>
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
        <section className="community-decks-section" aria-labelledby="community-decks-title">
          <h2 id="community-decks-title">COMMUNITY DECKS</h2>
          {communityError && <p className="community-error" role="alert">{communityError}</p>}
          {communityDecks.length === 0 && !communityLoading ? <p>No community decks have been published yet.</p> : (
            <ul className="community-deck-list">
              {communityDecks.map((deck) => (
                <li key={deck.id}>
                  <div><button type="button" className="community-deck-view" onClick={() => navigate(`/community-decks/${deck.id}/view`)}><strong>{deck.name}</strong><span>by {deck.author}</span><small>{deck.cards.reduce((total, card) => total + card.quantity, 0)} cards · Published {new Date(deck.publishedAt).toLocaleDateString()}</small></button></div>
                  {myCommunityDeckIds.has(deck.id) && <button type="button" onClick={() => void unpublishCommunityDeck(deck)} disabled={actingOn === deck.id}>UNPUBLISH</button>}
                </li>
              ))}
            </ul>
          )}
          {communityLoading ? <p>Loading community decks...</p> : communityDecks.length > 0 && (
            <button type="button" className="community-show-more" onClick={() => void loadCommunityDecks(communityOffset)}>SHOW MORE</button>
          )}
        </section>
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
                onClick={() => removeFriend(friendToRemove)}
                disabled={actingOn === friendToRemove.id}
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

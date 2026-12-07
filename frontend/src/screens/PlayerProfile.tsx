import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { fetchPublicProfile, type PublicProfile } from "../lib/publicProfile";
import { cardImageUrl } from "../lib/api";
import { apiFetch } from "../lib/api";
import MatchHistory, {
  type MatchHistoryItem,
} from "../components/MatchHistory";
import { cardsById } from "../../../shared/src/cards/index";
import "./Account.css"; // same look as your own profile page
import "./PlayerProfile.css";

// A player's match history on their public profile. Each match opens its summary.
function PlayerMatchHistory({
  userId,
  username,
}: {
  userId: string;
  username: string;
}) {
  const [loaded, setLoaded] = useState<{
    id: string;
    matches?: MatchHistoryItem[];
    error?: string;
  } | null>(null);
  useEffect(() => {
    let isCurrent = true;
    apiFetch(`/users/${encodeURIComponent(userId)}/match-history?limit=100`)
      .then((response) => response.json())
      .then((result: { matches?: MatchHistoryItem[] }) => {
        if (isCurrent) setLoaded({ id: userId, matches: result.matches ?? [] });
      })
      .catch((error: unknown) => {
        if (isCurrent) {
          setLoaded({
            id: userId,
            error:
              error instanceof Error
                ? error.message
                : "Could not load match history.",
          });
        }
      });
    return () => {
      isCurrent = false;
    };
  }, [userId]);
  const current = loaded?.id === userId ? loaded : null;
  return (
    <section
      className="account-match-history"
      aria-labelledby="player-match-history-title"
    >
      <h2 id="player-match-history-title">MATCH HISTORY</h2>
      {current?.error ? (
        <p className="match-history-empty" role="alert">
          {current.error}
        </p>
      ) : !current?.matches ? (
        <p className="match-history-empty">Loading matches...</p>
      ) : (
        <MatchHistory
          matches={current.matches}
          emptyText={`${username} hasn't finished any matches yet.`}
        />
      )}
    </section>
  );
}

// Read-only profile of any player, opened from places like Recent Opponents.
// `viewerId` is the signed-in player, so viewing yourself can link to your editable profile.
function PlayerProfile({ viewerId }: { viewerId?: string }) {
  const { userId = "" } = useParams();
  const navigate = useNavigate();
  // Remember which player the loaded data belongs to, so switching players shows "Loading" again.
  const [loaded, setLoaded] = useState<{
    id: string;
    profile?: PublicProfile;
    error?: string;
  } | null>(null);
  const [friendRequest, setFriendRequest] = useState<{
    userId: string;
    state: "sending" | "sent" | "error";
    message?: string;
  } | null>(null);

  useEffect(() => {
    let isCurrent = true;
    fetchPublicProfile(userId)
      .then((profile) => {
        if (isCurrent) setLoaded({ id: userId, profile });
      })
      .catch((error: unknown) => {
        if (isCurrent)
          setLoaded({
            id: userId,
            error:
              error instanceof Error
                ? error.message
                : "Could not load this player.",
          });
      });
    return () => {
      isCurrent = false;
    };
  }, [userId]);

  const current = loaded?.id === userId ? loaded : null;
  const profile = current?.profile;
  const bannerStyle = profile?.banner
    ? { backgroundImage: `url("${profile.banner.imageUrl}")` }
    : undefined;
  const favoriteCard = profile?.favoriteCardId
    ? cardsById[profile.favoriteCardId]
    : undefined;
  const hasShowcase =
    !!profile &&
    !profile.isPrivate &&
    (profile.favoriteCardId !== null || profile.favoriteDeck !== null);
  const featuredDeckCards = useMemo(
    () => (profile?.showcaseCardIds ?? []).map((cardId) => cardsById[cardId]).filter(Boolean),
    [profile?.showcaseCardIds],
  );

  async function sendFriendRequest() {
    if (!profile || profile.id === viewerId) return;
    setFriendRequest({ userId: profile.id, state: "sending" });
    try {
      await apiFetch("/friends/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: profile.id }),
      });
      setFriendRequest({ userId: profile.id, state: "sent" });
    } catch (error) {
      setFriendRequest({
        userId: profile.id,
        state: "error",
        message: error instanceof Error ? error.message : "Could not send friend request.",
      });
    }
  }

  return (
    <main className="account-screen">
      <div className="account-content">
        {current?.error ? (
          <section className="player-profile-message" role="alert">
            <h1>PLAYER UNAVAILABLE</h1>
            <p>{current.error}</p>
          </section>
        ) : !profile ? (
          <p className="player-profile-loading">Loading profile...</p>
        ) : (
          <>
            <section
              className="account-card"
              aria-label={`${profile.username}'s profile`}
            >
              <div
                className="account-banner"
                aria-hidden="true"
                style={bannerStyle}
              />
              <aside className="account-profile-aside portrait-only">
                <div className="account-avatar">
                  {profile.avatar ? (
                    <img
                      src={profile.avatar.imageUrl}
                      alt={`${profile.username}'s avatar`}
                    />
                  ) : (
                    <div className="avatar-placeholder" />
                  )}
                  {profile.online !== null && (
                    <span
                      className={`player-status-dot ${profile.online ? "online" : "offline"}`}
                      aria-label={profile.online ? "Online" : "Offline"}
                    />
                  )}
                </div>
              </aside>
              <div className="account-details">
                <div className="account-heading">
                  <div className="account-identity">
                    <h1>{profile.username}</h1>
                  </div>
                  {profile.id === viewerId && (
                    <div className="account-heading-actions">
                      <button
                        className="account-edit-button"
                        type="button"
                        onClick={() => navigate("/account")}
                      >
                        EDIT YOUR PROFILE
                      </button>
                    </div>
                  )}
                  {profile.id !== viewerId && (
                    <div className="account-heading-actions">
                      <button
                        type="button"
                        onClick={() => void sendFriendRequest()}
                        disabled={friendRequest?.userId === profile.id && friendRequest.state !== "error"}
                      >
                        {friendRequest?.userId === profile.id && friendRequest.state === "sending"
                          ? "SENDING..."
                          : friendRequest?.userId === profile.id && friendRequest.state === "sent"
                            ? "REQUEST SENT"
                            : "ADD FRIEND"}
                      </button>
                      {friendRequest?.userId === profile.id && friendRequest.state === "error" && (
                        <p role="alert">{friendRequest.message}</p>
                      )}
                    </div>
                  )}
                </div>
                {!profile.isPrivate && profile.description && (
                  <p className="account-subtitle">
                    {profile.description}
                  </p>
                )}
                {profile.isPrivate && (
                  <p className="player-private-note">
                    This profile is private.
                  </p>
                )}
              </div>
            </section>
            {!profile.isPrivate && profile.statistics && (
              <section
                className="account-statistics"
                aria-label="Public statistics"
              >
                <div className="statistics-heading">
                  <h2>STATISTICS</h2>
                </div>
                <dl className="statistics-grid">
                  <div>
                    <dt>MATCHES PLAYED</dt>
                    <dd>{profile.statistics.matchesPlayed}</dd>
                  </div>
                  <div>
                    <dt>WIN RATE</dt>
                    <dd>{profile.statistics.winRate}%</dd>
                  </div>
                  <div>
                    <dt>WINS</dt>
                    <dd>{profile.statistics.wins}</dd>
                  </div>
                </dl>
              </section>
            )}
            {hasShowcase && (
              <section
                className="account-display-case"
                aria-label="Profile display case"
                style={bannerStyle}
              >
                <div className="favorite-card-area">
                  <div
                    className="favorite-card-slot"
                    data-card-color={favoriteCard?.color ?? undefined}
                    aria-label="Favorite card slot"
                  >
                    {favoriteCard?.imageUrl ? (
                      <div className="favorite-card-content">
                        <img
                          src={cardImageUrl(favoriteCard.id)}
                          alt={favoriteCard.name}
                        />
                        <p className="favorite-card-name">
                          {favoriteCard.name}
                        </p>
                      </div>
                    ) : (
                      <span>{favoriteCard?.name ?? "No favorite card"}</span>
                    )}
                  </div>
                </div>
                <h2 className="showcase-title">SHOWCASE</h2>
                <div className="favorite-deck-area">
                  <div
                    className="favorite-deck-slot"
                    aria-label="Favorite deck slot"
                  >
                    {featuredDeckCards.length > 0 ? (
                      <div className="favorite-deck-content">
                        <div className="favorite-deck-cards">
                          {featuredDeckCards.map((card, index) =>
                            card.imageUrl ? (
                              <img
                                key={`${card.id}-${index}`}
                                src={cardImageUrl(card.id)}
                                alt={card.name}
                              />
                            ) : (
                              <span key={`${card.id}-${index}`}>
                                {card.name}
                              </span>
                            ),
                          )}
                        </div>
                        <p className="favorite-deck-name">
                          {profile.favoriteDeck?.name}
                        </p>
                        {profile.favoriteDeck && <button className="view-showcase-deck" type="button" onClick={() => navigate(`/players/${profile.id}/deck`)}>VIEW DECK</button>}
                      </div>
                    ) : (
                      <span>
                        {profile.favoriteDeck?.name ?? "No favorite deck"}
                      </span>
                    )}
                  </div>
                </div>
              </section>
            )}
            {(!profile.isPrivate || profile.id === viewerId) && (
              <PlayerMatchHistory
                userId={profile.id}
                username={profile.username}
              />
            )}
          </>
        )}
      </div>
      <button
        className="account-home"
        type="button"
        onClick={() => navigate(-1)}
      >
        BACK
      </button>
    </main>
  );
}

export default PlayerProfile;

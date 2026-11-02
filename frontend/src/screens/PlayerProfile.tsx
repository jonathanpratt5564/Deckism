import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { fetchPublicProfile, type PublicProfile } from "../lib/publicProfile";
import "./Account.css"; // same look as your own profile page
import "./PlayerProfile.css";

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

  return (
    <main className="account-screen">
      <div className="account-content">
        {current?.error ? (
          <section className="player-profile-message" role="alert">
            <h1>PLAYER UNAVAILABLE</h1>
            <p>{current.error}</p>
          </section>
        ) : !profile ? (
          <p className="player-profile-loading">Loading player...</p>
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
              <aside className="account-profile-aside">
                <div className="account-avatar">
                  {profile.avatar ? (
                    <img
                      src={profile.avatar.imageUrl}
                      alt={`${profile.username}'s avatar`}
                    />
                  ) : (
                    <div className="avatar-placeholder" />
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
                </div>
                <p className="account-subtitle">
                  {profile.description || "No profile description yet."}
                </p>
              </div>
            </section>
            <section
              className="account-display-case"
              aria-label="Profile display case"
              style={bannerStyle}
            >
              <div className="favorite-card-area">
                <div
                  className="favorite-card-slot"
                  aria-label="Favorite card slot"
                />
              </div>
              <h2 className="showcase-title">SHOWCASE</h2>
              <div className="favorite-deck-area">
                <div
                  className="favorite-deck-slot"
                  aria-label="Favorite deck slot"
                />
              </div>
            </section>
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

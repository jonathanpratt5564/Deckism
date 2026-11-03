import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { apiFetch } from "../lib/api";
import type { Deck } from "../../../shared/src/deck";
import "./Account.css";

//avatar cosmetic returned by the server
type AvatarCosmetic = {
  id: number | string;
  name: string;
  image_url: string;
};

// Temporary presentation data until saved match results are available from the server.
const sampleMatchHistory = [
  {
    id: "sample-1",
    opponent: "Player One",
    result: "win",
    playedAt: "2026-11-01",
  },
  {
    id: "sample-2",
    opponent: "Player Two",
    result: "loss",
    playedAt: "2026-10-31",
  },
  {
    id: "sample-3",
    opponent: "Player Three",
    result: "win",
    playedAt: "2026-10-30",
  },
  {
    id: "sample-4",
    opponent: "Player Four",
    result: "win",
    playedAt: "2026-10-29",
  },
] as const;

type ProfileResponse = {
  username: string;
  description: string | null;
  avatar: AvatarCosmetic | null;
  avatar_id: number | string | null;
  banner: AvatarCosmetic | null;
  banner_id: number | string | null;
  availableAvatars: AvatarCosmetic[];
  availableBanners: AvatarCosmetic[];
};

function Account() {
  const navigate = useNavigate();
  const [displayName, setDisplayName] = useState("");
  const [draftName, setDraftName] = useState(displayName);
  const [description, setDescription] = useState("");
  const [draftDescription, setDraftDescription] = useState(description);
  const [isEditing, setIsEditing] = useState(false);
  const [email, setEmail] = useState("Loading email...");
  const [selectedAvatar, setSelectedAvatar] = useState("");
  const [selectedAvatarId, setSelectedAvatarId] = useState<
    number | string | null
  >(null);
  const [savedAvatar, setSavedAvatar] = useState<AvatarCosmetic | null>(null);
  const [availableAvatars, setAvailableAvatars] = useState<AvatarCosmetic[]>(
    [],
  ); //Filled from server call
  const [selectedBanner, setSelectedBanner] = useState<AvatarCosmetic | null>(
    null,
  );
  const [savedBanner, setSavedBanner] = useState<AvatarCosmetic | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [decks, setDecks] = useState<Deck[]>([]);
  const [selectedDeckId, setSelectedDeckId] = useState("overall");
  const [showAllMatches, setShowAllMatches] = useState(false);
  const [isProfilePublic, setIsProfilePublic] = useState(true);

  useEffect(() => {
    let isCurrent = true;

    async function loadProfile() {
      try {
        //getSession reads the signed-in session so we can show the account email
        //However profile itself comes from le server API.
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (isCurrent) setEmail(session?.user.email ?? "No email associated");

        //Ask server for the profile and the user's available avatars.
        const response = await apiFetch("/profile");
        const profile: ProfileResponse = await response.json();
        if (!isCurrent) return;

        const name = profile.username ?? "";
        const bio = profile.description ?? "";
        setDisplayName(name);
        setDraftName(name);
        setDescription(bio);
        setDraftDescription(bio);
        setAvailableAvatars(profile.availableAvatars ?? []);
        setSelectedAvatarId(profile.avatar_id);
        setSavedAvatar(profile.avatar);
        if (profile.avatar?.image_url)
          setSelectedAvatar(profile.avatar.image_url);
        setSelectedBanner(profile.banner);
        setSavedBanner(profile.banner);
      } catch (error) {
        console.error("Could not load account profile:", error);
      }
    }

    void loadProfile();
    return () => {
      isCurrent = false;
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    async function loadDecks() {
      try {
        const response = await apiFetch("/decks", {
          signal: controller.signal,
        });
        const result: { decks?: Deck[] } = await response.json();
        if (controller.signal.aborted) return;
        const savedDecks = result.decks ?? [];
        setDecks(savedDecks);
        setSelectedDeckId((current) =>
          current === "overall" ||
          savedDecks.some((deck) => deck.id === current)
            ? current
            : "overall",
        );
      } catch (error) {
        // Deck statistics are supplementary; the profile remains usable if they cannot load.
        if (!controller.signal.aborted) setDecks([]);
      }
    }

    void loadDecks();
    return () => controller.abort();
  }, []);

  async function saveProfile(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSaving(true);
    setSaveError("");

    try {
      //Send the edited fields to the authenticated server for saving
      await apiFetch("/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: draftName.trim(),
          description: draftDescription.trim(),
          avatarId: selectedAvatarId,
          bannerId: selectedBanner?.id ?? null,
        }),
      });

      setDisplayName(draftName.trim());
      setDescription(draftDescription.trim());
      setSavedAvatar(
        availableAvatars.find((avatar) => avatar.id === selectedAvatarId) ??
          null,
      );
      setSavedBanner(selectedBanner);
      setIsEditing(false);
    } catch (error) {
      setSaveError(
        error instanceof Error ? error.message : "Could not save profile.",
      );
    } finally {
      setIsSaving(false);
    }
  }

  function cancelEditing() {
    //Restore the last saved values if the user cancels their edits.
    setDraftName(displayName);
    setDraftDescription(description);
    setSelectedAvatarId(savedAvatar?.id ?? null);
    setSelectedAvatar(savedAvatar?.image_url ?? "");
    setSelectedBanner(savedBanner);
    setIsEditing(false);
  }

  return (
    <main className="account-screen">
      <div className="account-content">
        <section className="account-card">
          <div className="account-banner" aria-hidden="true">
            {selectedBanner && (
              <img
                className="banner-img"
                src={selectedBanner.image_url}
                alt=""
              />
            )}
          </div>
          <aside className="account-profile-aside">
            <div className="account-avatar">
              {selectedAvatar ? (
                <img src={selectedAvatar} alt="Profile avatar" />
              ) : (
                <div className="avatar-placeholder" />
              )}
            </div>
            <p
              className="account-email"
              title="Email addresses cannot be changed"
            >
              {email}
            </p>
          </aside>
          <div className="account-details">
            <div className="account-heading">
              <div className="account-identity">
                <h1>{displayName || "User"}</h1>
              </div>
              {!isEditing && (
                <div className="account-heading-actions">
                  <button
                    className="account-edit-button"
                    type="button"
                    onClick={() => setIsEditing(true)}
                  >
                    EDIT PROFILE
                  </button>
                </div>
              )}
            </div>
            <p className="account-subtitle">
              {description || "No profile description yet."}
            </p>
            {!isEditing && (
              <div className="account-profile-tools">
                <button
                  className="account-tool-button"
                  type="button"
                  onClick={() => navigate("/inventory")}
                >
                  INVENTORY
                </button>
                <button
                  className="account-tool-button"
                  type="button"
                  aria-pressed={isProfilePublic}
                  onClick={() => setIsProfilePublic((current) => !current)}
                >
                  PROFILE: {isProfilePublic ? "PUBLIC" : "PRIVATE"}
                </button>
                <p className="profile-visibility-note">
                  Private profiles aren't set up yet as player search is a next
                  week task.
                </p>
              </div>
            )}
            {isEditing && (
              <form className="account-form" onSubmit={saveProfile}>
                <label htmlFor="display-name">DISPLAY NAME</label>
                <input
                  id="display-name"
                  value={draftName}
                  required
                  minLength={3}
                  maxLength={15}
                  pattern="[A-Za-z0-9_]{3,15}"
                  title="Use 3–15 letters, numbers, or underscores."
                  aria-describedby="display-name-help"
                  onChange={(event) => setDraftName(event.target.value)}
                />
                <p id="display-name-help">
                  Use 3–15 letters, numbers, or underscores.
                </p>
                <label htmlFor="profile-description">PROFILE DESCRIPTION</label>
                <textarea
                  id="profile-description"
                  value={draftDescription}
                  maxLength={160}
                  rows={3}
                  onChange={(event) => setDraftDescription(event.target.value)}
                />
                {saveError && <p className="account-error">{saveError}</p>}
                <div className="account-form-actions">
                  <button
                    className="account-save"
                    type="submit"
                    disabled={isSaving}
                  >
                    {isSaving ? "SAVING..." : "SAVE"}
                  </button>
                  <button
                    className="account-cancel"
                    type="button"
                    onClick={cancelEditing}
                  >
                    CANCEL
                  </button>
                </div>
              </form>
            )}
          </div>
        </section>
        <section
          className="account-display-case"
          aria-label="Profile display case"
        >
          {selectedBanner && (
            <img
              className="banner-img"
              src={selectedBanner.image_url}
              alt=""
              aria-hidden="true"
            />
          )}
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
        <section
          className="account-statistics"
          aria-labelledby="statistics-title"
        >
          <div className="statistics-heading">
            <h2 id="statistics-title">DECK STATISTICS</h2>
            <select
              aria-label="Select deck statistics"
              value={selectedDeckId}
              onChange={(event) => setSelectedDeckId(event.target.value)}
            >
              <option value="overall">Overall statistics</option>
              {decks.map((deck) => (
                <option key={deck.id} value={deck.id}>
                  {deck.name}
                </option>
              ))}
            </select>
          </div>
          <dl className="statistics-grid">
            <div>
              <dt>MATCHES PLAYED</dt>
              <dd>—</dd>
            </div>
            <div>
              <dt>WIN RATE</dt>
              <dd>—</dd>
            </div>
            <div>
              <dt>RANK</dt>
              <dd>UNRANKED</dd>
            </div>
          </dl>
        </section>
        <section
          className="account-match-history"
          aria-labelledby="match-history-title"
        >
          <h2 id="match-history-title">
            MATCH HISTORY (this is fake rn im lazy sorry)
          </h2>
          <ol className="match-history-list">
            {sampleMatchHistory
              .slice(0, showAllMatches ? undefined : 3)
              .map((match) => (
                <li key={match.id}>
                  <span className={`match-result ${match.result}`}>
                    {match.result}
                  </span>
                  <span>VS {match.opponent}</span>
                  <time dateTime={match.playedAt}>
                    {new Date(match.playedAt).toLocaleDateString()}
                  </time>
                </li>
              ))}
          </ol>
          <button
            className="match-history-toggle"
            type="button"
            onClick={() => setShowAllMatches((current) => !current)}
          >
            {showAllMatches ? "SHOW LESS" : "SHOW MORE"}
          </button>
        </section>
      </div>
      <button className="account-home" onClick={() => navigate("/")}>
        HOME
      </button>
    </main>
  );
}

export default Account;

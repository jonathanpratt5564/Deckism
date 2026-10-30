import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { apiFetch } from "../lib/api";
import "./Account.css";

//avatar cosmetic returned by the server
type AvatarCosmetic = {
  id: number | string;
  name: string;
  image_url: string;
};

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
          <div
            className="account-banner"
            aria-hidden="true"
            style={
              selectedBanner
                ? { backgroundImage: `url(${selectedBanner.image_url})` }
                : undefined
            }
          />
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
              <div>
                <h1>{displayName || "User"}</h1>
                <p className="account-subtitle">
                  {description || "No profile description yet."}
                </p>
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
                  {/* Profile pictures and banners are now picked on the Inventory page */}
                  <button
                    className="account-edit-button"
                    type="button"
                    onClick={() => navigate("/inventory")}
                  >
                    INVENTORY
                  </button>
                </div>
              )}
            </div>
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
          style={
            selectedBanner
              ? { backgroundImage: `url(${selectedBanner.image_url})` }
              : undefined
          }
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
        <section className="account-statistics" aria-labelledby="statistics-title">
          <h2 id="statistics-title">STATISTICS</h2>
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
      </div>
      <button className="account-home" onClick={() => navigate("/")}>
        HOME
      </button>
    </main>
  );
}

export default Account;

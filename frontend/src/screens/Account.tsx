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
  availableAvatars: AvatarCosmetic[];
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
  const [selectedAvatarId, setSelectedAvatarId] = useState<number | string | null>(null);
  const [savedAvatar, setSavedAvatar] = useState<AvatarCosmetic | null>(null);
  const [availableAvatars, setAvailableAvatars] = useState<AvatarCosmetic[]>([]); //Filled from server call
  const [isAvatarPickerOpen, setIsAvatarPickerOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  useEffect(() => {
    let isCurrent = true;

    async function loadProfile() {
      try {
        //getSession reads the signed-in session so we can show the account email
        //However profile itself comes from le server API.
        const { data: { session } } = await supabase.auth.getSession();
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
        if (profile.avatar?.image_url) setSelectedAvatar(profile.avatar.image_url);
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
        }),
      });

      setDisplayName(draftName.trim());
      setDescription(draftDescription.trim());
      setSavedAvatar(availableAvatars.find((avatar) => avatar.id === selectedAvatarId) ?? null);
      setIsEditing(false);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "Could not save profile.");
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
    setIsEditing(false);
  }

  return (
    <main className="account-screen">
      <section className="account-card">
        <aside className="account-profile-aside">
          <div className="account-avatar">
            {selectedAvatar ? (
              <img src={selectedAvatar} alt="Profile avatar" />
            ) : (
              <div className="avatar-placeholder" />
            )}
          </div>
          <button
            className="account-avatar-button"
            type="button"
            aria-expanded={isAvatarPickerOpen}
            aria-controls="avatar-picker"
            onClick={() => setIsAvatarPickerOpen((isOpen) => !isOpen)}
          >
            CHANGE AVATAR
          </button>
          {isAvatarPickerOpen && (
            <div className="avatar-picker" id="avatar-picker" aria-label="Choose an avatar">
              <div className="avatar-options">
                {availableAvatars.map((avatar) => (
                  <button
                    key={avatar.id}
                    className={`avatar-option${selectedAvatar === avatar.image_url ? " selected" : ""}`}
                    type="button"
                    title={avatar.name}
                    onClick={() => {
                      setSelectedAvatar(avatar.image_url);
                      setSelectedAvatarId(avatar.id);
                      setIsAvatarPickerOpen(false);
                    }}
                  >
                    <img src={avatar.image_url} alt={`${avatar.name} avatar`} />
                  </button>
                ))}
                {availableAvatars.length === 0 && <p>No avatars available.</p>}
              </div>
            </div>
          )}
          <p className="account-email" title="Email addresses cannot be changed">{email}</p>
        </aside>
        <div className="account-details">
          <div className="account-heading">
            <div>
              <h1>{displayName || "User"}</h1>
              <p className="account-subtitle">{description || "No profile description yet."}</p>
            </div>
            {!isEditing && (
              <button className="account-edit-button" type="button" onClick={() => setIsEditing(true)}>
                EDIT PROFILE
              </button>
            )}
          </div>
          {isEditing && (
            <form className="account-form" onSubmit={saveProfile}>
              <label htmlFor="display-name">DISPLAY NAME</label>
              <input id="display-name" value={draftName} required minLength={3} maxLength={15} pattern="[A-Za-z0-9_]{3,15}" title="Use 3–15 letters, numbers, or underscores." aria-describedby="display-name-help" onChange={(event) => setDraftName(event.target.value)} />
              <p id="display-name-help">Use 3–15 letters, numbers, or underscores.</p>
              <label htmlFor="profile-description">PROFILE DESCRIPTION</label>
              <textarea id="profile-description" value={draftDescription} maxLength={160} rows={3} onChange={(event) => setDraftDescription(event.target.value)} />
              {saveError && <p className="account-error">{saveError}</p>}
              <div className="account-form-actions">
                <button className="account-save" type="submit" disabled={isSaving}>
                  {isSaving ? "SAVING..." : "SAVE"}
                </button>
                <button className="account-cancel" type="button" onClick={cancelEditing}>CANCEL</button>
              </div>
            </form>
          )}
        </div>
      </section>
      <button className="account-home" onClick={() => navigate("/")}>HOME</button>
    </main>
  );
}

export default Account;

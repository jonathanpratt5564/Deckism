import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "../lib/supabase";
import "./Account.css";

const avatarPresets = [
  { src: "/avatars/gonfreecssSamplePfp.png", label: "Gon" },
  { src: "/avatars/killuasample.jpg", label: "Killua" },
  { src: "/avatars/gojosample.png", label: "Gojo" },
  { src: "/avatars/yujisample.jpg", label: "Yuji" },

];

function Account() {
  const navigate = useNavigate();
  const [displayName, setDisplayName] = useState("");
  const [draftName, setDraftName] = useState(displayName);
  const [description, setDescription] = useState("");
  const [draftDescription, setDraftDescription] = useState(description);
  const [isEditing, setIsEditing] = useState(false);
  const [email, setEmail] = useState("Loading email...");
  const [selectedAvatar, setSelectedAvatar] = useState(avatarPresets[0].src);
  const [isAvatarPickerOpen, setIsAvatarPickerOpen] = useState(false);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      setEmail(data.user?.email ?? "No email associated");
    });
  }, []);

  function saveProfile(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setDisplayName(draftName.trim() || "user");
    setDescription(draftDescription.trim());
    setIsEditing(false);
  }

  function cancelEditing() {
    setDraftName(displayName);
    setDraftDescription(description);
    setIsEditing(false);
  }

  return (
    <main className="account-screen">
      <section className="account-card">
        <aside className="account-profile-aside">
          <div className="account-avatar">
            <img src={selectedAvatar} alt="Profile avatar" />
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
                {avatarPresets.map((avatar) => (
                  <button
                    key={avatar.src}
                    className={`avatar-option${selectedAvatar === avatar.src ? " selected" : ""}`}
                    type="button"
                    title={avatar.label}
                    onClick={() => {
                      setSelectedAvatar(avatar.src);
                      setIsAvatarPickerOpen(false);
                    }}
                  >
                    <img src={avatar.src} alt={`${avatar.label} avatar`} />
                  </button>
                ))}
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
              <input id="display-name" value={draftName} maxLength={20} onChange={(event) => setDraftName(event.target.value)} />
              <label htmlFor="profile-description">PROFILE DESCRIPTION</label>
              <textarea id="profile-description" value={draftDescription} maxLength={160} rows={3} onChange={(event) => setDraftDescription(event.target.value)} />
              <div className="account-form-actions">
                <button className="account-save" type="submit">SAVE</button>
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

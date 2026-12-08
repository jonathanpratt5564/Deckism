import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { apiFetch } from "../lib/api";
import GameSettingsPanel from "../components/GameSettingsPanel";
import "./Settings.css";

const MIN_PASSWORD_LENGTH = 8;

function Settings() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [emailStatus, setEmailStatus] = useState("");
  const [passwordStatus, setPasswordStatus] = useState("");
  const [emailError, setEmailError] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [savingEmail, setSavingEmail] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [showDeleteConfirmation, setShowDeleteConfirmation] = useState(false);
  const [deleteConfirmation, setDeleteConfirmation] = useState("");
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [twoFactorEmail, setTwoFactorEmail] = useState(false);
  const [savingTwoFactor, setSavingTwoFactor] = useState(false);
  const [twoFactorMessage, setTwoFactorMessage] = useState("");
  const [twoFactorError, setTwoFactorError] = useState("");
  const [googleAccount, setGoogleAccount] = useState(false);

  useEffect(() => {
    let current = true;
    supabase.auth.getUser().then(({ data, error }) => {
      if (!current) return;
      if (error) setEmailError(error.message);
      else {
        const user = data.user;
        setEmail(user?.email ?? "");
        setGoogleAccount(user?.app_metadata?.provider === "google");
      }
    });
    return () => { current = false; };
  }, []);

  useEffect(() => {
    let current = true;
    apiFetch("/settings/preferences").then((response) => response.json()).then((settings: { twoFactorEmail?: boolean }) => {
      if (current) setTwoFactorEmail(settings.twoFactorEmail === true);
    }).catch((error: unknown) => {
      if (current) setTwoFactorError(error instanceof Error ? error.message : "Could not load sign-in security settings.");
    });
    return () => { current = false; };
  }, []);

  async function updateTwoFactor(enabled: boolean) {
    setSavingTwoFactor(true);
    setTwoFactorError("");
    setTwoFactorMessage("");
    try {
      const response = await apiFetch("/settings/preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ twoFactorEmail: enabled }),
      });
      const settings: { twoFactorEmail: boolean } = await response.json();
      setTwoFactorEmail(settings.twoFactorEmail);
      setTwoFactorMessage(enabled ? "Email sign-in verification enabled." : "Email sign-in verification disabled.");
    } catch (error) {
      setTwoFactorError(error instanceof Error ? error.message : "Could not update sign-in security settings.");
    } finally {
      setSavingTwoFactor(false);
    }
  }

  async function updateEmail(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSavingEmail(true);
    setEmailError("");
    setEmailStatus("");
    try {
      const response = await apiFetch("/account/email", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: newEmail.trim() }),
      });
      const result: { email: string } = await response.json();
      setEmail(result.email);
      setEmailStatus("Email address updated.");
      setNewEmail("");
    } catch (error) {
      setEmailError(error instanceof Error ? error.message : "Could not update email.");
    } finally {
      setSavingEmail(false);
    }
  }

  async function updatePassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPasswordError("");
    setPasswordStatus("");
    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      setPasswordError(`Use at least ${MIN_PASSWORD_LENGTH} characters.`);
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("The passwords do not match.");
      return;
    }
    setSavingPassword(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      setPasswordStatus("Password updated.");
      setNewPassword("");
      setConfirmPassword("");
    } catch (error) {
      setPasswordError(error instanceof Error ? error.message : "Could not update password.");
    } finally {
      setSavingPassword(false);
    }
  }

  async function deleteAccount() {
    if (deleteConfirmation.trim().toLowerCase() !== "confirm") return;
    setDeletingAccount(true);
    setDeleteError("");
    try {
      await apiFetch("/account", { method: "DELETE" });
      try {
        await supabase.auth.signOut({ scope: "local" });
      } catch {
        // The server already deleted the account; still leave Settings.
      }
      navigate("/", { replace: true });
    } catch (error) {
      setDeleteError(error instanceof Error ? error.message : "Could not delete account.");
    } finally {
      setDeletingAccount(false);
    }
  }

  return (
    <main className="settings-screen">
      <div className="settings-content">
        <header className="settings-heading">
          <h1>SETTINGS</h1>
        </header>

        <GameSettingsPanel />
        <section className="settings-card" aria-labelledby="two-factor-settings-title">
          <div className="settings-card-heading">
            <h2 id="two-factor-settings-title">TWO-FACTOR AUTHENTICATION</h2>
            <p>After your password is accepted, Supabase will email you a sign-in link. Opening it completes sign-in.</p>
          </div>
          <div className="settings-form">
            <label htmlFor="settings-email-2fa">EMAIL SIGN-IN VERIFICATION</label>
            <input id="settings-email-2fa" type="checkbox" checked={twoFactorEmail} disabled={savingTwoFactor || googleAccount} onChange={(event) => void updateTwoFactor(event.target.checked)} />
            {googleAccount && <p className="settings-message">Email verification is unavailable for Google sign-in accounts.</p>}
            {twoFactorError && <p className="settings-message error" role="alert">{twoFactorError}</p>}
            {twoFactorMessage && <p className="settings-message success" role="status">{twoFactorMessage}</p>}
          </div>
        </section>
        <section className="settings-card" aria-labelledby="email-settings-title">
          <div className="settings-card-heading">
            <h2 id="email-settings-title">EMAIL ADDRESS</h2>
            <p>Current email: {email || "Loading..."}</p>
          </div>
          <form className="settings-form" onSubmit={updateEmail}>
            <label htmlFor="settings-new-email">NEW EMAIL</label>
            <input id="settings-new-email" type="email" autoComplete="email" required value={newEmail} onChange={(event) => setNewEmail(event.target.value)} />
            {emailError && <p className="settings-message error" role="alert">{emailError}</p>}
            {emailStatus && <p className="settings-message success" role="status">{emailStatus}</p>}
            <button type="submit" disabled={savingEmail || !newEmail.trim()}>{savingEmail ? "UPDATING..." : "UPDATE EMAIL"}</button>
          </form>
        </section>

        <section className="settings-card" aria-labelledby="password-settings-title">
          <div className="settings-card-heading">
            <h2 id="password-settings-title">PASSWORD</h2>
          </div>
          <form className="settings-form" onSubmit={updatePassword}>
            <label htmlFor="settings-new-password">NEW PASSWORD</label>
            <input id="settings-new-password" type="password" autoComplete="new-password" minLength={MIN_PASSWORD_LENGTH} required value={newPassword} onChange={(event) => setNewPassword(event.target.value)} />
            <label htmlFor="settings-confirm-password">CONFIRM NEW PASSWORD</label>
            <input id="settings-confirm-password" type="password" autoComplete="new-password" minLength={MIN_PASSWORD_LENGTH} required value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} />
            {passwordError && <p className="settings-message error" role="alert">{passwordError}</p>}
            {passwordStatus && <p className="settings-message success" role="status">{passwordStatus}</p>}
            <button type="submit" disabled={savingPassword || !newPassword || !confirmPassword}>{savingPassword ? "UPDATING..." : "UPDATE PASSWORD"}</button>
          </form>
        </section>

        <section className="settings-card settings-delete-card" aria-labelledby="delete-account-title">
          <div className="settings-card-heading">
            <h2 id="delete-account-title">DELETE ACCOUNT</h2>
            <p>Permanently delete your account and its associated information.</p>
          </div>
          {!showDeleteConfirmation ? (
            <button className="settings-delete-button" type="button" onClick={() => { setDeleteError(""); setDeleteConfirmation(""); setShowDeleteConfirmation(true); }}>
              DELETE ACCOUNT
            </button>
          ) : (
            <div className="settings-delete-confirmation" role="group" aria-labelledby="delete-confirmation-label">
              <p id="delete-confirmation-label">This cannot be undone. Type <strong>confirm</strong> to permanently delete your account.</p>
              <label htmlFor="settings-delete-confirm">TYPE CONFIRM TO CONTINUE</label>
              <input id="settings-delete-confirm" autoComplete="off" value={deleteConfirmation} onChange={(event) => setDeleteConfirmation(event.target.value)} disabled={deletingAccount} />
              {deleteError && <p className="settings-message error" role="alert">{deleteError}</p>}
              <div className="settings-delete-actions">
                <button className="settings-delete-button" type="button" onClick={() => void deleteAccount()} disabled={deletingAccount || deleteConfirmation.trim().toLowerCase() !== "confirm"}>
                  {deletingAccount ? "DELETING..." : "CONFIRM DELETE"}
                </button>
                <button className="settings-delete-cancel" type="button" onClick={() => { setShowDeleteConfirmation(false); setDeleteConfirmation(""); setDeleteError(""); }} disabled={deletingAccount}>CANCEL</button>
              </div>
            </div>
          )}
        </section>
      </div>
      <button className="settings-home" type="button" onClick={() => navigate("/")}>HOME</button>
    </main>
  );
}

export default Settings;

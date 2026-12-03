import { useEffect, useState, type SubmitEventHandler } from "react";
import { Link } from "react-router-dom";
import { supabase } from "../lib/supabase";
import "./Login.css";

function ResetPassword() {
  const [ready, setReady] = useState(false);
  const [hasRecoverySession, setHasRecoverySession] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let current = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!current) return;
      setHasRecoverySession(Boolean(data.session));
      setReady(true);
    });
    return () => { current = false; };
  }, []);

  const submit: SubmitEventHandler<HTMLFormElement> = async (event) => {
    event.preventDefault();
    setError("");
    setSuccess("");
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setError("The passwords do not match.");
      return;
    }

    setSaving(true);
    const { error: updateError } = await supabase.auth.updateUser({ password });
    setSaving(false);
    if (updateError) {
      setError(updateError.message);
      return;
    }
    setSuccess("Password changed successfully.");
    setPassword("");
    setConfirmPassword("");
  };

  if (!ready) return <div className="login"><p>Checking reset link...</p></div>;

  return (
    <div className="login">
      <h1 className="login-brand">RESET PASSWORD</h1>
      {success ? (
        <>
          <p className="success">{success}</p>
          <Link to="/">Continue to Deckism</Link>
        </>
      ) : hasRecoverySession ? (
        <form onSubmit={submit} noValidate>
          <input type="password" autoComplete="new-password" placeholder="New password" aria-label="New password" minLength={8} required value={password} onChange={(event) => setPassword(event.target.value)} />
          <input type="password" autoComplete="new-password" placeholder="Confirm new password" aria-label="Confirm new password" minLength={8} required value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} />
          {error && <p className="error">{error}</p>}
          {success && <p className="success">{success}</p>}
          <button className="login-btn" type="submit" disabled={saving}>{saving ? "Updating..." : "Change password"}</button>
        </form>
      ) : (
        <>
          {success ? <p className="success">{success}</p> : <p className="error">This reset link is invalid or expired. Request a new one from the sign-in page.</p>}
          <Link to="/">Back to sign in</Link>
        </>
      )}
    </div>
  );
}

export default ResetPassword;

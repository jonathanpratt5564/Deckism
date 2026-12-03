import "./Login.css"
import { signIn, signInAsGuest, signInWithGoogle } from "../lib/auth";
import { supabase } from "../lib/supabase";
import { Link } from "react-router-dom";
import {useEffect, useState, type SubmitEventHandler} from "react";

function Login() {

    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");
    const [resetRequested, setResetRequested] = useState(false);

    const [attempts, setAttempts] = useState(0);
    const [lockedOut, setLockedOut] = useState(false);
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        //Supabase returns OAuth errors
        const params = new URLSearchParams(window.location.hash.slice(1));
        const oauthError = params.get("error_description") || params.get("error");
        if (oauthError) {
            setError(oauthError.replace(/\+/g, " "));
            window.history.replaceState(null, "", window.location.pathname + window.location.search);
        }
    }, []);

    const handleGoogleSignIn = async () => {
        setError("");
        setSuccess("");
        setLoading(true);
        try {
            const { error: authError } = await signInWithGoogle();
            if (authError) setError(authError.message);
        } catch (authError) {
            setError(authError instanceof Error ? authError.message : "Could not start Google sign in");
        } finally {
            setLoading(false);
        }
    };

    const handleGuestSignIn = async () => {
        setError("");
        setSuccess("");
        setLoading(true);
        try {
            const { error: authError } = await signInAsGuest();
            if (authError) setError(authError.message);
        } catch (authError) {
            setError(authError instanceof Error ? authError.message : "Could not continue as guest");
        } finally {
            setLoading(false);
        }
    };

    const handleSubmit: SubmitEventHandler<HTMLFormElement> = async (event) => {
        event.preventDefault();
        setError("");
        setSuccess("");

        if (!email || !password) {
            setError("Please fill out all fields");
            return;
        }

        if (!/^\S+@\S+\.\S+$/.test(email)) {
            setError("Enter a valid email address");
            return;
        }


        setLoading(true);
        const { error: authError } = await signIn(email, password);
        setLoading(false);

        if (authError) {
            const nextAttempts = attempts + 1;
            setAttempts(nextAttempts);

            if (nextAttempts >= 5) {
                setLockedOut(true);
                setError("Too many failed attempts, try again in 30 seconds.");

                window.setTimeout(() => {
                    setAttempts(0);
                    setLockedOut(false);
                    setError("");
                }, 30000);
                return;
            }

            setError("Incorrect email or password");
            return;
        }

        setSuccess("Signed in successfully");
    }

    const handlePasswordReset = async () => {
        setError("");
        setSuccess("");
        if (!/^\S+@\S+\.\S+$/.test(email)) {
            setError("Enter your email address above first.");
            return;
        }
        setLoading(true);
        const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
            redirectTo: `${window.location.origin}/reset-password`,
        });
        setLoading(false);
        if (resetError) {
            setError(resetError.message);
            return;
        }
        setResetRequested(true);
        setSuccess("If an account exists for that email, a password reset link is on its way.");
    };
    return (
        <div className="login">
            <h1 className="login-brand">DECKISM</h1>

            <form onSubmit={handleSubmit} noValidate>
                <input
                    type="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="Email" aria-label="Email"
                />

                <input
                    type="password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="Password" aria-label="Password"
                />

                <button className="forgot-password-link" type="button" onClick={() => void handlePasswordReset()} disabled={loading || resetRequested}>
                    {resetRequested ? "Reset email requested" : "Forgot password?"}
                </button>

                {error && <p className="error">{error}</p>}
                {success && <p className="success">{success}</p>}

                <button className="login-btn" type="submit" disabled={lockedOut || loading}>
                    {lockedOut ? "Locked Out" : loading ? "Signing in..." : "Sign In"}
                </button>
            </form>

            <div className="login-divider">or</div>
            <button className="google-btn" type="button" onClick={handleGoogleSignIn} disabled={loading}>
                {loading ? "Connecting..." : "Continue with Google"}
            </button>

            <button className="guest-btn" type="button" onClick={handleGuestSignIn} disabled={loading}>
                {loading ? "Signing in..." : "Continue as guest"}
            </button>

            <p>
                New to Deckism? <Link to="/register">Create an account</Link>
            </p>
        </div>
    );


}

export default Login;

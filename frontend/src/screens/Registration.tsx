import "./Login.css";
import { signInWithGoogle, signUp } from "../lib/auth";
import { Link } from "react-router-dom";
import { useState, type SubmitEventHandler } from "react";

function Registration() {

    const [email, setEmail] = useState("");
    const [username, setUsername] = useState("");
    const [password, setPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");
    const [loading, setLoading] = useState(false);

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

    // password validation and whatnot
    const handleSubmit: SubmitEventHandler<HTMLFormElement> = async (event) => {
        event.preventDefault();
        setError("");
        setSuccess("");

        if (!username || !email || !password || !confirmPassword) {
            setError("Please fill out all fields");
            return;
        }

        if (!/^\S+@\S+\.\S+$/.test(email)) {
            setError("Enter a valid email address");
            return;
        }

        if (!/^[A-Za-z0-9_]{3,15}$/.test(username)) {
            setError("Username must be 3-15 letters, numbers, or underscores");
            return;
        }

        if (password !== confirmPassword) {
            setError("Passwords don't match");
            return;
        }
        if (password.length < 8) {
            setError("Password must be at least 8 characters");
            return;
        }

        setLoading(true);
        const { error: authError } = await signUp(email, password, username);
        setLoading(false);

        if (authError) {
            setError(authError.message);
            return;
        }

        setSuccess("Account created! ... navigating to main menu");
    };

    return (
        <div className="login">
            <h1 className="login-brand">CREATE ACCOUNT</h1>

            <form onSubmit={handleSubmit} noValidate>
                <input
                    type="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="Email" aria-label="Email"
                />
                <input
                    type="text"
                    value={username}
                    onChange={(event) => setUsername(event.target.value)}
                    placeholder="Username" aria-label="Username"
                />
                <input
                    type="password"
                    placeholder="Password" aria-label="Password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    minLength={8}
                    required
                />
                <input
                    type="password"
                    placeholder="Confirm Password" aria-label="Confirm Password"
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    required
                />

                {error && <p className="error">{error}</p>}
                {success && <p className="success">{success}</p>}

                <button className="login-btn" type="submit" disabled={loading}>
                    {loading ? "Creating account..." : "Create account"}
                </button>
            </form>

            <div className="login-divider">or</div>
            <button className="google-btn" type="button" onClick={handleGoogleSignIn} disabled={loading}>
                {loading ? "Connecting..." : "Continue with Google"}
            </button>


            <p>
                Already have an account? <Link to="/">Sign in</Link>
            </p>
        </div>
    );
}

export default Registration;
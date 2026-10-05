import "./Login.css"
import { signIn } from "../lib/auth";
import { Link } from "react-router-dom";
import {useState, type SubmitEventHandler} from "react";

function Login({ onLogin}: { onLogin: () => void}) {

    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");

    const [attempts, setAttempts] = useState(0);
    const [lockedOut, setLockedOut] = useState(false);
    const [loading, setLoading] = useState(false);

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
        window.setTimeout(onLogin, 2000);
    }
    return (
        <div className="login">
            <h1 className="login-brand">DECKISM</h1>

            <form onSubmit={handleSubmit} noValidate>
                <input
                    type="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="Email"
                />

                <input
                    type="password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="Password"
                />

                {error && <p className="error">{error}</p>}
                {success && <p className="success">{success}</p>}

                <button className="login-btn" type="submit" disabled={lockedOut || loading}>
                    {lockedOut ? "Locked Out" : loading ? "Signing in..." : "Sign In"}
                </button>
            </form>

            <p>
                New to Deckism? <Link to="/register">Create an account</Link>
            </p>
        </div>
    );


}

export default Login;
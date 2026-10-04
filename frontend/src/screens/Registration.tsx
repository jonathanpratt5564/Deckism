import "./Login.css";
import { Link, useNavigate } from "react-router-dom";
import { useState, type SubmitEventHandler } from "react";

function Registration() {

    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");

    const navigate = useNavigate();

    // password validation and whatnot
    const handleSubmit: SubmitEventHandler<HTMLFormElement> = (event) => {
        event.preventDefault();
        setError("");
        setSuccess("");

        if (!email || !password || !confirmPassword) {
            setError("Please fill out all fields");
            return;
        }

        if (!/^\S+@\S+\.\S+$/.test(email)) {
            setError("Enter a valid email address");
            return;
        }

        if (password !== confirmPassword) {
            setError("Passwords don't match");
            return;
        }
        if (password.length < 6) {
            setError("Password must be at least 6 characters");
            return;
        }

        setSuccess("Account registered... navigating to login");
        window.setTimeout(() => {
            navigate("/login");
        }, 2000);
    };

    return (
        <div className="login">
            <h1 className="login-brand">CREATE ACCOUNT</h1>

            <form onSubmit={handleSubmit} noValidate>
                <input
                    type="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="Email"
                />
                <input
                    type="password"
                    placeholder="Password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    minLength={8}
                    required
                />
                <input
                    type="password"
                    placeholder="Confirm Password"
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    required
                />

                {error && <p className="error">{error}</p>}
                {success && <p className="success">{success}</p>}

                <button className="login-btn">Create account</button>
            </form>


            <p>
                Already have an account? <Link to="/login">Sign in</Link>
            </p>
        </div>
    );
}

export default Registration;
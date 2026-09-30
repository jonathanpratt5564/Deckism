import "./Login.css";
import { Link } from "react-router-dom";

function Registration() {
    return (
        <div className="login">
            <h1 className="login-brand">CREATE ACCOUNT</h1>

            <input type="email" placeholder="Email" />
            <input type="password" placeholder="Password" />
            <input type="password" placeholder="Confirm password" />

            <button className="login-btn">Create account</button>

            <p>
                Already have an account? <Link to="/login">Sign in</Link>
            </p>
        </div>
    );
}

export default Registration;
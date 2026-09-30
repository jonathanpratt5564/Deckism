import "./Login.css"

function Login({ onLogin}: { onLogin: () => void}) {
    return (
        <div className="login">
            <h1 className="login-brand">LOGIN^TM</h1>
            <button className="login-btn" onClick={onLogin}>
                Continue
            </button>    
        </div>
    );
}

export default Login;
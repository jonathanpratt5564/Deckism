import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { User, UserPlus } from "lucide-react"
import "./Home.css"

const menuItems = [
    { label: "PLAY", path: "/lobbies" },
    { label: "DECKS", path: "/decks" },
    { label: "COMMUNITY", path: "/community" },
    { label: "PROFILE", path: "/account" },
    { label: "STORE", path: "/store" },
    { label: "SETTINGS", path: "/settings" }
];

function Home() {
    const navigate = useNavigate();
    const [activeItem, setActiveItem] = useState(0);
    const activeMenuItem = menuItems[activeItem];

    return (
        <div className="home">
            <div className ="account-actions">
                <button className="icon-button" onClick={() => navigate("/login")} title="Login" aria-label="Login">
                    <User />
                </button>
                <button className="icon-button" onClick={() => navigate("/register")} title="Register" aria-label="Register">
                    <UserPlus />
                </button>
            </div>
            <h1 className="brand">DECKISM</h1>

            <div className="layout">
                <nav className="menu">
                    {menuItems.map((item, index) => (
                        <button
                            key={item.path}
                            className="menu-bar"
                            onMouseEnter={() => setActiveItem(index)}
                            onClick={() => navigate(item.path)}
                        >
                            {item.label}
                        </button>
                    ))}
                </nav>
                <div className ="art-panel">
                    <span className="art-placeholder">{activeMenuItem.label}</span>
                </div>
            </div>
        </div>
    );
}

export default Home;
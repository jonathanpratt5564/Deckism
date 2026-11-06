import { useState , useEffect} from 'react'
import { useNavigate } from 'react-router-dom'
import { fetchPointsBalance } from "../lib/points";
import "./Home.css"

const menuItems = [
    { label: "PLAY", path: "/lobbies" },
    { label: "DECKS", path: "/decks" },
    { label: "CARDS", path: "/cards" },
    { label: "TOP 100", path: "/leaderboard" },
    { label: "PROFILE", path: "/account" },
    { label: "STORE", path: "/store" },
    { label: "SETTINGS", path: "/settings" },
    { label: "LOG OUT", path: "/logout" }
];

function Home({ onLogout } : {onLogout: () => void}) {
    const navigate = useNavigate();
    const [showSplash, setShowSplash] = useState(true);
    const [activeItem, setActiveItem] = useState(0);
    const [pointsBalance, setPointsBalance] = useState<number | null>(null);
    const activeMenuItem = menuItems[activeItem];

    useEffect(() => {
        const timer = setTimeout(() => setShowSplash(false), 2400);
        return () => clearTimeout(timer);
    }, []);
    useEffect(() => {
        let current = true;
        fetchPointsBalance()
            .then((balance) => { if (current) setPointsBalance(balance); })
            .catch((error: unknown) => console.error("Could not load points balance:", error));
        return () => { current = false; };
    }, []);
    if (showSplash) {
        return (
               <div className="splash">
                <h1 className="splash-title">DECKISM</h1> 
                </div>
            );
    }

    return (
        <div className="home">
                <div className="stage">
                    {/*replace later with videos*/}
                    <span className="stage-label">{activeMenuItem.label}</span>
                </div>

                <div className="button-bar">
                    {menuItems.map((item, index) => (
                        <button
                            key={item.path}
                            className="nav-button"
                            onMouseEnter={() => setActiveItem(index)}
                            onClick={() => {
                                if (item.label ==="LOG OUT") {
                                    onLogout();
                                    return;
                                }
                                navigate(item.path);
                                }
                            }>
                            {item.label === "STORE" ? (
                                <span className="store-button-content">
                                    <span>{item.label}</span>
                                    <span className="points-amount" aria-label={`${pointsBalance ?? "Loading"} schmeckles`}>
                                        <span className="points-coin" aria-hidden="true">S</span>
                                        {pointsBalance?.toLocaleString() ?? "—"}
                                    </span>
                                </span>
                            ) : item.label}
                        </button>
                        ))}
                </div>
        </div>
    );
}        

export default Home;

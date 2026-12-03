import { useState , useEffect} from 'react'
import { useNavigate } from 'react-router-dom'
import { fetchPointsBalance } from "../lib/points";
import { useGameSettings } from "../lib/gameSettings";
import TutorialOffer from "../components/TutorialOffer";
import "./Home.css"

const menuItems = [
    { label: "PLAY", path: "/lobbies" },
    { label: "DECKS", path: "/decks" },
    { label: "CARDS", path: "/cards" },
    { label: "COMMUNITY", path: "/community" },
    { label: "LEADERBOARD", path: "/leaderboard" },
    { label: "PROFILE", path: "/account" },
    { label: "STORE", path: "/store" },
    { label: "TUTORIAL", path: "/tutorial" },
    { label: "SETTINGS", path: "/settings" },
    { label: "LOG OUT", path: "/logout" }
];

function Home({ onLogout } : {onLogout: () => void}) {
    const navigate = useNavigate();
    const [showSplash, setShowSplash] = useState(
        () => sessionStorage.getItem("deckism-splash-seen") !== "true",
    );
    const [activeItem, setActiveItem] = useState(0);
    const [pointsBalance, setPointsBalance] = useState<number | null>(null);
    const [matchCode, setMatchCode] = useState("");
    const [replayCode, setReplayCode] = useState("");
    const activeMenuItem = menuItems[activeItem];
    const { settings, loaded, updateSettings } = useGameSettings();
    // Offer the tutorial until the player has skipped or finished it once.
    const offerTutorial = loaded && !settings.tutorialSeen;

    useEffect(() => {
        if (!showSplash) return;
        const timer = setTimeout(() => setShowSplash(false), 2400);
        sessionStorage.setItem("deckism-splash-seen", "true");
        return () => clearTimeout(timer);
    }, [showSplash]);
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
            {offerTutorial && (
	                <TutorialOffer
	                    onStart={() => navigate("/tutorial")}
	                    onSkip={() => updateSettings({ tutorialSeen: true })}
	                />
	            )}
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
                                    sessionStorage.removeItem("deckism-splash-seen");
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
                    <form className="share-code-entry" onSubmit={(event) => { event.preventDefault(); if (matchCode.trim()) navigate(`/match-code/${encodeURIComponent(matchCode.trim())}`); }}>
                        <label htmlFor="view-match-code">View match</label><input id="view-match-code" value={matchCode} onChange={(event) => setMatchCode(event.target.value)} placeholder="Paste match code" /><button type="submit">Open</button>
                    </form>
                    <form className="share-code-entry" onSubmit={(event) => { event.preventDefault(); if (replayCode.trim()) navigate(`/replay-code/${encodeURIComponent(replayCode.trim())}`); }}>
                        <label htmlFor="view-replay-code">View replay</label><input id="view-replay-code" value={replayCode} onChange={(event) => setReplayCode(event.target.value)} placeholder="Paste replay code" /><button type="submit">Open</button>
                    </form>
                </div>
        </div>
    );
}        

export default Home;

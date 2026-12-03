import { useState , useEffect, type CSSProperties } from 'react'
import { useNavigate } from 'react-router-dom'
import { fetchPointsBalance } from "../lib/points";
import { useGameSettings } from "../lib/gameSettings";
import TutorialOffer from "../components/TutorialOffer";
import "./Home.css"

type MenuItem = { label: string; path: string; hint: string };

// The menu is grouped by what the player is doing; the stage names the item
// under the pointer or keyboard focus and says what it opens.
const menuGroups: { id: string; label: string; items: MenuItem[] }[] = [
    {
        id: "play",
        label: "Play",
        items: [{ label: "PLAY", path: "/lobbies", hint: "Queue casual or ranked, practice, or open a private lobby." }],
    },
    {
        id: "collection",
        label: "Collection",
        items: [
            { label: "DECKS", path: "/decks", hint: "Build, edit and pick the decks you play with." },
            { label: "CARDS", path: "/cards", hint: "Browse and filter every card in the catalog." },
            { label: "STORE", path: "/store", hint: "Spend schmeckles on cosmetics and packs." },
        ],
    },
    {
        id: "social",
        label: "Players",
        items: [
            { label: "COMMUNITY", path: "/community", hint: "Find players, manage friends and browse shared decks." },
            { label: "LEADERBOARD", path: "/leaderboard", hint: "See where you stand in ranked." },
            { label: "PROFILE", path: "/account", hint: "Your stats, match history and showcase." },
        ],
    },
    {
        id: "system",
        label: "Help and account",
        items: [
            { label: "TUTORIAL", path: "/tutorial", hint: "Learn the board, the phases of a turn and the terms." },
            { label: "SETTINGS", path: "/settings", hint: "Account, sound and gameplay options." },
            { label: "LOG OUT", path: "/logout", hint: "Sign out of Deckism on this device." },
        ],
    },
];
const menuItems = menuGroups.flatMap((group) => group.items);

function Home({ onLogout } : {onLogout: () => void}) {
    const navigate = useNavigate();
    const [showSplash, setShowSplash] = useState(
        () => sessionStorage.getItem("deckism-splash-seen") !== "true",
    );
    const [activePath, setActivePath] = useState(menuItems[0].path);
    const [pointsBalance, setPointsBalance] = useState<number | null>(null);
    const [matchCode, setMatchCode] = useState("");
    const [replayCode, setReplayCode] = useState("");
    const activeMenuItem = menuItems.find((item) => item.path === activePath) ?? menuItems[0];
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

    function openItem(item: MenuItem) {
        if (item.label === "LOG OUT") {
            sessionStorage.removeItem("deckism-splash-seen");
            onLogout();
            return;
        }
        navigate(item.path);
    }

    return (
        <div className="home">
            {offerTutorial && (
	                <TutorialOffer
	                    onStart={() => navigate("/tutorial")}
	                    onSkip={() => updateSettings({ tutorialSeen: true })}
	                />
	            )}
            <header className="home-top">
                <h1 className="home-wordmark">DECKISM</h1>
            </header>

            <nav className="home-menu" aria-label="Main menu">
                {menuGroups.map((group) => (
                    <div key={group.id} className={`home-group home-group-${group.id}`}>
                        {group.id !== "play" && <h2 className="home-group-label">{group.label}</h2>}
                        <ul>
                            {group.items.map((item) => (
                                <li key={item.path}>
                                    <button
                                        type="button"
                                        className={"nav-button" + (item.path === activePath ? " active" : "")}
                                        onMouseEnter={() => setActivePath(item.path)}
                                        onFocus={() => setActivePath(item.path)}
                                        onClick={() => openItem(item)}
                                    >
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
                                </li>
                            ))}
                        </ul>
                    </div>
                ))}
            </nav>

            <div className="stage" aria-hidden="true">
                <span
                    className="stage-label"
                    key={activeMenuItem.path}
                    style={{ "--chars": activeMenuItem.label.length } as CSSProperties}
                >{activeMenuItem.label}</span>
                <p className="stage-hint">{activeMenuItem.hint}</p>
            </div>

            <section className="home-codes" aria-label="Open a shared match">
                <form className="share-code-entry" onSubmit={(event) => { event.preventDefault(); if (matchCode.trim()) navigate(`/match-code/${encodeURIComponent(matchCode.trim())}`); }}>
                    <label htmlFor="view-match-code">View match</label><input id="view-match-code" value={matchCode} onChange={(event) => setMatchCode(event.target.value)} placeholder="Paste match code" /><button type="submit">Open</button>
                </form>
                <form className="share-code-entry" onSubmit={(event) => { event.preventDefault(); if (replayCode.trim()) navigate(`/replay-code/${encodeURIComponent(replayCode.trim())}`); }}>
                    <label htmlFor="view-replay-code">View replay</label><input id="view-replay-code" value={replayCode} onChange={(event) => setReplayCode(event.target.value)} placeholder="Paste replay code" /><button type="submit">Open</button>
                </form>
            </section>
        </div>
    );
}

export default Home;

import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { cardsById } from "../../../shared/src/cards/index";
import { getPlayableDeckErrors, type SavedDeck } from "../../../shared/src/savedDeck";
import { jjkBlueSukunaStarterDeck } from "../../../shared/src/starterDecks/jjkBlueSukunaStarterDeck";
import { apiFetch, cardImageUrl } from "../lib/api";
import { useGameSettings } from "../lib/gameSettings";
import type { MatchHistoryItem } from "../lib/matchSummary";
import { fetchPointsBalance } from "../lib/points";
import TutorialOffer from "../components/TutorialOffer";
import "./Home.css";

const menuGroups = [
    [{ label: "PLAY", path: "/lobbies", art: "play" }],
    [
        { label: "DECKS", path: "/decks", art: "decks" },
        { label: "CARDS", path: "/cards", art: "cards" },
        { label: "STORE", path: "/store", art: "store" },
    ],
    [
        { label: "SOCIAL HUB", path: "/community", art: "community" },
        { label: "LEADERBOARD", path: "/leaderboard", art: "leaderboard" },
        { label: "PROFILE", path: "/account", art: "profile" },
    ],
    [
        { label: "TUTORIAL", path: "/tutorial", art: "tutorial" },
        { label: "SETTINGS", path: "/settings", art: "settings" },
        { label: "LOG OUT", path: "/logout", art: "logout" },
    ],
] as const;

const playItem = menuGroups[0][0];
type MenuItem = typeof menuGroups[number][number];

type HomeProfile = {
    username: string;
    avatar?: { image_url: string } | null;
    rank?: { name: string | null } | null;
};

function Home({ onLogout }: { onLogout: () => void }) {
    const navigate = useNavigate();
    const [showSplash, setShowSplash] = useState(
        () => sessionStorage.getItem("deckism-splash-seen") !== "true",
    );
    const [activeItem, setActiveItem] = useState<MenuItem>(playItem);
    const [pointsBalance, setPointsBalance] = useState<number | null>(null);
    const [profile, setProfile] = useState<HomeProfile | null>(null);
    const [selectedDeck, setSelectedDeck] = useState<SavedDeck | typeof jjkBlueSukunaStarterDeck | null>(null);
    const [recentMatches, setRecentMatches] = useState<MatchHistoryItem[] | null>(null);
    const { settings, loaded, updateSettings } = useGameSettings();

    useEffect(() => {
        if (!showSplash) return;
        const timer = setTimeout(() => setShowSplash(false), 2400);
        sessionStorage.setItem("deckism-splash-seen", "true");
        return () => clearTimeout(timer);
    }, [showSplash]);

    useEffect(() => {
        const controller = new AbortController();
        const { signal } = controller;
        function report(error: unknown) {
            if (!signal.aborted) console.error("Could not load main menu data:", error);
        }

        fetchPointsBalance()
            .then((balance) => { if (!signal.aborted) setPointsBalance(balance); })
            .catch(report);
        apiFetch("/profile", { signal })
            .then((response) => response.json())
            .then((data: HomeProfile) => { if (!signal.aborted) setProfile(data); })
            .catch(report);
        apiFetch("/profile/match-history?limit=5", { signal })
            .then((response) => response.json())
            .then((data: { matches?: MatchHistoryItem[] }) => {
                if (!signal.aborted) setRecentMatches(data.matches ?? []);
            })
            .catch(report);
        apiFetch("/game-deck", { signal })
            .then((response) => response.json())
            .then(async ({ selectedDeckId }: { selectedDeckId: string | null }) => {
                if (signal.aborted || !selectedDeckId) return;
                if (selectedDeckId === jjkBlueSukunaStarterDeck.id) {
                    setSelectedDeck(jjkBlueSukunaStarterDeck);
                    return;
                }
                const response = await apiFetch("/decks", { signal });
                const { decks }: { decks: SavedDeck[] } = await response.json();
                if (!signal.aborted) {
                    const deck = decks.find((item) => item.id === selectedDeckId && !item.isArchived);
                    setSelectedDeck(deck && getPlayableDeckErrors(deck).length === 0 ? deck : null);
                }
            })
            .catch(report);

        return () => controller.abort();
    }, []);

    if (showSplash) {
        return (
            <div className="splash">
                <h1 className="splash-title">DECKISM</h1>
            </div>
        );
    }

    function openItem(item: MenuItem) {
        if (item.art === "logout") {
            sessionStorage.removeItem("deckism-splash-seen");
            onLogout();
            return;
        }
        navigate(item.path);
    }

    const deckCoverId = selectedDeck?.cards.find(({ cardId }) => cardsById[cardId]?.imageUrl)?.cardId;

    return (
        <main className="home">
            {loaded && !settings.tutorialSeen && (
                <TutorialOffer
                    onStart={() => navigate("/tutorial")}
                    onSkip={() => updateSettings({ tutorialSeen: true })}
                />
            )}
            <div className="home-shell">
                <div className="home-sidebar">
                    <h1 className="home-wordmark">DECKISM</h1>
                    <nav className="home-menu" aria-label="Main menu">
                        {menuGroups.map((group) => (
                            <ul className="home-menu-group" key={group[0].art}>
                                {group.map((item) => (
                                    <li key={item.art}>
                                        <button
                                            type="button"
                                            className="home-nav-button"
                                            data-art={item.art}
                                            data-highlighted={item.art === activeItem.art}
                                            onMouseEnter={() => setActiveItem(item)}
                                            onFocus={() => setActiveItem(item)}
                                            onClick={() => openItem(item)}
                                        >
                                            <span>{item.label}</span>
                                            {item.art === "store" && pointsBalance !== null && (
                                                <span className="home-points" aria-label={`${pointsBalance} schmeckles`}>
                                                    {pointsBalance.toLocaleString()}
                                                </span>
                                            )}
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        ))}
                    </nav>
                </div>

                <div className="home-main">
                    <section className="home-stage" aria-label="Featured menu art">
                        <div key={activeItem.art} className="home-stage-art" data-art={activeItem.art} aria-hidden="true" />
                        <header className="home-account-bar">
                            <button type="button" className="home-account-chip" onClick={() => navigate("/account")}>
                                {profile?.avatar?.image_url && <img src={profile.avatar.image_url} alt="" />}
                                <span>{profile?.username || "Profile"}{profile?.rank?.name && <small>{profile.rank.name}</small>}</span>
                            </button>
                        </header>
                        <div className="home-stage-content">
                            <h2 key={activeItem.art}>{activeItem.art === "play" ? "Quick Play" : activeItem.label}</h2>
                            <div className="home-modes" aria-label="Matchmaking modes">
                                <button type="button" className="home-mode" data-art="ranked" onClick={() => navigate("/lobbies#ranked", { state: { autoQueue: true } })}>
                                    <span>Ranked</span><span aria-hidden="true">›</span>
                                </button>
                                <button type="button" className="home-mode" data-art="casual" onClick={() => navigate("/lobbies#casual", { state: { autoQueue: true } })}>
                                    <span>Casual</span><span aria-hidden="true">›</span>
                                </button>
                            </div>
                        </div>
                    </section>

                    <div className="home-summary">
                        <button type="button" className="home-deck" data-art="decks" onClick={() => navigate("/lobbies")}>
                            {deckCoverId && <img src={cardImageUrl(deckCoverId)} alt="" />}
                            <span><small>Gameplay deck</small><strong>{selectedDeck?.name ?? "Choose a deck"}</strong></span>
                            <span className="home-summary-arrow" aria-hidden="true">›</span>
                        </button>
                        <section className="home-recent" aria-labelledby="home-recent-title">
                            <h2 id="home-recent-title">Recent matches</h2>
                            {recentMatches?.length ? (
                                <ul>
                                    {recentMatches.map((match) => (
                                        <li key={match.id}>
                                            <button
                                                type="button"
                                                title={`${match.result} vs ${match.opponent.username}`}
                                                aria-label={`Match summary: ${match.result} vs ${match.opponent.username}`}
                                                onClick={() => navigate(`/matches/${match.id}`)}
                                            >
                                                {match.opponent.avatarUrl && <img src={match.opponent.avatarUrl} alt="" />}
                                                <span data-result={match.result}>{match.result.charAt(0).toUpperCase()}</span>
                                            </button>
                                        </li>
                                    ))}
                                </ul>
                            ) : <button type="button" className="home-history-link" onClick={() => navigate("/account")}>Match history <span aria-hidden="true">›</span></button>}
                        </section>
                    </div>
                </div>
            </div>
        </main>
    );
}

export default Home;

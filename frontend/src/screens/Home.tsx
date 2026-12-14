import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { cardsById } from "../../../shared/src/cards/index";
import { getPlayableDeckErrors, type SavedDeck } from "../../../shared/src/savedDeck";
import { findStarterDeck, getStarterDeckCoverCardId, isStarterDeckId, type StarterDeck } from "../../../shared/src/starterDecks/index";
import { apiFetch, cardImageUrl } from "../lib/api";
import { useGameSettings } from "../lib/gameSettings";
import type { MatchHistoryItem } from "../lib/matchSummary";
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
    points_balance?: number;
    avatar?: { image_url: string } | null;
    banner?: { image_url: string } | null;
    rank?: { name: string | null; imageUrl?: string | null } | null;
};

declare const __APP_VERSION__: string;

const HOME_PROFILE_CACHE_KEY = "deckism-home-profile";

function readCachedHomeProfile(): HomeProfile | null {
    try {
        const raw = sessionStorage.getItem(HOME_PROFILE_CACHE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as unknown;
        if (typeof parsed === "object" && parsed !== null && "username" in parsed && typeof (parsed as HomeProfile).username === "string") {
            return parsed as HomeProfile;
        }
        return null;
    } catch {
        return null;
    }
}

function writeCachedHomeProfile(profile: HomeProfile) {
    try {
        sessionStorage.setItem(HOME_PROFILE_CACHE_KEY, JSON.stringify({
            username: profile.username,
            points_balance: profile.points_balance,
            avatar: profile.avatar ?? null,
            banner: profile.banner ?? null,
            rank: profile.rank ?? null,
        }));
    } catch {
        // Ignore storage quota / privacy mode failures.
    }
}

function Home({ onLogout }: { onLogout: () => void }) {
    const navigate = useNavigate();
    const [showSplash, setShowSplash] = useState(
        () => sessionStorage.getItem("deckism-splash-seen") !== "true",
    );
    const [activeItem, setActiveItem] = useState<MenuItem>(playItem);
    const [profile, setProfile] = useState<HomeProfile | null>(() => readCachedHomeProfile());
    const [pointsBalance, setPointsBalance] = useState<number | null>(() => readCachedHomeProfile()?.points_balance ?? null);
    const [selectedDeck, setSelectedDeck] = useState<SavedDeck | StarterDeck | null>(null);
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

        apiFetch("/profile?summary=1", { signal })
            .then((response) => response.json())
            .then((data: HomeProfile) => {
                if (signal.aborted) return;
                if (typeof data?.username === "string") {
                    setProfile(data);
                    writeCachedHomeProfile(data);
                }
                if (typeof data?.points_balance === "number") {
                    setPointsBalance(data.points_balance);
                }
            })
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
                const starterDeck = findStarterDeck(selectedDeckId);
                if (starterDeck) {
                    setSelectedDeck(starterDeck);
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
            sessionStorage.removeItem(HOME_PROFILE_CACHE_KEY);
            onLogout();
            return;
        }
        navigate(item.path);
    }

    const preferredCoverId = selectedDeck && isStarterDeckId(selectedDeck.id)
        ? getStarterDeckCoverCardId(selectedDeck)
        : undefined;
    const deckCoverId = (preferredCoverId && cardsById[preferredCoverId]?.imageUrl ? preferredCoverId : undefined)
        ?? selectedDeck?.cards.find(({ cardId }) => cardsById[cardId]?.imageUrl)?.cardId;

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
                    <p className="home-version">{__APP_VERSION__}</p>
                </div>

                <div className="home-main">
                    <section className="home-stage" aria-label="Featured menu art">
                        <div key={activeItem.art} className="home-stage-art" data-art={activeItem.art} aria-hidden="true" />
                        <header className="home-account-bar">
                            <button
                                type="button"
                                className={`home-account-chip${profile?.banner?.image_url ? " has-banner" : ""}`}
                                style={
                                    profile?.banner?.image_url
                                        ? {
                                              backgroundImage: `linear-gradient(90deg, rgba(16, 12, 18, 0.88), rgba(16, 12, 18, 0.45)), url("${profile.banner.image_url}")`,
                                          }
                                        : undefined
                                }
                                onClick={() => navigate("/account")}
                            >
                                {profile?.avatar?.image_url && <img className="home-account-avatar" src={profile.avatar.image_url} alt="" />}
                                <span className="home-account-text">
                                    <strong>{profile?.username || "Profile"}</strong>
                                    {profile?.rank?.name && (
                                        <small className="home-account-rank">
                                            {profile.rank.imageUrl && (
                                                <img className="home-account-rank-icon" src={profile.rank.imageUrl} alt="" />
                                            )}
                                            <span>{profile.rank.name}</span>
                                        </small>
                                    )}
                                </span>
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

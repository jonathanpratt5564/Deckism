// The menu art follows the player into each screen: the panel they picked on
// Home sits faded behind the page header, over the same screentone and glow,
// so no screen is a flat black page.
import { useLocation } from "react-router-dom";
import "./ScreenBackdrop.css";

// First match wins. Home, matches, replays and password reset draw their own.
const routeArt: [RegExp, string][] = [
    [/^\/$/, ""],
    [/^\/(match|replay|reset-password)(\/|$)/, ""],
    [/^\/matches\/[^/]+\/replay/, ""],
    [/^\/(lobbies|lobby|pre-match)(\/|$)/, "play"],
    [/^\/players\/[^/]+\/deck/, "decks"],
    [/^\/(decks|community-decks)(\/|$)/, "decks"],
    [/^\/cards(\/|$)/, "cards"],
    [/^\/(store|inventory)(\/|$)/, "store"],
    [/^\/gacha(\/|$)/, "ranked"],
    [/^\/(community|players)(\/|$)/, "community"],
    [/^\/leaderboard(\/|$)/, "leaderboard"],
    [/^\/matches(\/|$)/, "ranked"],
    [/^\/account(\/|$)/, "profile"],
    [/^\/settings(\/|$)/, "settings"],
    [/^\/tutorial(\/|$)/, "tutorial"],
];

function artForPath(pathname: string): string {
    return routeArt.find(([pattern]) => pattern.test(pathname))?.[1] ?? "play";
}

function ScreenBackdrop() {
    const { pathname } = useLocation();
    const art = artForPath(pathname);
    if (!art) return null;
    return (
        <div className="screen-backdrop" aria-hidden="true">
            <div key={art} className="screen-backdrop-art" data-art={art} />
        </div>
    );
}

export default ScreenBackdrop;

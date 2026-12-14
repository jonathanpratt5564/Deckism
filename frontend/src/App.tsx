import { Routes, Route, Navigate, useLocation, useNavigate, useParams } from "react-router-dom";
import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./lib/supabase";
import { signOut } from "./lib/auth";
import { socket } from "./lib/socket";
import { setSessionAccessToken } from "./lib/api";

import Login from "./screens/Login";
import Home from "./screens/Home";
import Lobbies from "./screens/Lobbies";
import Decks from "./screens/Decks";
import DeckEditor from "./screens/DeckEditor";
import DeckViewer from "./screens/DeckViewer";
import Cards from "./screens/Cards";
import Community from "./screens/Community";
import Leaderboard from "./screens/Leaderboard";
import Account from "./screens/Account";
import Store from "./screens/Store";
import Settings from "./screens/Settings";
import Registration from "./screens/Registration";
import Match from "./screens/Match";
import PreMatch from "./screens/PreMatch";
import Lobby from "./screens/Lobby";
import Gacha from "./screens/Gacha";
import Inventory from "./screens/Inventory";
import PlayerProfile from "./screens/PlayerProfile";
import MatchSummary from "./screens/MatchSummary";
import Replay from "./screens/Replay";
import { matchIdFromCode } from "./lib/matchShare";
import ResetPassword from "./screens/ResetPassword";
import Tutorial from "./screens/Tutorial";
import SettingsProvider from "./components/SettingsProvider";
import ScreenBackdrop from "./components/ScreenBackdrop";

function SharedMatchRedirect() {
  const { code = "" } = useParams();
  const navigate = useNavigate();
  const [error, setError] = useState("");
  useEffect(() => {
    const id = matchIdFromCode(code);
    const mode = window.location.pathname.startsWith("/replay-code/") ? "replay" : "match";
    if (id) navigate(mode === "replay" ? `/replay/${id}` : `/matches/${id}`, { replace: true });
    else setError("That match link or code is invalid.");
  }, [code, navigate]);
  return error ? <main role="alert">{error}</main> : <main>Opening match...</main>;
}

function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const location = useLocation();
  const navigate = useNavigate();
  const passwordCheckKey = "deckism-password-check-in-progress";
  const inMenus = !loading && !!session &&
    !/^\/(match|matches|replay|reset-password)(\/|$)/.test(location.pathname);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange(
      (event, session) => {
        if (session && sessionStorage.getItem(passwordCheckKey) === "true") return;
        setSession(session);
        if (event === "PASSWORD_RECOVERY") {
          navigate("/reset-password", { replace: true });
        }
      },
    );

    return () => listener.subscription.unsubscribe();
  }, [navigate]);

  useEffect(() => {
    const finishPasswordCheck = () => {
      void supabase.auth.getSession().then(({ data }) => setSession(data.session));
    };
    window.addEventListener("deckism-auth-check-complete", finishPasswordCheck);
    return () => window.removeEventListener("deckism-auth-check-complete", finishPasswordCheck);
  }, []);

  useEffect(() => {
    setSessionAccessToken(session?.access_token ?? null);
    //Only connect the lobby socket while a signed-in session exists.
    if (loading || !session) {
      socket.disconnect();
      return;
    }

    if (!socket.connected) socket.connect();
  }, [loading, session]);

  if (loading) return null;

  if (!session) {
    if (location.pathname === "/reset-password") {
      return <ResetPassword />;
    }
    if (location.pathname === "/register") {
      return <Registration />;
    }
    return <Login />;
  }
  return (
    <SettingsProvider key={session.user.id} playMenuMusic={inMenus}>
    <ScreenBackdrop />
    <Routes>
      <Route path="/" element={<Home onLogout={() => signOut()} />} />
      <Route path="/lobbies" element={<Lobbies />} />
      <Route path="/lobby/:code" element={<Lobby />} />
      <Route path="/pre-match/:id" element={<PreMatch viewerId={session.user.id} />} />
      <Route path="/decks" element={<Decks key={session.user.id} />} />
      <Route
        path="/decks/:id/edit"
        element={<DeckEditor key={`${session.user.id}-${location.pathname}`} />}
      />
      <Route path="/community-decks/:id/view" element={<DeckViewer source="community" />} />
      <Route path="/decks/:id/view" element={<DeckViewer source="own" />} />
      <Route path="/players/:id/deck" element={<DeckViewer source="profile" />} />
      <Route path="/cards" element={<Cards key={session.user.id} />} />
      <Route path="/match" element={<Navigate to="/lobbies" replace />} />
      <Route
        path="/match/:matchId"
        element={<Match viewerId={session.user.id} />}
      />
      <Route path="/replay/:matchId" element={<Replay />} />
      <Route path="/match-code/:code" element={<SharedMatchRedirect />} />
      <Route path="/replay-code/:code" element={<SharedMatchRedirect />} />
      <Route path="/community" element={<Community />} />
      <Route path="/leaderboard" element={<Leaderboard />} />
      <Route path="/account" element={<Account />} />
      <Route path="/store" element={<Store />} />
      <Route path="/gacha" element={<Gacha />} />
      <Route path="/inventory" element={<Inventory />} />
      <Route
        path="/players/:userId"
        element={<PlayerProfile viewerId={session.user.id} />}
      />
      <Route
        path="/matches/:matchId"
        element={<MatchSummary viewerId={session.user.id} />}
      />
      <Route path="/matches/:matchId/replay" element={<Replay />} />
      <Route path="/settings" element={<Settings />} />
      <Route path="/tutorial" element={<Tutorial />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="*" element={<Navigate to="/" />} />
    </Routes>
    </SettingsProvider>
  );
}

export default App;

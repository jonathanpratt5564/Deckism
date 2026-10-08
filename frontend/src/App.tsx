import { useState } from "react";
import { Routes, Route, Navigate, useLocation} from "react-router-dom";

import Login from "./screens/Login";
import Home from "./screens/Home";
import Lobbies from "./screens/Lobbies";
import Decks from "./screens/Decks";
import Community from "./screens/Community"
import Account from "./screens/Account"
import Store from "./screens/Store"
import Settings from "./screens/Settings"
import Registration from "./screens/Registration";
import Match from "./screens/Match";
import Lobby from "./screens/Lobby";

function App() {
  const [loggedIn, setLoggedIn] = useState(false);
  const location = useLocation();

  if (!loggedIn) {
    if (location.pathname === "/register") {
        return <Registration />;
    }
    return <Login onLogin={() => setLoggedIn(true)} />;
  }
  return (
    <Routes>
      <Route path="/" element={<Home onLogout={() => setLoggedIn(false)} />} />
      <Route path="/lobbies" element={<Lobbies />} />
      <Route path="/lobby/:code" element={<Lobby />} />
      <Route path="/decks" element={<Decks />} />
      <Route path ="/match" element={<Match />} />
      <Route path="/community" element={<Community />} />
      <Route path="/account" element={<Account />} />
      <Route path="/store" element={<Store />} />
      <Route path="/settings" element={<Settings />} />
      <Route path="*" element={<Navigate to="/"/>} />
      <Route path="/register" element={<Registration />} />
    </Routes>
  )
}

export default App

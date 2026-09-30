import { useState } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import Login from "./screens/Login";
import Home from "./screens/Home";
import Lobbies from "./screens/Lobbies";
import Decks from "./screens/Decks";
import Community from "./screens/Community"
import Account from "./screens/Account"
import Store from "./screens/Store"
import Settings from "./screens/Settings"

function App() {
  const [loggedIn, setLoggedIn] = useState(false);

  if (!loggedIn) {
    return <Login onLogin={() => setLoggedIn(true)} />;
  }
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/lobbies" element={<Lobbies />} />
      <Route path="/decks" element={<Decks />} />
      <Route path="/community" element={<Community />} />
      <Route path="/account" element={<Account />} />
      <Route path="/store" element={<Store />} />
      <Route path="/settings" element={<Settings />} />
      <Route path="*" element={<Navigate to="/"/>} />
    </Routes>
  )
}

export default App
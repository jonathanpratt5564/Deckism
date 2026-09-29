import { Routes, Route } from "react-router-dom";
import Home from "./screens/Home";
import Lobbies from "./screens/Lobbies";
import Decks from "./screens/Decks";
import Community from "./screens/Community"
import Account from "./screens/Account"
import Store from "./screens/Store"
import Settings from "./screens/Settings"

function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/lobbies" element={<Lobbies />} />
      <Route path="/decks" element={<Decks />} />
      <Route path="/community" element={<Community />} />
      <Route path="/account" element={<Account />} />
      <Route path="/store" element={<Store />} />
      <Route path="/settings" element={<Settings />} />
    </Routes>
  )
}

export default App
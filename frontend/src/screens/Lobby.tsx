import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { socket, type LobbyState, type LobbyReply } from "../lib/socket";
import "./Lobbies.css";

function Lobby() {
  const navigate = useNavigate();
  const { code } = useParams();
  const [lobby, setLobby] = useState<LobbyState | null>(null);
  const [error, setError] = useState("");
  const [myId, setMyId] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setMyId(data.session?.user.id ?? null));
  }, []);

  useEffect(() => {
    if (!code) return;

    const normalizedCode = code.toUpperCase();
    setError("");
    setLobby(null);

    const onUpdated = (state: LobbyState) => {
      if (state.code === normalizedCode) {
        setLobby(state);
        setError("");
      }
    };

    // Joining a lobby you're already in is safe, so this also covers refreshes and shared links.
    const joinLobby = () =>
      socket.emit("lobby:join", normalizedCode, (res: LobbyReply) => {
        if (res.ok && res.lobby) {
          setLobby(res.lobby);
          setError("");
        } else {
          setError(res.error ?? "Could not join lobby.");
        }
      });

    const onConnectError = (err: Error) => {
      setError(
        err.message === "unauthorized"
          ? "You need to be logged in to join a lobby."
          : "Could not reach the server."
      );
    };

    socket.on("lobby:updated", onUpdated);
    socket.on("connect", joinLobby); // Re-join after a reconnect.
    socket.on("connect_error", onConnectError);

    (async () => {
      const { data } = await supabase.auth.getSession();
      if (!data.session) {
        setError("Log in to join this lobby.");
        return;
      }

      if (socket.connected) joinLobby();
      else socket.connect();
    })();

    return () => {
      socket.off("lobby:updated", onUpdated);
      socket.off("connect", joinLobby);
      socket.off("connect_error", onConnectError);
    };
  }, [code]);

  async function copyLobbyCode() {
    if (code) await navigator.clipboard.writeText(code);
  }

  function leaveLobby() {
    socket.emit("lobby:leave", () => navigate("/lobbies"));
  }

  if (error) {
    return (
      <main className="lobbies">
        <h1 className="lobby-title">PRIVATE LOBBY</h1>
        <p className="lobby-error">{error}</p>
        <button className="back-button" onClick={() => navigate("/lobbies")}>BACK</button>
      </main>
    );
  }

  if (!lobby) {
    return (
      <main className="lobbies">
        <h1 className="lobby-title">PRIVATE LOBBY</h1>
        <p>Joining lobby...</p>
      </main>
    );
  }

  const isHost = lobby.hostId === myId;
  const lobbyFull = lobby.members.length >= lobby.maxPlayers;

  return (
    <main className="lobbies">
      <h1 className="lobby-title">PRIVATE LOBBY</h1>
      <section className="lobby-box">
        <div className="lobby-code">
          <span>LOBBY CODE: <strong>{lobby.code}</strong></span>
          <button onClick={copyLobbyCode}>COPY</button>
        </div>

        <h2>PLAYERS ({lobby.members.length}/{lobby.maxPlayers})</h2>
        <ul>
          {lobby.members.map((m) => (
            <li key={m.id}>
              {m.username} {m.isHost && "(HOST)"}
            </li>
          ))}
        </ul>

        {lobby.members.length < lobby.maxPlayers && <p>Waiting for another player...</p>}

         {isHost && lobbyFull && (
          <button className="queue-button" onClick={() => navigate("/match")}>
            START MATCH
          </button>
        )}
        {!isHost && lobbyFull && <p>Waiting for the host to start the match...</p>}
        <button className="cancel-button" onClick={leaveLobby}>LEAVE</button>
      </section>
    </main>
  );
}

export default Lobby;
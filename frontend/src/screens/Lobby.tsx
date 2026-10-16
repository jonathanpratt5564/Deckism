import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { socket, type LobbyState, type LobbyReply, type MatchReply, type ServerMatchState } from "../lib/socket";
import "./Lobbies.css";

function Lobby() {
  const navigate = useNavigate();
  const { code } = useParams();
  const [lobby, setLobby] = useState<LobbyState | null>(null);
  const [error, setError] = useState<{ code: string; message: string } | null>(null);
  const [myId, setMyId] = useState<string | null>(null);
  const [startingMatch, setStartingMatch] = useState(false);
  const [matchError, setMatchError] = useState("");
  const [kickError, setKickError] = useState("");

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setMyId(data.session?.user.id ?? null));
  }, []);

  useEffect(() => {
    if (!code) return;

    const normalizedCode = code.toUpperCase();
    const reportError = (message: string) => setError({ code: normalizedCode, message });
    const clearError = () => setError((current) => current?.code === normalizedCode ? null : current);

    const onUpdated = (state: LobbyState) => {
      if (state.code === normalizedCode) {
        setLobby(state);
        clearError();
      }
    };

    const onMatchUpdated = (match: ServerMatchState) => {
      navigate(`/match/${match.id}`);
    };

    const onKicked = ({ code: kickedCode }: { code: string }) => {
      if (kickedCode === normalizedCode) {
        navigate("/lobbies", { state: { message: "You were removed from the lobby." } });
      }
    };

    // Joining a lobby you're already in is safe, so this also covers refreshes and shared links.
    const joinLobby = () =>
      socket.emit("lobby:join", normalizedCode, (res: LobbyReply) => {
        if (res.ok && res.lobby) {
          setLobby(res.lobby);
          clearError();
        } else {
          reportError(res.error ?? "Could not join lobby.");
        }
      });

    const onConnectError = (err: Error) => {
      reportError(
        err.message === "unauthorized"
          ? "You need to be logged in to join a lobby."
          : "Could not reach the server."
      );
    };

    socket.on("lobby:updated", onUpdated);
    socket.on("match:updated", onMatchUpdated);
    socket.on("lobby:kicked", onKicked);
    socket.on("connect", joinLobby); // Re-join after a reconnect.
    socket.on("connect_error", onConnectError);

    (async () => {
      const { data } = await supabase.auth.getSession();
      if (!data.session) {
        reportError("Log in to join this lobby.");
        return;
      }

      if (socket.connected) joinLobby();
      else socket.connect();
    })();

    return () => {
      socket.off("lobby:updated", onUpdated);
      socket.off("match:updated", onMatchUpdated);
      socket.off("lobby:kicked", onKicked);
      socket.off("connect", joinLobby);
      socket.off("connect_error", onConnectError);
    };
  }, [code, navigate]);

  async function copyLobbyCode() {
    if (code) await navigator.clipboard.writeText(code);
  }

  function leaveLobby() {
    socket.emit("lobby:leave", () => navigate("/lobbies"));
  }

  function startMatch() {
    if (!socket.connected) {
      setMatchError("Attempting to reconnect to the server.");
      socket.connect();
      return;
    }
    setStartingMatch(true);
    setMatchError("");
    socket.emit("match:startPrivate", (res: MatchReply) => {
      setStartingMatch(false);
      if (res.ok && res.match) navigate(`/match/${res.match.id}`);
      else setMatchError(res.error ?? "Could not start the match.");
    });
  }

  function kickMember(memberId: string) {
    setKickError("");
    socket.emit("lobby:kick", memberId, (res: LobbyReply) => {
      if (!res.ok) setKickError(res.error ?? "Could not kick player.");
    });
  }

  const visibleError = error && error.code === code?.toUpperCase() ? error.message : "";

  if (visibleError) {
    return (
      <main className="lobbies">
        <h1 className="lobby-title">PRIVATE LOBBY</h1>
        <p className="lobby-error">{visibleError}</p>
        <button className="back-button" onClick={() => navigate("/lobbies")}>BACK</button>
      </main>
    );
  }

  if (!lobby || lobby.code !== code?.toUpperCase()) {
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
              {isHost && !m.isHost && (
                <button className="kick-button" onClick={() => kickMember(m.id)}>
                  KICK
                </button>
              )}
            </li>
          ))}
        </ul>

        {lobby.members.length < lobby.maxPlayers && <p>Waiting for another player...</p>}

         {isHost && lobbyFull && (
          <button className="queue-button" onClick={startMatch} disabled={startingMatch}>
            {startingMatch ? "STARTING MATCH..." : "START MATCH"}
          </button>
        )}
        {matchError && <p className="lobby-error">{matchError}</p>}
        {kickError && <p className="lobby-error">{kickError}</p>}
        {!isHost && lobbyFull && <p>Waiting for the host to start the match...</p>}
        <button className="cancel-button" onClick={leaveLobby}>LEAVE</button>
      </section>
    </main>
  );
}

export default Lobby;

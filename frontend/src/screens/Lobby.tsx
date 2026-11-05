import DeckSelector from "../components/DeckSelector";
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
  const [deckReady, setDeckReady] = useState(false);
  const [kickError, setKickError] = useState("");

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setMyId(data.session?.user.id ?? null));
  }, []);

  useEffect(() => {
    if (!code) return;

    // Match server normalization: lowercase prefix, uppercase remaining code.
    const submittedCode = code.trim();
    const normalizedCode = `${submittedCode[0].toLowerCase()}${submittedCode.slice(1).toUpperCase()}`;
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

    const onStartFailed = ({ error }: { error: string }) => setMatchError(error);
    socket.on("match:startFailed", onStartFailed);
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
      socket.off("match:startFailed", onStartFailed);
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

  // Ask the server to pair players; the server sends each pair directly into its match.
  function startTournament() {
    if (!socket.connected) {
      setMatchError("Attempting to reconnect to the server.");
      socket.connect();
      return;
    }
    setStartingMatch(true);
    setMatchError("");
    socket.emit("tournament:start", (res: LobbyReply) => {
      setStartingMatch(false);
      if (res.ok && res.lobby) setLobby(res.lobby);
      else setMatchError(res.error ?? "Could not start tournament.");
    });
  }

  function kickMember(memberId: string) {
    setKickError("");
    socket.emit("lobby:kick", memberId, (res: LobbyReply) => {
      if (!res.ok) setKickError(res.error ?? "Could not kick player.");
    });
  }

  // Compare route codes using the same lowercase-prefix format as generated codes.
  const normalizedRouteCode = code
    ? `${code.trim()[0].toLowerCase()}${code.trim().slice(1).toUpperCase()}`
    : "";
  const visibleError = error && error.code === normalizedRouteCode ? error.message : "";
  const lobbyTitle = lobby?.type === "tournament" ? "TOURNAMENT LOBBY" : "PRIVATE LOBBY";

  if (visibleError) {
    return (
      <main className="lobbies">
        <h1 className="lobby-title">{lobbyTitle}</h1>
        <p className="lobby-error">{visibleError}</p>
        <button className="back-button" onClick={() => navigate("/lobbies")}>BACK</button>
      </main>
    );
  }

  if (!lobby || lobby.code !== normalizedRouteCode) {
    return (
      <main className="lobbies">
        <h1 className="lobby-title">Joining lobby...</h1>
        <p>Joining lobby...</p>
      </main>
    );
  }

  const isHost = lobby.hostId === myId;
  const lobbyFull = lobby.members.length >= lobby.maxPlayers;

  return (
    <main className="lobbies">
      <h1 className="lobby-title">{lobbyTitle}</h1>
      <section className="lobby-box">
        <div className="lobby-code">
          <span>LOBBY CODE: <strong>{lobby.code}</strong></span>
          <button onClick={copyLobbyCode}>COPY</button>
        </div>

        <DeckSelector onReady={setDeckReady} disabled={startingMatch || lobby.tournamentStarted} />
        <h2>PLAYERS ({lobby.members.length}/{lobby.maxPlayers})</h2>
        {lobby.type === "tournament" && lobby.tournamentStarted && (
          <p className="tournament-description">
            {lobby.tournamentChampionId
              ? `${lobby.members.find((member) => member.id === lobby.tournamentChampionId)?.username ?? "A player"} is the tournament champion!`
              : `Round ${lobby.tournamentRound}`}
          </p>
        )}
        <ul>
          {lobby.members.map((m) => (
            <li key={m.id}>
              <span>
                {m.username} {m.isHost && "(HOST)"}
                {/* Show who received the random bye and who has been knocked out. */}
                {m.bye && !m.eliminated && " (BYE - ADVANCES)"}
                {m.eliminated && <strong className="eliminated-label">(ELIMINATED)</strong>}
              </span>
              {isHost && !m.isHost && !(lobby.type === "tournament" && lobby.tournamentStarted) && (
                <button className="kick-button" onClick={() => kickMember(m.id)}>
                  KICK
                </button>
              )}
            </li>
          ))}
        </ul>

        {lobby.type === "private" && lobby.members.length < lobby.maxPlayers && <p>Waiting for players...</p>}

         {lobby.type === "private" && isHost && lobbyFull && (
          <button className="queue-button" onClick={startMatch} disabled={startingMatch || !deckReady}>
            {startingMatch ? "STARTING MATCH..." : "START MATCH"}
          </button>
        )}
        {lobby.type === "tournament" && !lobby.tournamentStarted && isHost && lobby.members.length >= 2 && (
          <button className="queue-button" onClick={startTournament} disabled={startingMatch || !deckReady}>
            {startingMatch ? "STARTING TOURNAMENT..." : "START TOURNAMENT"}
          </button>
        )}
        {lobby.type === "tournament" && !lobby.tournamentStarted && !isHost && <p>Waiting for the host to start the tournament...</p>}
        {lobby.type === "tournament" && lobby.tournamentStarted && !lobby.tournamentChampionId && <p>Matches are in progress. Players who lose are eliminated.</p>}
        {matchError && <p className="lobby-error">{matchError}</p>}
        {kickError && <p className="lobby-error">{kickError}</p>}
        {lobby.type === "private" && !isHost && lobbyFull && <p>Waiting for the host to start the match...</p>}
        <button className="cancel-button" onClick={leaveLobby}>LEAVE</button>
      </section>
    </main>
  );
}

export default Lobby;

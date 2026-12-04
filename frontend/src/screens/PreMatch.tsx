import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { cardsById } from "../../../shared/src/cards";
import type { Deck } from "../../../shared/src/deck";
import type { SavedDeck } from "../../../shared/src/savedDeck";
import { getDeckStatus } from "../../../shared/src/savedDeck";
import type { PreMatchState } from "../../../shared/src/match";
import { jjkBlueSukunaStarterDeck } from "../../../shared/src/starterDecks/jjkBlueSukunaStarterDeck";
import CardPreview from "../components/CardPreview";
import { apiFetch } from "../lib/api";
import { usePublicProfiles } from "../lib/publicProfile";
import { socket, type MatchReply, type ServerMatchState } from "../lib/socket";
import "./PreMatch.css";

export function ReadyDeckContents({ deck }: { deck: Deck }) {
  const actionPoints = new Map<string, number>();
  for (const id of deck.apCardIds) actionPoints.set(id, (actionPoints.get(id) ?? 0) + 1);
  const renderCard = (cardId: string, quantity: number) => (
    <li key={cardId}>
      <CardPreview card={cardsById[cardId] ?? { id: cardId, name: cardId, type: "Card", color: null }}>
        <span>Quantity {quantity}</span>
      </CardPreview>
    </li>
  );
  return (
    <div className="ready-deck-contents">
      <h3>Main deck</h3>
      {deck.cards.length ? (
        <ul aria-label="Main deck">{deck.cards.map(({ cardId, quantity }) => renderCard(cardId, quantity))}</ul>
      ) : <p>No main deck cards.</p>}
      <h3>Action point cards</h3>
      {actionPoints.size ? (
        <ul aria-label="Action point cards">{[...actionPoints].map(([id, quantity]) => renderCard(id, quantity))}</ul>
      ) : <p>No action point cards.</p>}
    </div>
  );
}

export default function PreMatch({ viewerId }: { viewerId: string }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const [state, setState] = useState<PreMatchState>();
  const [decks, setDecks] = useState<SavedDeck[]>([]);
  const [deckError, setDeckError] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [connected, setConnected] = useState(socket.connected);
  const [inspection, setInspection] = useState<string>();
  const profiles = usePublicProfiles(state?.players.map((player) => player.id) ?? []);

  useEffect(() => {
    const controller = new AbortController();
    apiFetch("/decks", { signal: controller.signal })
      .then((response) => response.json())
      .then(({ decks }: { decks: SavedDeck[] }) => { if (!controller.signal.aborted) setDecks(decks); })
      .catch(() => { if (!controller.signal.aborted) setDeckError("Could not load your saved decks."); });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    let active = true;
    const receive = (next: PreMatchState) => {
      if (next.id !== id) return;
      if (next.cancelled) {
        navigate("/lobbies", { replace: true, state: { message: next.cancelled } });
        return;
      }
      setState(next);
    };
    const start = (match: ServerMatchState) => {
      if (match.id === id) navigate(`/match/${id}`, { replace: true });
    };
    const connect = () => {
      setConnected(true);
      setError("");
      socket.timeout(8000).emit("match:readyGet", { id }, (failure: Error | null, reply?: MatchReply) => {
        if (!active) return;
        if (failure || !reply) setError("The match server did not respond.");
        else if (reply.match) start(reply.match);
        else if (reply.preMatch) receive(reply.preMatch);
        else setError(reply.error ?? "Could not load the ready check.");
      });
    };
    const disconnect = () => {
      setConnected(false);
      setBusy(false);
      setError("Connection lost. Reconnecting to the ready check…");
    };
    socket.on("match:readyUpdated", receive);
    socket.on("match:updated", start);
    socket.on("connect", connect);
    socket.on("disconnect", disconnect);
    socket.on("connect_error", disconnect);
    if (socket.connected) connect();
    else socket.connect();
    return () => {
      active = false;
      socket.off("match:readyUpdated", receive);
      socket.off("match:updated", start);
      socket.off("connect", connect);
      socket.off("disconnect", disconnect);
      socket.off("connect_error", disconnect);
    };
  }, [id, navigate]);

  function send(event: "match:readySelect" | "match:readySet" | "match:readyLeave", payload = {}) {
    setBusy(true);
    setError("");
    socket.timeout(8000).emit(event, { id, ...payload }, (failure: Error | null, reply?: MatchReply) => {
      setBusy(false);
      if (failure || !reply?.ok) setError(reply?.error ?? "The match server did not respond.");
      else if (reply.match) navigate(`/match/${reply.match.id}`, { replace: true });
    });
  }

  const me = state?.players.find((player) => player.id === viewerId);
  const inspected = state?.players.find((player) => player.id === inspection);
  const options = [jjkBlueSukunaStarterDeck, ...decks];
  return (
    <main className="ready-screen">
      <header>
        <h1>Pre-match ready check</h1>
        <p>Inspect the selected decks. The match starts when both players confirm.</p>
      </header>
      {error && <p role="alert">{error}</p>}
      {!state && !error && <p role="status">Loading ready check…</p>}
      {state && me && (
        <>
          <div className="ready-players">
            {state.players.map((player) => {
              const profile = profiles[player.id];
              return (
              <section className="ready-player" key={player.id} aria-label={player.username}>
                {profile?.banner?.imageUrl && <img className="ready-banner" src={profile.banner.imageUrl} alt={`${player.username}'s banner`} />}
                <div className="ready-identity">
                  {profile?.avatar?.imageUrl
                    ? <img className="ready-avatar" src={profile.avatar.imageUrl} alt={`${player.username}'s avatar`} />
                    : <span className="ready-avatar" aria-hidden="true">{player.username.slice(0, 1).toUpperCase()}</span>}
                  <h2>{player.username}{player.id === viewerId ? " (you)" : ""}</h2>
                </div>
                <p>{player.deck?.name ?? "No deck selected"}</p>
                <p role="status" className={player.ready ? "ready-status" : undefined}>
                  {!player.connected ? "Disconnected" : player.ready ? "Ready" : "Not ready"}
                </p>
                <button type="button" disabled={!player.deck} aria-expanded={inspection === player.id}
                  onClick={() => setInspection(inspection === player.id ? undefined : player.id)}>
                  {inspection === player.id ? "Close deck" : "Inspect deck"}
                </button>
                {(profile?.board?.imageUrl || profile?.cardBack?.imageUrl) && (
                  <div className="ready-cosmetics">
                    {profile.board?.imageUrl && <figure><img src={profile.board.imageUrl} alt="" /><figcaption>Board art</figcaption></figure>}
                    {profile.cardBack?.imageUrl && <figure><img src={profile.cardBack.imageUrl} alt="" /><figcaption>Card back</figcaption></figure>}
                  </div>
                )}
              </section>
              );
            })}
          </div>
          <div className="ready-actions">
            <label>Selected deck
              <select value={me.deck?.id ?? ""} disabled={busy || !connected}
                onChange={(event) => send("match:readySelect", { deckId: event.target.value })}>
                <option value="" disabled>Select a deck</option>
                {me.deck && !options.some((deck) => deck.id === me.deck?.id) && <option value={me.deck.id}>{me.deck.name}</option>}
                {options.map((deck) => <option key={deck.id} value={deck.id}>{deck.name} · {getDeckStatus(deck)}</option>)}
              </select>
            </label>
            <button type="button" className={me.ready ? undefined : "btn-primary"} disabled={busy || !connected}
              onClick={() => send("match:readySet", { ready: !me.ready, revision: state.revision })}>
              {me.ready ? "Cancel ready" : "Confirm ready"}
            </button>
            <button type="button" disabled={busy || !connected} onClick={() => send("match:readyLeave")}>Leave ready check</button>
          </div>
          {deckError && <p role="alert">{deckError}</p>}
          {inspected?.deck && <section className="ready-inspection" aria-label="Deck inspection">
            <h2>{inspected.deck.name}</h2>
            <ReadyDeckContents deck={inspected.deck} />
          </section>}
        </>
      )}
      {!state && error && <Link to="/lobbies">Back to Play</Link>}
    </main>
  );
}

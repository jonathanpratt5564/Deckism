import { useEffect, useState } from "react";
import { apiFetch } from "../lib/api";
import { matchShareCode, matchSummaryText } from "../lib/matchShare";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import CardImage from "../components/CardImage";
import { cardsById } from "../../../shared/src/cards/index";
import {
  describeEnding,
  describePoints,
  fetchMatchSummary,
  formatDuration,
  modeLabel,
  type MatchDeck,
  type MatchSummary as Summary,
  type MatchSummaryPlayer,
} from "../lib/matchSummary";
import "./Account.css"; // same page frame as the profile pages
import "./MatchSummary.css";
const NOT_RECORDED = "Not recorded";
function PlayerAvatar({ player }: { player: MatchSummaryPlayer }) {
  const [broken, setBroken] = useState(false);
  return player.avatarUrl && !broken ? (
    <img
      className="summary-avatar"
      src={player.avatarUrl}
      alt=""
      onError={() => setBroken(true)}
    />
  ) : (
    <span className="summary-avatar fallback" aria-hidden="true">
      {player.username.charAt(0).toUpperCase()}
    </span>
  );
}
function PlayerPanel({
  player,
  onOpenProfile,
}: {
  player: MatchSummaryPlayer;
  onOpenProfile: (id: string) => void;
}) {
  const points = describePoints(player.ranked);
  const stats = player.stats;
  return (
    <section
      className={`summary-player ${player.result}`}
      aria-label={`${player.username}'s stats`}
    >
      <header className="summary-player-header">
        <PlayerAvatar player={player} />
        <div className="summary-player-name">
          {player.id ? (
            <button
              type="button"
              className="summary-profile-link"
              onClick={() => onOpenProfile(player.id!)}
            >
              {player.username}
            </button>
          ) : (
            <span>{player.username}</span>
          )}
          <span className={`match-result ${player.result}`}>
            {player.result === "win" ? "WINNER" : "DEFEATED"}
          </span>
        </div>
        {points && (
          <span
            className={
              "summary-points" +
              (player.ranked?.pointsChange
                ? player.ranked.pointsChange >= 0
                  ? " up"
                  : " down"
                : "")
            }
          >
            {points}
          </span>
        )}
      </header>
      {stats ? (
        <dl className="summary-stats">
          <div>
            <dt>CARDS PLAYED</dt>
            <dd>{stats.cardsPlayed}</dd>
          </div>
          <div>
            <dt>ATTACKS</dt>
            <dd>{stats.attacks}</dd>
          </div>
          <div>
            <dt>ABILITIES USED</dt>
            <dd>{stats.abilitiesUsed}</dd>
          </div>
          <div>
            <dt>LIFE LEFT</dt>
            <dd>{stats.lifeLeft ?? "—"}</dd>
          </div>
          <div>
            <dt>CARDS ON FIELD</dt>
            <dd>{stats.cardsOnField ?? "—"}</dd>
          </div>
        </dl>
      ) : (
        <p className="summary-missing">
          Stats weren't recorded for this match.
        </p>
      )}
    </section>
  );
}
function DeckList({ owner, deck }: { owner: string; deck: MatchDeck | null }) {
  if (!deck) {
    return (
      <section className="summary-deck" aria-label={`${owner}'s deck`}>
        <h3>{owner.toUpperCase()}'S DECK</h3>
        <p className="summary-missing">
          This deck wasn't recorded for this match.
        </p>
      </section>
    );
  }
  const total = deck.cards.reduce((sum, entry) => sum + entry.quantity, 0);
  const lookup = (cardId: string) =>
    cardsById[cardId] ?? { name: cardId, imageUrl: "" };
  return (
    <section className="summary-deck" aria-label={`${owner}'s deck`}>
      <h3>
        {owner.toUpperCase()}'S DECK{" "}
        <span className="summary-deck-name">
          {deck.name} · {total} cards
        </span>
      </h3>
      <ul className="summary-deck-cards">
        {deck.cards.map((entry) => {
          const card = lookup(entry.cardId);
          return (
            <li key={entry.cardId} title={`${card.name} ×${entry.quantity}`}>
              <CardImage card={card} />
              <span
                className="summary-copies"
                aria-label={`${entry.quantity} copies`}
              >
                ×{entry.quantity}
              </span>
            </li>
          );
        })}
      </ul>
      {deck.apCardIds.length > 0 && (
        <>
          <h4>AP CARDS</h4>
          <ul className="summary-deck-cards ap">
            {deck.apCardIds.map((cardId, index) => (
              <li key={`${cardId}-${index}`}>
                <CardImage card={lookup(cardId)} />
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
// The full summary of one finished match: who won and how, how long it took,
// both players' stats, and both decks. Opened from a match history list.
export default function MatchSummary({ viewerId }: { viewerId?: string }) {
  const { matchId = "" } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const backTo =
    (location.state as { from?: string } | null)?.from ?? "/account";
  // Remember which match the loaded data belongs to, so switching matches shows "Loading" again.
  const [loaded, setLoaded] = useState<{
    id: string;
    summary?: Summary;
    error?: string;
  } | null>(null);
  const [matchLog, setMatchLog] = useState<string[]>([]);
  const [shareStatus, setShareStatus] = useState("");
  useEffect(() => {
    let isCurrent = true;
    setMatchLog([]);
    fetchMatchSummary(matchId)
      .then((summary) => {
        if (isCurrent) setLoaded({ id: matchId, summary });
      })
      .catch((error: unknown) => {
        if (isCurrent) {
          setLoaded({
            id: matchId,
            error:
              error instanceof Error
                ? error.message
                : "Could not load this match.",
          });
        }
      });
    return () => {
      isCurrent = false;
    };
  }, [matchId]);
  useEffect(() => {
    let current = true;
    apiFetch(`/matches/${encodeURIComponent(matchId)}/replay`)
      .then((response) => response.ok ? response.json() : null)
      .then((replay) => { if (current && replay) setMatchLog((replay.logEntries ?? replay.entries ?? []).map((entry: { message?: string; text: string }) => entry.message ?? entry.text)); })
      .catch(() => {});
    return () => { current = false; };
  }, [matchId]);
  const current = loaded?.id === matchId ? loaded : null;
  const summary = current?.summary;
  const backButton = (
    <button
      className="summary-back"
      type="button"
      onClick={() => navigate(backTo)}
    >
      BACK TO MATCH HISTORY
    </button>
  );
  if (current?.error) {
    return (
      <main className="account-screen">
        <div className="account-content">
          <section className="summary-error" role="alert">
            <h1>MATCH UNAVAILABLE</h1>
            <p>{current.error}</p>
            {backButton}
          </section>
        </div>
      </main>
    );
  }
  if (!summary) {
    return (
      <main className="account-screen">
        <div className="account-content">
          <p className="summary-loading">Loading match summary...</p>
        </div>
      </main>
    );
  }
  const [winner, loser] = summary.players;
  const viewer = summary.players.find(
    (player) => player.id && player.id === viewerId,
  );
  const headline = viewer
    ? viewer.result === "win"
      ? "YOU WON"
      : "YOU LOST"
    : `${winner.username.toUpperCase()} WON`;
  const openProfile = (id: string) => navigate(`/players/${id}`);
  const shareCode = matchShareCode(matchId);
  const copy = async (text: string, label: string) => {
    try { await navigator.clipboard.writeText(text); setShareStatus(`${label} copied.`); }
    catch { setShareStatus("Copy is unavailable in this browser."); }
  };
  return (
    <main className="account-screen">
      <div className="account-content match-summary">
        {backButton}
        <div className="summary-share-actions"><button type="button" onClick={() => navigate(`/replay/${matchId}`)}>View replay</button><button type="button" onClick={() => void copy(`${window.location.origin}/matches/${matchId}`, "Match link")}>Copy match link</button><button type="button" onClick={() => void copy(shareCode, "Match code")}>Copy match code</button><span role="status">{shareStatus}</span></div>
        <section className="summary-match-log" aria-label="Match log"><h2>Match Log</h2><p><strong>Summary:</strong> {matchSummaryText(matchLog)}</p>{matchLog.length ? <ol>{matchLog.map((entry, i) => <li key={i}>{entry}</li>)}</ol> : <p>Match log is unavailable.</p>}</section>
        <section className="summary-outcome" aria-labelledby="summary-title">
          <span className="summary-kicker">MATCH SUMMARY</span>
          <h1 id="summary-title" className={viewer ? viewer.result : "win"}>
            {headline}
          </h1>
          <p className="summary-ending">
            {describeEnding(summary.reason, winner.username, loser.username)}
          </p>
          <dl className="summary-facts">
            <div>
              <dt>MODE</dt>
              <dd>{modeLabel(summary.matchType)}</dd>
            </div>
            <div>
              <dt>PLAYED</dt>
              <dd>
                {summary.completedAt
                  ? new Date(summary.completedAt).toLocaleString([], {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })
                  : NOT_RECORDED}
              </dd>
            </div>
            <div>
              <dt>LENGTH</dt>
              <dd>
                {summary.durationSeconds !== null
                  ? formatDuration(summary.durationSeconds)
                  : NOT_RECORDED}
              </dd>
            </div>
            <div>
              <dt>TURNS</dt>
              <dd>{summary.turnCount ?? NOT_RECORDED}</dd>
            </div>
          </dl>
        </section>
        <div className="summary-players">
          <PlayerPanel player={winner} onOpenProfile={openProfile} />
          <PlayerPanel player={loser} onOpenProfile={openProfile} />
        </div>
        <section className="summary-decks" aria-label="Decks">
          <h2>DECKS</h2>
          <DeckList owner={winner.username} deck={winner.deck} />
          <DeckList owner={loser.username} deck={loser.deck} />
        </section>
      </div>
    </main>
  );
}

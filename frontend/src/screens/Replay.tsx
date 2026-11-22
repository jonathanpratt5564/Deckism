import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { MatchBoard } from "../game/MatchBoard";
import type { MatchView } from "../game/matchView";
import { apiFetch } from "../lib/api";
import { matchShareCode, matchSummaryText } from "../lib/matchShare";
import "./Replay.css";

type SnapshotSide = {
  name: string; hand: []; handCount: number; deckCount: number; lifeCount: number;
  frontLine: MatchView["you"]["frontLine"]; energyLine: MatchView["you"]["energyLine"];
  energyActive: number; energyTotal: number; ap: MatchView["you"]["ap"];
  sideline: { instanceId: string; cardId: string }[]; sidelineCount: number; removalCount: number;
};
type ReplaySnapshot = Omit<MatchView, "you" | "opponent" | "engineState"> & { you: SnapshotSide; opponent: SnapshotSide };
type ReplayData = { id: string; initial: ReplaySnapshot; entries: { text: string; snapshot: ReplaySnapshot }[] };

function visibleSnapshot(snapshot: ReplaySnapshot, viewer: string): MatchView {
  const reverse = viewer === "opponent";
  return {
    ...snapshot,
    yourTurn: false,
    you: reverse ? snapshot.opponent : snapshot.you,
    opponent: reverse ? snapshot.you : snapshot.opponent,
    log: [],
    abilitiesUsed: [],
  };
}

export default function Replay() {
  const { matchId = "" } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState<ReplayData | null>(null);
  const [error, setError] = useState("");
  const [index, setIndex] = useState(0);
  const [viewer, setViewer] = useState("you");
  const [shareStatus, setShareStatus] = useState("");

  useEffect(() => {
    let current = true;
    setData(null); setIndex(0); setError("");
    apiFetch(`/matches/${encodeURIComponent(matchId)}/replay`)
      .then((response) => {
        if (!response.ok) throw new Error("Replay unavailable.");
        return response.json() as Promise<ReplayData>;
      })
      .then((replay) => { if (current) setData(replay); })
      .catch((reason: unknown) => { if (current) setError(reason instanceof Error ? reason.message : "Could not load replay."); });
    return () => { current = false; };
  }, [matchId]);

  const entries = data?.entries ?? [];
  const snapshot = useMemo(() => index === 0 ? data?.initial : entries[index - 1]?.snapshot, [data, entries, index]);
  const log = useMemo(() => entries.slice(0, index).map((entry) => entry.text), [entries, index]);
  const summary = matchSummaryText(entries.map((entry) => entry.text));
  const view = snapshot ? { ...visibleSnapshot(snapshot, viewer), log } : null;
  const copy = async (text: string, success: string) => {
    try { await navigator.clipboard.writeText(text); setShareStatus(success); }
    catch { setShareStatus("Copy is unavailable in this browser."); }
  };

  if (error) return <main className="replay-screen"><p role="alert">{error}</p><button onClick={() => navigate(-1)}>Back</button></main>;
  if (!data || !view) return <main className="replay-screen"><p>Loading replay...</p></main>;
  const players = [data.initial.you.name, data.initial.opponent.name];
  const shareCode = matchShareCode(matchId);
  const boardView = { ...view, you: { ...view.you, hand: [] }, opponent: { ...view.opponent, hand: [] } };

  return <main className="replay-screen">
    <header className="replay-header"><div><h1>Match Replay</h1><p>{players.join(" vs ")}</p></div>
      <div className="replay-share"><button onClick={() => void copy(`${location.origin}/replay/${matchId}`, "Replay link copied.")}>Copy replay link</button><button onClick={() => void copy(shareCode, "Replay code copied.")}>Copy replay code</button></div>
    </header>
    <div className="replay-toolbar">
      <label>View as <select value={viewer} onChange={(event) => setViewer(event.target.value)}><option value="you">{players[0]}</option><option value="opponent">{players[1]}</option></select></label>
      <div className="replay-navigation">
        <button aria-label="Beginning" onClick={() => setIndex(0)} disabled={index === 0}>|◀</button>
        <button aria-label="Previous action" onClick={() => setIndex((current) => Math.max(0, current - 1))} disabled={index === 0}>◀</button>
        <span>Action {index} of {entries.length}</span>
        <button aria-label="Next action" onClick={() => setIndex((current) => Math.min(entries.length, current + 1))} disabled={index === entries.length}>▶</button>
        <button aria-label="End" onClick={() => setIndex(entries.length)} disabled={index === entries.length}>▶|</button>
      </div>
      <button onClick={() => navigate(`/matches/${matchId}`)}>Match summary</button>
    </div>
    <p className="replay-summary"><strong>Match summary:</strong> {summary}</p>
    <MatchBoard view={boardView} legal={{ plays: [], moves: [], abilities: [], attacks: [] }} canAct={false} onAction={() => {}} onConcede={() => {}} completed readOnly summary={summary} />
    <div className="replay-code" aria-label="Replay code">Replay code: <code>{shareCode}</code> · {shareStatus}</div>
    <ol className="replay-log" aria-label="Replay timeline">{entries.map((entry, i) => <li key={i} aria-current={index === i + 1 ? "step" : undefined}><button onClick={() => setIndex(i + 1)}>Turn {entry.snapshot.turn}: {entry.text.replace(/^Turn\s+\d+\s*-\s*/, "")}</button></li>)}</ol>
  </main>;
}

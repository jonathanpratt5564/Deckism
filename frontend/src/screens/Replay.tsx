import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { MatchBoard } from "../game/MatchBoard";
import type { MatchView } from "../game/matchView";
import { fetchMatchReplay } from "../lib/matchSummary";
import "./Match.css";

export default function Replay() {
  const { matchId = "" } = useParams();
  const navigate = useNavigate();
  const [replay, setReplay] = useState<Awaited<ReturnType<typeof fetchMatchReplay>> | null>(null);
  const [error, setError] = useState("");
  const [index, setIndex] = useState(-1);
  useEffect(() => {
    let current = true;
    fetchMatchReplay(matchId).then((value) => { if (current) setReplay(value); })
      .catch((reason: unknown) => { if (current) setError(reason instanceof Error ? reason.message : "Could not load replay."); });
    return () => { current = false; };
  }, [matchId]);

  const timeline = useMemo(() => {
    if (!replay) return [];
    const entries = replay.logEntries;
    const groups: { turn: number; indexes: number[] }[] = [];
    entries.forEach((entry, i) => {
      let group = groups[groups.length - 1];
      if (!group || group.turn !== entry.turn) groups.push(group = { turn: entry.turn, indexes: [] });
      group.indexes.push(i);
    });
    return groups;
  }, [replay]);

  if (!replay) return <main className="match replay-loading"><p>{error || "Loading replay..."}</p><button className="mbtn" onClick={() => navigate(-1)}>Exit Replay</button></main>;
  const view = (index < 0 ? replay.initial : replay.logEntries[index].snapshot) as MatchView;
  const log = replay.logEntries.map((entry) => entry.message);
  const selectedView = { ...view, log };
  return <main className="replay-screen">
    <MatchBoard key={matchId} view={selectedView} legal={{ plays: [], moves: [], abilities: [], attacks: [] }} canAct={false} completed replay onConcede={() => navigate(-1)} onAction={() => undefined} onReplayLogSelect={(logIndex) => setIndex(logIndex - 1)} />
    <nav className="replay-timeline" aria-label="Replay timeline">
      <button type="button" className={index < 0 ? "active replay-start" : "replay-start"} onClick={() => setIndex(-1)} aria-label="Beginning of match">●</button>
      <span className="replay-turn-label">Start</span>
      {timeline.map((group) => <div className="replay-turn-group" key={group.turn} aria-label={`Turn ${group.turn}`}>
        <span>TURN {group.turn}</span>
        {group.indexes.map((i) => <button key={i} type="button" className={index === i ? "active" : ""} aria-label={`Turn ${group.turn}, action ${i + 1}`} aria-pressed={index === i} onClick={() => setIndex(i)} title={replay.logEntries[i].text} />)}
      </div>)}
    </nav>
  </main>;
}

import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  describePoints,
  modeLabel,
  type MatchHistoryItem,
} from "../lib/matchSummary";
import "./MatchHistory.css";
export type { MatchHistoryItem } from "../lib/matchSummary";
// How many matches show before "Show more".
const COLLAPSED_COUNT = 3;

function OpponentAvatar({ url, name }: { url: string; name: string }) {
  const [broken, setBroken] = useState(false);
  return url && !broken ? (
    <img
      className="match-avatar"
      src={url}
      alt=""
      onError={() => setBroken(true)}
    />
  ) : (
    <span className="match-avatar fallback" aria-hidden="true">
      {name.charAt(0).toUpperCase()}
    </span>
  );
}

export default function MatchHistory({
  matches,
  emptyText = "No completed matches yet.",
}: {
  matches: MatchHistoryItem[];
  emptyText?: string;
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const [showAll, setShowAll] = useState(false);
  if (matches.length === 0) {
    return <p className="match-history-empty">{emptyText}</p>;
  }
  return (
    <>
      <ol className="match-history-list">
        {matches
          .slice(0, showAll ? undefined : COLLAPSED_COUNT)
          .map((match) => {
            const points = describePoints(match.ranked);
            return (
              <li key={match.id} className="match-history-item">
                <div className="match-history-row">
                  <span className={`match-result ${match.result}`}>
                    {match.result}
                  </span>
                  <span className="match-opponent">
                    <OpponentAvatar
                      url={match.opponent.avatarUrl}
                      name={match.opponent.username}
                    />
                    <span className="match-opponent-name">
                      VS {match.opponent.username}
                    </span>
                  </span>
                  <span className="match-mode">
                    {modeLabel(match.matchType)}
                  </span>
                  {points && (
                    <span
                      className={
                        "match-row-points" +
                        (match.ranked?.pointsChange
                          ? match.ranked.pointsChange >= 0
                            ? " up"
                            : " down"
                          : "")
                      }
                    >
                      {points}
                    </span>
                  )}
                  <time dateTime={match.playedAt}>
                    {new Date(match.playedAt).toLocaleDateString()}
                  </time>
                  <span className="match-chevron" aria-hidden="true" />
                  <button type="button" className="match-replay-button" onClick={() => navigate(`/matches/${match.id}/replay`, { state: { from: location.pathname } })}>Watch Replay</button>
                  <button type="button" className="match-history-summary" onClick={() => navigate(`/matches/${match.id}`, { state: { from: location.pathname } })}>Summary</button>
                </div>
              </li>
            );
          })}
      </ol>
      {matches.length > COLLAPSED_COUNT && (
        <button
          className="match-history-toggle"
          type="button"
          onClick={() => setShowAll((current) => !current)}
        >
          {showAll ? "SHOW LESS" : "SHOW MORE"}
        </button>
      )}
    </>
  );
}

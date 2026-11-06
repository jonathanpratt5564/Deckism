import { useState } from "react";
import { useNavigate } from "react-router-dom";
import "./MatchHistory.css";
// One finished match, as sent by GET /profile/match-history.
export type MatchHistoryItem = {
  id: string;
  result: "win" | "loss";
  matchType: string; // "casual" | "ranked" | "private" | "tournament"
  reason: string | null; // how the match ended, e.g. "life" or "resigned"
  playedAt: string;
  opponent: {
    id: string | null; // null when their account no longer exists
    username: string;
    avatarUrl: string;
  };
  yourDeck: string | null;
  ranked: { placement: boolean; pointsChange: number | null } | null;
};
const MODE_LABELS: Record<string, string> = {
  casual: "Casual",
  ranked: "Ranked",
  private: "Private lobby",
  tournament: "Tournament",
};
// How many matches show before "Show more".
const COLLAPSED_COUNT = 3;
// A sentence about how the match ended, from your side.
function describeEnding(match: MatchHistoryItem) {
  const won = match.result === "win";
  const opponent = match.opponent.username;
  switch (match.reason) {
    case "life":
      return won
        ? `You brought ${opponent}'s life to 0.`
        : "Your life reached 0.";
    case "resigned":
      return won ? `${opponent} resigned.` : "You resigned.";
    case "disconnect_timeout":
      return won
        ? `${opponent} disconnected and didn't come back.`
        : "You disconnected and didn't come back in time.";
    case "play_timeout":
      return won ? `${opponent} ran out of time.` : "You ran out of time.";
    default:
      return won ? "You won." : "You lost.";
  }
}
function describePoints(ranked: MatchHistoryItem["ranked"]) {
  if (!ranked) return null;
  if (ranked.placement || ranked.pointsChange === null)
    return "Placement match";
  return `${ranked.pointsChange >= 0 ? "+" : "−"}${Math.abs(ranked.pointsChange)} RP`;
}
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
// The match history on the profile page. Each match opens into a summary,
// and doubles as the "recent opponents" list: every summary links to the
// opponent's public profile.
export default function MatchHistory({
  matches,
}: {
  matches: MatchHistoryItem[];
}) {
  const navigate = useNavigate();
  const [showAll, setShowAll] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  if (matches.length === 0) {
    return <p className="match-history-empty">No completed matches yet.</p>;
  }
  return (
    <>
      <ol className="match-history-list">
        {matches
          .slice(0, showAll ? undefined : COLLAPSED_COUNT)
          .map((match) => {
            const isOpen = openId === match.id;
            const summaryId = `match-summary-${match.id}`;
            const points = describePoints(match.ranked);
            return (
              <li
                key={match.id}
                className={"match-history-item" + (isOpen ? " open" : "")}
              >
                <button
                  className="match-history-row"
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={summaryId}
                  onClick={() => setOpenId(isOpen ? null : match.id)}
                >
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
                    {MODE_LABELS[match.matchType] ?? match.matchType}
                  </span>
                  <time dateTime={match.playedAt}>
                    {new Date(match.playedAt).toLocaleDateString()}
                  </time>
                  <span className="match-chevron" aria-hidden="true" />
                </button>
                {isOpen && (
                  <div id={summaryId} className="match-summary">
                    <p className={`match-summary-ending ${match.result}`}>
                      {describeEnding(match)}
                    </p>
                    <dl className="match-summary-details">
                      <div>
                        <dt>MODE</dt>
                        <dd>
                          {MODE_LABELS[match.matchType] ?? match.matchType}
                        </dd>
                      </div>
                      <div>
                        <dt>YOUR DECK</dt>
                        <dd>{match.yourDeck ?? "Deleted or starter deck"}</dd>
                      </div>
                      <div>
                        <dt>PLAYED</dt>
                        <dd>
                          {new Date(match.playedAt).toLocaleString([], {
                            dateStyle: "medium",
                            timeStyle: "short",
                          })}
                        </dd>
                      </div>
                      {points && (
                        <div>
                          <dt>RANKED POINTS</dt>
                          <dd
                            className={
                              "match-points" +
                              (match.ranked?.pointsChange
                                ? match.ranked.pointsChange >= 0
                                  ? " up"
                                  : " down"
                                : "")
                            }
                          >
                            {points}
                          </dd>
                        </div>
                      )}
                    </dl>
                    {match.opponent.id ? (
                      <button
                        className="match-profile-button"
                        type="button"
                        aria-label={`View ${match.opponent.username}'s profile`}
                        onClick={() =>
                          navigate(`/players/${match.opponent.id}`)
                        }
                      >
                        VIEW PROFILE
                      </button>
                    ) : (
                      <p className="match-summary-note">
                        This player's account no longer exists.
                      </p>
                    )}
                  </div>
                )}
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

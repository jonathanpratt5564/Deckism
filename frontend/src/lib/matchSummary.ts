import { apiFetch } from "./api";
// Shared by the match history list, the match summary page, and Recent Opponents.
export const MODE_LABELS: Record<string, string> = {
  casual: "Casual",
  ranked: "Ranked",
  private: "Private lobby",
  tournament: "Tournament",
};
export function modeLabel(matchType: string) {
  return MODE_LABELS[matchType] ?? matchType;
}
// One finished match in a match history list (yours or another player's).
// `result` is from the point of view of the player whose history it is.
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
  ranked: RankedChange | null;
};
export type RankedChange = { placement: boolean; pointsChange: number | null };
// A copy of a deck as it was in the match.
export type MatchDeck = {
  id: string | null;
  name: string;
  cards: { cardId: string; quantity: number }[];
  apCardIds: string[];
};
export type MatchPlayerStats = {
  cardsPlayed: number;
  attacks: number;
  abilitiesUsed: number;
  lifeLeft: number | null;
  cardsOnField: number | null;
};
export type MatchSummaryPlayer = {
  id: string | null;
  username: string;
  avatarUrl: string;
  result: "win" | "loss";
  deck: MatchDeck | null; // null for matches saved before decks were recorded
  stats: MatchPlayerStats | null;
  ranked: RankedChange | null;
};
// Everything GET /matches/:id/summary sends.
export type MatchSummary = {
  id: string;
  matchType: string;
  reason: string | null;
  startedAt: string | null;
  completedAt: string | null;
  durationSeconds: number | null;
  turnCount: number | null;
  viewerPlayed: boolean;
  players: [MatchSummaryPlayer, MatchSummaryPlayer]; // winner first
};
export async function fetchMatchSummary(
  matchId: string,
): Promise<MatchSummary> {
  const response = await apiFetch(
    `/matches/${encodeURIComponent(matchId)}/summary`,
  );
  return response.json();
}
export async function fetchMatchReplay(matchId: string): Promise<import("../game/matchView").MatchViewReplay> {
  const response = await apiFetch(`/matches/${encodeURIComponent(matchId)}/replay`);
  return response.json();
}
// How the match ended, in a neutral sentence: "Gojo's life reached 0."
export function describeEnding(
  reason: string | null,
  winner: string,
  loser: string,
) {
  switch (reason) {
    case "life":
      return `${loser}'s life reached 0.`;
    case "resigned":
      return `${loser} conceded.`;
    case "disconnect_timeout":
      return `${loser} disconnected and didn't come back.`;
    case "play_timeout":
      return `${loser} ran out of time.`;
    default:
      return `${winner} won.`;
  }
}
// "+18 RP", "−12 RP", or "Placement match". null for non-ranked matches.
export function describePoints(ranked: RankedChange | null) {
  if (!ranked) return null;
  if (ranked.placement || ranked.pointsChange === null)
    return "Placement match";
  return `${ranked.pointsChange >= 0 ? "+" : "−"}${Math.abs(ranked.pointsChange)} RP`;
}
// 750 -> "12m 30s"
export function formatDuration(seconds: number) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = seconds % 60;
  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m ${rest}s`;
  return `${rest}s`;
}
// Recent opponents: one entry per player, newest match first.
export function recentOpponents(matches: MatchHistoryItem[]) {
  const seen = new Set<string>();
  const opponents: {
    id: string;
    username: string;
    avatarUrl: string;
    lastPlayedAt: string;
    lastResult: "win" | "loss";
  }[] = [];
  const newestFirst = [...matches].sort(
    (a, b) => Date.parse(b.playedAt) - Date.parse(a.playedAt),
  );
  for (const match of newestFirst) {
    // A deleted account has no profile to open, so it's left out.
    if (!match.opponent.id || seen.has(match.opponent.id)) continue;
    seen.add(match.opponent.id);
    opponents.push({
      id: match.opponent.id,
      username: match.opponent.username,
      avatarUrl: match.opponent.avatarUrl,
      lastPlayedAt: match.playedAt,
      lastResult: match.result,
    });
  }
  return opponents;
}

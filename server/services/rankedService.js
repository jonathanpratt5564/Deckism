import { getRankTier } from "../../shared/src/rankTiers.ts";

export const INITIAL_HIDDEN_MMR = 1000;
export const HIDDEN_MMR_K_FACTOR = 25;
export const DISPLAYED_POINTS_SCALE = 40;

export function expectedWinProbability(playerRating, opponentRating) {
  return 1 / (1 + 10 ** ((opponentRating - playerRating) / 400));
}

async function getTop100PlayerIds(database) {
  // Sort by visible points, then hidden MMR, so ties have a stable competitive order.
  const { data, error } = await database
    .from("profiles")
    .select("id")
    .gte("ranked_games_played", 5)
    .gt("ranked_points", 0)
    .order("ranked_points", { ascending: false })
    .order("hidden_mmr", { ascending: false })
    .order("id", { ascending: true })
    .limit(100);
  if (error) {
    console.error("Could not load the ranked Top 100:", error.message);
    return null;
  }
  return new Set((data ?? []).map((profile) => profile.id));
}

// One authoritative database function updates both players and records the match
// so retries cannot apply the same ranked result twice.
export async function applyRankedMatchResult(database, { matchId, winnerId, loserId, resultReason = "life" }) {
  if (!matchId || !winnerId || !loserId || winnerId === loserId) {
    throw new Error("A ranked result requires a match and two different players.");
  }

  const { data, error } = await database.rpc(resultReason && resultReason !== "life"
    ? "apply_ranked_match_result_with_reason"
    : "apply_ranked_match_result", {
    p_match_id: matchId,
    p_winner_id: winnerId,
    p_loser_id: loserId,
    ...(resultReason && resultReason !== "life" ? { p_result_reason: resultReason } : {}),
  });
  if (error) throw new Error(`Could not update ranked ratings: ${error.message}`);
  if (!Array.isArray(data) || data.length !== 2) {
    throw new Error("The ranked result did not return both players.");
  }
  const top100Ids = await getTop100PlayerIds(database);
  return new Map(data.map((row) => {
    const isRanked = row.games_played >= 5;
    const rank = isRanked ? getRankTier(row.ranked_points) : null;
    const previousRank = isRanked && row.games_played > 5
      ? getRankTier(row.ranked_points - row.points_change)
      : null;
    const rankChange = previousRank && rank && previousRank.tier !== rank.tier
      ? {
          direction: rank.tier > previousRank.tier ? "promotion" : "demotion",
          previousTier: previousRank.tier,
          previousTierName: previousRank.name,
          previousTierImageUrl: database.storage.from("rank").getPublicUrl(previousRank.image).data?.publicUrl ?? "",
          tier: rank.tier,
          tierName: rank.name,
          tierImageUrl: database.storage.from("rank").getPublicUrl(rank.image).data?.publicUrl ?? "",
        }
      : null;
    const { data: image } = database.storage
      .from("rank")
      .getPublicUrl(rank?.image ?? "unranked.svg");
    return [row.player_id, {
      // Hide placement gains; the fifth game reveals the final rating and tier only.
      displayedPointsChange: row.games_played <= 5 ? null : row.points_change,
      displayedPoints: row.games_played < 5 ? null : row.ranked_points,
      gamesPlayed: row.games_played,
      placementGamesRemaining: Math.max(0, 5 - row.games_played),
      isRanked,
      tier: rank?.tier ?? null,
      tierName: rank?.name ?? null,
      tierImageUrl: image?.publicUrl ?? "",
      rankChange,
      top100: top100Ids?.has(row.player_id) ?? false,
    }];
  }));
}

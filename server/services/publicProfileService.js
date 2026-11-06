// Public view of any player's profile: what other players are allowed to see.
// Used by the public profile page and by the match board (to show both players' cosmetics).
// The database client is passed in so tests can use a fake one.
import { getRankTier } from "../../shared/src/rankTiers.ts";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Profile column for each equipped cosmetic, and the name it's sent under.
const EQUIPPED_SLOTS = [
  ["avatar", "avatar_id"],
  ["banner", "banner_id"],
  ["board", "board_id"],
  ["cardBack", "card_back_id"],
];

function httpError(message, status) {
  const error = new Error(message);
  error.status = status;
  return error;
}

export function createPublicProfileService(database) {
  // Turn a storage path like "cosmetics/avatars/rin.png" into a URL the browser can load.
  function imageUrl(path) {
    const storagePath = (path ?? "").replace(/^cosmetics\//, "");
    if (!storagePath) return "";
    const { data } = database.storage
      .from("cosmetics")
      .getPublicUrl(storagePath);
    return data?.publicUrl ?? "";
  }

  return {
    async getRankedLeaderboard() {
      // Keep the leaderboard ordering and eligibility aligned with the Top 100 badge.
      const { data: players, error } = await database
        .from("profiles")
        .select("id, username, ranked_points, ranked_games_played, hidden_mmr")
        .gte("ranked_games_played", 5)
        .gt("ranked_points", 0)
        .order("ranked_points", { ascending: false })
        .order("hidden_mmr", { ascending: false })
        .order("id", { ascending: true })
        .limit(100);
      if (error) throw new Error(`Could not load ranked leaderboard: ${error.message}`);

      return (players ?? []).map((player, index) => {
        const rank = getRankTier(player.ranked_points ?? 0);
        const { data: image } = database.storage
          .from("rank")
          .getPublicUrl(rank.image);
        return {
          place: index + 1,
          id: player.id,
          username: player.username,
          rankedPoints: player.ranked_points ?? 0,
          tier: rank.tier,
          tierName: rank.name,
          tierImageUrl: image?.publicUrl ?? "",
        };
      });
    },

    // Only public fields are returned: never email or anything account-related.
    async getPublicProfile(userId) {
      if (typeof userId !== "string" || !UUID_PATTERN.test(userId)) {
        throw httpError("Invalid player ID.", 400);
      }

      const { data: profile, error: profileError } = await database
        .from("profiles")
        .select(
          [
            "id",
            "username",
            "description",
            "ranked_points",
            "ranked_games_played",
            ...EQUIPPED_SLOTS.map(([, column]) => column),
          ].join(", "),
        )
        .eq("id", userId)
        .maybeSingle();
      if (profileError)
        throw new Error(`Could not load profile: ${profileError.message}`);
      if (!profile) throw httpError("Player not found.", 404);

      // Look up all equipped cosmetics in one query.
      const equippedIds = EQUIPPED_SLOTS.map(
        ([, column]) => profile[column],
      ).filter(Boolean);
      let cosmetics = [];
      if (equippedIds.length > 0) {
        const { data, error } = await database
          .from("cosmetics")
          .select("id, name, type, rarity, image_path")
          .in("id", equippedIds);
        if (error)
          throw new Error(`Could not load cosmetics: ${error.message}`);
        cosmetics = data ?? [];
      }

      const equipped = Object.fromEntries(
        EQUIPPED_SLOTS.map(([name, column]) => {
          const row = cosmetics.find(
            (cosmetic) => cosmetic.id === profile[column],
          );
          return [
            name,
            row
              ? {
                  id: row.id,
                  name: row.name,
                  rarity: row.rarity ?? "common",
                  imageUrl: imageUrl(row.image_path),
                }
              : null,
          ];
        }),
      );

      const rank = profile.ranked_games_played >= 5
        ? getRankTier(profile.ranked_points ?? 0)
        : null;
      const { data: rankImage } = database.storage
        .from("rank")
        .getPublicUrl(rank?.image ?? "unranked.svg");

      return {
        id: profile.id,
        username: profile.username,
        description: profile.description ?? "",
        rankedPoints: profile.ranked_games_played >= 5 ? (profile.ranked_points ?? 0) : null,
        rank: {
          tier: rank?.tier ?? null,
          name: rank?.name ?? null,
          imageUrl: rankImage?.publicUrl ?? "",
          gamesPlayed: profile.ranked_games_played ?? 0,
          placementGamesRemaining: Math.max(0, 5 - (profile.ranked_games_played ?? 0)),
        },
        ...equipped,
      };
    },
  };
}

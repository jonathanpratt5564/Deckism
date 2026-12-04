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

export function createPublicProfileService(
  database,
  { isOnline = () => false } = {},
) {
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
    async getRankedLeaderboard(userId, input = {}) {
      const offset = Number(input.offset ?? 0);
      const limit = Number(input.limit ?? 25);
      if (!Number.isInteger(offset) || offset < 0 || !Number.isInteger(limit) || limit < 1 || limit > 100) {
        throw httpError("offset must be at least 0 and limit must be between 1 and 100.", 400);
      }
      // Load the ranked population once so a player's exact position and nearby
      // rows use the same tie-breakers as every paged result.
      const { data: players, error } = await database
        .from("profiles")
        .select("id, username, ranked_points, ranked_games_played, hidden_mmr")
        .gte("ranked_games_played", 5)
        .gt("ranked_points", 0)
        .order("ranked_points", { ascending: false })
        .order("hidden_mmr", { ascending: false })
        .order("id", { ascending: true })
        .limit(1000);
      if (error)
        throw new Error(`Could not load ranked leaderboard: ${error.message}`);

      const ranked = (players ?? []).map((player, index) => {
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
      const viewerIndex = ranked.findIndex((player) => player.id === userId);
      const viewer = viewerIndex === -1 ? null : {
        ...ranked[viewerIndex],
        nearby: ranked.slice(Math.max(0, viewerIndex - 2), viewerIndex + 3),
      };
      return { players: ranked.slice(offset, offset + limit), total: ranked.length, viewer };
    },

    async searchPlayers(query) {
      const term = typeof query === "string" ? query.trim() : "";
      if (term.length < 2) return [];
      const { data, error } = await database
        .from("profiles")
        .select("id, username, avatar_id, is_public")
        .ilike("username", `%${term}%`)
        .order("username", { ascending: true })
        .limit(20);
      if (error) throw new Error(`Could not search players: ${error.message}`);

      const rows = data ?? [];
      const avatarIds = rows.map((row) => row.avatar_id).filter(Boolean);
      const { data: cosmetics, error: cosmeticsError } =
        avatarIds.length === 0
          ? { data: [], error: null }
          : await database
              .from("cosmetics")
              .select("id, name, rarity, image_path")
              .in("id", avatarIds);
      if (cosmeticsError)
        throw new Error(
          `Could not load player avatars: ${cosmeticsError.message}`,
        );
      return rows.map((row) => {
        const isPrivate = !row.is_public;
        const avatar = (cosmetics ?? []).find(
          (cosmetic) => cosmetic.id === row.avatar_id,
        );
        return {
          id: row.id,
          username: row.username,
          isPrivate,
          online: isPrivate ? null : isOnline(row.id),
          avatar: avatar
            ? {
                id: avatar.id,
                name: avatar.name,
                rarity: avatar.rarity ?? "common",
                imageUrl: imageUrl(avatar.image_path),
              }
            : null,
        };
      });
    },

    // Only public fields are returned: never email or anything account-related.
    async getPublicProfile(userId, viewerId) {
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
            "is_public",
            "favorite_card_id",
            "favorite_deck_id",
            "showcase_card_ids",
            ...EQUIPPED_SLOTS.map(([, column]) => column),
          ].join(", "),
        )
        .eq("id", userId)
        .maybeSingle();
      if (profileError)
        throw new Error(`Could not load profile: ${profileError.message}`);
      if (!profile) throw httpError("Player not found.", 404);
      const isPrivate = !profile.is_public && profile.id !== viewerId;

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

      const rank =
        profile.ranked_games_played >= 5
          ? getRankTier(profile.ranked_points ?? 0)
          : null;
      const { data: rankImage } = database.storage
        .from("rank")
        .getPublicUrl(rank?.image ?? "unranked.svg");
      // A private profile can be opened from an existing link, but its
      // description and other profile details stay visible only to its owner.
      if (isPrivate) {
        return {
          id: profile.id,
          username: profile.username,
          description: "",
          online: null,
          isPrivate: true,
          statistics: null,
          favoriteCardId: null,
          favoriteDeck: null,
          showcaseCardIds: [],
          avatar: equipped.avatar,
          banner: null,
          board: null,
          cardBack: null,
        };
      }

      const { data: matches, error: matchesError } = await database
        .from("match_results")
        .select("winner_id, loser_id")
        .or(`winner_id.eq.${profile.id},loser_id.eq.${profile.id}`);
      if (matchesError)
        throw new Error(
          `Could not load player statistics: ${matchesError.message}`,
        );
      const matchesPlayed = (matches ?? []).length;
      const wins = (matches ?? []).filter(
        (match) => match.winner_id === profile.id,
      ).length;

      let favoriteDeck = null;
      if (profile.favorite_deck_id) {
        const { data, error } = await database
          .from("decks")
          .select("id, name, cards, ap_card_ids")
          .eq("id", profile.favorite_deck_id)
          .eq("user_id", profile.id)
          .maybeSingle();
        if (error)
          throw new Error(`Could not load featured deck: ${error.message}`);
        favoriteDeck = data ? { id: data.id, name: data.name, cards: data.cards, apCardIds: data.ap_card_ids ?? [] } : null;
      }

      return {
        id: profile.id,
        username: profile.username,
        description: profile.description ?? "",
        rankedPoints:
          profile.ranked_games_played >= 5
            ? (profile.ranked_points ?? 0)
            : null,
        rank: {
          tier: rank?.tier ?? null,
          name: rank?.name ?? null,
          imageUrl: rankImage?.publicUrl ?? "",
          gamesPlayed: profile.ranked_games_played ?? 0,
          placementGamesRemaining: Math.max(
            0,
            5 - (profile.ranked_games_played ?? 0),
          ),
        },
        online: isOnline(profile.id),
        isPrivate: false,
        statistics: {
          matchesPlayed,
          wins,
          losses: matchesPlayed - wins,
          winRate:
            matchesPlayed === 0 ? 0 : Math.round((wins / matchesPlayed) * 100),
        },
        favoriteCardId: profile.favorite_card_id ?? null,
        favoriteDeck,
        showcaseCardIds: profile.showcase_card_ids ?? [],
        ...equipped,
      };
    },
    // The player's finished matches, newest first, with what the match history
    // list needs: the opponent (name, avatar, link to their profile), how the
    // match ended, which of your decks you used, and ranked points won or lost.
    async getMatchHistory(
      userId,
      limit = 20,
      { includeDeckNames = true } = {},
    ) {
      const count = Math.min(
        Math.max(Number.parseInt(limit, 10) || 20, 1),
        100,
      );
      const { data: matches, error } = await database
        .from("match_results")
        .select(
          "id, match_type, winner_id, loser_id, winner_deck_id, loser_deck_id, result_reason, completed_at",
        )
        .or(`winner_id.eq.${userId},loser_id.eq.${userId}`)
        .order("completed_at", { ascending: false })
        .limit(count);
      if (error)
        throw new Error(`Could not load match history: ${error.message}`);
      const rows = matches ?? [];
      if (rows.length === 0) return [];
      const won = (row) => row.winner_id === userId;
      const opponentIdOf = (row) => (won(row) ? row.loser_id : row.winner_id);
      const yourDeckIdOf = (row) =>
        won(row) ? row.winner_deck_id : row.loser_deck_id;
      const unique = (values) => [...new Set(values.filter(Boolean))];
      // Opponents (a deleted guest account simply won't be found).
      const opponentIds = unique(rows.map(opponentIdOf));
      const { data: opponents, error: opponentsError } = await database
        .from("profiles")
        .select("id, username, avatar_id")
        .in("id", opponentIds);
      if (opponentsError)
        throw new Error(`Could not load opponents: ${opponentsError.message}`);
      const opponentsById = new Map(
        (opponents ?? []).map((opponent) => [opponent.id, opponent]),
      );
      // Opponent avatars.
      const avatarIds = unique(
        (opponents ?? []).map((opponent) => opponent.avatar_id),
      );
      const { data: avatars, error: avatarsError } =
        avatarIds.length === 0
          ? { data: [], error: null }
          : await database
              .from("cosmetics")
              .select("id, image_path")
              .in("id", avatarIds);
      if (avatarsError)
        throw new Error(
          `Could not load opponent avatars: ${avatarsError.message}`,
        );
      const avatarPaths = new Map(
        (avatars ?? []).map((avatar) => [avatar.id, avatar.image_path]),
      );
      // Names of the decks *you* used. Only your own decks are looked up, so
      // other players' deck names stay private.
      const deckIds = includeDeckNames ? unique(rows.map(yourDeckIdOf)) : [];
      const { data: decks, error: decksError } =
        deckIds.length === 0
          ? { data: [], error: null }
          : await database
              .from("decks")
              .select("id, name")
              .eq("user_id", userId)
              .in("id", deckIds);
      if (decksError)
        throw new Error(`Could not load your decks: ${decksError.message}`);
      const deckNames = new Map(
        (decks ?? []).map((deck) => [deck.id, deck.name]),
      );
      // Ranked points won or lost in each ranked match.
      const rankedIds = rows
        .filter((row) => row.match_type === "ranked")
        .map((row) => row.id);
      const { data: ranked, error: rankedError } =
        rankedIds.length === 0
          ? { data: [], error: null }
          : await database
              .from("ranked_match_results")
              .select("match_id, points_change, games_played")
              .eq("player_id", userId)
              .in("match_id", rankedIds);
      if (rankedError)
        throw new Error(
          `Could not load ranked results: ${rankedError.message}`,
        );
      const rankedByMatch = new Map(
        (ranked ?? []).map((result) => [result.match_id, result]),
      );
      return rows.map((row) => {
        const opponent = opponentsById.get(opponentIdOf(row));
        const rankedResult = rankedByMatch.get(row.id);
        return {
          id: row.id,
          result: won(row) ? "win" : "loss",
          matchType: row.match_type ?? "casual",
          reason: row.result_reason ?? null,
          playedAt: row.completed_at,
          opponent: {
            // null when the account no longer exists, so there's no profile to open.
            id: opponent?.id ?? null,
            username: opponent?.username ?? "Unknown player",
            avatarUrl: opponent
              ? imageUrl(avatarPaths.get(opponent.avatar_id))
              : "",
          },
          yourDeck: deckNames.get(yourDeckIdOf(row)) ?? null,
          // Placement matches (your first 5 ranked games) keep their points hidden,
          // the same way the end-of-match screen does.
          ranked: rankedResult
            ? {
                placement: rankedResult.games_played <= 5,
                pointsChange:
                  rankedResult.games_played <= 5
                    ? null
                    : rankedResult.points_change,
              }
            : null,
        };
      });
    },
    // Another player's match history, for their public profile page.
    // Private profiles only show it to the player themselves.
    async getPlayerMatchHistory(userId, viewerId, limit = 20) {
      if (typeof userId !== "string" || !UUID_PATTERN.test(userId)) {
        throw httpError("Invalid player ID.", 400);
      }
      const { data: profile, error } = await database
        .from("profiles")
        .select("id, is_public")
        .eq("id", userId)
        .maybeSingle();
      if (error) throw new Error(`Could not load player: ${error.message}`);
      if (!profile) throw httpError("Player not found.", 404);
      if (!profile.is_public && profile.id !== viewerId) {
        throw httpError("This player's match history is private.", 403);
      }
      return this.getMatchHistory(userId, limit, {
        includeDeckNames: userId === viewerId,
      });
    },
    // Everything the match summary page shows about one finished match.
    // You can open it if you played in it, or if it's in a public player's
    // history (one of the two players has a public profile). Otherwise it
    // answers "not found" so private matches can't be discovered.
    async getMatchSummary(matchId, viewerId) {
      const notFound = () =>
        httpError("That match doesn't exist or you can't view it.", 404);
      if (typeof matchId !== "string" || !UUID_PATTERN.test(matchId))
        throw notFound();
      const { data: match, error } = await database
        .from("match_results")
        .select(
          "id, match_type, winner_id, loser_id, result_reason, started_at, completed_at, turn_count, winner_deck, loser_deck, winner_stats, loser_stats",
        )
        .eq("id", matchId)
        .maybeSingle();
      if (error) throw new Error(`Could not load match: ${error.message}`);
      if (!match) throw notFound();
      const playerIds = [match.winner_id, match.loser_id].filter(Boolean);
      const { data: profiles, error: profilesError } = await database
        .from("profiles")
        .select("id, username, avatar_id, is_public")
        .in("id", playerIds);
      if (profilesError)
        throw new Error(`Could not load players: ${profilesError.message}`);
      const profilesById = new Map(
        (profiles ?? []).map((profile) => [profile.id, profile]),
      );
      const viewerPlayed = playerIds.includes(viewerId);
      const anyPublic = (profiles ?? []).some((profile) => profile.is_public);
      if (!viewerPlayed && !anyPublic) throw notFound();
      const avatarIds = (profiles ?? [])
        .map((profile) => profile.avatar_id)
        .filter(Boolean);
      const { data: avatars, error: avatarsError } =
        avatarIds.length === 0
          ? { data: [], error: null }
          : await database
              .from("cosmetics")
              .select("id, image_path")
              .in("id", avatarIds);
      if (avatarsError)
        throw new Error(`Could not load avatars: ${avatarsError.message}`);
      const avatarPaths = new Map(
        (avatars ?? []).map((avatar) => [avatar.id, avatar.image_path]),
      );
      const { data: ranked, error: rankedError } =
        match.match_type !== "ranked"
          ? { data: [], error: null }
          : await database
              .from("ranked_match_results")
              .select("player_id, points_change, games_played")
              .eq("match_id", match.id);
      if (rankedError)
        throw new Error(
          `Could not load ranked results: ${rankedError.message}`,
        );
      const rankedByPlayer = new Map(
        (ranked ?? []).map((row) => [row.player_id, row]),
      );
      const started = Date.parse(match.started_at ?? "");
      const completed = Date.parse(match.completed_at ?? "");
      const durationSeconds =
        Number.isFinite(started) &&
        Number.isFinite(completed) &&
        completed >= started
          ? Math.round((completed - started) / 1000)
          : null;
      const describePlayer = (playerId, result, deck, stats) => {
        const profile = profilesById.get(playerId);
        const rankedRow = rankedByPlayer.get(playerId);
        return {
          // null when the account no longer exists, so there's no profile to open.
          id: profile?.id ?? null,
          username: profile?.username ?? "Unknown player",
          avatarUrl: profile
            ? imageUrl(avatarPaths.get(profile.avatar_id))
            : "",
          result,
          deck: deck ?? null,
          stats: stats ?? null,
          // Placement matches keep their points hidden, like everywhere else.
          ranked: rankedRow
            ? {
                placement: rankedRow.games_played <= 5,
                pointsChange:
                  rankedRow.games_played <= 5 ? null : rankedRow.points_change,
              }
            : null,
        };
      };
      return {
        id: match.id,
        matchType: match.match_type ?? "casual",
        reason: match.result_reason ?? null,
        startedAt: match.started_at ?? null,
        completedAt: match.completed_at ?? null,
        durationSeconds,
        turnCount: match.turn_count ?? null,
        viewerPlayed,
        // Winner first.
        players: [
          describePlayer(
            match.winner_id,
            "win",
            match.winner_deck,
            match.winner_stats,
          ),
          describePlayer(
            match.loser_id,
            "loss",
            match.loser_deck,
            match.loser_stats,
          ),
        ],
      };
    },
  };
}

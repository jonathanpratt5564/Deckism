// npm test -- tests/server/accounts/publicProfileService.test.mjs
// - Public profiles expose only the allowed profile fields.
// - Private profiles hide presence but remain viewable from an existing link.
// - Player search returns public matching players with online status.
// - Ranked leaderboard pages public fields without exposing hidden MMR.
// - Ranked leaderboard returns a player's position and two neighbors on each side.
// - Match history includes the opponent, how it ended, your deck, and ranked points.
// - Match history skips the extra lookups when there are no matches.
// - A match summary shows both players, their decks and stats, the length, and the turns.
// - Anyone can open a match from a public player's history, but not a match between two private players.
// - A missing or malformed match ID gives a not-found error.
// - Matches saved before the summary details existed still load, with those details empty.
// - Another player's match history is hidden when their profile is private, and never shows their deck names.

import assert from "node:assert/strict";
import { test } from "vitest";
import { createPublicProfileService } from "../../../server/services/publicProfileService.js";

test("public profiles expose only the allowed profile fields", async () => {
  const selectedColumns = [];
  const database = {
    from(table) {
      if (table === "profiles") {
        return {
          select(columns) {
            selectedColumns.push(columns);
            return {
              eq() {
                return {
                  maybeSingle: async () => ({
                    data: {
                      id: "11111111-1111-1111-1111-111111111111",
                      username: "VisiblePlayer",
                      description: "Public bio",
                      is_public: true,
                      avatar_id: null,
                      banner_id: null,
                      board_id: null,
                      card_back_id: null,
                      email: "private@example.test",
                      points_balance: 9000,
                      favorite_card_id: null,
                    },
                    error: null,
                  }),
                };
              },
            };
          },
        };
      }
      if (table === "cosmetics") {
        return {
          select: () => ({ in: async () => ({ data: [], error: null }) }),
        };
      }
      if (table === "match_results") {
        return {
          select: () => ({
            or: async () => ({
              data: [
                {
                  winner_id: "11111111-1111-1111-1111-111111111111",
                  loser_id: "other",
                },
                {
                  winner_id: "other",
                  loser_id: "11111111-1111-1111-1111-111111111111",
                },
              ],
              error: null,
            }),
          }),
        };
      }
      throw new Error(`Unexpected table: ${table}`);
    },
    storage: {
      from: () => ({ getPublicUrl: () => ({ data: { publicUrl: "" } }) }),
    },
  };

  const profile = await createPublicProfileService(database).getPublicProfile(
    "11111111-1111-1111-1111-111111111111",
  );

  assert.deepEqual(profile, {
    id: "11111111-1111-1111-1111-111111111111",
    username: "VisiblePlayer",
    description: "Public bio",
    rankedPoints: null,
    rank: {
      tier: null,
      name: null,
      imageUrl: "",
      gamesPlayed: 0,
      placementGamesRemaining: 5,
    },
    online: false,
    isPrivate: false,
    statistics: { matchesPlayed: 2, wins: 1, losses: 1, winRate: 50 },
    favoriteCardId: null,
    favoriteDeck: null,
    showcaseCardIds: [],
    avatar: null,
    banner: null,
    board: null,
    cardBack: null,
  });
  assert.doesNotMatch(selectedColumns[0], /email|points_balance/);
});

test("private profiles hide presence but remain viewable from an existing link", async () => {
  const database = {
    from: (table) => {
      if (table === "profiles")
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: {
                  id: "11111111-1111-1111-1111-111111111111",
                  username: "HiddenPlayer",
                  description: "This must not be visible.",
                  is_public: false,
                },
                error: null,
              }),
            }),
          }),
        };
      if (table === "match_results")
        return {
          select: () => ({ or: async () => ({ data: [], error: null }) }),
        };
      throw new Error(`Unexpected table: ${table}`);
    },
    storage: {
      from: () => ({ getPublicUrl: () => ({ data: { publicUrl: "" } }) }),
    },
  };

  const profile = await createPublicProfileService(database).getPublicProfile(
    "11111111-1111-1111-1111-111111111111",
    "22222222-2222-2222-2222-222222222222",
  );
  assert.equal(profile.isPrivate, true);
  assert.equal(profile.description, "");
  assert.equal(profile.online, null);
  assert.equal(profile.statistics, null);
});

test("player search returns public matching players with online status", async () => {
  const calls = [];
  const database = {
    from(table) {
      if (table === "profiles") {
        return {
          select() {
            return {
              ilike(_column, pattern) {
                calls.push({ pattern });
                return {
                  order: () => ({
                    limit: async () => ({
                      data: [
                        {
                          id: "player-1",
                          username: "CardMaster",
                          avatar_id: "avatar-1",
                          is_public: true,
                        },
                      ],
                      error: null,
                    }),
                  }),
                };
              },
            };
          },
        };
      }
      if (table === "cosmetics") {
        return {
          select: () => ({
            in: async () => ({
              data: [
                {
                  id: "avatar-1",
                  name: "Blue Avatar",
                  rarity: "rare",
                  image_path: "cosmetics/avatar.png",
                },
              ],
              error: null,
            }),
          }),
        };
      }
      throw new Error(`Unexpected table: ${table}`);
    },
    storage: {
      from: () => ({
        getPublicUrl: () => ({
          data: { publicUrl: "https://cdn.test/avatar.png" },
        }),
      }),
    },
  };

  const players = await createPublicProfileService(database, {
    isOnline: (id) => id === "player-1",
  }).searchPlayers("card");

  assert.deepEqual(players, [
    {
      id: "player-1",
      username: "CardMaster",
      isPrivate: false,
      online: true,
      avatar: {
        id: "avatar-1",
        name: "Blue Avatar",
        rarity: "rare",
        imageUrl: "https://cdn.test/avatar.png",
      },
    },
  ]);
  assert.deepEqual(calls, [{ pattern: "%card%" }]);
});

test("ranked leaderboard pages public fields without exposing hidden MMR", async () => {
  const filters = [];
  const orders = [];
  let selectedColumns = "";
  let limitCount = 0;
  const query = {
    gte(column, value) {
      filters.push(["gte", column, value]);
      return this;
    },
    gt(column, value) {
      filters.push(["gt", column, value]);
      return this;
    },
    order(column, options) {
      orders.push([column, options]);
      return this;
    },
    limit: async (count) => {
      limitCount = count;
      return {
        data: [
          {
            id: "11111111-1111-1111-1111-111111111111",
            username: "TopPlayer",
            ranked_points: 1400,
            ranked_games_played: 8,
            hidden_mmr: 1234.5,
          },
        ].slice(0, count),
        error: null,
      };
    },
  };
  const database = {
    from: (table) => {
      assert.equal(table, "profiles");
      return {
        select(columns) {
          selectedColumns = columns;
          return query;
        },
      };
    },
    storage: {
      from: (bucket) => ({
        getPublicUrl: (path) => ({
          data: { publicUrl: `https://assets.test/${bucket}/${path}` },
        }),
      }),
    },
  };

  const result =
    await createPublicProfileService(database).getRankedLeaderboard("11111111-1111-1111-1111-111111111111", { limit: 1 });

  assert.deepEqual(filters, [
    ["gte", "ranked_games_played", 5],
    ["gt", "ranked_points", 0],
  ]);
  assert.deepEqual(
    orders.map(([column]) => column),
    ["ranked_points", "hidden_mmr", "id"],
  );
  assert.equal(limitCount, 1000);
  assert.match(selectedColumns, /hidden_mmr/);
  assert.deepEqual(result.players, [
    {
      place: 1,
      id: "11111111-1111-1111-1111-111111111111",
      username: "TopPlayer",
      rankedPoints: 1400,
      tier: 15,
      tierName: "Master",
      tierImageUrl: "https://assets.test/rank/master.svg",
    },
  ]);
  assert.equal(result.total, 1);
  assert.deepEqual(result.viewer?.nearby.map((player) => player.place), [1]);
  assert.doesNotMatch(JSON.stringify(result), /hidden_mmr|1234\.5/);
});

test("ranked leaderboard returns a player's position and two neighbors on each side", async () => {
  const viewerId = "00000000-0000-0000-0000-000000000070";
  const rows = Array.from({ length: 75 }, (_, index) => ({
    id: index === 69 ? viewerId : `00000000-0000-0000-0000-${String(index + 1).padStart(12, "0")}`,
    username: `Player${index + 1}`,
    ranked_points: 2000 - index * 10,
    ranked_games_played: 5,
    hidden_mmr: 1000 - index,
  }));
  const query = {
    gte() { return this; }, gt() { return this; }, order() { return this; },
    limit: async () => ({ data: rows, error: null }),
  };
  const database = {
    from: () => ({ select: () => query }),
    storage: { from: () => ({ getPublicUrl: () => ({ data: { publicUrl: "" } }) }) },
  };
  const result = await createPublicProfileService(database).getRankedLeaderboard(viewerId, { offset: 25, limit: 5 });
  assert.deepEqual(result.players.map((player) => player.place), [26, 27, 28, 29, 30]);
  assert.equal(result.viewer?.place, 70);
  assert.deepEqual(result.viewer?.nearby.map((player) => player.place), [68, 69, 70, 71, 72]);
  assert.doesNotMatch(JSON.stringify(result), /hidden_mmr/);
});
// A tiny fake database for match history: every query records its filters and
// returns rows from `tables` that match them.
function matchHistoryDatabase(tables) {
  const calls = [];
  return {
    calls,
    from(table) {
      const filters = [];
      const query = {
        select: () => query,
        or: (expression) => {
          filters.push(["or", expression]);
          return query;
        },
        order: () => query,
        limit: () => query,
        eq: (column, value) => {
          filters.push(["eq", column, value]);
          return query;
        },
        in: (column, values) => {
          filters.push(["in", column, values]);
          return query;
        },
        maybeSingle() {
          calls.push({ table, filters });
          const rows = (tables[table] ?? []).filter((row) =>
            filters.every(([kind, column, value]) => {
              if (kind === "eq") return row[column] === value;
              if (kind === "in") return value.includes(row[column]);
              return true;
            }),
          );
          return Promise.resolve({ data: rows[0] ?? null, error: null });
        },
        then(resolve) {
          calls.push({ table, filters });
          const rows = (tables[table] ?? []).filter((row) =>
            filters.every(([kind, column, value]) => {
              if (kind === "eq") return row[column] === value;
              if (kind === "in") return value.includes(row[column]);
              return true;
            }),
          );
          return Promise.resolve({ data: rows, error: null }).then(resolve);
        },
      };
      return query;
    },
    storage: {
      from: () => ({
        getPublicUrl: (path) => ({
          data: { publicUrl: `https://cdn.test/${path}` },
        }),
      }),
    },
  };
}
test("match history includes the opponent, how it ended, your deck, and ranked points", async () => {
  const me = "me";
  const database = matchHistoryDatabase({
    match_results: [
      {
        id: "m1",
        match_type: "ranked",
        winner_id: me,
        loser_id: "gojo",
        winner_deck_id: "deck-mine",
        loser_deck_id: "deck-theirs",
        result_reason: "resigned",
        completed_at: "2026-11-05T10:00:00Z",
      },
      {
        id: "m2",
        match_type: "ranked",
        winner_id: "gojo",
        loser_id: me,
        winner_deck_id: "deck-theirs",
        loser_deck_id: "deck-mine",
        result_reason: "life",
        completed_at: "2026-11-04T10:00:00Z",
      },
      {
        id: "m3",
        match_type: "casual",
        winner_id: "deleted-guest",
        loser_id: me,
        winner_deck_id: null,
        loser_deck_id: null,
        result_reason: "play_timeout",
        completed_at: "2026-11-03T10:00:00Z",
      },
    ],
    profiles: [{ id: "gojo", username: "Gojo", avatar_id: "avatar-1" }],
    cosmetics: [{ id: "avatar-1", image_path: "cosmetics/avatars/gojo.png" }],
    decks: [
      { id: "deck-mine", name: "Cursed Rush", user_id: me },
      { id: "deck-theirs", name: "Secret Deck", user_id: "gojo" },
    ],
    ranked_match_results: [
      { match_id: "m1", player_id: me, points_change: 18, games_played: 9 },
      { match_id: "m2", player_id: me, points_change: -10, games_played: 3 },
      {
        match_id: "m1",
        player_id: "gojo",
        points_change: -18,
        games_played: 20,
      },
    ],
  });
  const history = await createPublicProfileService(database).getMatchHistory(
    me,
    20,
  );
  assert.deepEqual(history, [
    {
      id: "m1",
      result: "win",
      matchType: "ranked",
      reason: "resigned",
      playedAt: "2026-11-05T10:00:00Z",
      opponent: {
        id: "gojo",
        username: "Gojo",
        avatarUrl: "https://cdn.test/avatars/gojo.png",
      },
      yourDeck: "Cursed Rush",
      ranked: { placement: false, pointsChange: 18 },
    },
    {
      id: "m2",
      result: "loss",
      matchType: "ranked",
      reason: "life",
      playedAt: "2026-11-04T10:00:00Z",
      opponent: {
        id: "gojo",
        username: "Gojo",
        avatarUrl: "https://cdn.test/avatars/gojo.png",
      },
      yourDeck: "Cursed Rush",
      // A placement match: the points stay hidden.
      ranked: { placement: true, pointsChange: null },
    },
    {
      id: "m3",
      result: "loss",
      matchType: "casual",
      reason: "play_timeout",
      playedAt: "2026-11-03T10:00:00Z",
      opponent: { id: null, username: "Unknown player", avatarUrl: "" },
      yourDeck: null,
      ranked: null,
    },
  ]);
  // Only your own decks are looked up, so the opponent's deck name never leaks.
  const deckQuery = database.calls.find((call) => call.table === "decks");
  assert.deepEqual(
    deckQuery.filters.find(([kind]) => kind === "eq"),
    ["eq", "user_id", me],
  );
});
test("match history skips the extra lookups when there are no matches", async () => {
  const database = matchHistoryDatabase({ match_results: [] });
  assert.deepEqual(
    await createPublicProfileService(database).getMatchHistory("me"),
    [],
  );
  assert.deepEqual(
    database.calls.map((call) => call.table),
    ["match_results"],
  );
});

// ---------- Match summary ----------
const ME = "11111111-1111-1111-1111-111111111111";
const GOJO = "22222222-2222-2222-2222-222222222222";
const STRANGER = "33333333-3333-3333-3333-333333333333";
const MATCH_ID = "44444444-4444-4444-4444-444444444444";
function summaryTables({
  mePublic = false,
  gojoPublic = false,
  match = {},
} = {}) {
  return {
    match_results: [
      {
        id: MATCH_ID,
        match_type: "ranked",
        winner_id: ME,
        loser_id: GOJO,
        result_reason: "life",
        started_at: "2026-11-05T10:00:00Z",
        completed_at: "2026-11-05T10:12:30Z",
        turn_count: 14,
        winner_deck: {
          id: "deck-1",
          name: "Cursed Rush",
          cards: [{ cardId: "JJK-1-036", quantity: 4 }],
          apCardIds: [],
        },
        loser_deck: {
          id: null,
          name: "Blue JJK Starter Deck",
          cards: [{ cardId: "JJK-1-037", quantity: 4 }],
          apCardIds: [],
        },
        winner_stats: {
          cardsPlayed: 9,
          attacks: 6,
          abilitiesUsed: 2,
          lifeLeft: 3,
          cardsOnField: 4,
        },
        loser_stats: {
          cardsPlayed: 7,
          attacks: 4,
          abilitiesUsed: 1,
          lifeLeft: 0,
          cardsOnField: 2,
        },
        ...match,
      },
    ],
    profiles: [
      { id: ME, username: "findolf", avatar_id: null, is_public: mePublic },
      {
        id: GOJO,
        username: "Gojo",
        avatar_id: "avatar-1",
        is_public: gojoPublic,
      },
    ],
    cosmetics: [{ id: "avatar-1", image_path: "cosmetics/avatars/gojo.png" }],
    ranked_match_results: [
      {
        match_id: MATCH_ID,
        player_id: ME,
        points_change: 15,
        games_played: 12,
      },
      {
        match_id: MATCH_ID,
        player_id: GOJO,
        points_change: -15,
        games_played: 4,
      },
    ],
  };
}
test("a match summary shows both players, their decks and stats, the length, and the turns", async () => {
  const database = matchHistoryDatabase(summaryTables());
  const summary = await createPublicProfileService(database).getMatchSummary(
    MATCH_ID,
    ME,
  );
  assert.equal(summary.durationSeconds, 750);
  assert.equal(summary.turnCount, 14);
  assert.equal(summary.reason, "life");
  assert.equal(summary.viewerPlayed, true);
  assert.deepEqual(
    summary.players.map((player) => [player.username, player.result]),
    [
      ["findolf", "win"],
      ["Gojo", "loss"],
    ],
  );
  assert.equal(summary.players[0].deck.name, "Cursed Rush");
  assert.deepEqual(summary.players[1].deck.cards, [
    { cardId: "JJK-1-037", quantity: 4 },
  ]);
  assert.equal(summary.players[0].stats.attacks, 6);
  assert.equal(
    summary.players[1].avatarUrl,
    "https://cdn.test/avatars/gojo.png",
  );
  assert.deepEqual(summary.players[0].ranked, {
    placement: false,
    pointsChange: 15,
  });
  // Gojo was still in placements, so his points stay hidden.
  assert.deepEqual(summary.players[1].ranked, {
    placement: true,
    pointsChange: null,
  });
});
test("anyone can open a match from a public player's history, but not a match between two private players", async () => {
  const publicMatch = matchHistoryDatabase(summaryTables({ gojoPublic: true }));
  const summary = await createPublicProfileService(publicMatch).getMatchSummary(
    MATCH_ID,
    STRANGER,
  );
  assert.equal(summary.viewerPlayed, false);
  const privateMatch = matchHistoryDatabase(summaryTables());
  await assert.rejects(
    createPublicProfileService(privateMatch).getMatchSummary(
      MATCH_ID,
      STRANGER,
    ),
    { status: 404 },
  );
});
test("a missing or malformed match ID gives a not-found error", async () => {
  const service = createPublicProfileService(
    matchHistoryDatabase(summaryTables()),
  );
  await assert.rejects(
    service.getMatchSummary("55555555-5555-5555-5555-555555555555", ME),
    { status: 404 },
  );
  await assert.rejects(service.getMatchSummary("not-a-match", ME), {
    status: 404,
  });
});
test("matches saved before the summary details existed still load, with those details empty", async () => {
  const database = matchHistoryDatabase(
    summaryTables({
      match: {
        started_at: null,
        turn_count: null,
        winner_deck: null,
        loser_deck: null,
        winner_stats: null,
        loser_stats: null,
      },
    }),
  );
  const summary = await createPublicProfileService(database).getMatchSummary(
    MATCH_ID,
    ME,
  );
  assert.equal(summary.durationSeconds, null);
  assert.equal(summary.turnCount, null);
  assert.equal(summary.players[0].deck, null);
  assert.equal(summary.players[0].stats, null);
});
test("another player's match history is hidden when their profile is private, and never shows their deck names", async () => {
  const tables = {
    ...summaryTables(),
    match_results: [
      {
        id: MATCH_ID,
        match_type: "casual",
        winner_id: GOJO,
        loser_id: ME,
        winner_deck_id: "gojo-deck",
        loser_deck_id: "my-deck",
        result_reason: "resigned",
        completed_at: "2026-11-05T10:00:00Z",
      },
    ],
    decks: [{ id: "gojo-deck", name: "Secret Deck", user_id: GOJO }],
  };
  await assert.rejects(
    createPublicProfileService(
      matchHistoryDatabase(tables),
    ).getPlayerMatchHistory(GOJO, ME),
    { status: 403 },
  );
  tables.profiles = tables.profiles.map((profile) => ({
    ...profile,
    is_public: true,
  }));
  const history = await createPublicProfileService(
    matchHistoryDatabase(tables),
  ).getPlayerMatchHistory(GOJO, ME);
  assert.equal(history[0].result, "win");
  assert.equal(history[0].opponent.username, "findolf");
  assert.equal(history[0].yourDeck, null);
  // A private player can still see their own history.
  tables.profiles = tables.profiles.map((profile) => ({
    ...profile,
    is_public: false,
  }));
  const own = await createPublicProfileService(
    matchHistoryDatabase(tables),
  ).getPlayerMatchHistory(GOJO, GOJO);
  assert.equal(own[0].yourDeck, "Secret Deck");
});

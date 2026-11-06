import assert from "node:assert/strict";
import { test } from "vitest";
import { createPublicProfileService } from "./publicProfileService.js";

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
                      avatar_id: null,
                      banner_id: null,
                      board_id: null,
                      card_back_id: null,
                      email: "private@example.test",
                      points_balance: 9000,
                      favorite_card_id: "JJK_1_035",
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
        return { select: () => ({ in: async () => ({ data: [], error: null }) }) };
      }
      throw new Error(`Unexpected table: ${table}`);
    },
    storage: { from: () => ({ getPublicUrl: () => ({ data: { publicUrl: "" } }) }) },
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
    avatar: null,
    banner: null,
    board: null,
    cardBack: null,
  });
  assert.doesNotMatch(selectedColumns[0], /email|points_balance|favorite_card_id/);
});

test("ranked leaderboard returns the top 100 public fields without exposing hidden MMR", async () => {
  const filters = [];
  const orders = [];
  let selectedColumns = "";
  let limitCount = 0;
  const query = {
    gte(column, value) { filters.push(["gte", column, value]); return this; },
    gt(column, value) { filters.push(["gt", column, value]); return this; },
    order(column, options) { orders.push([column, options]); return this; },
    limit: async (count) => {
      limitCount = count;
      return {
        data: [{
          id: "11111111-1111-1111-1111-111111111111",
          username: "TopPlayer",
          ranked_points: 1400,
          ranked_games_played: 8,
          hidden_mmr: 1234.5,
        }].slice(0, count),
        error: null,
      };
    },
  };
  const database = {
    from: (table) => {
      assert.equal(table, "profiles");
      return {
        select(columns) { selectedColumns = columns; return query; },
      };
    },
    storage: {
      from: (bucket) => ({
        getPublicUrl: (path) => ({ data: { publicUrl: `https://assets.test/${bucket}/${path}` } }),
      }),
    },
  };

  const players = await createPublicProfileService(database).getRankedLeaderboard();

  assert.deepEqual(filters, [["gte", "ranked_games_played", 5], ["gt", "ranked_points", 0]]);
  assert.deepEqual(orders.map(([column]) => column), ["ranked_points", "hidden_mmr", "id"]);
  assert.equal(limitCount, 100);
  assert.match(selectedColumns, /hidden_mmr/);
  assert.deepEqual(players, [{
    place: 1,
    id: "11111111-1111-1111-1111-111111111111",
    username: "TopPlayer",
    rankedPoints: 1400,
    tier: 15,
    tierName: "Master",
    tierImageUrl: "https://assets.test/rank/master.svg",
  }]);
  assert.doesNotMatch(JSON.stringify(players), /hidden_mmr|1234\.5/);
});

import assert from "node:assert/strict";
import test from "node:test";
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
        return { select: () => ({ in: async () => ({ data: [], error: null }) }) };
      }
      if (table === "match_results") {
        return {
          select: () => ({
            or: async () => ({
              data: [
                { winner_id: "11111111-1111-1111-1111-111111111111", loser_id: "other" },
                { winner_id: "other", loser_id: "11111111-1111-1111-1111-111111111111" },
              ],
              error: null,
            }),
          }),
        };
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
    online: false,
    isPrivate: false,
    statistics: { matchesPlayed: 2, wins: 1, losses: 1, winRate: 50 },
    favoriteCardId: null,
    favoriteDeck: null,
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
      if (table === "profiles") return {
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: {
                id: "11111111-1111-1111-1111-111111111111",
                username: "HiddenPlayer",
                description: "",
                is_public: false,
              },
              error: null,
            }),
          }),
        }),
      };
      if (table === "match_results") return {
        select: () => ({ or: async () => ({ data: [], error: null }) }),
      };
      throw new Error(`Unexpected table: ${table}`);
    },
    storage: { from: () => ({ getPublicUrl: () => ({ data: { publicUrl: "" } }) }) },
  };

  const profile = await createPublicProfileService(database).getPublicProfile(
    "11111111-1111-1111-1111-111111111111",
    "22222222-2222-2222-2222-222222222222",
  );
  assert.equal(profile.isPrivate, true);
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
                      data: [{ id: "player-1", username: "CardMaster", avatar_id: "avatar-1", is_public: true }],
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
              data: [{ id: "avatar-1", name: "Blue Avatar", rarity: "rare", image_path: "cosmetics/avatar.png" }],
              error: null,
            }),
          }),
        };
      }
      throw new Error(`Unexpected table: ${table}`);
    },
    storage: { from: () => ({ getPublicUrl: () => ({ data: { publicUrl: "https://cdn.test/avatar.png" } }) }) },
  };

  const players = await createPublicProfileService(database, {
    isOnline: (id) => id === "player-1",
  }).searchPlayers("card");

  assert.deepEqual(players, [{
    id: "player-1",
    username: "CardMaster",
    isPrivate: false,
    online: true,
    avatar: { id: "avatar-1", name: "Blue Avatar", rarity: "rare", imageUrl: "https://cdn.test/avatar.png" },
  }]);
  assert.deepEqual(calls, [{ pattern: "%card%" }]);
});

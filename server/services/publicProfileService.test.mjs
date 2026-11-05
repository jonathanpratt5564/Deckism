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
                      is_public: true,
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
    avatar: null,
    banner: null,
    board: null,
    cardBack: null,
  });
  assert.doesNotMatch(selectedColumns[0], /email|points_balance|favorite_card_id/);
});

test("private profiles are unavailable to another player", async () => {
  const database = {
    from: () => ({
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
    }),
    storage: { from: () => ({ getPublicUrl: () => ({ data: { publicUrl: "" } }) }) },
  };

  await assert.rejects(
    createPublicProfileService(database).getPublicProfile(
      "11111111-1111-1111-1111-111111111111",
      "22222222-2222-2222-2222-222222222222",
    ),
    { message: "This profile is private.", status: 403 },
  );
});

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
    avatar: null,
    banner: null,
    board: null,
    cardBack: null,
  });
  assert.doesNotMatch(selectedColumns[0], /email|points_balance|favorite_card_id/);
});

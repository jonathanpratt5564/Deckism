// npm test -- tests/server/matches/rankedSportsmanship.test.mjs
// - Applies stronger received MMR and RP losses for concession, disconnect, and AFK forfeits.

import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";

const root = new URL("../../../", import.meta.url);

async function createRankedDatabase() {
  const pg = new PGlite();
  await pg.exec(`
    CREATE ROLE anon;
    CREATE ROLE authenticated;
    CREATE ROLE service_role;
    CREATE TABLE public.profiles (
      id uuid PRIMARY KEY,
      hidden_mmr numeric(10, 2) NOT NULL DEFAULT 1000,
      ranked_points integer NOT NULL DEFAULT 1000,
      ranked_games_played integer NOT NULL DEFAULT 5
    );
  `);
  await pg.exec(await readFile(new URL("Supabase/migrations/20261105_ranked_ratings.sql", root), "utf8"));
  await pg.exec(await readFile(new URL("Supabase/migrations/20261105_ranked_placements.sql", root), "utf8"));
  await pg.exec(await readFile(new URL("Supabase/migrations/20261105_ranked_point_scale.sql", root), "utf8"));
  await pg.exec(`
    INSERT INTO public.profiles (id, hidden_mmr, ranked_points, ranked_games_played) VALUES
      ('11111111-1111-1111-1111-111111111111', 1000, 1000, 5),
      ('22222222-2222-2222-2222-222222222222', 1000, 1000, 5);
  `);
  await pg.exec(await readFile(new URL("Supabase/migrations/20261204_ranked_sportsmanship_penalties.sql", root), "utf8"));
  return pg;
}

describe("ranked sportsmanship penalties", () => {
  it.each(["resigned", "disconnect_timeout", "play_timeout"])(
    "applies a greater received MMR and RP penalty for %s",
    async (reason) => {
      const pg = await createRankedDatabase();
      const normalId = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
      const penaltyId = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";
      const winner = "11111111-1111-1111-1111-111111111111";
      const loser = "22222222-2222-2222-2222-222222222222";
      await pg.query("SELECT * FROM public.apply_ranked_match_result($1, $2, $3)", [normalId, winner, loser]);
      const normal = await pg.query("SELECT mmr_change, points_change FROM public.ranked_match_results WHERE match_id = $1 AND player_id = $2", [normalId, loser]);
      await pg.query("SELECT * FROM public.apply_ranked_match_result_with_reason($1, $2, $3, $4)", [penaltyId, winner, loser, reason]);
      const penalized = await pg.query("SELECT mmr_change, points_change FROM public.ranked_match_results WHERE match_id = $1 AND player_id = $2", [penaltyId, loser]);
      expect(Number(penalized.rows[0].mmr_change)).toBeLessThan(Number(normal.rows[0].mmr_change));
      expect(penalized.rows[0].points_change).toBeLessThan(normal.rows[0].points_change);
      await pg.close();
    },
    20000,
  );
});

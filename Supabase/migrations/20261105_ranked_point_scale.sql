BEGIN;

-- Remove the former 2,000 RP ceiling while retaining zero as the floor.
ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_ranked_points_check;
ALTER TABLE public.ranked_match_results
  DROP CONSTRAINT IF EXISTS ranked_match_results_ranked_points_check;

-- Double visible point movement: an even-MMR match averages +20 for a win.
-- Rank-scaled losses remain proportional, and placements move 2.5 times faster.
CREATE OR REPLACE FUNCTION public.apply_ranked_match_result(
  p_match_id uuid,
  p_winner_id uuid,
  p_loser_id uuid
) RETURNS TABLE (
  player_id uuid,
  hidden_mmr numeric(10, 2),
  ranked_points integer,
  mmr_change numeric(10, 2),
  points_change integer,
  games_played integer
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  winner_mmr numeric(10, 2);
  loser_mmr numeric(10, 2);
  winner_points_before integer;
  loser_points_before integer;
  winner_games_before integer;
  loser_games_before integer;
  expected_score numeric;
  mmr_delta numeric(10, 2);
  winner_mmr_delta numeric(10, 2);
  loser_mmr_delta numeric(10, 2);
  points_delta integer;
  winner_points_delta integer;
  loser_points_delta integer;
  loser_loss_multiplier numeric;
  winner_points integer;
  loser_points integer;
BEGIN
  IF p_match_id IS NULL OR p_winner_id IS NULL OR p_loser_id IS NULL
     OR p_winner_id = p_loser_id THEN
    RAISE EXCEPTION 'A ranked result requires a match and two different players';
  END IF;

  -- Lock both profiles in stable order to avoid deadlocks across simultaneous matches.
  PERFORM profile.id
  FROM public.profiles AS profile
  WHERE profile.id IN (p_winner_id, p_loser_id)
  ORDER BY profile.id
  FOR UPDATE;

  IF (SELECT count(*) FROM public.profiles AS profile
      WHERE profile.id IN (p_winner_id, p_loser_id)) <> 2 THEN
    RAISE EXCEPTION 'Ranked match player profile not found';
  END IF;

  -- Repeated result delivery returns the recorded rating change without applying it twice.
  IF EXISTS (SELECT 1 FROM public.ranked_match_results AS result WHERE result.match_id = p_match_id) THEN
    IF (SELECT count(*) FROM public.ranked_match_results AS result
        WHERE result.match_id = p_match_id) <> 2 THEN
      RAISE EXCEPTION 'Ranked result record is incomplete';
    END IF;
    RETURN QUERY
      SELECT result.player_id, result.hidden_mmr, result.ranked_points,
             result.mmr_change, result.points_change, result.games_played
      FROM public.ranked_match_results AS result
      WHERE result.match_id = p_match_id;
    RETURN;
  END IF;

  SELECT profile.hidden_mmr, profile.ranked_points, profile.ranked_games_played
  INTO winner_mmr, winner_points_before, winner_games_before
  FROM public.profiles AS profile WHERE profile.id = p_winner_id;
  SELECT profile.hidden_mmr, profile.ranked_points, profile.ranked_games_played
  INTO loser_mmr, loser_points_before, loser_games_before
  FROM public.profiles AS profile WHERE profile.id = p_loser_id;

  expected_score := 1 / (1 + power(10::numeric, (loser_mmr - winner_mmr)::numeric / 400));
  mmr_delta := round(25 * (1 - expected_score), 2);
  points_delta := greatest(1, round(40 * (1 - expected_score))::integer);
  -- Loss scaling follows rank tiers and stops increasing once the top tier begins.
  loser_loss_multiplier := 1 + (least(loser_points_before, 2000) - 1000)::numeric / 2000;

  -- Placement players get 2.5 times their normal personal MMR movement.
  winner_mmr_delta := mmr_delta * CASE WHEN winner_games_before < 5 THEN 2.5 ELSE 1 END;
  loser_mmr_delta := mmr_delta * CASE WHEN loser_games_before < 5 THEN 2.5 ELSE 1 END;

  -- A placed player facing an unranked player gets +20 for a win.
  winner_points_delta := CASE
    WHEN winner_games_before < 5 THEN round(points_delta * 2.5)::integer
    WHEN loser_games_before < 5 THEN 20
    ELSE points_delta
  END;
  loser_points_delta := CASE
    WHEN loser_games_before < 5 THEN ceil(
      points_delta
      * loser_loss_multiplier
      * 2.5
    )::integer
    WHEN winner_games_before < 5 THEN ceil(
      20 * loser_loss_multiplier
    )::integer
    ELSE ceil(
      points_delta * loser_loss_multiplier
    )::integer
  END;

  UPDATE public.profiles AS profile
  SET hidden_mmr = profile.hidden_mmr + winner_mmr_delta,
      ranked_points = greatest(0, profile.ranked_points + winner_points_delta),
      ranked_games_played = profile.ranked_games_played + 1
  WHERE profile.id = p_winner_id
  RETURNING profile.ranked_points INTO winner_points;

  UPDATE public.profiles AS profile
  SET hidden_mmr = profile.hidden_mmr - loser_mmr_delta,
      ranked_points = greatest(0, profile.ranked_points - loser_points_delta),
      ranked_games_played = profile.ranked_games_played + 1
  WHERE profile.id = p_loser_id
  RETURNING profile.ranked_points INTO loser_points;

  INSERT INTO public.ranked_match_results
    (match_id, player_id, hidden_mmr, ranked_points, mmr_change, points_change, games_played)
  SELECT p_match_id, profile.id, profile.hidden_mmr, profile.ranked_points,
         CASE WHEN profile.id = p_winner_id THEN winner_mmr_delta ELSE -loser_mmr_delta END,
         CASE WHEN profile.id = p_winner_id
           THEN winner_points - winner_points_before
           ELSE loser_points - loser_points_before
         END,
         profile.ranked_games_played
  FROM public.profiles AS profile
  WHERE profile.id IN (p_winner_id, p_loser_id);

  RETURN QUERY
    SELECT result.player_id, result.hidden_mmr, result.ranked_points,
           result.mmr_change, result.points_change, result.games_played
    FROM public.ranked_match_results AS result
    WHERE result.match_id = p_match_id;
END;
$$;

REVOKE ALL ON FUNCTION public.apply_ranked_match_result(uuid, uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apply_ranked_match_result(uuid, uuid, uuid) TO service_role;

COMMIT;

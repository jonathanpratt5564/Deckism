BEGIN;

-- Track completed ranked matches so a tier stays hidden during placements.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS ranked_games_played integer NOT NULL DEFAULT 0
    CHECK (ranked_games_played >= 0);

ALTER TABLE public.ranked_match_results
  ADD COLUMN IF NOT EXISTS games_played integer NOT NULL DEFAULT 0
    CHECK (games_played >= 0);

-- Restore each existing player's completed-match count from the idempotency log.
UPDATE public.profiles AS profile
SET ranked_games_played = totals.games_played
FROM (
  SELECT player_id, count(*)::integer AS games_played
  FROM public.ranked_match_results
  GROUP BY player_id
) AS totals
WHERE profile.id = totals.player_id;

UPDATE public.ranked_match_results AS result
SET games_played = profile.ranked_games_played
FROM public.profiles AS profile
WHERE profile.id = result.player_id;

-- Unplaced players begin at the midpoint of the 0–2000 visible rating scale.
ALTER TABLE public.profiles ALTER COLUMN ranked_points SET DEFAULT 1000;
UPDATE public.profiles AS profile
SET ranked_points = 1000
WHERE profile.ranked_games_played = 0 AND profile.ranked_points = 0;

-- PostgreSQL cannot change a function's TABLE return shape with CREATE OR REPLACE.
DROP FUNCTION IF EXISTS public.apply_ranked_match_result(uuid, uuid, uuid);

CREATE FUNCTION public.apply_ranked_match_result(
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
  expected_score numeric;
  mmr_delta numeric(10, 2);
  points_delta integer;
  winner_points integer;
  loser_points integer;
BEGIN
  IF p_match_id IS NULL OR p_winner_id IS NULL OR p_loser_id IS NULL
     OR p_winner_id = p_loser_id THEN
    RAISE EXCEPTION 'A ranked result requires a match and two different players';
  END IF;

  PERFORM profile.id
  FROM public.profiles AS profile
  WHERE profile.id IN (p_winner_id, p_loser_id)
  ORDER BY profile.id
  FOR UPDATE;

  IF (SELECT count(*) FROM public.profiles AS profile
      WHERE profile.id IN (p_winner_id, p_loser_id)) <> 2 THEN
    RAISE EXCEPTION 'Ranked match player profile not found';
  END IF;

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

  SELECT profile.hidden_mmr, profile.ranked_points
  INTO winner_mmr, winner_points_before
  FROM public.profiles AS profile WHERE profile.id = p_winner_id;
  SELECT profile.hidden_mmr, profile.ranked_points
  INTO loser_mmr, loser_points_before
  FROM public.profiles AS profile WHERE profile.id = p_loser_id;

  expected_score := 1 / (1 + power(10::numeric, (loser_mmr - winner_mmr)::numeric / 400));
  mmr_delta := round(25 * (1 - expected_score), 2);
  points_delta := greatest(1, round(20 * (1 - expected_score))::integer);

  UPDATE public.profiles AS profile
  SET hidden_mmr = profile.hidden_mmr + mmr_delta,
      ranked_points = greatest(0, least(2000, profile.ranked_points + points_delta)),
      ranked_games_played = profile.ranked_games_played + 1
  WHERE profile.id = p_winner_id
  RETURNING profile.ranked_points INTO winner_points;

  UPDATE public.profiles AS profile
  SET hidden_mmr = profile.hidden_mmr - mmr_delta,
      ranked_points = greatest(0, least(2000, profile.ranked_points - points_delta)),
      ranked_games_played = profile.ranked_games_played + 1
  WHERE profile.id = p_loser_id
  RETURNING profile.ranked_points INTO loser_points;

  INSERT INTO public.ranked_match_results
    (match_id, player_id, hidden_mmr, ranked_points, mmr_change, points_change, games_played)
  SELECT p_match_id, profile.id, profile.hidden_mmr, profile.ranked_points,
         CASE WHEN profile.id = p_winner_id THEN mmr_delta ELSE -mmr_delta END,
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

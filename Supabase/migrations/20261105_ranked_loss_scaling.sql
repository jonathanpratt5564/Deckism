BEGIN;

-- Scale losses around the 1,000 RP midpoint for an equally rated match.
-- A base loss of 10 becomes 5 at 0 RP, 10 at 1,000 RP, and 15 at 2,000 RP.
-- Wins retain the existing gain amount.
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
  expected_score numeric;
  mmr_delta numeric(10, 2);
  points_delta integer;
  loser_points_delta integer;
  winner_points integer;
  loser_points integer;
BEGIN
  IF p_match_id IS NULL OR p_winner_id IS NULL OR p_loser_id IS NULL
     OR p_winner_id = p_loser_id THEN
    RAISE EXCEPTION 'A ranked result requires a match and two different players';
  END IF;

  -- Lock both profiles in a stable order to prevent concurrent match deadlocks.
  PERFORM profile.id
  FROM public.profiles AS profile
  WHERE profile.id IN (p_winner_id, p_loser_id)
  ORDER BY profile.id
  FOR UPDATE;

  IF (SELECT count(*) FROM public.profiles AS profile
      WHERE profile.id IN (p_winner_id, p_loser_id)) <> 2 THEN
    RAISE EXCEPTION 'Ranked match player profile not found';
  END IF;

  -- A retry returns the previously recorded result without applying it twice.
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
  loser_points_delta := ceil(
    points_delta * (1 + (loser_points_before - 1000)::numeric / 2000)
  )::integer;

  UPDATE public.profiles AS profile
  SET hidden_mmr = profile.hidden_mmr + mmr_delta,
      ranked_points = greatest(0, least(2000, profile.ranked_points + points_delta)),
      ranked_games_played = profile.ranked_games_played + 1
  WHERE profile.id = p_winner_id
  RETURNING profile.ranked_points INTO winner_points;

  UPDATE public.profiles AS profile
  SET hidden_mmr = profile.hidden_mmr - mmr_delta,
      ranked_points = greatest(0, least(2000, profile.ranked_points - loser_points_delta)),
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

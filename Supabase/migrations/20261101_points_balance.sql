BEGIN;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS points_balance integer NOT NULL DEFAULT 0
    CHECK (points_balance >= 0);

CREATE TABLE IF NOT EXISTS public.match_point_awards (
  match_id uuid NOT NULL,
  player_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  points integer NOT NULL CHECK (points >= 0),
  awarded_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (match_id, player_id)
);

ALTER TABLE public.match_point_awards ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.match_point_awards FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.prevent_client_points_balance_edit()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.points_balance IS DISTINCT FROM OLD.points_balance
     AND current_user NOT IN ('postgres', 'service_role') THEN
    RAISE EXCEPTION 'Points balance can only be changed by the reward service';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS profiles_protect_points_balance ON public.profiles;
CREATE TRIGGER profiles_protect_points_balance
BEFORE UPDATE OF points_balance ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.prevent_client_points_balance_edit();

CREATE OR REPLACE FUNCTION public.award_match_points(
  p_match_id uuid,
  p_player_id uuid,
  p_points integer
) RETURNS TABLE (awarded boolean, points_balance integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  inserted_match_id uuid;
BEGIN
  IF p_points < 0 THEN
    RAISE EXCEPTION 'Points award cannot be negative';
  END IF;

  INSERT INTO public.match_point_awards (match_id, player_id, points)
  VALUES (p_match_id, p_player_id, p_points)
  ON CONFLICT (match_id, player_id) DO NOTHING
  RETURNING match_id INTO inserted_match_id;

  IF inserted_match_id IS NOT NULL THEN
    UPDATE public.profiles AS profile
    SET points_balance = profile.points_balance + p_points
    WHERE profile.id = p_player_id
    RETURNING profile.points_balance INTO points_balance;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Player profile not found';
    END IF;
    awarded := true;
  ELSE
    SELECT profiles.points_balance INTO points_balance
    FROM public.profiles
    WHERE id = p_player_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Player profile not found';
    END IF;
    awarded := false;
  END IF;

  RETURN NEXT;
END;
$$;

REVOKE ALL ON FUNCTION public.award_match_points(uuid, uuid, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.award_match_points(uuid, uuid, integer) TO service_role;

COMMIT;

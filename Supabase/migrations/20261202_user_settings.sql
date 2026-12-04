-- Sound, gameplay and tutorial preferences saved to the account, so they
-- follow the player across logouts and devices.  The API validates the JSON
-- shape before writing, so the column stays a simple jsonb blob.
BEGIN;

CREATE TABLE IF NOT EXISTS public.user_settings (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  settings jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.user_settings ENABLE ROW LEVEL SECURITY;

-- The API uses the service role, but these policies keep direct authenticated
-- access limited to the player's own row if it is ever added later.
DROP POLICY IF EXISTS user_settings_read_own ON public.user_settings;
CREATE POLICY user_settings_read_own ON public.user_settings
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS user_settings_write_own ON public.user_settings;
CREATE POLICY user_settings_write_own ON public.user_settings
  FOR ALL TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

COMMIT;

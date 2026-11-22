-- Public, sanitized game snapshots and matching log entries for finished matches.
BEGIN;
ALTER TABLE public.match_results
  ADD COLUMN IF NOT EXISTS replay jsonb;
COMMIT;

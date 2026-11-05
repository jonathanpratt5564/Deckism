-- Apply after the deck creation and capacity migrations.
BEGIN;
-- Existing decks were never validated as complete; preserve them as drafts.
ALTER TABLE public.decks ADD COLUMN is_draft boolean NOT NULL DEFAULT true;
-- Completion must go through the trusted API's card-catalog validation.
-- Authenticated users may still insert their own drafts directly.
DROP POLICY decks_insert_own ON public.decks;
CREATE POLICY decks_insert_own ON public.decks
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id AND is_draft = true);
COMMIT;

-- Extra details saved with each finished match, for the match summary page.
-- Matches saved before this migration keep these columns empty, and the
-- summary page says those details weren't recorded.
-- Safe to run more than once.
BEGIN;
ALTER TABLE public.match_results
  ADD COLUMN IF NOT EXISTS started_at timestamptz,
  ADD COLUMN IF NOT EXISTS turn_count integer CHECK (turn_count IS NULL OR turn_count >= 0),
  -- A copy of each deck as it was in this match: { id, name, cards: [{ cardId, quantity }], apCardIds }.
  -- Copied because the deck can be edited or deleted later.
  ADD COLUMN IF NOT EXISTS winner_deck jsonb,
  ADD COLUMN IF NOT EXISTS loser_deck jsonb,
  -- { cardsPlayed, attacks, abilitiesUsed, lifeLeft, cardsOnField }
  ADD COLUMN IF NOT EXISTS winner_stats jsonb,
  ADD COLUMN IF NOT EXISTS loser_stats jsonb;
COMMIT;
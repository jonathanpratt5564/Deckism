-- Upgrade existing installations without renumbering decks or changing ownership.
BEGIN;
ALTER TABLE public.decks DROP CONSTRAINT IF EXISTS decks_slot_range;
ALTER TABLE public.decks ADD CONSTRAINT decks_slot_range CHECK (slot > 0);

CREATE OR REPLACE FUNCTION public.assign_deck_slot() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  -- Serialize allocations per owner, including service-role inserts.
  PERFORM 1 FROM public.profiles WHERE id = NEW.user_id FOR UPDATE;

  -- The first gap is where the slot exceeds its position in sorted order.
  SELECT coalesce(min(position) FILTER (WHERE slot > position), count(*) + 1)
  INTO NEW.slot
  FROM (
    SELECT slot, row_number() OVER (ORDER BY slot) AS position
    FROM public.decks WHERE user_id = NEW.user_id
  ) AS occupied;
  RETURN NEW;
END;
$$;
COMMIT;

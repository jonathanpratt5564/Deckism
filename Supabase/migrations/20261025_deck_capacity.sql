-- Apply after 20261025_create_decks.sql.
BEGIN;
LOCK TABLE public.decks IN ACCESS EXCLUSIVE MODE;
ALTER TABLE public.decks ADD COLUMN slot integer;
WITH numbered AS (
  SELECT id, row_number() OVER (PARTITION BY user_id ORDER BY created_at, id) AS position
  FROM public.decks
)
UPDATE public.decks SET slot = numbered.position FROM numbered WHERE decks.id = numbered.id;
ALTER TABLE public.decks ALTER COLUMN slot SET NOT NULL;
ALTER TABLE public.decks ADD CONSTRAINT decks_slot_range CHECK (slot > 0);
ALTER TABLE public.decks ADD CONSTRAINT decks_owner_slot_unique UNIQUE (user_id, slot);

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
CREATE TRIGGER decks_assign_slot BEFORE INSERT ON public.decks
FOR EACH ROW EXECUTE FUNCTION public.assign_deck_slot();
COMMIT;

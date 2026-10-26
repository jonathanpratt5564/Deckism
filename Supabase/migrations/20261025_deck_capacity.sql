-- RUN AFTER DOING20261025_create_decks.sql.
BEGIN;
LOCK TABLE public.decks IN ACCESS EXCLUSIVE MODE;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.decks GROUP BY user_id HAVING count(*) > 10) THEN
    RAISE EXCEPTION 'An account already has more than 10 decks; resolve this before applying the capacity migration.';
  END IF;
END;
$$;

ALTER TABLE public.decks ADD COLUMN slot integer;
WITH numbered AS (
  SELECT id, row_number() OVER (PARTITION BY user_id ORDER BY created_at, id) AS position
  FROM public.decks
)
UPDATE public.decks SET slot = numbered.position FROM numbered WHERE decks.id = numbered.id;
ALTER TABLE public.decks ALTER COLUMN slot SET NOT NULL;
ALTER TABLE public.decks ADD CONSTRAINT decks_slot_range CHECK (slot BETWEEN 1 AND 10);
ALTER TABLE public.decks ADD CONSTRAINT decks_owner_slot_unique UNIQUE (user_id, slot);

CREATE FUNCTION public.assign_deck_slot() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  -- Serialize slot allocation for the same account, including service-role inserts.
  PERFORM 1 FROM public.profiles WHERE id = NEW.user_id FOR UPDATE;
  SELECT candidate INTO NEW.slot FROM generate_series(1, 10) AS candidate
  WHERE NOT EXISTS (
    SELECT 1 FROM public.decks WHERE user_id = NEW.user_id AND slot = candidate
  ) ORDER BY candidate LIMIT 1;
  IF NEW.slot IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'DECK_CAPACITY_REACHED';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER decks_assign_slot BEFORE INSERT ON public.decks
FOR EACH ROW EXECUTE FUNCTION public.assign_deck_slot();
COMMIT;

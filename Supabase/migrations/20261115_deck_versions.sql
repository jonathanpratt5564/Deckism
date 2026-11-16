-- Apply after 20261104_deck_drafts.sql. History begins when this is applied.
BEGIN;
ALTER TABLE public.decks ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now();
UPDATE public.decks SET updated_at = created_at;
CREATE TABLE public.deck_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  deck_id uuid NOT NULL REFERENCES public.decks(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name text NOT NULL,
  cards jsonb NOT NULL,
  ap_card_ids text[] NOT NULL,
  is_draft boolean NOT NULL,
  saved_at timestamptz NOT NULL,
  archived_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX deck_versions_owner_deck_idx ON public.deck_versions(user_id, deck_id, archived_at DESC);
ALTER TABLE public.deck_versions ENABLE ROW LEVEL SECURITY;
CREATE POLICY deck_versions_select_own ON public.deck_versions
  FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);

CREATE FUNCTION public.archive_deck_version() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF ROW(OLD.name, OLD.cards, OLD.ap_card_ids, OLD.is_draft)
     IS DISTINCT FROM ROW(NEW.name, NEW.cards, NEW.ap_card_ids, NEW.is_draft) THEN
    INSERT INTO public.deck_versions(deck_id, user_id, name, cards, ap_card_ids, is_draft, saved_at)
    VALUES (OLD.id, OLD.user_id, OLD.name, OLD.cards, OLD.ap_card_ids, OLD.is_draft, OLD.updated_at);
    NEW.updated_at := clock_timestamp();
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER decks_archive_before_update BEFORE UPDATE ON public.decks
  FOR EACH ROW EXECUTE FUNCTION public.archive_deck_version();

-- Called only by the trusted API. Locking the deck serializes restores and saves;
-- the trigger archives the version actually replaced, in this transaction.
CREATE FUNCTION public.restore_deck_version(owner_id uuid, target_deck_id uuid, version_id uuid)
RETURNS SETOF public.decks LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE snapshot public.deck_versions;
BEGIN
  PERFORM 1 FROM public.decks WHERE id = target_deck_id AND user_id = owner_id FOR UPDATE;
  IF NOT FOUND THEN RETURN; END IF;
  SELECT * INTO snapshot FROM public.deck_versions
    WHERE id = version_id AND deck_id = target_deck_id AND user_id = owner_id;
  IF NOT FOUND THEN RETURN; END IF;
  RETURN QUERY UPDATE public.decks SET name = snapshot.name, cards = snapshot.cards,
    ap_card_ids = snapshot.ap_card_ids, is_draft = snapshot.is_draft
    WHERE id = target_deck_id AND user_id = owner_id RETURNING *;
END;
$$;
REVOKE ALL ON FUNCTION public.restore_deck_version(uuid, uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.restore_deck_version(uuid, uuid, uuid) TO service_role;
COMMIT;

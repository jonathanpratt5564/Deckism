-- Published deck snapshots are independent from their source deck, so readers
-- can still see what was shared if the owner later edits or deletes the draft.
CREATE TABLE public.community_decks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  source_deck_id uuid REFERENCES public.decks(id) ON DELETE SET NULL,
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 50),
  cards jsonb NOT NULL CHECK (jsonb_typeof(cards) = 'array'),
  ap_card_ids text[] NOT NULL DEFAULT '{}',
  published_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (owner_id, source_deck_id)
);

-- Lists are newest first; this supports the initial page and later "Show more"
-- requests without scanning every published deck.
CREATE INDEX community_decks_published_idx
  ON public.community_decks (published_at DESC, id DESC);
CREATE INDEX community_decks_owner_published_idx
  ON public.community_decks (owner_id, published_at DESC, id DESC);

ALTER TABLE public.community_decks ENABLE ROW LEVEL SECURITY;

-- The authenticated application can browse community posts. Writes are made by
-- the trusted API, which verifies source-deck ownership and deck validity.
CREATE POLICY community_decks_read ON public.community_decks
  FOR SELECT TO authenticated
  USING (true);

-- RUN IN SUPABASE SQL EDITOR
CREATE TABLE public.decks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 50),
  cards jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(cards) = 'array'),
  ap_card_ids text[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX decks_owner_created_idx ON public.decks(user_id, created_at, id);
ALTER TABLE public.decks ENABLE ROW LEVEL SECURITY;
CREATE POLICY decks_select_own ON public.decks
  FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
CREATE POLICY decks_insert_own ON public.decks
  FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);

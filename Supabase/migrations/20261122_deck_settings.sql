ALTER TABLE public.decks
  ADD COLUMN is_favorite boolean NOT NULL DEFAULT false,
  ADD COLUMN is_archived boolean NOT NULL DEFAULT false;

-- Up to three distinct main-deck cards selected by the owner for their profile.
ALTER TABLE public.profiles
  ADD COLUMN showcase_card_ids text[] NOT NULL DEFAULT '{}'
  CHECK (cardinality(showcase_card_ids) <= 3);

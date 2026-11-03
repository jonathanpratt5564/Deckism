-- Gacha packs: a Standard pack that's always open and Featured packs with start/end dates.
-- Each pack has its own list of cosmetics (separate from the shop), its own pity counter
-- per player, and a history of every card opened.
-- Run this in the Supabase SQL editor before starting the updated server.
BEGIN;
 
-- One row per pack the gacha page can show.
CREATE TABLE IF NOT EXISTS public.gacha_packs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,                   -- short id used in code and URLs, e.g. 'standard'
  name text NOT NULL,                          -- shown on the page, e.g. 'Standard Pack'
  kind text NOT NULL CHECK (kind IN ('standard', 'featured')),
  description text NOT NULL DEFAULT '',
  art_path text,                               -- optional pack picture in the cosmetics bucket
  cost integer NOT NULL DEFAULT 0 CHECK (cost >= 0), -- per card; 0 = free (schmeckles can plug in later)
  starts_at timestamptz,                       -- empty = no start limit
  ends_at timestamptz,                         -- empty = never ends (Standard)
  is_active boolean NOT NULL DEFAULT true,     -- switch a pack off without deleting it
  sort_order integer NOT NULL DEFAULT 0,       -- lower numbers show first
  CHECK (ends_at IS NULL OR starts_at IS NULL OR ends_at > starts_at)
);
 
-- Which cosmetics can come out of which pack.
-- is_featured marks the special items of a Featured pack: when a legendary is pulled there,
-- there's a 50% chance it's a featured one (100% if the last legendary wasn't).
CREATE TABLE IF NOT EXISTS public.gacha_pack_items (
  pack_id uuid NOT NULL REFERENCES public.gacha_packs(id) ON DELETE CASCADE,
  cosmetic_id uuid NOT NULL REFERENCES public.cosmetics(id) ON DELETE CASCADE,
  is_featured boolean NOT NULL DEFAULT false,
  PRIMARY KEY (pack_id, cosmetic_id)
);
 
-- Each player's pity counter per pack.
-- pity = cards opened since the last legendary (the 80th is guaranteed legendary).
-- guaranteed_featured = the last Featured legendary wasn't a featured item, so the next one will be.
-- version stops two rolls at the same moment from both using the same counter.
CREATE TABLE IF NOT EXISTS public.gacha_pity (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  pack_id uuid NOT NULL REFERENCES public.gacha_packs(id) ON DELETE CASCADE,
  pity integer NOT NULL DEFAULT 0 CHECK (pity >= 0),
  guaranteed_featured boolean NOT NULL DEFAULT false,
  version integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, pack_id)
);
 
-- Every card ever opened, for checking odds/pity and for future features like pull history.
CREATE TABLE IF NOT EXISTS public.gacha_pulls (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  pack_id uuid NOT NULL REFERENCES public.gacha_packs(id) ON DELETE CASCADE,
  cosmetic_id uuid NOT NULL REFERENCES public.cosmetics(id) ON DELETE CASCADE,
  rarity text NOT NULL,
  was_featured boolean NOT NULL DEFAULT false,
  was_pity boolean NOT NULL DEFAULT false,     -- legendary forced by pity
  duplicate boolean NOT NULL DEFAULT false,    -- already owned
  pulled_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS gacha_pulls_user_idx ON public.gacha_pulls (user_id, pulled_at DESC);
 
-- Only the server (service role) reads and writes these tables.
ALTER TABLE public.gacha_packs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gacha_pack_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gacha_pity ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gacha_pulls ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.gacha_packs, public.gacha_pack_items, public.gacha_pity, public.gacha_pulls
  FROM PUBLIC, anon, authenticated;
 
-- The Standard pack, starting with the prizes from the old gacha.
INSERT INTO public.gacha_packs (slug, name, kind, description, sort_order)
VALUES ('standard', 'Standard Pack', 'standard',
        'The permanent collection. Always available.', 0)
ON CONFLICT (slug) DO NOTHING;
 
INSERT INTO public.gacha_pack_items (pack_id, cosmetic_id)
SELECT p.id, c.id
FROM public.gacha_packs p
JOIN public.cosmetics c ON c.slug IN ('malevolent-shrine-banner', 'rin-avatar')
WHERE p.slug = 'standard'
ON CONFLICT DO NOTHING;
 
COMMIT;
 
-- ===================== How to add things later =====================
--
-- Add a cosmetic to the Standard pack:
--   INSERT INTO public.gacha_pack_items (pack_id, cosmetic_id)
--   SELECT p.id, c.id FROM public.gacha_packs p, public.cosmetics c
--   WHERE p.slug = 'standard' AND c.slug = 'your-cosmetic-slug';
--
-- Create a Featured pack that runs for two weeks:
--   INSERT INTO public.gacha_packs (slug, name, kind, description, starts_at, ends_at, sort_order)
--   VALUES ('shibuya', 'Shibuya Incident', 'featured', 'Limited time!', now(), now() + interval '14 days', 1);
--
-- Add a featured (rate-up) legendary to it, plus regular items:
--   INSERT INTO public.gacha_pack_items (pack_id, cosmetic_id, is_featured)
--   SELECT p.id, c.id, true FROM public.gacha_packs p, public.cosmetics c
--   WHERE p.slug = 'shibuya' AND c.slug = 'sukuna-domain-board';
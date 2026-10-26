-- Cosmetic inventory and gacha: rarity, unlock dates, map/card art slots, and the first gacha prize.
BEGIN;

-- Rarity for every cosmetic (sorting, filtering, and gacha odds).
ALTER TABLE public.cosmetics ADD COLUMN IF NOT EXISTS rarity text NOT NULL DEFAULT 'common';
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'cosmetics_rarity_check') THEN
    ALTER TABLE public.cosmetics ADD CONSTRAINT cosmetics_rarity_check
      CHECK (rarity IN ('common', 'rare', 'epic', 'legendary'));
  END IF;
END;
$$;

-- When each cosmetic was unlocked (the "Newest first" sort).
ALTER TABLE public.user_cosmetics ADD COLUMN IF NOT EXISTS acquired_at timestamptz NOT NULL DEFAULT now();

-- Equipped map art (board) and card art (card back), next to avatar_id and banner_id.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS board_id uuid REFERENCES public.cosmetics(id),
  ADD COLUMN IF NOT EXISTS card_back_id uuid REFERENCES public.cosmetics(id);

-- First gacha prize. Upload its picture to the cosmetics bucket at banners/malevolent-shrine.png.
-- To add more prizes later: insert another cosmetic, then add its slug to server/services/gachaPool.js.
INSERT INTO public.cosmetics (slug, name, type, image_path, rarity, is_active, is_free, is_default)
SELECT 'malevolent-shrine-banner', 'Malevolent Shrine', 'banner',
       'cosmetics/banners/malevolent-shrine.png', 'epic', true, false, false
WHERE NOT EXISTS (SELECT 1 FROM public.cosmetics WHERE slug = 'malevolent-shrine-banner');

COMMIT;
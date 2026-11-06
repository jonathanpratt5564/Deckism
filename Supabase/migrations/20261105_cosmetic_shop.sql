BEGIN;

ALTER TABLE public.cosmetics
  ADD COLUMN IF NOT EXISTS price integer NOT NULL DEFAULT 0 CHECK (price >= 0);

-- Existing paid cosmetics enter the shop at a usable default price. Adjust per item as needed.
UPDATE public.cosmetics
SET price = CASE rarity
  WHEN 'common' THEN 100
  WHEN 'rare' THEN 250
  WHEN 'epic' THEN 500
  WHEN 'legendary' THEN 1000
  ELSE 100
END
WHERE NOT is_free AND price = 0;

CREATE OR REPLACE FUNCTION public.purchase_shop_cosmetic(
  p_user_id uuid,
  p_cosmetic_id uuid
) RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  item_price integer;
  new_balance integer;
BEGIN
  SELECT c.price INTO item_price
  FROM public.cosmetics AS c
  WHERE c.id = p_cosmetic_id AND c.is_active AND NOT c.is_free;
  IF NOT FOUND THEN RAISE EXCEPTION 'item is not for sale'; END IF;

  IF EXISTS (
    SELECT 1 FROM public.user_cosmetics
    WHERE user_id = p_user_id AND cosmetic_id = p_cosmetic_id
  ) THEN RAISE EXCEPTION 'already own item'; END IF;

  UPDATE public.profiles
  SET points_balance = points_balance - item_price
  WHERE id = p_user_id AND points_balance >= item_price
  RETURNING points_balance INTO new_balance;
  IF NOT FOUND THEN RAISE EXCEPTION 'not enough points'; END IF;

  INSERT INTO public.user_cosmetics (user_id, cosmetic_id)
  VALUES (p_user_id, p_cosmetic_id);
  RETURN new_balance;
END;
$$;

REVOKE ALL ON FUNCTION public.purchase_shop_cosmetic(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.purchase_shop_cosmetic(uuid, uuid) TO service_role;

COMMIT;

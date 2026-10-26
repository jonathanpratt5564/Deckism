// Everything the gacha can give out.
//
// To add a new prize:
//   1. Add the cosmetic to the `cosmetics` table in Supabase (with a slug, type, rarity, and image).
//   2. Add a line here with its slug.
//
// `weight` controls how often it's picked compared with the other prizes.
// Leave it out to use the default for the cosmetic's rarity (see RARITY_WEIGHTS).
// Example: a prize with weight 10 is picked twice as often as one with weight 5.
export const GACHA_POOL = [
  { slug: "malevolent-shrine-banner" },
  { slug: "rin-avatar" },
];

// Default weights by rarity: rarer prizes come up less often.
export const RARITY_WEIGHTS = {
  common: 60,
  rare: 25,
  epic: 12,
  legendary: 3,
};

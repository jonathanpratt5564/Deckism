// Each tier covers a 100-point band; the final tier includes the 2000-point cap.
export const RANK_TIERS = [
  { name: "Paper", image: "paper.svg" },
  { name: "Cardboard", image: "cardboard.svg" },
  { name: "Wood", image: "wood.svg" },
  { name: "Stone", image: "stone.svg" },
  { name: "Bronze", image: "bronze.svg" },
  { name: "Silver", image: "silver.svg" },
  { name: "Gold", image: "gold.svg" },
  { name: "Platinum", image: "plat.svg" },
  { name: "Diamond", image: "diamond.svg" },
  { name: "Emerald", image: "emerald.svg" },
  { name: "Ruby", image: "ruby.svg" },
  { name: "Obsidian", image: "obsidian.svg" },
  { name: "Champion", image: "champion.svg" },
  { name: "Grand Champion", image: "grand-champion.svg" },
  { name: "Master", image: "master.svg" },
  { name: "Grandmaster", image: "grandmaster.svg" },
  { name: "Ancient", image: "ancient.svg" },
  { name: "Legendary", image: "legendary.svg" },
  { name: "Mythical", image: "mythical.svg" },
  { name: "Divine Immortal", image: "divine-immortal.svg" },
] as const;

export function getRankTier(points: number) {
  const safePoints = Number.isFinite(points)
    ? Math.max(0, Math.min(2000, Math.floor(points)))
    : 0;
  const index = Math.min(RANK_TIERS.length - 1, Math.floor(safePoints / 100));
  return { tier: index + 1, ...RANK_TIERS[index] };
}

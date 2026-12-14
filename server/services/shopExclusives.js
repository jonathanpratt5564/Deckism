// Deterministically keeps half of individually buyable legendaries exclusive to Gacha.
export function getGachaOnlyLegendaryIds(cosmetics) {
  const legendaries = (cosmetics ?? [])
    .filter((item) => item && item.rarity === "legendary")
    .slice()
    .sort((a, b) =>
      String(a.slug ?? a.id).localeCompare(String(b.slug ?? b.id)) ||
      String(a.id).localeCompare(String(b.id)),
    );
  const gachaOnly = new Set();
  for (let i = 1; i < legendaries.length; i += 2) {
    gachaOnly.add(legendaries[i].id);
  }
  return gachaOnly;
}

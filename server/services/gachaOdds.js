// The rules for opening gacha packs. No database code here, so the odds can be tested on their own.
//
// - Each card's rarity is random: common 60%, rare 28%, epic 10%, legendary 2%
//   (only counting rarities the pack actually has).
// - Pity: the 80th card since your last legendary is always legendary.
// - 10-pulls always contain at least one rare or better.
// - Featured packs: a legendary has a 50% chance to be a featured item. If you miss,
//   your next legendary in that pack is guaranteed to be featured.

export const RARITY_ODDS = { common: 60, rare: 28, epic: 10, legendary: 2 };
export const RARITY_ORDER = ["common", "rare", "epic", "legendary"];
export const PITY_LIMIT = 80;
export const FEATURED_RATE = 0.5;
export const PULL_SIZES = [1, 10];

// Pick one entry from [{ value, weight }] using a random number from 0 up to 1.
function pickWeighted(entries, random) {
  const total = entries.reduce((sum, entry) => sum + entry.weight, 0);
  let ticket = random() * total;
  for (const entry of entries) {
    if (ticket < entry.weight) return entry.value;
    ticket -= entry.weight;
  }
  return entries[entries.length - 1].value;
}

function pickOne(list, random) {
  return list[Math.min(list.length - 1, Math.floor(random() * list.length))];
}

// Rarities this pack can give, with their weights.
function rarityWeights(items) {
  return RARITY_ORDER.filter((rarity) =>
    items.some((item) => item.rarity === rarity),
  ).map((rarity) => ({
    value: rarity,
    weight: RARITY_ODDS[rarity],
  }));
}

// The chance of each rarity per card for this pack, e.g. { common: 0.6, ... }, for showing odds.
export function rarityChances(items) {
  const weights = rarityWeights(items);
  const total = weights.reduce((sum, entry) => sum + entry.weight, 0);
  return Object.fromEntries(
    weights.map((entry) => [entry.value, total > 0 ? entry.weight / total : 0]),
  );
}

// Opens `count` cards.
//   items: [{ id, rarity, isFeatured }] in this pack
//   state: { pity, guaranteedFeatured } for this player and pack
// Returns the cards (in order) and the player's new state. Does not change `state`.
export function rollPack({
  items,
  count,
  state,
  featuredPack = false,
  random = Math.random,
}) {
  if (!PULL_SIZES.includes(count))
    throw new Error("You can open 1 or 10 cards at a time.");
  if (!items?.length) throw new Error("This pack has no prizes.");

  const legendaries = items.filter((item) => item.rarity === "legendary");
  let pity = state?.pity ?? 0;
  let guaranteedFeatured = state?.guaranteedFeatured ?? false;
  let gotRarePlus = false;
  const cards = [];

  for (let index = 0; index < count; index += 1) {
    pity += 1;
    const isLastOfTen = count === 10 && index === count - 1;
    let rarity;
    let wasPity = false;

    if (pity >= PITY_LIMIT && legendaries.length > 0) {
      rarity = "legendary";
      wasPity = true;
    } else {
      let weights = rarityWeights(items);
      // Last card of a 10-pull with nothing rare yet: only rare or better can come out.
      if (isLastOfTen && !gotRarePlus) {
        const rarePlus = weights.filter((entry) => entry.value !== "common");
        if (rarePlus.length > 0) weights = rarePlus;
      }
      rarity = pickWeighted(weights, random);
    }

    let item;
    let wasFeatured = false;
    if (rarity === "legendary") {
      pity = 0;
      const featured = legendaries.filter((entry) => entry.isFeatured);
      const regular = legendaries.filter((entry) => !entry.isFeatured);
      if (featuredPack && featured.length > 0) {
        const winsFeatured =
          regular.length === 0 ||
          guaranteedFeatured ||
          random() < FEATURED_RATE;
        item = pickOne(winsFeatured ? featured : regular, random);
        wasFeatured = winsFeatured;
        guaranteedFeatured = !winsFeatured;
      } else {
        item = pickOne(legendaries, random);
      }
    } else {
      item = pickOne(
        items.filter((entry) => entry.rarity === rarity),
        random,
      );
    }

    if (rarity !== "common") gotRarePlus = true;
    // A pack with no legendaries can't reset pity, so it just stays at the limit.
    pity = Math.min(pity, PITY_LIMIT);
    cards.push({
      item,
      rarity,
      wasPity,
      wasFeatured: wasFeatured || Boolean(item.isFeatured),
    });
  }

  return { cards, state: { pity, guaranteedFeatured } };
}

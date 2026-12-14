import { supabaseAdmin } from "../auth.js";
import { cardsById } from "../../shared/src/cards/index.ts";
import { getRankTier } from "../../shared/src/rankTiers.ts";

function addImageUrls(cosmetics) {
  return (cosmetics ?? []).map((cosmetic) => {
    const storagePath = cosmetic.image_path.replace(/^cosmetics\//, "");
    const { data } = supabaseAdmin.storage
      .from("cosmetics")
      .getPublicUrl(storagePath);
    return { ...cosmetic, image_url: data.publicUrl };
  });
}

async function validateOwnedCosmetic(userId, cosmeticId, type) {
  const { data: ownership, error: ownershipError } = await supabaseAdmin
    .from("user_cosmetics")
    .select("cosmetic_id")
    .eq("user_id", userId)
    .eq("cosmetic_id", cosmeticId)
    .maybeSingle();

  if (ownershipError) {
    throw new Error(`Could not verify ${type} ownership: ${ownershipError.message}`);
  }
  if (!ownership) {
    const error = new Error(`You do not own that ${type}.`);
    error.status = 400;
    throw error;
  }

  const { data: cosmetic, error: cosmeticError } = await supabaseAdmin
    .from("cosmetics")
    .select("id")
    .eq("id", cosmeticId)
    .eq("type", type)
    .maybeSingle();

  if (cosmeticError) {
    throw new Error(`Could not verify ${type} type: ${cosmeticError.message}`);
  }
  if (!cosmetic) {
    const error = new Error(`That cosmetic is not a ${type}.`);
    error.status = 400;
    throw error;
  }
}

export async function getProfile(userId, { summary = false } = {}) {
  const avatarCosmeticType = "avatar";
  const bannerCosmeticType = "banner";

  if (summary) {
    const { data: profile, error: profileError } = await supabaseAdmin
      .from("profiles")
      .select("id, username, description, avatar_id, banner_id, favorite_card_id, favorite_deck_id, showcase_card_ids, is_public, points_balance, ranked_points, ranked_games_played")
      .eq("id", userId)
      .single();

    if (profileError) {
      throw new Error(`Could not load profile: ${profileError.message}`);
    }

    const equippedIds = [...new Set([profile.avatar_id, profile.banner_id].filter(Boolean))];
    const { data: equippedRows, error: cosmeticsError } =
      equippedIds.length > 0
        ? await supabaseAdmin
            .from("cosmetics")
            .select("id, slug, name, type, image_path")
            .in("id", equippedIds)
        : { data: [], error: null };

    if (cosmeticsError) {
      throw new Error(`Could not load equipped cosmetics: ${cosmeticsError.message}`);
    }

    const cosmeticsWithUrls = addImageUrls(equippedRows);
    const avatar = cosmeticsWithUrls.find((cosmetic) => cosmetic.id === profile.avatar_id && cosmetic.type === avatarCosmeticType) ?? null;
    const banner = cosmeticsWithUrls.find((cosmetic) => cosmetic.id === profile.banner_id && cosmetic.type === bannerCosmeticType) ?? null;
    const rank = profile.ranked_games_played >= 5
      ? getRankTier(profile.ranked_points ?? 0)
      : null;
    const { data: rankImage } = supabaseAdmin.storage
      .from("rank")
      .getPublicUrl(rank?.image ?? "unranked.svg");

    return {
      ...profile,
      ranked_points: profile.ranked_games_played >= 5 ? profile.ranked_points : null,
      rank: {
        tier: rank?.tier ?? null,
        name: rank?.name ?? null,
        imageUrl: rankImage?.publicUrl ?? "",
        gamesPlayed: profile.ranked_games_played ?? 0,
        placementGamesRemaining: Math.max(0, 5 - (profile.ranked_games_played ?? 0)),
      },
      avatar,
      banner,
    };
  }

  //Fetch profile and owned cosmetic IDs in parallel.
  const [
    { data: profile, error: profileError },
    { data: ownedRows, error: ownedError },
  ] = await Promise.all([
    supabaseAdmin
      .from("profiles")
      .select("id, username, description, avatar_id, banner_id, favorite_card_id, favorite_deck_id, showcase_card_ids, is_public, points_balance, ranked_points, ranked_games_played")
      .eq("id", userId)
      .single(),
    supabaseAdmin
      .from("user_cosmetics")
      .select("cosmetic_id")
      .eq("user_id", userId),
  ]);

  if (profileError) {
    throw new Error(`Could not load profile: ${profileError.message}`);
  }
  if (ownedError) {
    throw new Error(`Could not load owned cosmetics: ${ownedError.message}`);
  }

  const ownedIds = (ownedRows ?? []).map((row) => row.cosmetic_id);
  const { data: ownedCosmetics, error: cosmeticsError } =
    ownedIds.length > 0
      ? await supabaseAdmin
          .from("cosmetics")
          .select("id, slug, name, type, image_path")
          .in("type", [avatarCosmeticType, bannerCosmeticType])
          .in("id", ownedIds)
      : { data: [], error: null };

  if (cosmeticsError) {
    throw new Error(`Could not load available cosmetics: ${cosmeticsError.message}`);
  }

  const cosmeticsWithUrls = addImageUrls(ownedCosmetics);
  const avatarsWithImageUrls = cosmeticsWithUrls.filter((c) => c.type === avatarCosmeticType);
  const bannersWithImageUrls = cosmeticsWithUrls.filter((c) => c.type === bannerCosmeticType);

  //Match selected cosmetic IDs to their full cosmetic records.
  const avatar = avatarsWithImageUrls.find((cosmetic) => cosmetic.id === profile.avatar_id) ?? null;
  const banner = bannersWithImageUrls.find((cosmetic) => cosmetic.id === profile.banner_id) ?? null;
  const rank = profile.ranked_games_played >= 5
    ? getRankTier(profile.ranked_points ?? 0)
    : null;
  const { data: rankImage } = supabaseAdmin.storage
    .from("rank")
    .getPublicUrl(rank?.image ?? "unranked.svg");

  //Return profile details and every owned cosmetic that can be equipped.
  return {
    ...profile,
    ranked_points: profile.ranked_games_played >= 5 ? profile.ranked_points : null,
    rank: {
      tier: rank?.tier ?? null,
      name: rank?.name ?? null,
      imageUrl: rankImage?.publicUrl ?? "",
      gamesPlayed: profile.ranked_games_played ?? 0,
      placementGamesRemaining: Math.max(0, 5 - (profile.ranked_games_played ?? 0)),
    },
    avatar,
    availableAvatars: avatarsWithImageUrls,
    banner,
    availableBanners: bannersWithImageUrls,
  };
}

export async function updateProfile(userId, { username, description, avatarId, bannerId, favoriteCardId, favoriteDeckId, showcaseCardIds, isPublic }) {
  //Trim text and enforce username rules 
  const cleanUsername = typeof username === "string" ? username.trim() : "";
  const cleanDescription = typeof description === "string" ? description.trim() : "";

  if (!/^[A-Za-z0-9_]{3,15}$/.test(cleanUsername)) {
    const error = new Error("Username must be 3-15 letters, numbers, or underscores.");
    error.status = 400;
    throw error;
  }

  //Only allow selecting an avatar the user owns
  if (avatarId !== null && avatarId !== undefined) {
    await validateOwnedCosmetic(userId, avatarId, "avatar");
  }

  //Only allow selecting a banner the user owns.
  if (bannerId !== null && bannerId !== undefined) {
    await validateOwnedCosmetic(userId, bannerId, "banner");
  }

  if (favoriteCardId !== null && favoriteCardId !== undefined &&
      (typeof favoriteCardId !== "string" || !cardsById[favoriteCardId])) {
    const error = new Error("That favorite card does not exist.");
    error.status = 400;
    throw error;
  }

  let featuredDeck = null;
  if (favoriteDeckId !== null && favoriteDeckId !== undefined) {
    const { data: deck, error: deckError } = await supabaseAdmin
      .from("decks")
      .select("id, cards")
      .eq("id", favoriteDeckId)
      .eq("user_id", userId)
      .maybeSingle();
    if (deckError) throw new Error(`Could not verify favorite deck: ${deckError.message}`);
    if (!deck) {
      const error = new Error("You can only feature one of your own decks.");
      error.status = 400;
      throw error;
    }
    featuredDeck = deck;
  }

  const selectedShowcaseCards = showcaseCardIds ?? [];
  if (!Array.isArray(selectedShowcaseCards) || selectedShowcaseCards.length > 3 ||
      selectedShowcaseCards.some((cardId) => typeof cardId !== "string") ||
      new Set(selectedShowcaseCards).size !== selectedShowcaseCards.length) {
    throw Object.assign(new Error("Choose up to three different showcase cards."), { status: 400 });
  }
  if (selectedShowcaseCards.length > 0) {
    if (!featuredDeck) {
      throw Object.assign(new Error("Choose a featured deck before selecting showcase cards."), { status: 400 });
    }
    const deckCardIds = new Set((featuredDeck.cards ?? []).map((entry) => entry.cardId));
    if (selectedShowcaseCards.some((cardId) => !deckCardIds.has(cardId))) {
      throw Object.assign(new Error("Showcase cards must come from your featured deck."), { status: 400 });
    }
  }

  if (isPublic !== undefined && typeof isPublic !== "boolean") {
    const error = new Error("Profile visibility must be public or private.");
    error.status = 400;
    throw error;
  }

  //Save the validated fields to this user's profile row.
  const fields = {
    username: cleanUsername,
    description: cleanDescription,
    avatar_id: avatarId ?? null,
    banner_id: bannerId ?? null,
    favorite_card_id: favoriteCardId ?? null,
    favorite_deck_id: favoriteDeckId ?? null,
    showcase_card_ids: selectedShowcaseCards,
  };
  if (typeof isPublic === "boolean") fields.is_public = isPublic;

  const { data: profile, error: updateError } = await supabaseAdmin
    .from("profiles")
    .update(fields)
    .eq("id", userId)
    .select("id, username, description, avatar_id, banner_id, favorite_card_id, favorite_deck_id, showcase_card_ids, is_public")
    .single();

  if (updateError) {
    throw new Error(`Could not save profile: ${updateError.message}`);
  }

  return profile;
}

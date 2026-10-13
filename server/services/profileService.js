import { supabaseAdmin } from "../auth.js";

export async function getProfile(userId) {
  //Currently returns avatar cosmetics.
  //Change later on to support another cosmetic
  const cosmeticType = "avatar";

  //Get the user's profile, including the ID of their selected avatar
  const { data: profile, error: profileError } = await supabaseAdmin
    .from("profiles")
    .select("id, username, description, avatar_id")
    .eq("id", userId)
    .single();

  if (profileError) {
    throw new Error(`Could not load profile: ${profileError.message}`);
  }

  //Get the ID of cosmetics this user owns
  const { data: ownedRows, error: ownedError } = await supabaseAdmin
    .from("user_cosmetics")
    .select("cosmetic_id")
    .eq("user_id", userId);

  if (ownedError) {
    throw new Error(`Could not load owned cosmetics: ${ownedError.message}`);
  }

  const ownedIds = (ownedRows ?? []).map((row) => row.cosmetic_id);

  //Does a cosmetics query, filters limit it to owned avatars
  const cosmeticsQuery = supabaseAdmin
    .from("cosmetics")
    .select("id, slug, name, type, image_path");

  //If the user owns no cosmetics, return an empty list
  const { data: availableAvatars, error: cosmeticsError } =
    ownedIds.length > 0
      ? await cosmeticsQuery
        .eq("type", cosmeticType)
        .in("id", ownedIds)
      : { data: [], error: null };

  if (cosmeticsError) {
    throw new Error(`Could not load available cosmetics: ${cosmeticsError.message}`);
  }

  //Convert each bucket path into a URL the browser can load
  const avatarsWithImageUrls = (availableAvatars ?? []).map((cosmetic) => {
    //The database path includes the bucket name, so remove that prefix first
    const storagePath = cosmetic.image_path.replace(/^cosmetics\//, "");
    const { data } = supabaseAdmin.storage
      .from("cosmetics")
      .getPublicUrl(storagePath);

    return { ...cosmetic, image_url: data.publicUrl };
  });

  //Match the selected avatar ID to its full cosmetics record
  const avatar = avatarsWithImageUrls.find((cosmetic) => cosmetic.id === profile.avatar_id) ?? null;

  //Return profile details, the selected avatar, and all available avatars
  return {
    ...profile,
    avatar,
    availableAvatars: avatarsWithImageUrls,
  };
}

export async function updateProfile(userId, { username, description, avatarId }) {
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
    const { data: ownership, error: ownershipError } = await supabaseAdmin
      .from("user_cosmetics")
      .select("cosmetic_id")
      .eq("user_id", userId)
      .eq("cosmetic_id", avatarId)
      .maybeSingle();

    if (ownershipError) {
      throw new Error(`Could not verify avatar ownership: ${ownershipError.message}`);
    }
    if (!ownership) {
      const error = new Error("You do not own that avatar.");
      error.status = 400;
      throw error;
    }

    const { data: avatar, error: avatarError } = await supabaseAdmin
      .from("cosmetics")
      .select("id")
      .eq("id", avatarId)
      .eq("type", "avatar")
      .maybeSingle();

    if (avatarError) {
      throw new Error(`Could not verify avatar type: ${avatarError.message}`);
    }
    if (!avatar) {
      const error = new Error("That cosmetic is not an avatar.");
      error.status = 400;
      throw error;
    }
  }

  //Save the validated fields to this user's profile row.
  const { data: profile, error: updateError } = await supabaseAdmin
    .from("profiles")
    .update({
      username: cleanUsername,
      description: cleanDescription,
      avatar_id: avatarId ?? null,
    })
    .eq("id", userId)
    .select("id, username, description, avatar_id")
    .single();

  if (updateError) {
    throw new Error(`Could not save profile: ${updateError.message}`);
  }

  return profile;
}

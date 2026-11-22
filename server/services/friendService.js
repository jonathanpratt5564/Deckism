function httpError(message, status) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function requireUserId(userId) {
  if (typeof userId !== "string" || !userId.trim()) {
    throw httpError("Invalid player ID.", 400);
  }
}

export function createFriendService(database, { isOnline = () => false } = {}) {
  async function requestRows(userId, column, status) {
    const { data, error } = await database
      .from("friend_requests")
      .select("requester_id, recipient_id, status, created_at")
      .eq(column, userId)
      .eq("status", status)
      .order("created_at", { ascending: false });
    if (error) throw new Error(`Could not load friend requests: ${error.message}`);
    return data ?? [];
  }

  async function players(ids) {
    if (ids.length === 0) return [];
    const { data, error } = await database
      .from("profiles")
      .select("id, username, avatar_id, is_public")
      .in("id", ids);
    if (error) throw new Error(`Could not load friend profiles: ${error.message}`);
    const avatarIds = (data ?? []).map((row) => row.avatar_id).filter(Boolean);
    const { data: avatars, error: avatarError } = avatarIds.length
      ? await database.from("cosmetics").select("id, name, rarity, image_path").in("id", avatarIds)
      : { data: [], error: null };
    if (avatarError) throw new Error(`Could not load friend avatars: ${avatarError.message}`);
    const avatarById = new Map((avatars ?? []).map((avatar) => [avatar.id, avatar]));
    return (data ?? []).map((player) => {
      const avatar = avatarById.get(player.avatar_id);
      const storagePath = (avatar?.image_path ?? "").replace(/^cosmetics\//, "");
      const imageUrl = storagePath
        ? database.storage.from("cosmetics").getPublicUrl(storagePath).data?.publicUrl ?? ""
        : "";
      return {
        id: player.id,
        username: player.username,
        isPrivate: !player.is_public,
        online: player.is_public ? isOnline(player.id) : null,
        avatar: avatar ? { id: avatar.id, name: avatar.name, rarity: avatar.rarity ?? "common", imageUrl } : null,
      };
    });
  }

  async function onePlayer(userId) {
    const result = await players([userId]);
    if (!result[0]) throw httpError("Player not found.", 404);
    return result[0];
  }

  return {
    async getSocial(userId) {
      const [sent, received, acceptedSent, acceptedReceived] = await Promise.all([
        requestRows(userId, "requester_id", "pending"),
        requestRows(userId, "recipient_id", "pending"),
        requestRows(userId, "requester_id", "accepted"),
        requestRows(userId, "recipient_id", "accepted"),
      ]);
      const outgoingIds = sent.map((row) => row.recipient_id);
      const incomingIds = received.map((row) => row.requester_id);
      const friendIds = [...new Set([...acceptedSent.map((row) => row.recipient_id), ...acceptedReceived.map((row) => row.requester_id)])];
      const people = await players([...new Set([...outgoingIds, ...incomingIds, ...friendIds])]);
      const byId = new Map(people.map((player) => [player.id, player]));
      return {
        friends: friendIds.map((id) => byId.get(id)).filter(Boolean),
        outgoing: outgoingIds.map((id) => byId.get(id)).filter(Boolean),
        incoming: incomingIds.map((id) => byId.get(id)).filter(Boolean),
      };
    },

    async sendRequest(userId, recipientId) {
      requireUserId(recipientId);
      if (userId === recipientId) throw httpError("You cannot add yourself as a friend.", 400);
      await onePlayer(recipientId);
      const { data: reverse, error: reverseError } = await database.from("friend_requests")
        .select("requester_id, recipient_id, status").eq("requester_id", recipientId).eq("recipient_id", userId).maybeSingle();
      if (reverseError) throw new Error(`Could not send friend request: ${reverseError.message}`);
      if (reverse?.status === "pending") throw httpError("This player has already sent you a friend request.", 409);
      if (reverse?.status === "accepted") throw httpError("You are already friends.", 409);
      const { error } = await database.from("friend_requests").insert({ requester_id: userId, recipient_id: recipientId });
      if (error) throw httpError(error.code === "23505" ? "Friend request already exists." : `Could not send friend request: ${error.message}`, error.code === "23505" ? 409 : 500);
      return { player: await onePlayer(recipientId) };
    },

    async acceptRequest(userId, requesterId) {
      const { data, error } = await database.from("friend_requests")
        .update({ status: "accepted", responded_at: new Date().toISOString() })
        .eq("requester_id", requesterId).eq("recipient_id", userId).eq("status", "pending").select().maybeSingle();
      if (error) throw new Error(`Could not accept friend request: ${error.message}`);
      if (!data) throw httpError("Friend request not found.", 404);
      return { player: await onePlayer(requesterId) };
    },

    async dismissRequest(userId, otherUserId) {
      const { data, error } = await database.from("friend_requests").delete()
        .or(`and(requester_id.eq.${userId},recipient_id.eq.${otherUserId},status.eq.pending),and(requester_id.eq.${otherUserId},recipient_id.eq.${userId},status.eq.pending)`)
        .select();
      if (error) throw new Error(`Could not remove friend request: ${error.message}`);
      if (!data?.length) throw httpError("Friend request not found.", 404);
    },

    async removeFriend(userId, otherUserId) {
      const { data, error } = await database.from("friend_requests").delete()
        .or(`and(requester_id.eq.${userId},recipient_id.eq.${otherUserId},status.eq.accepted),and(requester_id.eq.${otherUserId},recipient_id.eq.${userId},status.eq.accepted)`)
        .select();
      if (error) throw new Error(`Could not remove friend: ${error.message}`);
      if (!data?.length) throw httpError("Friend not found.", 404);
    },
  };
}

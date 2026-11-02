const OFFLINE_MARKER = "guest_offline_since";
const DEFAULT_OFFLINE_TTL_MS = 24 * 60 * 60 * 1000;

export function createGuestAccountCleanup(admin, {
  offlineTtlMs = DEFAULT_OFFLINE_TTL_MS,
  now = () => Date.now(),
  isOnline = () => false,
  logger = console,
} = {}) {
  async function updateOfflineMarker(userId, offlineSince) {
    const { data, error: fetchError } = await admin.auth.admin.getUserById(userId);
    if (fetchError) throw fetchError;
    const appMetadata = { ...(data.user?.app_metadata ?? {}) };
    if (offlineSince) appMetadata[OFFLINE_MARKER] = offlineSince;
    else delete appMetadata[OFFLINE_MARKER];

    const { error } = await admin.auth.admin.updateUserById(userId, {
      app_metadata: appMetadata,
    });
    if (error) throw error;
  }

  async function markOnline(user) {
    if (!user?.isGuest) return;
    try {
      await updateOfflineMarker(user.id, null);
    } catch (error) {
      logger.error("Could not clear guest offline marker:", error);
    }
  }

  async function markOffline(user) {
    if (!user?.isGuest) return;
    try {
      await updateOfflineMarker(user.id, new Date(now()).toISOString());
    } catch (error) {
      logger.error("Could not record guest offline time:", error);
    }
  }

  async function sweep() {
    const cutoff = now() - offlineTtlMs;
    let page = 1;
    const perPage = 1000;

    while (true) {
      const { data, error } = await admin.auth.admin.listUsers({ page, perPage });
      if (error) throw error;
      const users = data.users ?? [];
      for (const user of users) {
        if (user.is_anonymous !== true || isOnline(user.id)) continue;
        const offlineSince = Date.parse(user.app_metadata?.[OFFLINE_MARKER] ?? "");
        if (!Number.isFinite(offlineSince) || offlineSince > cutoff) continue;

        const { error: deleteError } = await admin.auth.admin.deleteUser(user.id);
        if (deleteError) logger.error(`Could not delete expired guest ${user.id}:`, deleteError);
      }

      if (users.length < perPage) break;
      page += 1;
    }
  }

  async function markUntrackedGuestsOffline() {
    let page = 1;
    const perPage = 1000;
    while (true) {
      const { data, error } = await admin.auth.admin.listUsers({ page, perPage });
      if (error) throw error;
      const users = data.users ?? [];
      for (const user of users) {
        if (user.is_anonymous !== true || user.app_metadata?.[OFFLINE_MARKER]) continue;
        await markOffline({ id: user.id, isGuest: true });
      }
      if (users.length < perPage) break;
      page += 1;
    }
  }

  return { markOnline, markOffline, markUntrackedGuestsOffline, sweep };
}

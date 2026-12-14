// Sound, gameplay and tutorial preferences stored on the player's account.
// Every value is validated here so a bad request can't save a broken setting.

export const DEFAULT_USER_SETTINGS = Object.freeze({
    musicVolume: 60,
    sfxVolume: 80,
    musicMuted: false,
    sfxMuted: false,
    confirmEndPhase: false,
    confirmEndTurn: true,
    confirmAttack: true,
    confirmPlayCard: false,
    confirmEffect: true,
    confirmConcede: true,
    autoPhase: false,
    tutorialSeen: false,
    twoFactorEmail: false,
  });
  
  const VOLUME_KEYS = ["musicVolume", "sfxVolume"];
  const BOOLEAN_KEYS = [
    "musicMuted",
    "sfxMuted",
    "confirmEndPhase",
    "confirmEndTurn",
    "confirmAttack",
    "confirmPlayCard",
    "confirmEffect",
    "confirmConcede",
    "autoPhase",
    "tutorialSeen",
    "twoFactorEmail",
  ];
  
  function httpError(message, status) {
    const error = new Error(message);
    error.status = status;
    return error;
  }
  
  // Fill in defaults and drop anything unknown or malformed from a stored row.
  export function normalizeUserSettings(stored) {
    const settings = { ...DEFAULT_USER_SETTINGS };
    if (!stored || typeof stored !== "object") return settings;
    for (const key of VOLUME_KEYS) {
      const value = stored[key];
      if (typeof value === "number" && Number.isFinite(value)) {
        settings[key] = Math.min(100, Math.max(0, Math.round(value)));
      }
    }
    for (const key of BOOLEAN_KEYS) {
      if (typeof stored[key] === "boolean") settings[key] = stored[key];
    }
    return settings;
  }
  
  // Check a PATCH body. Only known keys with the right type are accepted.
  export function validateSettingsChanges(body) {
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      throw httpError("Settings must be an object.", 400);
    }
    const changes = {};
    for (const [key, value] of Object.entries(body)) {
      if (VOLUME_KEYS.includes(key)) {
        if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 100) {
          throw httpError(`${key} must be a number from 0 to 100.`, 400);
        }
        changes[key] = Math.round(value);
      } else if (BOOLEAN_KEYS.includes(key)) {
        if (typeof value !== "boolean") throw httpError(`${key} must be true or false.`, 400);
        changes[key] = value;
      } else {
        throw httpError(`Unknown setting: ${key}.`, 400);
      }
    }
    if (Object.keys(changes).length === 0) throw httpError("No settings to save.", 400);
    return changes;
  }
  
  export function createUserSettingsService(database) {
    async function getSettings(userId) {
      const { data, error } = await database
        .from("user_settings")
        .select("settings")
        .eq("user_id", userId)
        .maybeSingle();
      if (error) throw new Error(`Could not load settings: ${error.message}`);
      return normalizeUserSettings(data?.settings);
    }
  
    async function updateSettings(userId, body) {
      const changes = validateSettingsChanges(body);
      const current = await getSettings(userId);
      const next = { ...current, ...changes };
      const { error } = await database
        .from("user_settings")
        .upsert(
          { user_id: userId, settings: next, updated_at: new Date().toISOString() },
          { onConflict: "user_id" },
        );
      if (error) throw new Error(`Could not save settings: ${error.message}`);
      return next;
    }
  
    return { getSettings, updateSettings };
  }
  

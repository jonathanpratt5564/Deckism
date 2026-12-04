// npm test -- tests/server/accounts/userSettingsService.test.mjs
// - Defaults two-factor authentication off and ignores malformed saved values.
// - Accepts a boolean 2FA change and rejects unknown or mistyped settings.
// - Merges and persists changes without dropping existing preferences.

import { describe, expect, it, vi } from "vitest";
import {
  DEFAULT_USER_SETTINGS,
  createUserSettingsService,
  normalizeUserSettings,
  validateSettingsChanges,
} from "../../../server/services/userSettingsService.js";

describe("user settings", () => {
  it("defaults two-factor authentication off and ignores malformed saved values", () => {
    expect(DEFAULT_USER_SETTINGS.twoFactorEmail).toBe(false);
    expect(normalizeUserSettings({ twoFactorEmail: "yes", musicVolume: 120 })).toMatchObject({
      twoFactorEmail: false,
      musicVolume: 100,
    });
  });

  it("accepts a boolean 2FA change and rejects unknown or mistyped settings", () => {
    expect(validateSettingsChanges({ twoFactorEmail: true })).toEqual({ twoFactorEmail: true });
    expect(() => validateSettingsChanges({ twoFactorEmail: "true" })).toThrow(
      "twoFactorEmail must be true or false.",
    );
    expect(() => validateSettingsChanges({ turnTimer: 60 })).toThrow("Unknown setting: turnTimer.");
  });

  it("merges and persists changes without dropping existing preferences", async () => {
    let saved;
    const query = {
      select: () => query,
      eq: () => query,
      maybeSingle: async () => ({ data: { settings: { musicVolume: 24 } }, error: null }),
      upsert: vi.fn(async (row) => {
        saved = row.settings;
        return { error: null };
      }),
    };
    const service = createUserSettingsService({ from: () => query });

    await expect(service.updateSettings("user-1", { twoFactorEmail: true })).resolves.toMatchObject({
      musicVolume: 24,
      twoFactorEmail: true,
    });
    expect(saved).toMatchObject({ musicVolume: 24, twoFactorEmail: true });
    expect(query.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ user_id: "user-1", settings: saved }),
      { onConflict: "user_id" },
    );
  });
});

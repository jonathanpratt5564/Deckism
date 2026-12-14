// Sound, gameplay and tutorial preferences shared by every screen.
// This file has no network code so the match board and its tests can use it
// without a Supabase connection. SettingsProvider does the loading and saving.
import { createContext, useContext } from "react";

export interface GameSettings {
  musicVolume: number; // 0-100
  sfxVolume: number; // 0-100
  musicMuted: boolean;
  sfxMuted: boolean;
  confirmEndPhase: boolean;
  confirmEndTurn: boolean;
  confirmAttack: boolean;
  confirmPlayCard: boolean;
  confirmEffect: boolean;
  confirmConcede: boolean;
  autoPhase: boolean;
  tutorialSeen: boolean;
}

export const DEFAULT_GAME_SETTINGS: GameSettings = {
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
};

// Keep only the values we understand, falling back to the defaults.
export function normalizeGameSettings(raw: unknown): GameSettings {
  const settings = { ...DEFAULT_GAME_SETTINGS };
  if (!raw || typeof raw !== "object") return settings;
  const source = raw as Record<string, unknown>;
  for (const key of Object.keys(settings) as (keyof GameSettings)[]) {
    const value = source[key];
    if (typeof settings[key] === "number" && typeof value === "number" && Number.isFinite(value)) {
      (settings[key] as number) = Math.min(100, Math.max(0, Math.round(value)));
    } else if (typeof settings[key] === "boolean" && typeof value === "boolean") {
      (settings[key] as boolean) = value;
    }
  }
  return settings;
}

export interface SettingsContextValue {
  settings: GameSettings;
  loaded: boolean;
  saveError: string;
  updateSettings: (changes: Partial<GameSettings>) => void;
}

export const SettingsContext = createContext<SettingsContextValue>({
  settings: DEFAULT_GAME_SETTINGS,
  loaded: false,
  saveError: "",
  updateSettings: () => {},
});

export function useGameSettings() {
  return useContext(SettingsContext);
}

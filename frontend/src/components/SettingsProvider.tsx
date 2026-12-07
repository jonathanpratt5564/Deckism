// Loads the player's saved settings once after login, applies sound changes
// right away, and saves changes to the account a moment after the last edit.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { apiFetch } from "../lib/api";
import {
  DEFAULT_GAME_SETTINGS,
  SettingsContext,
  normalizeGameSettings,
  type GameSettings,
} from "../lib/gameSettings";
import { soundManager } from "../lib/sound";

const SAVE_DELAY_MS = 400;

function SettingsProvider({ children, playMenuMusic = false }: {
  children: ReactNode;
  playMenuMusic?: boolean;
}) {
  const [settings, setSettings] = useState<GameSettings>(DEFAULT_GAME_SETTINGS);
  const [loaded, setLoaded] = useState(false);
  const [saveError, setSaveError] = useState("");
  const pending = useRef<Partial<GameSettings>>({});
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let current = true;
    apiFetch("/settings/preferences")
      .then((response) => response.json())
      .then((data: unknown) => {
        if (!current) return;
        // Keep anything the player changed while this was loading.
        setSettings({ ...normalizeGameSettings(data), ...pending.current });
        setLoaded(true);
      })
      .catch((error: unknown) => {
        console.error("Could not load settings:", error);
        if (current) setSaveError("Could not load your saved settings.");
      });
    return () => { current = false; };
  }, []);

  // Sliders and mute toggles change the sound immediately.
  useEffect(() => {
    soundManager.applySettings(settings);
  }, [settings]);

  useEffect(() => {
    if (!loaded || !playMenuMusic) return;
    soundManager.startMenuMusic();
    return () => soundManager.stopMenuMusic();
  }, [loaded, playMenuMusic]);

  // Browsers block audio until the first click or key press.
  useEffect(() => {
    const unlock = () => soundManager.unlock();
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);

  const flush = useCallback(async () => {
    timer.current = null;
    const changes = pending.current;
    pending.current = {};
    if (Object.keys(changes).length === 0) return;
    try {
      await apiFetch("/settings/preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(changes),
      });
      setSaveError("");
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "Could not save settings.");
    }
  }, []);

  // Save any unsaved change if the player leaves before the delay ends.
  useEffect(() => () => {
    if (timer.current) {
      clearTimeout(timer.current);
      void flush();
    }
  }, [flush]);

  const updateSettings = useCallback((changes: Partial<GameSettings>) => {
    setSettings((previous) => ({ ...previous, ...changes }));
    pending.current = { ...pending.current, ...changes };
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), SAVE_DELAY_MS);
  }, [flush]);

  const value = useMemo(
    () => ({ settings, loaded, saveError, updateSettings }),
    [settings, loaded, saveError, updateSettings],
  );
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export default SettingsProvider;

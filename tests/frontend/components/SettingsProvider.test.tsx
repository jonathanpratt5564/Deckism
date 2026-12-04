import { act, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import SettingsProvider from "../../../frontend/src/components/SettingsProvider";
import {
  DEFAULT_GAME_SETTINGS,
  useGameSettings,
} from "../../../frontend/src/lib/gameSettings";
import { soundManager } from "../../../frontend/src/lib/sound";

const api = vi.hoisted(() => ({ apiFetch: vi.fn() }));
vi.mock("../../../frontend/src/lib/api", () => api);
const response = (data: unknown) => ({ json: async () => data }) as Response;

function Probe() {
  const { settings, loaded, saveError, updateSettings } = useGameSettings();
  return (
    <>
      <p>{loaded ? `music ${settings.musicVolume}` : "loading"}</p>
      {saveError && <p role="alert">{saveError}</p>}
      <button
        onClick={() => {
          updateSettings({ musicVolume: 30 });
          updateSettings({ autoPhase: true });
        }}
      >
        change
      </button>
    </>
  );
}

beforeEach(() => {
  api.apiFetch.mockReset();
});

describe("settings provider", () => {
  it("loads the account's saved settings and applies them to the sound system", async () => {
    const apply = vi.spyOn(soundManager, "applySettings");
    api.apiFetch.mockResolvedValueOnce(
      response({ ...DEFAULT_GAME_SETTINGS, musicVolume: 15, sfxMuted: true }),
    );
    render(
      <SettingsProvider>
        <Probe />
      </SettingsProvider>,
    );
    expect(await screen.findByText("music 15")).toBeInTheDocument();
    expect(api.apiFetch).toHaveBeenCalledWith("/settings/preferences");
    expect(apply).toHaveBeenLastCalledWith(
      expect.objectContaining({ musicVolume: 15, sfxMuted: true }),
    );
  });

  it("applies a change right away and saves it to the account", async () => {
    api.apiFetch.mockResolvedValue(response(DEFAULT_GAME_SETTINGS));
    render(
      <SettingsProvider>
        <Probe />
      </SettingsProvider>,
    );
    await screen.findByText("music 60");
    act(() => screen.getByRole("button", { name: "change" }).click());
    expect(screen.getByText("music 30")).toBeInTheDocument();
    await waitFor(() => expect(api.apiFetch).toHaveBeenCalledTimes(2));
    expect(api.apiFetch).toHaveBeenLastCalledWith(
      "/settings/preferences",
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({ musicVolume: 30, autoPhase: true }),
      }),
    );
  });

  it("shows an error instead of offering defaults when loading fails", async () => {
    api.apiFetch.mockRejectedValueOnce(new Error("offline"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    render(
      <SettingsProvider>
        <Probe />
      </SettingsProvider>,
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not load your saved settings.",
    );
    expect(screen.getByText("loading")).toBeInTheDocument();
  });
});

// npm --prefix frontend test -- tests/frontend/components/GameSettingsPanel.test.tsx
// - Each slider changes only its own channel.
// - Mutes and unmutes one channel at a time.
// - Turns confirmation prompts and automatic phase change on and off.
// - Turns confirmation prompts (including concede) and automatic phase change on and off.

import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import GameSettingsPanel from "../../../frontend/src/components/GameSettingsPanel";
import { DEFAULT_GAME_SETTINGS, SettingsContext, type GameSettings } from "../../../frontend/src/lib/gameSettings";

function renderPanel(overrides: Partial<GameSettings> = {}) {
  const updateSettings = vi.fn();
  render(
    <SettingsContext.Provider value={{ settings: { ...DEFAULT_GAME_SETTINGS, ...overrides }, loaded: true, saveError: "", updateSettings }}>
      <GameSettingsPanel />
    </SettingsContext.Provider>,
  );
  return { user: userEvent.setup(), updateSettings };
}

describe("sound and gameplay settings", () => {
  it("each slider changes only its own channel", () => {
    const { updateSettings } = renderPanel();
    fireEvent.change(screen.getByLabelText("MUSIC"), { target: { value: "25" } });
    expect(updateSettings).toHaveBeenLastCalledWith({ musicVolume: 25 });
    fireEvent.change(screen.getByLabelText("SOUND EFFECTS"), { target: { value: "90" } });
    expect(updateSettings).toHaveBeenLastCalledWith({ sfxVolume: 90 });
  });

  it("mutes and unmutes one channel at a time", async () => {
    const { user, updateSettings } = renderPanel({ musicMuted: true });
    expect(screen.getByText("MUTED")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Unmute music" }));
    expect(updateSettings).toHaveBeenLastCalledWith({ musicMuted: false });
    await user.click(screen.getByRole("button", { name: "Mute sound effects" }));
    expect(updateSettings).toHaveBeenLastCalledWith({ sfxMuted: true });
  });

  it("turns confirmation prompts and automatic phase change on and off", async () => {
    const { user, updateSettings } = renderPanel();
    await user.click(screen.getByRole("checkbox", { name: /End turn/ }));
    expect(updateSettings).toHaveBeenLastCalledWith({ confirmEndTurn: false });
    await user.click(screen.getByRole("checkbox", { name: /Attack and Snipe/ }));
    expect(updateSettings).toHaveBeenLastCalledWith({ confirmAttack: false });
    await user.click(screen.getByRole("checkbox", { name: /Automatic phase change/ }));
    expect(updateSettings).toHaveBeenLastCalledWith({ autoPhase: true });
  });

  it("allows turning the concede confirmation on and off", async () => {
    const { user, updateSettings } = renderPanel();
    const concede = screen.getByRole("checkbox", { name: /Concede/ });
    expect(concede).toBeChecked();
    expect(concede).toBeEnabled();
    await user.click(concede);
    expect(updateSettings).toHaveBeenLastCalledWith({ confirmConcede: false });

    const { user: offUser, updateSettings: offUpdate } = renderPanel({ confirmConcede: false });
    const offConcede = screen.getAllByRole("checkbox", { name: /Concede/ }).at(-1)!;
    expect(offConcede).not.toBeChecked();
    await offUser.click(offConcede);
    expect(offUpdate).toHaveBeenLastCalledWith({ confirmConcede: true });
  });
});

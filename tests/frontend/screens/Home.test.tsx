// npm --prefix frontend test -- tests/frontend/screens/Home.test.tsx
// - Offers the tutorial on first login and starts it.
// - Saves the skip so the offer isn't shown again.
// - Doesn't offer it again once seen, but it can still be opened from Home.
// - Waits for saved settings before offering.

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import Home from "../../../frontend/src/screens/Home";
import { DEFAULT_GAME_SETTINGS, SettingsContext } from "../../../frontend/src/lib/gameSettings";

vi.mock("../../../frontend/src/lib/points", () => ({ fetchPointsBalance: vi.fn(async () => 100) }));

function renderHome({ tutorialSeen, loaded = true }: { tutorialSeen: boolean; loaded?: boolean }) {
  const updateSettings = vi.fn();
  render(
    <SettingsContext.Provider value={{ settings: { ...DEFAULT_GAME_SETTINGS, tutorialSeen }, loaded, saveError: "", updateSettings }}>
      <MemoryRouter>
        <Routes>
          <Route path="/" element={<Home onLogout={() => {}} />} />
          <Route path="/tutorial" element={<p>Tutorial page</p>} />
        </Routes>
      </MemoryRouter>
    </SettingsContext.Provider>,
  );
  return { user: userEvent.setup(), updateSettings };
}

beforeEach(() => sessionStorage.setItem("deckism-splash-seen", "true"));

describe("tutorial on Home", () => {
  it("offers the tutorial on first login and starts it", async () => {
    const { user } = renderHome({ tutorialSeen: false });
    expect(screen.getByRole("dialog", { name: "New to Deckism?" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Start tutorial" }));
    expect(screen.getByText("Tutorial page")).toBeInTheDocument();
  });

  it("saves the skip so the offer isn't shown again", async () => {
    const { user, updateSettings } = renderHome({ tutorialSeen: false });
    await user.click(screen.getByRole("button", { name: "Skip" }));
    expect(updateSettings).toHaveBeenCalledWith({ tutorialSeen: true });
  });

  it("doesn't offer it again once seen, but it can still be opened from Home", async () => {
    const { user } = renderHome({ tutorialSeen: true });
    expect(screen.queryByRole("dialog", { name: "New to Deckism?" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "TUTORIAL" }));
    expect(screen.getByText("Tutorial page")).toBeInTheDocument();
  });

  it("waits for saved settings before offering", () => {
    renderHome({ tutorialSeen: false, loaded: false });
    expect(screen.queryByRole("dialog", { name: "New to Deckism?" })).not.toBeInTheDocument();
  });
});

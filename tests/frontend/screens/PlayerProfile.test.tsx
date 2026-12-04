// npm --prefix frontend test -- tests/frontend/screens/PlayerProfile.test.tsx
// - Lets a viewer send a persisted friend request from another player's profile.

import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { apiFetchMock } = vi.hoisted(() => ({ apiFetchMock: vi.fn() }));
vi.mock("../../../frontend/src/lib/api", () => ({
  apiFetch: apiFetchMock,
  cardImageUrl: (id: string) => `/card-images/${id}`,
}));

import PlayerProfile from "../../../frontend/src/screens/PlayerProfile";

const profile = {
  id: "friend-id", username: "Friend", description: "", online: false,
  isPrivate: false, statistics: null, favoriteCardId: null, favoriteDeck: null,
  showcaseCardIds: [], avatar: null, banner: null, board: null, cardBack: null,
  rankedPoints: 1000, rank: { tier: 1, name: "Bronze", imageUrl: "", gamesPlayed: 1, placementGamesRemaining: 4 },
};

describe("PlayerProfile", () => {
  beforeEach(() => apiFetchMock.mockReset());

  it("sends a friend request from another player's profile", async () => {
    apiFetchMock.mockResolvedValue({ json: async () => profile });
    render(<MemoryRouter initialEntries={["/players/friend-id"]}><Routes><Route path="/players/:userId" element={<PlayerProfile viewerId="viewer-id" />} /></Routes></MemoryRouter>);
    const user = userEvent.setup();
    await screen.findByRole("heading", { name: "Friend" });
    await user.click(screen.getByRole("button", { name: "ADD FRIEND" }));
    await waitFor(() => expect(apiFetchMock).toHaveBeenCalledWith("/friends/requests", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: "friend-id" }),
    }));
    expect(screen.getByRole("button", { name: "REQUEST SENT" })).toBeDisabled();
  });
});

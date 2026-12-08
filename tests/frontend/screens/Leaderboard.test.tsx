// npm --prefix frontend test -- tests/frontend/screens/Leaderboard.test.tsx
// - Loads and displays players with their placement, tier icon, and points.
// - Loads another page when Show More is clicked.

import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { apiFetchMock } = vi.hoisted(() => ({ apiFetchMock: vi.fn() }));
vi.mock("../../../frontend/src/lib/api", () => ({ apiFetch: apiFetchMock, cardImageUrl: (id: string) => `/card-images/${id}` }));

import Leaderboard from "../../../frontend/src/screens/Leaderboard";

describe("ranked leaderboard", () => {
  beforeEach(() => apiFetchMock.mockReset());

  it("loads and displays players with their placement, tier icon, and points", async () => {
    apiFetchMock.mockResolvedValue({
      json: async () => ({ total: 6, viewer: { place: 3, id: "player-3", username: "You", rankedPoints: 1200, tier: 13, tierName: "Champion", tierImageUrl: "", nearby: [{ place: 2, id: "player-2", username: "Above", rankedPoints: 1210 }, { place: 3, id: "player-3", username: "You", rankedPoints: 1200 }, { place: 4, id: "player-4", username: "Below", rankedPoints: 1190 }] }, players: [{
        place: 1,
        id: "player-1",
        username: "TopPlayer",
        rankedPoints: 1400,
        tier: 15,
        tierName: "Master",
        tierImageUrl: "https://assets.test/master.svg",
      }] }),
    });

    render(<MemoryRouter><Leaderboard /></MemoryRouter>);

    expect(await screen.findByRole("heading", { name: "RANKED LEADERBOARD" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "TopPlayer" })).toBeInTheDocument();
    expect(screen.getByText("Master")).toBeInTheDocument();
    expect(screen.getByText("1,400 RP")).toBeInTheDocument();
    expect(document.querySelector(".ranked-leaderboard-tier img")).toHaveAttribute("src", "https://assets.test/master.svg");
    expect(apiFetchMock).toHaveBeenCalledWith("/leaderboard/ranked?offset=0&limit=5");
    expect(screen.getByText("#2 Above · 1,210 RP")).toBeInTheDocument();
  });

  it("shows less after expanding, including on the final page", async () => {
    apiFetchMock.mockResolvedValueOnce({ json: async () => ({ total: 2, viewer: null, players: [{ place: 1, id: "one", username: "One", rankedPoints: 1200, tier: 13, tierName: "Champion", tierImageUrl: "" }] }) })
      .mockResolvedValueOnce({ json: async () => ({ total: 2, players: [{ place: 2, id: "two", username: "Two", rankedPoints: 1100, tier: 12, tierName: "Obsidian", tierImageUrl: "" }] }) });
    const user = userEvent.setup();
    render(<MemoryRouter><Leaderboard /></MemoryRouter>);
    await screen.findByText("One");
    expect(screen.queryByRole("button", { name: "SHOW LESS" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "SHOW MORE" }));
    await waitFor(() => expect(apiFetchMock).toHaveBeenCalledWith("/leaderboard/ranked?offset=1&limit=5"));
    expect(await screen.findByText("Two")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "SHOW MORE" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "SHOW LESS" }));
    expect(screen.queryByText("Two")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "SHOW MORE" })).toBeInTheDocument();
  });
});

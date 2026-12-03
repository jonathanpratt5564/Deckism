import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { apiFetchMock } = vi.hoisted(() => ({ apiFetchMock: vi.fn() }));
vi.mock("../lib/api", () => ({ apiFetch: apiFetchMock, cardImageUrl: (id: string) => `/card-images/${id}` }));

import Leaderboard from "./Leaderboard";

describe("ranked leaderboard", () => {
  beforeEach(() => apiFetchMock.mockReset());

  it("loads and displays players with their placement, tier icon, and points", async () => {
    apiFetchMock.mockResolvedValue({
      json: async () => ({ players: [{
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

    expect(await screen.findByRole("heading", { name: "TOP 100 PLAYERS" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "TopPlayer" })).toBeInTheDocument();
    expect(screen.getByText("Master")).toBeInTheDocument();
    expect(screen.getByText("1,400 RP")).toBeInTheDocument();
    expect(document.querySelector(".ranked-leaderboard-tier img")).toHaveAttribute("src", "https://assets.test/master.svg");
    expect(apiFetchMock).toHaveBeenCalledWith("/leaderboard/ranked");
  });
});

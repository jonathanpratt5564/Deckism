// npm --prefix frontend test -- tests/frontend/components/MatchHistory.test.tsx
// - Opens a selected match replay from the recent matches list.

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { describe, expect, it } from "vitest";
import MatchHistory from "../../../frontend/src/components/MatchHistory";

function CurrentPath() { return <output>{useLocation().pathname}</output>; }
const match = { id: "match-123", result: "win" as const, matchType: "casual", reason: "life", playedAt: "2026-01-01T00:00:00Z", opponent: { id: "opponent", username: "Opponent", avatarUrl: "" }, yourDeck: null, ranked: null };

describe("match history replay access", () => {
  it("opens a selected match replay from the recent matches list", async () => {
    const user = userEvent.setup();
    render(<MemoryRouter initialEntries={["/account"]}><Routes><Route path="*" element={<><MatchHistory matches={[match]} /><CurrentPath /></>} /></Routes></MemoryRouter>);
    await user.click(screen.getByRole("button", { name: "View replay" }));
    expect(screen.getByText("/matches/match-123/replay")).toBeInTheDocument();
  });
});

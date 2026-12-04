// npm --prefix frontend test -- tests/frontend/screens/Replay.test.tsx
// - Loads a saved replay and stops at both ends of the timeline.
// - Provides replay access controls and a log summary.

import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import Replay from "../../../frontend/src/screens/Replay";

const api = vi.hoisted(() => ({ apiFetch: vi.fn() }));
vi.mock("../../../frontend/src/lib/api", () => api);
vi.mock("../../../frontend/src/game/MatchBoard", () => ({ MatchBoard: () => <div>Replay board</div> }));

const side = (name: string) => ({ name, hand: [], handCount: 0, deckCount: 0, lifeCount: 5, frontLine: [], energyLine: [], energyActive: 0, energyTotal: 0, ap: [], sideline: [], sidelineCount: 0, removalCount: 0 });
const replay = {
  id: "f47ac10b-58cc-4372-a567-0e02b2c3d479",
  initial: { turn: 1, phase: "setup", yourTurn: false, matchType: "casual", sidelines: 0, discards: 0, log: [], abilitiesUsed: [], you: side("A"), opponent: side("B") },
  entries: [1, 2].map((turn) => ({ text: `Turn ${turn} - Player ${turn} played a card.`, snapshot: { turn, phase: "main", yourTurn: false, matchType: "casual", sidelines: 0, discards: 0, log: [], abilitiesUsed: [], you: side("A"), opponent: side("B") } })),
};

beforeEach(() => {
  api.apiFetch.mockReset();
  api.apiFetch.mockResolvedValue({ ok: true, json: async () => replay });
});

describe("replay screen", () => {
  it("loads a saved replay and stops at both ends of the timeline", async () => {
    const user = userEvent.setup();
    render(<MemoryRouter initialEntries={[`/replay/${replay.id}`]}><Routes><Route path="/replay/:matchId" element={<Replay />} /></Routes></MemoryRouter>);
    await screen.findByText("Replay board");
    expect(screen.getByText("Action 0 of 2")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Previous action" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "End" })).toBeEnabled();
    await user.click(screen.getByRole("button", { name: "Beginning" }));
    await user.click(screen.getByRole("button", { name: "Next action" }));
    expect(screen.getByText("Action 1 of 2")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "End" }));
    expect(screen.getByText("Action 2 of 2")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next action" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Previous action" }));
    expect(screen.getByText("Action 1 of 2")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Beginning" }));
    expect(screen.getByText("Action 0 of 2")).toBeInTheDocument();
  });
  it("provides replay access controls and a log summary", async () => {
    render(<MemoryRouter initialEntries={[`/replay/${replay.id}`]}><Routes><Route path="/replay/:matchId" element={<Replay />} /></Routes></MemoryRouter>);
    await waitFor(() => expect(screen.getByRole("button", { name: "Copy replay link" })).toBeInTheDocument());
    expect(screen.getByText(/Match summary:/)).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "Replay timeline" })).toBeInTheDocument();
  });
});

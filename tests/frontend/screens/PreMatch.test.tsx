/*
 * Run from the repository root:
 * npm --prefix frontend test -- tests/frontend/screens/PreMatch.test.tsx
 *
 * Tests:
 * - Both selected decks and initial ready statuses render.
 * - Either deck can be inspected with card images, main deck quantities, and grouped AP quantities.
 * - Ready and cancel-ready send the player's intent, and server updates redraw both statuses.
 * - Selecting a deck sends its ID, and incoming deck changes update an open inspection.
 * - Invalid-deck explanations are visible and the player stays unready.
 * - A ready update stays on the screen. A match-start event opens the match.
 * - Both players' visible equipped cosmetics appear on their own player panels.
 */
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, expect, it, vi } from "vitest";
import type { PreMatchState } from "../../../shared/src/match";
import { jjkBlueSukunaStarterDeck as starter } from "../../../shared/src/starterDecks/jjkBlueSukunaStarterDeck";
import PreMatch from "../../../frontend/src/screens/PreMatch";

const mocks = vi.hoisted(() => ({
  emit: vi.fn(),
  fetch: vi.fn(),
  listeners: new Map<string, (payload: unknown) => void>(),
}));
vi.mock("../../../frontend/src/lib/socket", () => ({
  socket: {
    connected: true,
    emit: mocks.emit,
    timeout: () => ({ emit: mocks.emit }),
    on: (event: string, cb: (payload: unknown) => void) => mocks.listeners.set(event, cb),
    off: (event: string) => mocks.listeners.delete(event),
  },
}));
vi.mock("../../../frontend/src/lib/api", () => ({
  apiFetch: mocks.fetch,
  cardImageUrl: (id: string) => `/api/card-images/${id}`,
}));

const aliceDeck = { ...starter, id: "alice-deck", name: "Alice's deck", cards: [{ cardId: "JJK-1-036", quantity: 4 }] };
const bobDeck = { ...starter, id: "bob-deck", name: "Bob's deck", cards: [{ cardId: "JJK-1-037", quantity: 2 }], apCardIds: ["JJK-1-AP01", "JJK-1-AP01"] };
const initial: PreMatchState = {
  id: "pair", mode: "casual", revision: 0,
  players: [
    { id: "alice", username: "Alice", deck: aliceDeck, ready: false, connected: true },
    { id: "bob", username: "Bob", deck: bobDeck, ready: false, connected: true },
  ],
};
let reply: { ok: boolean; error?: string };

beforeEach(() => {
  reply = { ok: true };
  mocks.listeners.clear();
  mocks.fetch.mockImplementation(async (path: string) => ({
    json: async () => {
      if (path === "/decks") return { decks: [aliceDeck] };
      const id = path.split("/")[2];
      return {
        id, avatar: { imageUrl: `/${id}-avatar.png` }, banner: { imageUrl: `/${id}-banner.png` },
        board: { imageUrl: `/${id}-board.png` }, cardBack: { imageUrl: `/${id}-back.png` },
      };
    },
  }));
  mocks.emit.mockReset();
  mocks.emit.mockImplementation((event, _payload, callback) => {
    if (event === "match:readyGet") callback(null, { ok: true, preMatch: initial });
    else callback(null, reply);
  });
});

function mount() {
  render(<MemoryRouter initialEntries={["/pre-match/pair"]}>
    <Routes>
      <Route path="/pre-match/:id" element={<PreMatch viewerId="alice" />} />
      <Route path="/match/:id" element={<h1>Match board</h1>} />
    </Routes>
  </MemoryRouter>);
  return userEvent.setup();
}

function broadcast(next: PreMatchState) {
  act(() => mocks.listeners.get("match:readyUpdated")?.(next));
}

it("renders and inspects both decks with images and quantities", async () => {
  const user = mount();
  const alice = within(screen.getByRole("region", { name: "Alice" }));
  const bob = within(screen.getByRole("region", { name: "Bob" }));
  expect(alice.getByText(aliceDeck.name)).toBeInTheDocument();
  expect(bob.getByText(bobDeck.name)).toBeInTheDocument();
  expect(screen.getAllByText("Not ready")).toHaveLength(2);
  await user.click(alice.getByRole("button", { name: "Inspect deck" }));
  expect(screen.getByRole("img", { name: "Kiyotaka Ijichi" })).toHaveAttribute("src", "/api/card-images/JJK-1-036");
  expect(within(screen.getByRole("list", { name: "Main deck" })).getByText("Quantity 4")).toBeInTheDocument();
  await user.click(bob.getByRole("button", { name: "Inspect deck" }));
  expect(screen.getByRole("img", { name: "Yuji Itadori" })).toHaveAttribute("src", "/api/card-images/JJK-1-037");
  expect(within(screen.getByRole("list", { name: "Action point cards" })).getByText("Quantity 2")).toBeInTheDocument();
});

it("shows the cosmetics equipped by each player", async () => {
  mount();
  for (const { id, username } of initial.players) {
    const panel = within(screen.getByRole("region", { name: username }));
    expect(await panel.findByRole("img", { name: `${username}'s avatar` })).toHaveAttribute("src", `/${id}-avatar.png`);
    expect(panel.getByRole("img", { name: `${username}'s banner` })).toHaveAttribute("src", `/${id}-banner.png`);
    expect(panel.getByText("Board art").previousElementSibling).toHaveAttribute("src", `/${id}-board.png`);
    expect(panel.getByText("Card back").previousElementSibling).toHaveAttribute("src", `/${id}-back.png`);
  }
});

it("sends readiness changes, updates from the server, and waits for a match event", async () => {
  const user = mount();
  await user.click(screen.getByRole("button", { name: "Confirm ready" }));
  expect(mocks.emit).toHaveBeenLastCalledWith("match:readySet", { id: "pair", ready: true, revision: 0 }, expect.any(Function));
  broadcast({ ...initial, players: [{ ...initial.players[0], ready: true }, initial.players[1]] });
  expect(within(screen.getByRole("region", { name: "Alice" })).getByText("Ready")).toBeInTheDocument();
  expect(within(screen.getByRole("region", { name: "Bob" })).getByText("Not ready")).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Cancel ready" }));
  expect(mocks.emit).toHaveBeenLastCalledWith("match:readySet", { id: "pair", ready: false, revision: 0 }, expect.any(Function));
  broadcast(initial);
  expect(screen.getByRole("heading", { name: "Pre-match ready check" })).toBeInTheDocument();
  act(() => mocks.listeners.get("match:updated")?.({ id: "pair" }));
  expect(screen.getByRole("heading", { name: "Match board" })).toBeInTheDocument();
});

it("updates a selected deck and shows a rejected confirmation", async () => {
  const user = mount();
  await user.click(within(screen.getByRole("region", { name: "Alice" })).getByRole("button", { name: "Inspect deck" }));
  await user.selectOptions(screen.getByRole("combobox", { name: "Selected deck" }), starter.id);
  expect(mocks.emit).toHaveBeenLastCalledWith("match:readySelect", { id: "pair", deckId: starter.id }, expect.any(Function));
  broadcast({ ...initial, revision: 1, players: [{ ...initial.players[0], deck: starter }, initial.players[1]] });
  expect(within(screen.getByRole("region", { name: "Deck inspection" })).getByRole("heading", { name: starter.name })).toBeInTheDocument();
  reply = { ok: false, error: "Draft decks cannot be used for gameplay." };
  await user.click(screen.getByRole("button", { name: "Confirm ready" }));
  expect(screen.getByRole("alert")).toHaveTextContent(reply.error!);
  expect(screen.getAllByText("Not ready")).toHaveLength(2);
});

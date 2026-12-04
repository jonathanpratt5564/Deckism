// npm --prefix frontend test -- tests/frontend/components/DeckAnalytics.test.tsx
// - Starts closed and opens to show each chart with counts and percentages.
// - Updates right away when the deck changes.
// - Shows a message instead of empty charts when the deck has no cards.
// - Tells the page when it opens and closes.

import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { cardsById } from "../../../shared/src/cards";
import DeckAnalytics from "../../../frontend/src/components/DeckAnalytics";
// Two real cards with different energy costs, so the charts have something to show.
const realIds = Object.keys(cardsById).filter(
  (id) => cardsById[id].type !== "AP",
);
const cheap = realIds.find((id) => cardsById[id].baseEnergyRequired === 1)!;
const expensive = realIds.find(
  (id) => (cardsById[id].baseEnergyRequired ?? 0) >= 4,
)!;
describe("deck analytics panel", () => {
  it("starts closed and opens to show each chart with counts and percentages", async () => {
    render(
      <DeckAnalytics
        entries={[
          { cardId: cheap, quantity: 3 },
          { cardId: expensive, quantity: 1 },
        ]}
      />,
    );
    const toggle = screen.getByRole("button", { name: /DECK ANALYTICS/ });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(
      screen.queryByRole("region", { name: "Card types" }),
    ).not.toBeInTheDocument();
    await userEvent.setup().click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    for (const chart of [
      "Card types",
      "Colors",
      "Energy cost",
      "AP cost",
      "Triggers",
    ]) {
      expect(screen.getByRole("region", { name: chart })).toBeInTheDocument();
    }
    const energy = screen.getByRole("region", { name: "Energy cost" });
    expect(
      within(energy).getByRole("listitem", { name: "Cost 1: 3 cards, 75%" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Main deck · 4 cards/)).toBeInTheDocument();
    expect(screen.getByText("AVG ENERGY COST")).toBeInTheDocument();
    expect(screen.getByText("ENERGY GENERATORS")).toBeInTheDocument();
  });
  it("updates right away when the deck changes", () => {
    const { rerender } = render(
      <DeckAnalytics defaultOpen entries={[{ cardId: cheap, quantity: 1 }]} />,
    );
    expect(screen.getByText(/Main deck · 1 cards/)).toBeInTheDocument();
    rerender(
      <DeckAnalytics defaultOpen entries={[{ cardId: cheap, quantity: 4 }]} />,
    );
    expect(screen.getByText(/Main deck · 4 cards/)).toBeInTheDocument();
    expect(
      screen.getByRole("listitem", { name: "Cost 1: 4 cards, 100%" }),
    ).toBeInTheDocument();
  });
  it("shows a message instead of empty charts when the deck has no cards", () => {
    render(<DeckAnalytics defaultOpen entries={[]} />);
    expect(
      screen.getByText("Add cards to this deck to see its analytics."),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("region", { name: "Card types" }),
    ).not.toBeInTheDocument();
  });
  it("tells the page when it opens and closes", async () => {
    const onOpenChange = vi.fn();
    render(<DeckAnalytics entries={[]} onOpenChange={onOpenChange} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /DECK ANALYTICS/ }));
    await user.click(screen.getByRole("button", { name: /DECK ANALYTICS/ }));
    expect(onOpenChange.mock.calls).toEqual([[true], [false]]);
  });
});

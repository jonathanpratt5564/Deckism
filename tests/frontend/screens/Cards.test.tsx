// npm --prefix frontend test -- tests/frontend/screens/Cards.test.tsx
// - Exercises the same catalog behavior in the card viewer and deck builder.
// - Searches card names without case sensitivity or surrounding whitespace.
// - Searches card IDs, ability text, trigger text, and traits.
// - Sorts by name, cost, and BP in both directions.
// - Shows the full catalog, applies and clears filters for type, cost, AP, energy generation, BP, rarity,
//   color, and trigger.
// - Shows an empty state for searches with no matches.

import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, MemoryRouter, RouterProvider } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { cards as catalog } from "../../../shared/src/cards/index";
import Cards from "../../../frontend/src/screens/Cards";
import DeckEditor from "../../../frontend/src/screens/DeckEditor";
import type { Card } from "../../../shared/src/card";

vi.mock("../../../frontend/src/lib/api", () => ({
    apiFetch: vi.fn(async () => ({ json: async () => ({ deck: {
        id: "test-deck", name: "Test deck", slot: 1, cards: [], apCardIds: [],
    } }) })),
    cardImageUrl: (id: string) => `/card-images/${id}`,
}));

const cards = catalog.filter(card => card.id.startsWith("JJK-"));
const visibleNames = () => within(screen.getByRole("list", { name: "Card catalog" })).getAllByRole("img").map((image) => image.getAttribute("alt"));

describe.each(["viewer", "deck builder"])("%s search, sort, and filters", (surface) => {
    async function mount() {
        if (surface === "viewer") {
            render(<MemoryRouter><Cards /></MemoryRouter>);
        } else {
            const router = createMemoryRouter([
                { path: "/decks/:id/edit", element: <DeckEditor /> },
            ], { initialEntries: ["/decks/test-deck/edit"] });
            render(<RouterProvider router={router} />);
        }
        await screen.findByRole("list", { name: "Card catalog" });
    }

    it("searches card names without case sensitivity or surrounding whitespace", async () => {
        await mount();
        const user = userEvent.setup();
        await user.type(screen.getByRole("searchbox", { name: "Search cards" }), "  sHoKo  ");

        const matches = cards.filter(card => [card.name,card.abilityText,card.triggerText,...(card.traits ?? [])].some(value => value?.toLowerCase().includes("shoko")))
            .sort((a,b)=>(a.baseEnergyRequired ?? 0)-(b.baseEnergyRequired ?? 0));
        expect(matches.some(card => card.name === "Shoko Ieiri")).toBe(true);
        expect(visibleNames()).toEqual(matches.map(card => card.name));
    });

    it("searches card IDs, ability text, trigger text, and traits", async () => {
        await mount();
        const search = screen.getByRole("searchbox", { name: "Search cards" });
        const user = userEvent.setup();

        await user.type(search, "JJK-1-035");
        expect(visibleNames()).toEqual(["Shoko Ieiri"]);
        await user.clear(search);
        await user.type(search, "Sukuna's Finger");
        expect(visibleNames()).toContain("Yuji Itadori");
        await user.clear(search);
        await user.type(search, "Add this card to your hand");
        const expected = cards
            .filter((card) =>
                [card.id, card.name, card.abilityText, card.triggerText, ...(card.traits ?? [])]
                    .filter(Boolean)
                    .join(" ")
                    .toLowerCase()
                    .includes("add this card to your hand"),
            )
            .sort((a, b) => (a.baseEnergyRequired ?? 0) - (b.baseEnergyRequired ?? 0))
            .map((card) => card.name);

        expect(visibleNames()).toEqual(expected);
    }, 10_000);

    it("sorts by name, cost, and BP in both directions", async () => {
        await mount();
        const user = userEvent.setup();
        const sort = screen.getByRole("combobox", { name: "Sort" });
        const direction = screen.getByRole("button", { name: "Ascending sort" });
        const expectedBy = (key: "name" | "baseEnergyRequired" | "baseBp", ascending: boolean) =>
            [...cards]
                .sort((a, b) => {
                    const result = key === "name"
                        ? a.name.localeCompare(b.name)
                        : (a[key] ?? 0) - (b[key] ?? 0);
                    return ascending ? result : -result;
                })
                .map((card) => card.name);

        await user.click(screen.getByRole("button", { name: "Show all" }));
        await user.selectOptions(sort, "name");
        expect(visibleNames()).toEqual(expectedBy("name", true));
        await user.click(direction);
        expect(visibleNames()).toEqual(expectedBy("name", false));
        await user.selectOptions(sort, "cost");
        expect(visibleNames()).toEqual(expectedBy("baseEnergyRequired", false));
        await user.selectOptions(sort, "bp");
        expect(visibleNames()).toEqual(expectedBy("baseBp", false));
    }, 10_000);
    const filters: [string, (card: Card) => string][] = [
        ["Type", (card) => card.type],
        ["Cost", (card) => String(card.baseEnergyRequired ?? "")],
        ["AP", (card) => String(card.baseAp ?? "")],
        ["Energy", (card) => String(card.baseEnergyGeneration ?? "")],
        ["BP", (card) => String(card.baseBp ?? "")],
        ["Rarity", (card) => card.rarity ?? ""],
        ["Color", (card) => card.color ?? "None"],
        ["Trigger", (card) => card.trigger ?? ""],
    ];
    it.each(filters)("shows the full JJK series and filters by %s", async (label, getValue) => {
        await mount();
        const user = userEvent.setup();
        await user.click(screen.getByRole("button", { name: "Show all" }));
        expect(visibleNames()).toHaveLength(cards.length);
        await user.click(screen.getByRole("button", { name: "Show filters" }));
        const pill = within(screen.getByRole("group", { name: label })).getAllByRole("button")[0];
        const selected = (pill.getAttribute("aria-label") ?? pill.textContent ?? "").toLowerCase();
        await user.click(pill);
        expect(pill).toHaveAttribute("aria-pressed", "true");
        const expected = cards.filter((card) => getValue(card).toLowerCase() === selected)
            .sort((a, b) => (a.baseEnergyRequired ?? 0) - (b.baseEnergyRequired ?? 0))
            .map((card) => card.name);
        if (expected.length > 60) {
            await user.click(screen.getByRole("button", { name: "Show all" }));
        }
        expect(visibleNames()).toEqual(expected);
        await user.click(screen.getByRole("button", { name: "Clear all filters" }));
        await user.click(screen.getByRole("button", { name: "Show all" }));
        expect(visibleNames()).toHaveLength(cards.length);
        await user.click(screen.getByRole("button", { name: "Hide filters" }));
        expect(screen.queryByRole("group", { name: "Type" })).not.toBeInTheDocument();
    }, 10_000);

    it("shows an empty state for searches with no matches", async () => {
        await mount();
        const user = userEvent.setup();
        await user.type(screen.getByRole("searchbox", { name: "Search cards" }), "no-such-card-xyz");
        expect(screen.getByText("No matching cards.")).toBeInTheDocument();
    });

    it("paginates when viewing all series", async () => {
        await mount();
        const user = userEvent.setup();
        await user.selectOptions(screen.getByRole("combobox", { name: "Series" }), "ALL");

        const nav = screen.getByRole("navigation", { name: "Card pages" });
        expect(within(nav).getByText(/Page 1 of /)).toBeInTheDocument();
        expect(visibleNames()).toHaveLength(60);

        await user.click(within(nav).getByRole("button", { name: "Next" }));
        expect(within(nav).getByText(/Page 2 of /)).toBeInTheDocument();

        await user.click(within(nav).getByRole("button", { name: "Previous" }));
        expect(within(nav).getByText(/Page 1 of /)).toBeInTheDocument();
    });

});

import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { cards } from "../../../shared/src/cards/index";
import Cards from "./Cards";

const mount = () => render(<MemoryRouter><Cards /></MemoryRouter>);
const visibleNames = () => within(screen.getByRole("main")).getAllByRole("img").map((image) => image.getAttribute("alt"));

describe("Cards search and sort", () => {
    it("searches card names without case sensitivity or surrounding whitespace", async () => {
        mount();
        const user = userEvent.setup();
        await user.type(screen.getByRole("searchbox", { name: "Search cards" }), "  sHoKo  ");

        expect(visibleNames()).toEqual(["Shoko Ieiri"]);
    });

    it("searches card IDs, ability text, trigger text, and traits", async () => {
        mount();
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
    });

    it("sorts by name, cost, and BP in both directions", async () => {
        mount();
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

        await user.selectOptions(sort, "name");
        expect(visibleNames()).toEqual(expectedBy("name", true));
        await user.click(direction);
        expect(visibleNames()).toEqual(expectedBy("name", false));
        await user.selectOptions(sort, "cost");
        expect(visibleNames()).toEqual(expectedBy("baseEnergyRequired", false));
        await user.selectOptions(sort, "bp");
        expect(visibleNames()).toEqual(expectedBy("baseBp", false));
    });
});

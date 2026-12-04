// npm --prefix frontend test -- tests/frontend/screens/DeckEditor.test.tsx
// - Loads the saved deck and displays its quantities and metrics.
// - Updates card quantities and counts when cards are added and removed.
// - Shows deck analytics that update as cards are added.
// - Saves the edited main and AP cards and shows success feedback.
// - Shows a save error and keeps the edits available for retry.
// - Shows a useful error when the saved deck cannot be loaded.
// - Blocks navigation with unsaved edits and allows continuing to edit.
// - Discards unsaved edits and navigates to the requested page.
// - Saves successfully before completing a blocked navigation.
// - Warns on Special, Color, and Final trigger counts, permits draft edits, and clears resolved warnings.
// - Blocks incomplete complete-deck saves and includes draft status in unsaved changes.
// - Saves a valid deck as complete.
// - Displays an error for an invalid saved complete deck and allows recovery as draft.

import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cards, cardsById } from "../../../shared/src/cards";
import { jjkBlueSukunaStarterDeck } from "../../../shared/src/starterDecks/jjkBlueSukunaStarterDeck";
import type { SavedDeck } from "../../../shared/src/savedDeck";
import { apiFetch } from "../../../frontend/src/lib/api";
import DeckEditor from "../../../frontend/src/screens/DeckEditor";

vi.mock("../../../frontend/src/lib/api", () => ({ apiFetch: vi.fn(), cardImageUrl: (id: string) => `/card-images/${id}` }));
const fetchMock = vi.mocked(apiFetch);

const deck: SavedDeck = {
  id: "saved-id",
  name: "My Sukuna",
  cards: [{ cardId: "JJK-1-036", quantity: 2 }],
  apCardIds: ["JJK-1-AP01"],
  slot: 1,
  createdAt: "2026-10-25T12:00:00Z",
};

const response = (data: unknown) => ({ json: async () => data }) as Response;

function mountEditor() {
  const router = createMemoryRouter(
    [
      { path: "/decks/:id/edit", element: <DeckEditor /> },
      { path: "/decks", element: <p>Deck list destination</p> },
    ],
    { initialEntries: [`/decks/${deck.id}/edit`] },
  );
  return render(<RouterProvider router={router} />);
}

describe("DeckEditor", () => {
  beforeEach(() => vi.resetAllMocks());
  afterEach(() => {
    delete cardsById["JJK-9-999"];
  });

  it("loads the saved deck and displays its quantities and metrics", async () => {
    fetchMock.mockResolvedValueOnce(response({ deck }));
    mountEditor();

    expect(
      await screen.findByRole("heading", { name: deck.name }),
    ).toBeInTheDocument();
    const cardList = screen.getByRole("list", { name: "Selected cards" });
    expect(within(cardList).getByText("Kiyotaka Ijichi")).toBeInTheDocument();
    expect(
      within(cardList).getByRole("img", { name: "Kiyotaka Ijichi" }),
    ).toHaveAttribute("src", expect.any(String));
    const apList = screen.getByRole("list", { name: "Selected AP cards" });
    expect(
      within(apList).getByRole("img", {
        name: "Action Point Card(JUJUTSU KAISEN)",
      }),
    ).toBeInTheDocument();
    const catalog = screen.getByRole("list", { name: "Card catalog" });
    expect(within(catalog).getAllByRole("img").length).toBeGreaterThan(0);
    expect(screen.getByText("2", { selector: "output" })).toBeInTheDocument();
    expect(screen.getByText("2 / 50")).toBeInTheDocument();
    expect(screen.getByText("48")).toBeInTheDocument();
    expect(screen.getByText("1 / 3")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      `/decks/${deck.id}`,
      expect.objectContaining({
        signal: expect.any(AbortSignal),
      }),
    );
    expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
  });

  it("updates card quantities and counts when cards are added and removed", async () => {
    fetchMock.mockResolvedValueOnce(response({ deck }));
    mountEditor();
    const user = userEvent.setup();

    await screen.findByRole("heading", { name: deck.name });
    const cardList = screen.getByRole("list", { name: "Selected cards" });
    await user.click(
      screen.getByRole("button", { name: "Increase Kiyotaka Ijichi" }),
    );
    expect(screen.getByText("3", { selector: "output" })).toBeInTheDocument();
    expect(screen.getByText("3 / 50")).toBeInTheDocument();

    await user.type(
      screen.getByRole("searchbox", { name: "Search cards" }),
      "JJK-1-037",
    );
    await user.click(screen.getByRole("button", { name: "Add" }));
    const yujiRow = within(cardList).getByText("Yuji Itadori").closest("li");
    expect(yujiRow).not.toBeNull();
    expect(screen.getByText("4 / 50")).toBeInTheDocument();

    await user.click(
      within(yujiRow as HTMLElement).getByRole("button", { name: "Remove" }),
    );
    expect(
      within(cardList).queryByText("Yuji Itadori"),
    ).not.toBeInTheDocument();
    expect(screen.getByText("3 / 50")).toBeInTheDocument();

    const search = screen.getByRole("searchbox", { name: "Search cards" });
    await user.clear(search);
    await user.type(search, "JJK-1-AP01");
    await user.click(screen.getByRole("button", { name: "Add AP" }));
    await user.click(screen.getByRole("button", { name: "Add AP" }));
    expect(screen.getByText("3 / 3")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add AP" })).toBeDisabled();
  });

  it("shows deck analytics that update as cards are added", async () => {
    fetchMock.mockResolvedValueOnce(response({ deck }));
    mountEditor();
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole("button", { name: /DECK ANALYTICS/ }),
    );
    expect(screen.getByText(/Main deck · 2 cards/)).toBeInTheDocument();
    const types = screen.getByRole("region", { name: "Card types" });
    expect(
      within(types).getByRole("listitem", { name: "Character: 2 cards, 100%" }),
    ).toBeInTheDocument();
    await user.click(
      screen.getByRole("button", { name: "Increase Kiyotaka Ijichi" }),
    );
    expect(screen.getByText(/Main deck · 3 cards/)).toBeInTheDocument();
    expect(
      within(types).getByRole("listitem", { name: "Character: 3 cards, 100%" }),
    ).toBeInTheDocument();
  });

  it("saves the edited main and AP cards and shows success feedback", async () => {
    const updatedDeck = {
      ...deck,
      cards: [{ cardId: "JJK-1-036", quantity: 3 }],
      apCardIds: [],
    };
    fetchMock
      .mockResolvedValueOnce(response({ deck }))
      .mockResolvedValueOnce(response({ deck: updatedDeck }));
    mountEditor();
    const user = userEvent.setup();

    await screen.findByRole("heading", { name: deck.name });
    await user.click(
      screen.getByRole("button", { name: "Increase Kiyotaka Ijichi" }),
    );
    const apRow = within(
      screen.getByRole("list", { name: "Selected AP cards" }),
    )
      .getByText("Action Point Card(JUJUTSU KAISEN)")
      .closest("li");
    expect(apRow).not.toBeNull();
    await user.click(
      within(apRow as HTMLElement).getByRole("button", { name: "Remove" }),
    );
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    expect(
      await screen.findByText("Deck saved successfully."),
    ).toBeInTheDocument();
    expect(fetchMock).toHaveBeenLastCalledWith(
      `/decks/${deck.id}`,
      expect.objectContaining({
        method: "PUT",
        body: JSON.stringify({
          cards: updatedDeck.cards,
          apCardIds: [],
          isDraft: true,
        }),
      }),
    );
    expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
  });

  it("shows a save error and keeps the edits available for retry", async () => {
    fetchMock
      .mockResolvedValueOnce(response({ deck }))
      .mockRejectedValueOnce(new Error("Could not save deck."));
    mountEditor();
    const user = userEvent.setup();

    await screen.findByRole("heading", { name: deck.name });
    await user.click(
      screen.getByRole("button", { name: "Increase Kiyotaka Ijichi" }),
    );
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not save deck.",
    );
    expect(screen.getByText("3", { selector: "output" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save changes" })).toBeEnabled();
  });

  it("shows a useful error when the saved deck cannot be loaded", async () => {
    fetchMock.mockRejectedValueOnce(new Error("Could not load this deck."));
    mountEditor();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not load this deck.",
    );
    expect(
      screen.getByRole("button", { name: "Back to decks" }),
    ).toBeInTheDocument();
  });

  it("blocks navigation with unsaved edits and allows continuing to edit", async () => {
    fetchMock.mockResolvedValueOnce(response({ deck }));
    mountEditor();
    const user = userEvent.setup();

    await screen.findByRole("heading", { name: deck.name });
    await user.click(
      screen.getByRole("button", { name: "Increase Kiyotaka Ijichi" }),
    );
    await user.click(screen.getByRole("link", { name: "← Your decks" }));

    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText("Unsaved changes")).toBeInTheDocument();
    await user.click(
      within(dialog).getByRole("button", { name: "Continue editing" }),
    );
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: deck.name }),
    ).toBeInTheDocument();
    expect(screen.getByText("3", { selector: "output" })).toBeInTheDocument();
  });

  it("discards unsaved edits and navigates to the requested page", async () => {
    fetchMock.mockResolvedValueOnce(response({ deck }));
    mountEditor();
    const user = userEvent.setup();

    await screen.findByRole("heading", { name: deck.name });
    await user.click(
      screen.getByRole("button", { name: "Increase Kiyotaka Ijichi" }),
    );
    await user.click(screen.getByRole("link", { name: "← Your decks" }));
    await user.click(
      await screen.findByRole("button", { name: "Discard changes" }),
    );

    expect(
      await screen.findByText("Deck list destination"),
    ).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("saves successfully before completing a blocked navigation", async () => {
    const updatedDeck = {
      ...deck,
      cards: [{ cardId: "JJK-1-036", quantity: 3 }],
    };
    fetchMock
      .mockResolvedValueOnce(response({ deck }))
      .mockResolvedValueOnce(response({ deck: updatedDeck }));
    mountEditor();
    const user = userEvent.setup();

    await screen.findByRole("heading", { name: deck.name });
    await user.click(
      screen.getByRole("button", { name: "Increase Kiyotaka Ijichi" }),
    );
    await user.click(screen.getByRole("link", { name: "← Your decks" }));
    await user.click(
      await screen.findByRole("button", { name: "Save and leave" }),
    );

    expect(
      await screen.findByText("Deck list destination"),
    ).toBeInTheDocument();
    expect(fetchMock).toHaveBeenLastCalledWith(
      `/decks/${deck.id}`,
      expect.objectContaining({
        method: "PUT",
        body: JSON.stringify({
          cards: updatedDeck.cards,
          apCardIds: deck.apCardIds,
          isDraft: true,
        }),
      }),
    );
  });
  it.each(["special", "color", "final"] as const)(
    "warns with %s trigger counts, permits draft edits, and clears resolved warnings",
    async (trigger) => {
      const matching = cards
        .filter((card) => card.trigger === trigger)
        .slice(0, 2);
      if (matching.length === 1) {
        cardsById["JJK-9-999"] = { ...matching[0], id: "JJK-9-999" };
        matching.push(cardsById["JJK-9-999"]);
      }
      const input = {
        ...deck,
        isDraft: true,
        cards: matching.map((card, index) => ({
          cardId: card.id,
          quantity: index ? 1 : 4,
        })),
      };
      fetchMock.mockResolvedValueOnce(response({ deck: input }));
      mountEditor();
      const user = userEvent.setup();
      const warnings = await screen.findByRole("status", {
        name: "Deck validation",
      });
      expect(warnings).toHaveTextContent(
        `Maximum 4 ${trigger} trigger cards; found 5.`,
      );
      expect(
        screen.getByText(
          `${trigger[0].toUpperCase() + trigger.slice(1)} triggers: 5 / 4`,
        ),
      ).toBeInTheDocument();
      const selected = screen.getByRole("list", { name: "Selected cards" });
      const row = within(selected).getByText(matching[1].id).closest("li")!;
      await user.click(within(row).getByRole("button", { name: /Increase/ }));
      expect(warnings).toHaveTextContent(
        `Maximum 4 ${trigger} trigger cards; found 6.`,
      );
      fetchMock.mockResolvedValueOnce(
        response({
          deck: {
            ...input,
            cards: [{ ...input.cards[0] }, { ...input.cards[1], quantity: 2 }],
          },
        }),
      );
      await user.click(screen.getByRole("button", { name: "Save changes" }));
      expect(
        await screen.findByText("Deck saved successfully."),
      ).toBeInTheDocument();
      expect(fetchMock).toHaveBeenLastCalledWith(
        `/decks/${deck.id}`,
        expect.objectContaining({
          body: JSON.stringify({
            cards: [{ ...input.cards[0] }, { ...input.cards[1], quantity: 2 }],
            apCardIds: input.apCardIds,
            isDraft: true,
          }),
        }),
      );
      await user.click(within(row).getByRole("button", { name: "Remove" }));
      expect(warnings).not.toHaveTextContent(
        `Maximum 4 ${trigger} trigger cards`,
      );
    },
  );

  it("blocks incomplete complete-deck saves and includes draft status in unsaved changes", async () => {
    fetchMock.mockResolvedValueOnce(response({ deck }));
    mountEditor();
    const user = userEvent.setup();
    const draftToggle = await screen.findByRole("checkbox", {
      name: "Save as draft",
    });
    expect(draftToggle).toBeChecked();
    await user.click(draftToggle);
    expect(screen.getByRole("button", { name: "Save changes" })).toBeEnabled();
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    expect(screen.getByText(/Cannot save a complete deck:/)).toHaveTextContent(
      "Expected 50 main-deck cards; found 2.",
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole("link", { name: /Your decks/ }));
    expect(await screen.findByRole("alertdialog")).toBeInTheDocument();
  });

  it("saves a valid deck as complete", async () => {
    const input = {
      ...deck,
      ...jjkBlueSukunaStarterDeck,
      id: deck.id,
      name: deck.name,
      isDraft: true,
    };
    fetchMock
      .mockResolvedValueOnce(response({ deck: input }))
      .mockResolvedValueOnce(response({ deck: { ...input, isDraft: false } }));
    mountEditor();
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole("checkbox", { name: "Save as draft" }),
    );
    expect(
      screen.queryByRole("alert", { name: "Deck validation" }),
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    expect(
      await screen.findByText("Deck saved successfully."),
    ).toBeInTheDocument();
    expect(fetchMock).toHaveBeenLastCalledWith(
      `/decks/${deck.id}`,
      expect.objectContaining({
        body: JSON.stringify({
          cards: input.cards,
          apCardIds: input.apCardIds,
          isDraft: false,
        }),
      }),
    );
    expect(
      screen.getByRole("checkbox", { name: "Save as draft" }),
    ).not.toBeChecked();
  });

  it("displays an error for an invalid saved complete deck and allows recovery as draft", async () => {
    fetchMock
      .mockResolvedValueOnce(response({ deck: { ...deck, isDraft: false } }))
      .mockResolvedValueOnce(response({ deck: { ...deck, isDraft: true } }));
    mountEditor();
    const user = userEvent.setup();
    const error = await screen.findByRole("alert", { name: "Deck validation" });
    expect(error).toHaveTextContent("Saved complete deck is invalid");
    expect(error).toHaveTextContent("Expected 50 main-deck cards; found 2.");
    await user.click(screen.getByRole("checkbox", { name: "Save as draft" }));
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    expect(
      await screen.findByText("Deck saved successfully."),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("alert", { name: "Deck validation" }),
    ).not.toBeInTheDocument();
  });
});

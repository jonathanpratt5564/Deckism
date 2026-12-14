// npm --prefix frontend test -- tests/frontend/screens/Decks.test.tsx
// - Moves a favorited deck through archive, restoration, and unfavorite.
// - Retains previous settings when favoriting, unfavoriting, archiving, or restoring fails.
// - Filters returned account data when active, favorite, and archived decks coexist.
// - Allows deck creation, copying, and renaming in large collections.
// - Duplicates a saved deck into the returned slot.
// - Does not remove a deck or send a request before confirmation, and supports cancellation.
// - Deletes only after confirmation and updates the saved count.
// - Preserves saved decks after a duplicate or delete failure.
// - Renames a deck using the saved response.
// - Keeps the original name after rename failure and supports cancelling.
// - Creates a named deck and loads the saved deck when returning.
// - Preserves the entered name when saving fails.
// - Retries loading after a failure.
// - Labels drafts, complete decks, and invalid decks and keeps drafts editable.
// - Shows the built-in starter without consuming a saved-deck slot.

import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiFetch } from "../../../frontend/src/lib/api";
import Decks from "../../../frontend/src/screens/Decks";
import { aotRedAttackTitanStarterDeck, getStarterDeckCoverCardId, jjkBlueSukunaStarterDeck, saoPurpleYunoStarterDeck, starterDecks } from "../../../shared/src/starterDecks/index";

vi.mock("../../../frontend/src/lib/api", () => ({ apiFetch: vi.fn(), cardImageUrl: (id: string) => `/card-images/${id}` }));
const fetchMock = vi.mocked(apiFetch);
const deck = { id: "saved-id", name: "My Sukuna", cards: [], apCardIds: [], slot: 1, createdAt: "2026-10-25T12:00:00Z" };
const response = (data: unknown) => ({ json: async () => data }) as Response;
const mount = () => render(<MemoryRouter><Decks /></MemoryRouter>);

describe("Decks", () => {
  beforeEach(() => vi.resetAllMocks());

  it("moves a favorited deck through archive, restoration, and unfavorite", async () => {
    const favorite = { ...deck, isFavorite: true };
    fetchMock.mockResolvedValueOnce(response({ decks: [deck] }))
      .mockResolvedValueOnce(response({ deck: favorite }))
      .mockResolvedValueOnce(response({ deck: { ...favorite, isArchived: true } }))
      .mockResolvedValueOnce(response({ deck: favorite }))
      .mockResolvedValueOnce(response({ deck }));
    mount();
    const user = userEvent.setup();
    const chooseView = (name: string) => user.click(within(screen.getByRole("group", { name: "Deck views" }))
      .getByRole("button", { name }));

    await user.click(await screen.findByRole("button", { name: "Favorite" }));
    expect(await screen.findByRole("status")).toHaveTextContent("added to favorites");
    expect(within(screen.getByRole("list", { name: "Saved decks" })).getByText("Favorited")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenLastCalledWith(`/decks/${deck.id}/settings`, expect.objectContaining({
      method: "PATCH", body: JSON.stringify({ isFavorite: true }),
    }));
    await chooseView("Favorited");
    await user.click(screen.getByRole("button", { name: "Archive" }));
    expect(await screen.findByText("No favorited saved decks.")).toBeInTheDocument();
    await chooseView("Active");
    expect(screen.getByText("No active saved decks.")).toBeInTheDocument();
    expect(screen.getByText("1 saved deck")).toBeInTheDocument();
    await chooseView("Archived");
    expect(screen.getByRole("heading", { name: deck.name })).toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Built-in decks" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Restore" }));
    expect(await screen.findByText("No archived saved decks.")).toBeInTheDocument();
    await chooseView("Active");
    expect(screen.getByRole("heading", { name: deck.name })).toBeInTheDocument();
    await chooseView("Favorited");
    await user.click(screen.getByRole("button", { name: "Unfavorite" }));
    expect(await screen.findByText("No favorited saved decks.")).toBeInTheDocument();
    await chooseView("Active");
    expect(within(screen.getByRole("list", { name: "Saved decks" })).queryByText("Favorited")).not.toBeInTheDocument();
  });

  it.each([
    ["Favorite", false, false],
    ["Unfavorite", true, false],
    ["Archive", true, false],
    ["Restore", true, true],
  ] as const)("retains the previous settings when %s fails", async (action, isFavorite, isArchived) => {
    fetchMock.mockResolvedValueOnce(response({ decks: [{ ...deck, isFavorite, isArchived }] }))
      .mockRejectedValueOnce(new Error("Settings save failed"));
    mount();
    const user = userEvent.setup();
    if (isArchived) await user.click(screen.getByRole("button", { name: "Archived" }));
    await user.click(await screen.findByRole("button", { name: action }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Settings save failed");
    expect(screen.getByRole("button", { name: action })).toBeEnabled();
    const list = within(screen.getByRole("list", { name: "Saved decks" }));
    expect(list.getByRole("heading", { name: deck.name })).toBeInTheDocument();
    expect(Boolean(list.queryByText("Favorited"))).toBe(isFavorite);
  });

  it("filters returned account data when active, favorite, and archived decks coexist", async () => {
    fetchMock.mockResolvedValueOnce(response({ decks: [
      deck,
      { ...deck, id: "favorite", name: "Favorite deck", isFavorite: true },
      { ...deck, id: "archived", name: "Archived favorite", isFavorite: true, isArchived: true },
      { ...deck, id: "archived-only", name: "Archived only", isArchived: true },
    ] }));
    mount();
    const user = userEvent.setup();
    await screen.findByRole("heading", { name: deck.name });
    const names = () => within(screen.getByRole("list", { name: "Saved decks" }))
      .getAllByRole("heading").map((heading) => heading.textContent);
    expect(names()).toEqual([deck.name, "Favorite deck"]);
    await user.click(screen.getByRole("button", { name: "Favorited" }));
    expect(names()).toEqual(["Favorite deck"]);
    await user.click(screen.getByRole("button", { name: "Archived" }));
    expect(names()).toEqual(["Archived favorite", "Archived only"]);
  });

  it("keeps creation, duplication and renaming enabled in a large collection", async () => {
    fetchMock.mockResolvedValueOnce(response({ decks: Array.from({ length: 15 }, (_, i) => ({ ...deck, id: String(i) })) }));
    mount();
    await screen.findByText("15 saved decks");
    expect(screen.getByRole("button", { name: "Create deck" })).toBeEnabled();
    expect(screen.getAllByRole("button", { name: "Rename" })[0]).toBeEnabled();
    expect(screen.getAllByRole("button", { name: "Duplicate" })[0]).toBeEnabled();
  });

  it("copies a starter into Active with the standard personal deck controls", async () => {
    const starter = jjkBlueSukunaStarterDeck;
    const copy = { ...deck, ...starter, name: starter.name + " Copy", id: "copy-id", slot: 2 };
    fetchMock.mockResolvedValueOnce(response({ decks: [deck] })).mockResolvedValueOnce(response({ deck: copy }));
    mount();
    const user = userEvent.setup();
    await screen.findByText("1 saved deck");
    await user.click(screen.getByRole("button", { name: "Starter decks" }));
    const original = screen.getByRole("heading", { name: starter.name }).closest("li")!;
    await user.click(within(original).getByRole("button", { name: "Make copy" }));
    expect(fetchMock).toHaveBeenLastCalledWith(`/decks/${starter.id}/duplicate`, { method: "POST" });
    const saved = (await screen.findByRole("heading", { name: copy.name })).closest("li")!;
    expect(screen.getByRole("button", { name: "Active" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("2 saved decks")).toBeInTheDocument();
    expect(within(saved).getByRole("link")).toHaveAttribute("href", "/decks/copy-id/edit");
    for (const name of ["Publish", "Rename", "Archive", "Duplicate", "Favorite", "Delete"]) {
      expect(within(saved).getByRole("button", { name })).toBeEnabled();
    }
    await user.click(screen.getByRole("button", { name: "Starter decks" }));
    expect(screen.getByRole("heading", { name: starter.name })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Deck inspection" })).not.toBeInTheDocument();
  });

  it("keeps a failed starter copy on the starter tab and allows retry", async () => {
    fetchMock.mockResolvedValueOnce(response({ decks: [] })).mockRejectedValueOnce(new Error("Copy failed"));
    mount();
    const user = userEvent.setup();
    await screen.findByText("0 saved decks");
    await user.click(screen.getByRole("button", { name: "Starter decks" }));
    const button = screen.getAllByRole("button", { name: "Make copy" })[0];
    await user.click(button);
    expect(await screen.findByRole("alert")).toHaveTextContent("Copy failed");
    expect(button).toBeEnabled();
    expect(screen.getByText("0 saved decks")).toBeInTheDocument();
  });

  it("allows starter copies in a large collection", async () => {
    fetchMock.mockResolvedValueOnce(response({ decks: Array.from({ length: 15 }, (_, i) => ({ ...deck, id: String(i), slot: i + 1 })) }));
    mount();
    await screen.findByText("15 saved decks");
    await userEvent.setup().click(screen.getByRole("button", { name: "Starter decks" }));
    expect(screen.getAllByRole("button", { name: "Make copy" })[0]).toBeEnabled();
    expect(screen.getAllByRole("button", { name: "Inspect deck" })[0]).toBeEnabled();
  });

  it("duplicates a saved deck into the returned slot", async () => {
    fetchMock.mockResolvedValueOnce(response({ decks: [deck] }))
      .mockResolvedValueOnce(response({ deck: { ...deck, id: "copy-id", name: "My Sukuna Copy", slot: 2 } }));
    mount();
    await screen.findByRole("heading", { name: deck.name });
    await userEvent.setup().click(screen.getByRole("button", { name: "Duplicate" }));
    expect(await screen.findByRole("heading", { name: "My Sukuna Copy" })).toBeInTheDocument();
    expect(screen.getByText("Slot 2")).toBeInTheDocument();
    expect(screen.getByText("2 saved decks")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenLastCalledWith(`/decks/${deck.id}/duplicate`, { method: "POST" });
  });

  it("does not remove a deck or send a request before confirmation, and supports cancellation", async () => {
    fetchMock.mockResolvedValueOnce(response({ decks: [deck] }));
    mount();
    await screen.findByRole("heading", { name: deck.name });
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Delete" }));
    expect(within(screen.getByRole("alertdialog")).getByText(/My Sukuna/)).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole("button", { name: "Keep deck" }));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: deck.name })).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("deletes only after confirmation and updates the saved count", async () => {
    fetchMock.mockResolvedValueOnce(response({ decks: Array.from({ length: 15 }, (_, i) => ({ ...deck, id: String(i), slot: i + 1 })) }))
      .mockResolvedValueOnce({ status: 204 } as Response);
    mount();
    await screen.findByText("15 saved decks");
    const user = userEvent.setup();
    await user.click(screen.getAllByRole("button", { name: "Delete" })[0]);
    await user.click(screen.getByRole("button", { name: "Confirm delete" }));
    await screen.findByText("14 saved decks");
    expect(screen.getByRole("button", { name: "Create deck" })).toBeEnabled();
    expect(fetchMock).toHaveBeenLastCalledWith("/decks/0", expect.objectContaining({
      method: "DELETE", body: JSON.stringify({ confirm: true }),
    }));
  });

  it.each(["Duplicate", "Delete"])("preserves saved decks when %s fails", async (action) => {
    fetchMock.mockResolvedValueOnce(response({ decks: [deck] })).mockRejectedValueOnce(new Error("Operation failed"));
    mount();
    await screen.findByRole("heading", { name: deck.name });
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: action }));
    if (action === "Delete") await user.click(screen.getByRole("button", { name: "Confirm delete" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Operation failed");
    expect(screen.getByRole("heading", { name: deck.name })).toBeInTheDocument();
    expect(screen.getByText("1 saved deck")).toBeInTheDocument();
  });

  it("renames a deck using the saved response", async () => {
    fetchMock.mockResolvedValueOnce(response({ decks: [deck] }))
      .mockResolvedValueOnce(response({ deck: { ...deck, name: "New name" } }));
    mount();
    await screen.findByRole("heading", { name: deck.name });
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Rename" }));
    await user.clear(screen.getByLabelText("New deck name"));
    await user.type(screen.getByLabelText("New deck name"), " New name ");
    await user.click(screen.getByRole("button", { name: "Save name" }));
    expect(await screen.findByRole("heading", { name: "New name" })).toBeInTheDocument();
    expect(fetchMock).toHaveBeenLastCalledWith(`/decks/${deck.id}`, expect.objectContaining({
      method: "PATCH", body: JSON.stringify({ name: "New name" }),
    }));
  });

  it("keeps the original name after rename failure and supports cancelling", async () => {
    fetchMock.mockResolvedValueOnce(response({ decks: [deck] }))
      .mockRejectedValueOnce(new Error("Rename failed"));
    mount();
    await screen.findByRole("heading", { name: deck.name });
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Rename" }));
    await user.click(screen.getByRole("button", { name: "Save name" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Rename failed");
    expect(screen.getByRole("heading", { name: deck.name })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByLabelText("New deck name")).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("creates a named deck and loads the saved deck when returning", async () => {
    fetchMock.mockResolvedValueOnce(response({ decks: [] }))
      .mockResolvedValueOnce(response({ deck }))
      .mockResolvedValueOnce(response({ decks: [deck] }));
    const first = mount();
    await screen.findByText("No active saved decks.");
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Deck name"), "  My Sukuna  ");
    await user.click(screen.getByRole("button", { name: "Create deck" }));
    expect(await screen.findByRole("heading", { name: deck.name })).toBeInTheDocument();
    expect(fetchMock).toHaveBeenNthCalledWith(2, "/decks", expect.objectContaining({
      method: "POST", body: JSON.stringify({ name: "My Sukuna" }),
    }));
    first.unmount();
    mount();
    expect(await screen.findByRole("heading", { name: deck.name })).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("preserves the entered name when saving fails", async () => {
    fetchMock.mockResolvedValueOnce(response({ decks: [] }))
      .mockRejectedValueOnce(new Error("Could not create deck."));
    mount();
    await screen.findByText("No active saved decks.");
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Deck name"), "My Sukuna");
    await user.click(screen.getByRole("button", { name: "Create deck" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not create deck.");
    expect(screen.getByLabelText("Deck name")).toHaveValue("My Sukuna");
    expect(screen.queryByRole("heading", { name: deck.name })).not.toBeInTheDocument();
  });

  it("retries loading after a failure", async () => {
    fetchMock.mockRejectedValueOnce(new Error("Could not load decks."))
      .mockResolvedValueOnce(response({ decks: [deck] }));
    mount();
    await screen.findByRole("alert");
    expect(screen.getByRole("button", { name: "Create deck" })).toBeDisabled();
    await userEvent.setup().click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByRole("heading", { name: deck.name })).toBeInTheDocument();
  });
  it("labels drafts, complete decks, and invalid decks and keeps drafts editable", async () => {
    fetchMock.mockResolvedValueOnce(response({ decks: [
      { ...deck, name: "Work in progress", isDraft: true },
      { ...deck, ...jjkBlueSukunaStarterDeck, id: "ready", name: "Ready", isDraft: false, slot: 2 },
      { ...deck, id: "invalid", name: "Invalid", isDraft: false, slot: 3 },
    ] }));
    mount();
    const draftRow = (await screen.findByRole("heading", { name: "Work in progress" })).closest("li")!;
    expect(within(draftRow).getByText(/cards.*Draft/)).toBeInTheDocument();
    expect(within(draftRow).getByRole("link", { name: "Edit" })).toHaveAttribute("href", `/decks/${deck.id}/edit`);
    const readyRow = screen.getByRole("heading", { name: "Ready" }).closest("li")!;
    expect(within(readyRow).getByText("50 cards")).toBeInTheDocument();
    expect(within(readyRow).queryByText(/Complete/)).not.toBeInTheDocument();
    expect(within(screen.getByRole("heading", { name: "Invalid" }).closest("li")!).getByText(/cards.*Invalid/)).toBeInTheDocument();
  });

  it("shows starter decks in a tab to the right of Archived and lets the user click to inspect their contents", async () => {
    fetchMock.mockResolvedValueOnce(response({ decks: [] }));
    mount();
    const user = userEvent.setup();
    expect(await screen.findByText("0 saved decks")).toBeInTheDocument();

    // Built-in starter decks are hidden from Active instead of cluttering the top of the screen.
    expect(screen.queryByRole("list", { name: "Built-in decks" })).not.toBeInTheDocument();
    const views = screen.getByRole("group", { name: "Deck views" });
    expect(within(views).getAllByRole("button").map((btn) => btn.textContent)).toEqual([
      "Active", "Favorited", "Archived", "Starter decks",
    ]);

    await user.click(within(views).getByRole("button", { name: "Starter decks" }));
    const builtIn = screen.getByRole("list", { name: "Built-in decks" });
    for (const starter of starterDecks) {
      expect(within(builtIn).getByRole("heading", { name: starter.name })).toBeInTheDocument();
    }
    expect(within(builtIn).queryByRole("link", { name: "Choose a gameplay deck" })).not.toBeInTheDocument();
    expect(within(builtIn).queryByRole("button", { name: "Delete" })).not.toBeInTheDocument();

    const aotCard = within(builtIn).getByRole("heading", { name: aotRedAttackTitanStarterDeck.name }).closest("li")!;
    expect(within(aotCard).getByRole("img")).toHaveAttribute(
      "src",
      `/card-images/${getStarterDeckCoverCardId(aotRedAttackTitanStarterDeck)}`,
    );

    const scrollIntoView = vi.fn();
    const originalScrollIntoView = HTMLElement.prototype.scrollIntoView;
    HTMLElement.prototype.scrollIntoView = scrollIntoView;
    try {
      // Clicking a starter deck card opens its main-deck & AP inspection panel and scrolls to it.
      const yunoCard = within(builtIn).getByRole("heading", { name: saoPurpleYunoStarterDeck.name }).closest("li")!;
      expect(within(yunoCard).getByRole("img")).toHaveAttribute(
        "src",
        `/card-images/${getStarterDeckCoverCardId(saoPurpleYunoStarterDeck)}`,
      );
      await user.click(yunoCard);
      const inspection = screen.getByRole("region", { name: "Deck inspection" });
      expect(scrollIntoView).toHaveBeenCalledTimes(1);
      expect(scrollIntoView).toHaveBeenCalledWith({ behavior: "smooth", block: "start" });
      expect(within(inspection).getByRole("heading", { name: saoPurpleYunoStarterDeck.name })).toBeInTheDocument();
      expect(within(inspection).getByRole("list", { name: "Main deck" })).toBeInTheDocument();
      expect(within(inspection).getByRole("list", { name: "Action point cards" })).toBeInTheDocument();
      expect(within(inspection).getAllByRole("img").length).toBeGreaterThan(0);

      await user.click(within(inspection).getByRole("button", { name: "Close deck" }));
      expect(screen.queryByRole("region", { name: "Deck inspection" })).not.toBeInTheDocument();
      expect(scrollIntoView).toHaveBeenCalledTimes(1);
    } finally {
      HTMLElement.prototype.scrollIntoView = originalScrollIntoView;
    }
  });

  it("keeps at most one deck analytics panel open at a time and scrolls it to the top", async () => {
    const first = { ...deck, id: "deck-1", name: "First Deck", slot: 1 };
    const second = { ...deck, id: "deck-2", name: "Second Deck", slot: 2 };
    fetchMock.mockResolvedValueOnce(response({ decks: [first, second] }));
    mount();
    const user = userEvent.setup();

    const firstRow = (await screen.findByRole("heading", { name: first.name })).closest("li")!;
    const secondRow = screen.getByRole("heading", { name: second.name }).closest("li")!;
    const firstToggle = within(firstRow).getByRole("button", { name: /DECK ANALYTICS/ });
    const secondToggle = within(secondRow).getByRole("button", { name: /DECK ANALYTICS/ });

    const scrollIntoView = vi.fn();
    const originalScrollIntoView = HTMLElement.prototype.scrollIntoView;
    HTMLElement.prototype.scrollIntoView = scrollIntoView;
    try {
      await user.click(firstToggle);
      expect(firstToggle).toHaveAttribute("aria-expanded", "true");
      expect(secondToggle).toHaveAttribute("aria-expanded", "false");
      expect(firstRow).toHaveClass("analytics-open");
      expect(secondRow).not.toHaveClass("analytics-open");
      expect(scrollIntoView).toHaveBeenCalledTimes(1);

      await user.click(secondToggle);
      expect(firstToggle).toHaveAttribute("aria-expanded", "false");
      expect(secondToggle).toHaveAttribute("aria-expanded", "true");
      expect(firstRow).not.toHaveClass("analytics-open");
      expect(secondRow).toHaveClass("analytics-open");
      expect(scrollIntoView).toHaveBeenCalledTimes(2);

      await user.click(secondToggle);
      expect(secondToggle).toHaveAttribute("aria-expanded", "false");
      expect(secondRow).not.toHaveClass("analytics-open");
      expect(scrollIntoView).toHaveBeenCalledTimes(2);
    } finally {
      HTMLElement.prototype.scrollIntoView = originalScrollIntoView;
    }
  });

});

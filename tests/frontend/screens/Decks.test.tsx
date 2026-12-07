// npm --prefix frontend test -- tests/frontend/screens/Decks.test.tsx
// - Moves a favorited deck through archive, restoration, and unfavorite.
// - Retains previous settings when favoriting, unfavoriting, archiving, or restoring fails.
// - Filters returned account data when active, favorite, and archived decks coexist.
// - Disables creation at capacity while still allowing renaming.
// - Duplicates a saved deck into the returned slot.
// - Does not remove a deck or send a request before confirmation, and supports cancellation.
// - Deletes only after confirmation and frees capacity.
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
import { jjkBlueSukunaStarterDeck } from "../../../shared/src/starterDecks/jjkBlueSukunaStarterDeck";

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
    expect(screen.getByText("1 / 10 decks")).toBeInTheDocument();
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

  it("disables creation at capacity while still allowing renaming", async () => {
    fetchMock.mockResolvedValueOnce(response({ decks: Array.from({ length: 10 }, (_, i) => ({ ...deck, id: String(i) })) }));
    mount();
    await screen.findByText("10 / 10 decks");
    expect(screen.getByRole("button", { name: "Create deck" })).toBeDisabled();
    expect(screen.getAllByRole("button", { name: "Rename" })[0]).toBeEnabled();
    expect(screen.getAllByRole("button", { name: "Duplicate" })[0]).toBeDisabled();
  });

  it("duplicates a saved deck into the returned slot", async () => {
    fetchMock.mockResolvedValueOnce(response({ decks: [deck] }))
      .mockResolvedValueOnce(response({ deck: { ...deck, id: "copy-id", name: "My Sukuna Copy", slot: 2 } }));
    mount();
    await screen.findByRole("heading", { name: deck.name });
    await userEvent.setup().click(screen.getByRole("button", { name: "Duplicate" }));
    expect(await screen.findByRole("heading", { name: "My Sukuna Copy" })).toBeInTheDocument();
    expect(screen.getByText("Slot 2")).toBeInTheDocument();
    expect(screen.getByText("2 / 10 decks")).toBeInTheDocument();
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

  it("deletes only after confirmation and frees capacity", async () => {
    fetchMock.mockResolvedValueOnce(response({ decks: Array.from({ length: 10 }, (_, i) => ({ ...deck, id: String(i), slot: i + 1 })) }))
      .mockResolvedValueOnce({ status: 204 } as Response);
    mount();
    await screen.findByText("10 / 10 decks");
    const user = userEvent.setup();
    await user.click(screen.getAllByRole("button", { name: "Delete" })[0]);
    await user.click(screen.getByRole("button", { name: "Confirm delete" }));
    await screen.findByText("9 / 10 decks");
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
    expect(screen.getByText("1 / 10 decks")).toBeInTheDocument();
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
    expect(within(screen.getByRole("heading", { name: "Ready" }).closest("li")!).getByText(/cards.*Complete/)).toBeInTheDocument();
    expect(within(screen.getByRole("heading", { name: "Invalid" }).closest("li")!).getByText(/cards.*Invalid/)).toBeInTheDocument();
  });

  it("shows the built-in starter without consuming a saved-deck slot", async () => {
    fetchMock.mockResolvedValueOnce(response({ decks: [] }));
    mount();
    expect(await screen.findByText("0 / 10 decks")).toBeInTheDocument();
    const builtIn = screen.getByRole("list", { name: "Built-in decks" });
    expect(within(builtIn).getByRole("heading", { name: "Blue JJK Starter Deck" })).toBeInTheDocument();
    expect(within(builtIn).getByRole("link", { name: "Choose a gameplay deck" })).toHaveAttribute("href", "/lobbies");
    expect(within(builtIn).queryByRole("button", { name: "Delete" })).not.toBeInTheDocument();
  });

});

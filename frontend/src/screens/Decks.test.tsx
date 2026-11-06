import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiFetch } from "../lib/api";
import Decks from "./Decks";
import { jjkBlueSukunaStarterDeck } from "../../../shared/src/starterDecks/jjkBlueSukunaStarterDeck";

vi.mock("../lib/api", () => ({ apiFetch: vi.fn() }));
const fetchMock = vi.mocked(apiFetch);
const deck = { id: "saved-id", name: "My Sukuna", cards: [], apCardIds: [], slot: 1, createdAt: "2026-10-25T12:00:00Z" };
const response = (data: unknown) => ({ json: async () => data }) as Response;
const mount = () => render(<MemoryRouter><Decks /></MemoryRouter>);

describe("Decks", () => {
  beforeEach(() => vi.resetAllMocks());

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
    await screen.findByText("No saved decks yet.");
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
    await screen.findByText("No saved decks yet.");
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
    expect(within(builtIn).getByText("50 cards, 3 AP cards - Complete")).toBeInTheDocument();
    expect(within(builtIn).queryByRole("button", { name: "Delete" })).not.toBeInTheDocument();
  });

});

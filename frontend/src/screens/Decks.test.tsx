import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiFetch } from "../lib/api";
import Decks from "./Decks";

vi.mock("../lib/api", () => ({ apiFetch: vi.fn() }));
const fetchMock = vi.mocked(apiFetch);
const deck = { id: "saved-id", name: "My Sukuna", cards: [], apCardIds: [] };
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
});

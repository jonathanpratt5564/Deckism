import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SavedDeck } from "../../../shared/src/savedDeck";
import { apiFetch } from "../lib/api";
import DeckEditor from "./DeckEditor";

vi.mock("../lib/api", () => ({ apiFetch: vi.fn() }));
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
  const router = createMemoryRouter([
    { path: "/decks/:id/edit", element: <DeckEditor /> },
    { path: "/decks", element: <p>Deck list destination</p> },
  ], { initialEntries: [`/decks/${deck.id}/edit`] });
  return render(<RouterProvider router={router} />);
}

describe("DeckEditor", () => {
  beforeEach(() => vi.resetAllMocks());

  it("loads the saved deck and displays its quantities and metrics", async () => {
    fetchMock.mockResolvedValueOnce(response({ deck }));
    mountEditor();

    expect(await screen.findByRole("heading", { name: deck.name })).toBeInTheDocument();
    const cardList = screen.getByRole("list", { name: "Selected cards" });
    expect(within(cardList).getByText("Kiyotaka Ijichi")).toBeInTheDocument();
    expect(within(cardList).getByRole("img", { name: "Kiyotaka Ijichi" })).toHaveAttribute("src", expect.any(String));
    const apList = screen.getByRole("list", { name: "Selected AP cards" });
    expect(within(apList).getByRole("img", { name: "Action Point Card(JUJUTSU KAISEN)" })).toBeInTheDocument();
    const catalog = screen.getByRole("list", { name: "Card catalog" });
    expect(within(catalog).getAllByRole("img").length).toBeGreaterThan(0);
    expect(screen.getByText("2", { selector: "output" })).toBeInTheDocument();
    expect(screen.getByText("2 / 50")).toBeInTheDocument();
    expect(screen.getByText("48")).toBeInTheDocument();
    expect(screen.getByText("1 / 3")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(`/decks/${deck.id}`, expect.objectContaining({
      signal: expect.any(AbortSignal),
    }));
    expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
  });

  it("updates card quantities and counts when cards are added and removed", async () => {
    fetchMock.mockResolvedValueOnce(response({ deck }));
    mountEditor();
    const user = userEvent.setup();

    await screen.findByRole("heading", { name: deck.name });
    const cardList = screen.getByRole("list", { name: "Selected cards" });
    await user.click(screen.getByRole("button", { name: "Increase Kiyotaka Ijichi" }));
    expect(screen.getByText("3", { selector: "output" })).toBeInTheDocument();
    expect(screen.getByText("3 / 50")).toBeInTheDocument();

    await user.type(screen.getByRole("searchbox", { name: "Search cards" }), "JJK-1-037");
    await user.click(screen.getByRole("button", { name: "Add" }));
    const yujiRow = within(cardList).getByText("Yuji Itadori").closest("li");
    expect(yujiRow).not.toBeNull();
    expect(screen.getByText("4 / 50")).toBeInTheDocument();

    await user.click(within(yujiRow as HTMLElement).getByRole("button", { name: "Remove" }));
    expect(within(cardList).queryByText("Yuji Itadori")).not.toBeInTheDocument();
    expect(screen.getByText("3 / 50")).toBeInTheDocument();

    const search = screen.getByRole("searchbox", { name: "Search cards" });
    await user.clear(search);
    await user.type(search, "JJK-1-AP01");
    await user.click(screen.getByRole("button", { name: "Add AP" }));
    await user.click(screen.getByRole("button", { name: "Add AP" }));
    expect(screen.getByText("3 / 3")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add AP" })).toBeDisabled();
  });

  it("saves the edited main and AP cards and shows success feedback", async () => {
    const updatedDeck = {
      ...deck,
      cards: [{ cardId: "JJK-1-036", quantity: 3 }],
      apCardIds: [],
    };
    fetchMock.mockResolvedValueOnce(response({ deck }))
      .mockResolvedValueOnce(response({ deck: updatedDeck }));
    mountEditor();
    const user = userEvent.setup();

    await screen.findByRole("heading", { name: deck.name });
    await user.click(screen.getByRole("button", { name: "Increase Kiyotaka Ijichi" }));
    const apRow = within(screen.getByRole("list", { name: "Selected AP cards" })).getByText("Action Point Card(JUJUTSU KAISEN)").closest("li");
    expect(apRow).not.toBeNull();
    await user.click(within(apRow as HTMLElement).getByRole("button", { name: "Remove" }));
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    expect(await screen.findByText("Deck saved successfully.")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenLastCalledWith(`/decks/${deck.id}`, expect.objectContaining({
      method: "PUT",
      body: JSON.stringify({ cards: updatedDeck.cards, apCardIds: [] }),
    }));
    expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
  });

  it("shows a save error and keeps the edits available for retry", async () => {
    fetchMock.mockResolvedValueOnce(response({ deck }))
      .mockRejectedValueOnce(new Error("Could not save deck."));
    mountEditor();
    const user = userEvent.setup();

    await screen.findByRole("heading", { name: deck.name });
    await user.click(screen.getByRole("button", { name: "Increase Kiyotaka Ijichi" }));
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Could not save deck.");
    expect(screen.getByText("3", { selector: "output" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save changes" })).toBeEnabled();
  });

  it("shows a useful error when the saved deck cannot be loaded", async () => {
    fetchMock.mockRejectedValueOnce(new Error("Could not load this deck."));
    mountEditor();

    expect(await screen.findByRole("alert")).toHaveTextContent("Could not load this deck.");
    expect(screen.getByRole("button", { name: "Back to decks" })).toBeInTheDocument();
  });

  it("blocks navigation with unsaved edits and allows continuing to edit", async () => {
    fetchMock.mockResolvedValueOnce(response({ deck }));
    mountEditor();
    const user = userEvent.setup();

    await screen.findByRole("heading", { name: deck.name });
    await user.click(screen.getByRole("button", { name: "Increase Kiyotaka Ijichi" }));
    await user.click(screen.getByRole("link", { name: "← Your decks" }));

    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText("Unsaved changes")).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Continue editing" }));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: deck.name })).toBeInTheDocument();
    expect(screen.getByText("3", { selector: "output" })).toBeInTheDocument();
  });

  it("discards unsaved edits and navigates to the requested page", async () => {
    fetchMock.mockResolvedValueOnce(response({ deck }));
    mountEditor();
    const user = userEvent.setup();

    await screen.findByRole("heading", { name: deck.name });
    await user.click(screen.getByRole("button", { name: "Increase Kiyotaka Ijichi" }));
    await user.click(screen.getByRole("link", { name: "← Your decks" }));
    await user.click(await screen.findByRole("button", { name: "Discard changes" }));

    expect(await screen.findByText("Deck list destination")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("saves successfully before completing a blocked navigation", async () => {
    const updatedDeck = { ...deck, cards: [{ cardId: "JJK-1-036", quantity: 3 }] };
    fetchMock.mockResolvedValueOnce(response({ deck }))
      .mockResolvedValueOnce(response({ deck: updatedDeck }));
    mountEditor();
    const user = userEvent.setup();

    await screen.findByRole("heading", { name: deck.name });
    await user.click(screen.getByRole("button", { name: "Increase Kiyotaka Ijichi" }));
    await user.click(screen.getByRole("link", { name: "← Your decks" }));
    await user.click(await screen.findByRole("button", { name: "Save and leave" }));

    expect(await screen.findByText("Deck list destination")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenLastCalledWith(`/decks/${deck.id}`, expect.objectContaining({
      method: "PUT",
      body: JSON.stringify({ cards: updatedDeck.cards, apCardIds: deck.apCardIds }),
    }));
  });
});

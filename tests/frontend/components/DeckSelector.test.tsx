// npm --prefix frontend test -- tests/frontend/components/DeckSelector.test.tsx
// - Omits an archived selection and offers it again after restoration and refresh.
// - Labels and disables drafts and invalid decks.
// - Confirms only a deck ID with the server before enabling play.
// - Does not restore a previously selected deck that is now invalid.
// - Keeps play disabled and displays server-side selection errors.
// - Offers the starter when the account has zero saved decks or is at the ten-deck limit.
// - Restores a selected starter deck.

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { jjkBlueSukunaStarterDeck } from "../../../shared/src/starterDecks/jjkBlueSukunaStarterDeck";
import { apiFetch } from "../../../frontend/src/lib/api";
import DeckSelector from "../../../frontend/src/components/DeckSelector";

vi.mock("../../../frontend/src/lib/api", () => ({ apiFetch: vi.fn(), cardImageUrl: (id: string) => `/card-images/${id}` }));
const request = vi.mocked(apiFetch);
const complete = { ...jjkBlueSukunaStarterDeck, id: "complete", name: "Ready", isDraft: false, slot: 1, createdAt: "today" };
const draft = { ...complete, id: "draft", name: "Unfinished", isDraft: true };
const invalid = { ...complete, id: "invalid", name: "Invalid", cards: [] };
const response = (data: unknown) => ({ json: async () => data }) as Response;
const mount = (onReady = vi.fn()) => {
  render(<MemoryRouter><DeckSelector onReady={onReady} /></MemoryRouter>);
  return onReady;
};
beforeEach(() => request.mockReset());
function load(selectedDeckId: string | null = null) {
  request.mockResolvedValueOnce(response({ decks: [complete, draft, invalid] }))
    .mockResolvedValueOnce(response({ selectedDeckId }));
}

describe("gameplay deck selection", () => {
  it("omits an archived selection and offers it again after restoration and refresh", async () => {
    request.mockResolvedValueOnce(response({ decks: [{ ...complete, isArchived: true }, draft] }))
      .mockResolvedValueOnce(response({ selectedDeckId: complete.id }));
    const onReady = mount();
    await screen.findByRole("option", { name: "Unfinished - Draft" });
    expect(screen.queryByRole("option", { name: "Ready - Complete" })).not.toBeInTheDocument();
    expect(screen.getByRole("combobox")).toHaveValue("");
    expect(onReady).toHaveBeenLastCalledWith(false);

    load(complete.id);
    await userEvent.setup().click(screen.getByRole("button", { name: "Refresh decks" }));
    expect(await screen.findByRole("option", { name: "Ready - Complete" })).toBeEnabled();
    expect(screen.getByRole("combobox")).toHaveValue(complete.id);
    expect(onReady).toHaveBeenLastCalledWith(true);
  });

  it("labels and disables drafts and invalid decks", async () => {
    load();
    const onReady = mount();
    expect(await screen.findByRole("option", { name: "Unfinished - Draft" })).toBeDisabled();
    expect(screen.getByRole("option", { name: "Invalid - Invalid" })).toBeDisabled();
    expect(screen.getByRole("option", { name: "Ready - Complete" })).toBeEnabled();
    expect(onReady).toHaveBeenLastCalledWith(false);
    expect(screen.getByRole("link", { name: "Edit your decks" })).toHaveAttribute("href", "/decks");
  });

  it("confirms only a deck ID with the server before enabling play", async () => {
    load();
    request.mockResolvedValueOnce(response({ selectedDeckId: complete.id }));
    const onReady = mount();
    await screen.findByRole("option", { name: "Ready - Complete" });
    await userEvent.setup().selectOptions(screen.getByRole("combobox"), complete.id);
    expect(request).toHaveBeenLastCalledWith("/game-deck", expect.objectContaining({
      method: "PUT", body: JSON.stringify({ deckId: complete.id }),
    }));
    expect(onReady).toHaveBeenLastCalledWith(true);
  });

  it("does not restore a previously selected deck that is now invalid", async () => {
    load(invalid.id);
    const onReady = mount();
    await screen.findByRole("option", { name: "Invalid - Invalid" });
    expect(screen.getByRole("combobox")).toHaveValue("");
    expect(onReady).toHaveBeenLastCalledWith(false);
  });

  it("keeps play disabled and displays server-side selection errors", async () => {
    load();
    request.mockRejectedValueOnce(new Error("Deck was changed to a draft."));
    const onReady = mount();
    await screen.findByRole("option", { name: "Ready - Complete" });
    await userEvent.setup().selectOptions(screen.getByRole("combobox"), complete.id);
    expect(await screen.findByRole("alert")).toHaveTextContent("Deck was changed to a draft.");
    expect(onReady).toHaveBeenLastCalledWith(false);
  });
  it.each([0, 10])("always offers the starter when the account has %i saved decks", async (count) => {
    request.mockResolvedValueOnce(response({ decks: Array.from({ length: count }, (_, index) => ({ ...draft, id: `draft-${index}` })) }))
      .mockResolvedValueOnce(response({ selectedDeckId: null }))
      .mockResolvedValueOnce(response({ selectedDeckId: jjkBlueSukunaStarterDeck.id }));
    const onReady = mount();
    expect(await screen.findByRole("option", { name: "Blue JJK Starter Deck" })).toBeEnabled();
    await userEvent.setup().selectOptions(screen.getByRole("combobox"), jjkBlueSukunaStarterDeck.id);
    expect(request).toHaveBeenLastCalledWith("/game-deck", expect.objectContaining({
      body: JSON.stringify({ deckId: jjkBlueSukunaStarterDeck.id }),
    }));
    expect(onReady).toHaveBeenLastCalledWith(true);
  });

  it("restores a selected starter deck", async () => {
    load(jjkBlueSukunaStarterDeck.id);
    const onReady = mount();
    await screen.findByRole("option", { name: "Ready - Complete" });
    expect(screen.getByRole("combobox")).toHaveValue(jjkBlueSukunaStarterDeck.id);
    expect(onReady).toHaveBeenLastCalledWith(true);
  });

});

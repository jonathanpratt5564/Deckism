// npm --prefix frontend test -- tests/frontend/screens/DeckHistory.test.tsx
// - Starts empty with both actions disabled, and empty undo/redo are harmless.
// - Undoes and redoes every edit in order across both stack boundaries.
// - Clears the entire redo branch after a new edit.
// - Does not record identical edits or destroy redo on a no-op.
// - Treats main cards, AP order/duplicates, and draft status as one atomic edit.
// - Reset clears both stacks, including when replacing contents with an identical snapshot.
// - Keeps independent editor sessions isolated.
// - Retains a long edit history without losing or reversing the order of intermediate states.
// - Does not mutate frozen prior snapshots through repeated undo/redo.
// - Shows saved dates/times and selects the newest version by default.
// - Shows full contents, added/removed cards, quantity differences, duplicate AP totals, and name changes.
// - Switches selected versions, handles empty contents, and compares newly added cards to zero.
// - Reports unchanged card quantities and differences in completion status.
// - Aggregates duplicate main-card entries and falls back to IDs for unknown historical cards.
// - Shows a useful empty-history state without a restore action.
// - Handles history load failures from Error objects and non-Error rejections.
// - Shows a loading state and aborts an outstanding history request when closed/unmounted.
// - Prompts without issuing a restore request, warns about unsaved edits, and cancels without changing
//   anything.
// - Restores the selected version only after confirmation and reports the returned saved deck.
// - Disables confirmation, selection, cancel and close while restoring and prevents duplicate requests.
// - Retains the selected version and allows retry after Error objects and non-Error restore failures.
// - Initially disables unavailable undo/redo without making extra API requests.
// - Undoes/redoes quantity edits and immediately updates counts, totals, analytics, validation, and dirty
//   status.
// - Undoes/redoes new additions and complete removals, preserving card order and quantities.
// - Undoes removal of the last copy and restores the card.
// - Undoes/redoes AP additions and removals including duplicate AP cards.
// - Undoes/redoes draft status and clears redo after a different edit.
// - Immediately revalidates complete-deck status when an edit is undone and redone.
// - Immediately updates Special, Color, and Final trigger counts and warnings on undo and redo.
// - Undoes removal of the final AP card and restores empty-state visibility correctly.
// - Clears a rejected completion error when undo returns the editor to its saved draft.
// - Does not add history for a blocked main-card addition at the copy limit.
// - Does not add history for additions at the 50-card or 3-AP limits.
// - Preserves undo/redo through saves and makes undoing saved contents an unsaved edit.
// - Preserves the pending redo branch when saving after undo.
// - Keeps edits and undo available after a failed save, and undo clears stale save errors.
// - Disables edit and undo/redo controls during an in-flight save.
// - Compares history against saved deck contents and preserves unsaved edits and both stacks when the user
//   cancels.
// - Confirmed restoration updates the entire GUI, clears session stacks, and leaves no unsaved changes.
// - Loads fresh history after restore, including the version the server archived.
// - Failed restoration keeps the current deck and unsaved edits, and closing history restores undo/redo.
// - Lets the user save and leave from the unsaved dialog while history is open.
// - Prevents save/discard during an outstanding restore if navigation is attempted.
// - Blocks leaving after undoing a saved change, and allows leaving after redoing to the saved state.
// - Warns before browser unload only while undo/redo has left unsaved changes.
// - Reloads the current deck and persistent history on a new GUI session without carrying session undo/redo.
// - Does not carry old history or undo/redo to another deck route.

import { act, cleanup, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import type { ComponentProps } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cards, cardsById } from "../../../shared/src/cards";
import { jjkBlueSukunaStarterDeck } from "../../../shared/src/starterDecks/jjkBlueSukunaStarterDeck";
import type { DeckVersion, SavedDeck } from "../../../shared/src/savedDeck";
import CardBrowser from "../../../frontend/src/components/CardBrowser";
import DeckVersionHistory from "../../../frontend/src/components/DeckVersionHistory";
import { apiFetch } from "../../../frontend/src/lib/api";
import { useDeckHistory } from "../../../frontend/src/lib/useDeckHistory";
import DeckEditor from "../../../frontend/src/screens/DeckEditor";

vi.mock("../../../frontend/src/lib/api", () => ({ apiFetch: vi.fn(), cardImageUrl: (id: string) => `/card-images/${id}` }));
// Keep real deck controls, previews, validation, and analytics. Limit the unrelated
// catalog to a few real cards so history tests do not render the entire library.
vi.mock("../../../frontend/src/components/CardBrowser", () => ({
  default: ({ renderCard }: ComponentProps<typeof CardBrowser>) => <div aria-label="Test catalog">
    {["JJK-1-036", "JJK-1-037", "JJK-1-AP01"].map((id) => <div key={id}>{renderCard?.(cardsById[id])}</div>)}
  </div>,
}));
const fetchMock = vi.mocked(apiFetch);
const response = (data: unknown) => ({ json: async () => structuredClone(data) }) as Response;
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
const deck: SavedDeck = {
  id: "12345678-1234-1234-1234-123456789abc", name: "Current deck", slot: 1,
  createdAt: "2026-11-01T12:00:00Z", isDraft: true,
  cards: [{ cardId: "JJK-1-036", quantity: 2 }], apCardIds: ["JJK-1-AP01"],
};
const version: DeckVersion = {
  id: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa", name: "Earlier deck", isDraft: true,
  cards: [{ cardId: "JJK-1-036", quantity: 1 }, { cardId: "JJK-1-037", quantity: 2 }],
  apCardIds: ["JJK-1-AP01", "JJK-1-AP01"],
  savedAt: "2026-11-02T10:11:12Z", archivedAt: "2026-11-03T11:12:13Z",
};
const older: DeckVersion = {
  ...version, id: "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb", name: "Empty original",
  cards: [], apCardIds: [], savedAt: "2026-11-01T12:00:00Z",
};
const restored: SavedDeck = { ...deck, name: version.name, cards: version.cards, apCardIds: version.apCardIds, isDraft: version.isDraft };
const state = (quantity = 1) => ({ cards: [{ cardId: "JJK-1-036", quantity }], apCardIds: ["JJK-1-AP01"], isDraft: true });

beforeEach(() => vi.resetAllMocks());
afterEach(() => cleanup());

describe("undo/redo state edge cases", () => {
  it("starts empty with both actions disabled, and empty undo/redo are harmless", () => {
    const { result } = renderHook(useDeckHistory);
    act(() => { result.current.undo(); result.current.redo(); });
    expect(result.current).toMatchObject({ cards: [], apCardIds: [], isDraft: true, canUndo: false, canRedo: false });
  });

  it("undoes and redoes every edit in order across both stack boundaries", () => {
    const { result } = renderHook(useDeckHistory);
    act(() => result.current.reset(state(1)));
    for (const quantity of [2, 3, 4]) act(() => result.current.edit(state(quantity)));
    for (const quantity of [3, 2, 1]) {
      act(() => result.current.undo());
      expect(result.current.cards[0].quantity).toBe(quantity);
    }
    expect(result.current.canUndo).toBe(false);
    act(() => result.current.undo());
    expect(result.current.cards[0].quantity).toBe(1);
    for (const quantity of [2, 3, 4]) {
      act(() => result.current.redo());
      expect(result.current.cards[0].quantity).toBe(quantity);
    }
    expect(result.current.canRedo).toBe(false);
    act(() => result.current.redo());
    expect(result.current.cards[0].quantity).toBe(4);
  });

  it("clears the entire redo branch after a new edit", () => {
    const { result } = renderHook(useDeckHistory);
    act(() => result.current.reset(state(1)));
    for (const quantity of [2, 3, 4]) act(() => result.current.edit(state(quantity)));
    act(() => { result.current.undo(); result.current.undo(); });
    act(() => result.current.edit({ cards: [], apCardIds: [], isDraft: true }));
    act(() => result.current.redo());
    expect(result.current.cards).toEqual([]);
    expect(result.current.canRedo).toBe(false);
    act(() => result.current.undo());
    expect(result.current.cards[0].quantity).toBe(2);
  });

  it("does not record identical edits or destroy redo on a no-op", () => {
    const { result } = renderHook(useDeckHistory);
    act(() => result.current.reset(state(1)));
    act(() => result.current.edit(structuredClone(state(1))));
    expect(result.current.canUndo).toBe(false);
    act(() => result.current.edit(state(2)));
    act(() => result.current.undo());
    act(() => result.current.edit(structuredClone(state(1))));
    expect(result.current.canRedo).toBe(true);
    act(() => result.current.redo());
    expect(result.current.cards[0].quantity).toBe(2);
  });

  it("treats main cards, AP order/duplicates, and draft status as one atomic edit", () => {
    const { result } = renderHook(useDeckHistory);
    act(() => result.current.reset(state(1)));
    const next = { cards: [], apCardIds: ["JJK-1-AP01", "JJK-1-AP01"], isDraft: false };
    act(() => result.current.edit(next));
    act(() => result.current.undo());
    expect(result.current).toMatchObject(state(1));
    act(() => result.current.redo());
    expect(result.current).toMatchObject(next);
  });

  it("reset clears both stacks, including when replacing contents with an identical snapshot", () => {
    const { result } = renderHook(useDeckHistory);
    act(() => result.current.reset(state(1)));
    act(() => result.current.edit(state(2)));
    act(() => result.current.undo());
    act(() => result.current.reset(state(1)));
    expect(result.current).toMatchObject({ ...state(1), canUndo: false, canRedo: false });
  });

  it("keeps independent editor sessions isolated", () => {
    const first = renderHook(useDeckHistory);
    const second = renderHook(useDeckHistory);
    act(() => first.result.current.edit(state(4)));
    expect(second.result.current).toMatchObject({ cards: [], canUndo: false, canRedo: false });
  });

  it("retains a long edit history without losing or reversing the order of intermediate states", () => {
    const { result } = renderHook(useDeckHistory);
    act(() => result.current.reset(state(1)));
    for (let i = 0; i < 200; i++) act(() => result.current.edit(state(i % 2 ? 1 : 2)));
    for (let i = 199; i >= 0; i--) {
      act(() => result.current.undo());
      expect(result.current.cards[0].quantity).toBe(i % 2 ? 2 : 1);
    }
    expect(result.current.canUndo).toBe(false);
    for (let i = 0; i < 200; i++) act(() => result.current.redo());
    expect(result.current.cards[0].quantity).toBe(1);
    expect(result.current.canRedo).toBe(false);
  });

  it("does not mutate frozen prior snapshots through repeated undo/redo", () => {
    const { result } = renderHook(useDeckHistory);
    const initial = state(1);
    Object.freeze(initial.cards[0]); Object.freeze(initial.cards); Object.freeze(initial.apCardIds); Object.freeze(initial);
    act(() => result.current.reset(initial));
    act(() => result.current.edit(state(2)));
    for (let i = 0; i < 10; i++) act(() => { result.current.undo(); result.current.redo(); });
    expect(initial).toEqual(state(1));
    expect(result.current.cards[0].quantity).toBe(2);
  });
});

describe("version history view and restore confirmation", () => {
  function mountHistory(versions = [version, older], dirty = false) {
    fetchMock.mockResolvedValueOnce(response({ versions }));
    const onRestore = vi.fn(), onClose = vi.fn(), onBusyChange = vi.fn();
    const view = render(<DeckVersionHistory deck={deck} isDirty={dirty} onRestore={onRestore} onClose={onClose} onBusyChange={onBusyChange} />);
    return { ...view, onRestore, onClose, onBusyChange, user: userEvent.setup() };
  }

  it("shows saved dates/times and selects the newest version by default", async () => {
    mountHistory();
    const select = await screen.findByRole("combobox", { name: "Previous version" });
    expect(select).toHaveValue(version.id);
    const options = within(select).getAllByRole("option");
    expect(options.map((option) => option.getAttribute("value"))).toEqual([version.id, older.id]);
    expect(options[0]).toHaveTextContent(new Date(version.savedAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "medium" }));
    expect(screen.getByRole("heading", { name: version.name })).toBeInTheDocument();
    expect(screen.getByText((_, element) => element?.tagName === "TIME")).toHaveAttribute("dateTime", version.savedAt);
  });

  it("shows full contents, added/removed cards, quantity differences, duplicate AP totals, and name changes", async () => {
    mountHistory();
    await screen.findByRole("combobox");
    expect(screen.getByRole("heading", { name: "Contents (3 main cards, 2 AP cards)" })).toBeInTheDocument();
    const items = screen.getAllByRole("listitem").map((item) => item.textContent);
    expect(items).toEqual(expect.arrayContaining([
      expect.stringContaining("Kiyotaka Ijichi (JJK-1-036): 1 → 2 (+1)"),
      expect.stringContaining("Yuji Itadori (JJK-1-037): 2 → 0 (-2)"),
      expect.stringContaining("(JJK-1-AP01): 2 → 1 (-1)"),
    ]));
    expect(screen.getByText("Name: Earlier deck → Current deck")).toBeInTheDocument();
    expect(items.some((item) => item?.includes("· AP × 2"))).toBe(true);
  });

  it("switches selected versions, handles empty contents, and compares newly added cards to zero", async () => {
    const { user } = mountHistory();
    await user.selectOptions(await screen.findByRole("combobox"), older.id);
    expect(screen.getByRole("heading", { name: older.name })).toBeInTheDocument();
    expect(screen.getByText("This version is empty.")).toBeInTheDocument();
    expect(screen.getByText("Kiyotaka Ijichi (JJK-1-036): 0 → 2 (+2)")).toBeInTheDocument();
  });

  it("reports unchanged card quantities and differences in completion status", async () => {
    mountHistory([{ ...version, cards: deck.cards, apCardIds: deck.apCardIds, name: deck.name, isDraft: false }]);
    await screen.findByRole("combobox");
    expect(screen.getByText("No card quantity changes.")).toBeInTheDocument();
    expect(screen.getByText("Status: Complete → Draft")).toBeInTheDocument();
    expect(screen.queryByText(/^Name:/)).not.toBeInTheDocument();
  });

  it("aggregates duplicate main-card entries and falls back to IDs for unknown historical cards", async () => {
    mountHistory([{ ...version, cards: [
      { cardId: "JJK-1-036", quantity: 1 }, { cardId: "JJK-1-036", quantity: 2 },
      { cardId: "retired-card", quantity: 1 },
    ] }]);
    await screen.findByRole("combobox");
    expect(screen.getByText("Kiyotaka Ijichi (JJK-1-036) × 3")).toBeInTheDocument();
    expect(screen.getByText("retired-card (retired-card) × 1")).toBeInTheDocument();
    expect(screen.getByText("retired-card (retired-card): 1 → 0 (-1)")).toBeInTheDocument();
  });

  it("shows a useful empty-history state without a restore action", async () => {
    mountHistory([]);
    expect(await screen.findByText(/No previous versions yet/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Restore this version" })).not.toBeInTheDocument();
  });

  it.each([new Error("History unavailable"), "non-error rejection"])("handles a history loading failure: %s", async (failure) => {
    fetchMock.mockRejectedValueOnce(failure);
    const close = vi.fn();
    render(<DeckVersionHistory deck={deck} isDirty={false} onRestore={vi.fn()} onClose={close} onBusyChange={vi.fn()} />);
    expect(await screen.findByRole("alert")).toHaveTextContent(failure instanceof Error ? failure.message : "Could not load history.");
    await userEvent.click(screen.getByRole("button", { name: "Close history" }));
    expect(close).toHaveBeenCalledOnce();
    expect(screen.queryByRole("button", { name: "Restore this version" })).not.toBeInTheDocument();
  });

  it("shows a loading state and aborts an outstanding history request when closed/unmounted", async () => {
    const pending = deferred<Response>();
    fetchMock.mockReturnValueOnce(pending.promise);
    const view = render(<DeckVersionHistory deck={deck} isDirty={false} onRestore={vi.fn()} onClose={vi.fn()} onBusyChange={vi.fn()} />);
    expect(screen.getByRole("status")).toHaveTextContent("Loading version history");
    const signal = fetchMock.mock.calls[0][1]?.signal;
    expect(signal?.aborted).toBe(false);
    view.unmount();
    expect(signal?.aborted).toBe(true);
    await act(async () => pending.resolve(response({ versions: [version] })));
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
  });

  it("prompts without issuing a restore request, warns about unsaved edits, and cancels without changing anything", async () => {
    const { user, onRestore, onBusyChange } = mountHistory(undefined, true);
    await user.click(await screen.findByRole("button", { name: "Restore this version" }));
    const dialog = screen.getByRole("alertdialog", { name: "Restore this version?" });
    expect(dialog).toHaveTextContent("Your unsaved edits will be discarded.");
    expect(dialog).toHaveTextContent("current saved version will remain in history");
    expect(screen.getByRole("combobox")).toBeDisabled();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await user.click(within(dialog).getByRole("button", { name: "Cancel restore" }));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(screen.getByRole("combobox")).toBeEnabled();
    expect(onRestore).not.toHaveBeenCalled();
    expect(onBusyChange).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("restores the selected version only after confirmation and reports the returned saved deck", async () => {
    const { user, onRestore, onBusyChange } = mountHistory();
    await user.selectOptions(await screen.findByRole("combobox"), older.id);
    fetchMock.mockResolvedValueOnce(response({ deck: { ...deck, name: older.name, cards: [], apCardIds: [] } }));
    await user.click(screen.getByRole("button", { name: "Restore this version" }));
    expect(screen.getByRole("alertdialog")).not.toHaveTextContent("Your unsaved edits will be discarded.");
    await user.click(screen.getByRole("button", { name: "Confirm restore" }));
    expect(fetchMock).toHaveBeenLastCalledWith(`/decks/${deck.id}/versions/${older.id}/restore`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ confirm: true }),
    });
    expect(onRestore).toHaveBeenCalledWith({ ...deck, name: older.name, cards: [], apCardIds: [] });
    expect(onBusyChange.mock.calls).toEqual([[true], [false]]);
  });

  it("disables confirmation, selection, cancel and close while restoring and prevents duplicate requests", async () => {
    const { user, onRestore } = mountHistory();
    await user.click(await screen.findByRole("button", { name: "Restore this version" }));
    const pending = deferred<Response>();
    fetchMock.mockReturnValueOnce(pending.promise);
    await user.dblClick(screen.getByRole("button", { name: "Confirm restore" }));
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("button", { name: /Restoring/ })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Cancel restore" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Close history" })).toBeDisabled();
    expect(screen.getByRole("combobox")).toBeDisabled();
    await act(async () => pending.resolve(response({ deck: restored })));
    expect(onRestore).toHaveBeenCalledExactlyOnceWith(restored);
  });

  it.each([new Error("Restore unavailable"), "non-error rejection"])("retains selection and allows retry after restore failure: %s", async (failure) => {
    const { user, onRestore, onBusyChange } = mountHistory();
    await user.click(await screen.findByRole("button", { name: "Restore this version" }));
    fetchMock.mockRejectedValueOnce(failure);
    await user.click(screen.getByRole("button", { name: "Confirm restore" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(failure instanceof Error ? failure.message : "Could not restore deck.");
    expect(onRestore).not.toHaveBeenCalled();
    expect(screen.getByRole("combobox")).toHaveValue(version.id);
    expect(screen.getByRole("button", { name: "Confirm restore" })).toBeEnabled();
    expect(onBusyChange).toHaveBeenLastCalledWith(false);
    fetchMock.mockResolvedValueOnce(response({ deck: restored }));
    await user.click(screen.getByRole("button", { name: "Confirm restore" }));
    expect(onRestore).toHaveBeenCalledExactlyOnceWith(restored);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});

describe("deck builder history acceptance criteria in the GUI", () => {
  async function mountEditor(input: SavedDeck = deck) {
    fetchMock.mockResolvedValueOnce(response({ deck: input }));
    const router = createMemoryRouter([
      { path: "/decks/:id/edit", element: <DeckEditor /> },
      { path: "/decks", element: <p>Deck list destination</p> },
    ], { initialEntries: [`/decks/${input.id}/edit`] });
    const view = render(<RouterProvider router={router} />);
    await screen.findByRole("heading", { name: input.name });
    return { ...view, router, user: userEvent.setup() };
  }
  const undo = () => screen.getByRole("button", { name: "Undo" });
  const redo = () => screen.getByRole("button", { name: "Redo" });
  const save = () => screen.getByRole("button", { name: "Save changes" });
  const count = () => within(screen.getByRole("list", { name: "Selected cards" })).getByLabelText("Kiyotaka Ijichi count");
  const increase = () => screen.getByRole("button", { name: "Increase Kiyotaka Ijichi" });
  async function openHistory(user: ReturnType<typeof userEvent.setup>, versions = [version, older]) {
    fetchMock.mockResolvedValueOnce(response({ versions }));
    await user.click(screen.getByRole("button", { name: "Version history" }));
    await screen.findByRole("combobox");
  }

  it("initially disables unavailable undo/redo without making extra API requests", async () => {
    const { user } = await mountEditor();
    expect(undo()).toBeDisabled(); expect(redo()).toBeDisabled();
    await user.click(undo()); await user.click(redo());
    expect(count()).toHaveTextContent("2");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("undoes/redoes quantity edits and immediately updates counts, totals, analytics, validation, and dirty status", async () => {
    const { user } = await mountEditor();
    await user.click(screen.getByRole("button", { name: /DECK ANALYTICS/ }));
    await user.click(increase());
    expect(count()).toHaveTextContent("3");
    expect(screen.getByText("3 / 50")).toBeInTheDocument();
    expect(screen.getByRole("status", { name: "Deck validation" })).toHaveTextContent("Expected 50 main-deck cards; found 3.");
    expect(screen.getByRole("listitem", { name: "Character: 3 cards, 100%" })).toBeInTheDocument();
    expect(save()).toBeEnabled();
    await user.click(undo());
    expect(count()).toHaveTextContent("2");
    expect(screen.getByText("2 / 50")).toBeInTheDocument();
    expect(screen.getByRole("status", { name: "Deck validation" })).toHaveTextContent("Expected 50 main-deck cards; found 2.");
    expect(screen.getByRole("listitem", { name: "Character: 2 cards, 100%" })).toBeInTheDocument();
    expect(save()).toBeDisabled(); expect(undo()).toBeDisabled(); expect(redo()).toBeEnabled();
    await user.click(redo());
    expect(count()).toHaveTextContent("3"); expect(save()).toBeEnabled(); expect(redo()).toBeDisabled();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("undoes/redoes new additions and complete removals, preserving card order and quantities", async () => {
    const { user } = await mountEditor();
    const catalog = screen.getByLabelText("Test catalog");
    await user.click(within(catalog).getByRole("button", { name: "Add" }));
    expect(screen.getByText("3 / 50")).toBeInTheDocument();
    await user.click(undo());
    expect(within(screen.getByRole("list", { name: "Selected cards" })).queryByText("Yuji Itadori")).not.toBeInTheDocument();
    await user.click(redo());
    const selected = screen.getByRole("list", { name: "Selected cards" });
    await user.click(within(within(selected).getAllByRole("listitem")[0]).getByRole("button", { name: "Remove" }));
    expect(screen.queryByRole("button", { name: "Increase Kiyotaka Ijichi" })).not.toBeInTheDocument();
    await user.click(undo());
    expect(count()).toHaveTextContent("2");
    expect(within(screen.getByRole("list", { name: "Selected cards" })).getAllByRole("listitem")[0]).toHaveTextContent("Kiyotaka Ijichi");
    await user.click(redo());
    expect(screen.queryByRole("button", { name: "Increase Kiyotaka Ijichi" })).not.toBeInTheDocument();
  });

  it("undoes removal of the last copy and restores the card", async () => {
    const { user } = await mountEditor({ ...deck, cards: [{ cardId: "JJK-1-036", quantity: 1 }] });
    await user.click(screen.getByRole("button", { name: "Decrease Kiyotaka Ijichi" }));
    expect(screen.getByText("No cards added yet.")).toBeInTheDocument();
    expect(screen.getByText("0 / 50")).toBeInTheDocument();
    await user.click(undo());
    expect(count()).toHaveTextContent("1");
    await user.click(redo());
    expect(screen.getByText("No cards added yet.")).toBeInTheDocument();
  });

  it("undoes/redoes AP additions and removals including duplicate AP cards", async () => {
    const { user } = await mountEditor();
    await user.click(screen.getByRole("button", { name: "Add AP" }));
    expect(screen.getByText("2 / 3")).toBeInTheDocument();
    await user.click(undo()); expect(screen.getByText("1 / 3")).toBeInTheDocument();
    await user.click(redo()); expect(screen.getByText("2 / 3")).toBeInTheDocument();
    const list = screen.getByRole("list", { name: "Selected AP cards" });
    await user.click(within(list).getAllByRole("button", { name: "Remove" })[1]);
    expect(screen.getByText("1 / 3")).toBeInTheDocument();
    await user.click(undo()); expect(screen.getByText("2 / 3")).toBeInTheDocument();
    expect(within(screen.getByRole("list", { name: "Selected AP cards" })).getAllByRole("listitem")).toHaveLength(2);
  });

  it("undoes/redoes draft status and clears redo after a different edit", async () => {
    const { user } = await mountEditor();
    const draft = screen.getByRole("checkbox", { name: "Save as draft" });
    await user.click(draft); expect(draft).not.toBeChecked();
    await user.click(undo()); expect(draft).toBeChecked();
    await user.click(redo()); expect(draft).not.toBeChecked();
    await user.click(undo());
    await user.click(increase());
    expect(redo()).toBeDisabled();
    await user.click(redo());
    expect(draft).toBeChecked(); expect(count()).toHaveTextContent("3");
  });

  it("immediately revalidates complete-deck status when an edit is undone and redone", async () => {
    const { user } = await mountEditor({ ...deck, cards: jjkBlueSukunaStarterDeck.cards, apCardIds: jjkBlueSukunaStarterDeck.apCardIds, isDraft: false });
    expect(screen.queryByRole("alert", { name: "Deck validation" })).not.toBeInTheDocument();
    const selected = screen.getByRole("list", { name: "Selected cards" });
    await user.click(within(selected).getAllByRole("button", { name: /Decrease/ })[0]);
    expect(screen.getByRole("alert", { name: "Deck validation" })).toHaveTextContent("found 49");
    await user.click(undo());
    expect(screen.queryByRole("alert", { name: "Deck validation" })).not.toBeInTheDocument();
    expect(screen.getByText("50 / 50")).toBeInTheDocument(); expect(save()).toBeDisabled();
    await user.click(redo());
    expect(screen.getByRole("alert", { name: "Deck validation" })).toHaveTextContent("found 49");
  });

  it.each(["special", "color", "final"] as const)("immediately updates %s trigger counts and warnings through undo/redo", async (trigger) => {
    const matching = cards.filter((card) => card.trigger === trigger).slice(0, 2);
    // Some catalog trigger categories have a single card: seed five copies only
    // to exercise recovery from a historical invalid deck through the GUI.
    const entries = matching.length === 2
      ? [{ cardId: matching[0].id, quantity: 4 }, { cardId: matching[1].id, quantity: 1 }]
      : [{ cardId: matching[0].id, quantity: 5 }];
    const { user } = await mountEditor({ ...deck, cards: entries });
    const warning = `Maximum 4 ${trigger} trigger cards; found 5.`;
    expect(screen.getByRole("status", { name: "Deck validation" })).toHaveTextContent(warning);
    await user.click(within(screen.getByRole("list", { name: "Selected cards" })).getAllByRole("button", { name: /Decrease/ })[0]);
    expect(screen.getByRole("status", { name: "Deck validation" })).not.toHaveTextContent(warning);
    await user.click(undo());
    expect(screen.getByRole("status", { name: "Deck validation" })).toHaveTextContent(warning);
    expect(screen.getByText(`${trigger[0].toUpperCase() + trigger.slice(1)} triggers: 5 / 4`)).toBeInTheDocument();
    await user.click(redo());
    expect(screen.getByRole("status", { name: "Deck validation" })).not.toHaveTextContent(warning);
  });

  it("undoes removal of the final AP card and restores empty-state visibility correctly", async () => {
    const { user } = await mountEditor();
    await user.click(within(screen.getByRole("list", { name: "Selected AP cards" })).getByRole("button", { name: "Remove" }));
    expect(screen.getByText("No AP cards added.")).toBeInTheDocument();
    await user.click(undo()); expect(screen.getByText("1 / 3")).toBeInTheDocument();
    expect(screen.queryByText("No AP cards added.")).not.toBeInTheDocument();
    await user.click(redo()); expect(screen.getByText("No AP cards added.")).toBeInTheDocument();
  });

  it("clears a rejected completion error when undo returns the editor to its saved draft", async () => {
    const { user } = await mountEditor();
    await user.click(screen.getByRole("checkbox", { name: "Save as draft" }));
    await user.click(save());
    expect(screen.getByText(/Cannot save a complete deck:/)).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await user.click(undo());
    expect(screen.queryByText(/Cannot save a complete deck:/)).not.toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Save as draft" })).toBeChecked();
    expect(save()).toBeDisabled();
  });

  it("does not add history for a blocked main-card addition at the copy limit", async () => {
    const { user } = await mountEditor({ ...deck, cards: [{ cardId: "JJK-1-036", quantity: 4 }] });
    expect(increase()).toBeDisabled();
    await user.click(increase());
    expect(undo()).toBeDisabled(); expect(count()).toHaveTextContent("4");
  });

  it("does not add history for additions at the 50-card or 3-AP limits", async () => {
    const { user } = await mountEditor({ ...deck, cards: jjkBlueSukunaStarterDeck.cards, apCardIds: jjkBlueSukunaStarterDeck.apCardIds });
    expect(screen.getByText("50 / 50")).toBeInTheDocument();
    const catalogButtons = within(screen.getByLabelText("Test catalog")).getAllByRole("button");
    for (const button of catalogButtons) {
      expect(button).toBeDisabled(); await user.click(button);
    }
    expect(undo()).toBeDisabled(); expect(save()).toBeDisabled();
  });

  it("preserves undo/redo through saves and makes undoing saved contents an unsaved edit", async () => {
    const { user } = await mountEditor();
    await user.click(increase());
    fetchMock.mockResolvedValueOnce(response({ deck: { ...deck, cards: state(3).cards } }));
    await user.click(save());
    await screen.findByText("Deck saved successfully.");
    expect(save()).toBeDisabled(); expect(undo()).toBeEnabled();
    await user.click(undo());
    expect(count()).toHaveTextContent("2"); expect(save()).toBeEnabled();
    await user.click(redo());
    expect(count()).toHaveTextContent("3"); expect(save()).toBeDisabled();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("preserves the pending redo branch when saving after undo", async () => {
    const { user } = await mountEditor();
    await user.click(increase()); await user.click(increase()); await user.click(undo());
    fetchMock.mockResolvedValueOnce(response({ deck: { ...deck, cards: state(3).cards } }));
    await user.click(save()); await screen.findByText("Deck saved successfully.");
    expect(redo()).toBeEnabled();
    await user.click(redo()); expect(count()).toHaveTextContent("4"); expect(save()).toBeEnabled();
  });

  it("keeps edits and undo available after a failed save, and undo clears stale save errors", async () => {
    const { user } = await mountEditor();
    await user.click(increase());
    fetchMock.mockRejectedValueOnce(new Error("Save offline"));
    await user.click(save()); await screen.findByText("Save offline");
    expect(count()).toHaveTextContent("3"); expect(undo()).toBeEnabled();
    await user.click(undo());
    expect(screen.queryByText("Save offline")).not.toBeInTheDocument();
    expect(count()).toHaveTextContent("2");
  });

  it("disables edit and undo/redo controls during an in-flight save", async () => {
    const { user } = await mountEditor();
    await user.click(increase());
    const pending = deferred<Response>();
    fetchMock.mockReturnValueOnce(pending.promise);
    await user.click(save());
    expect(undo()).toBeDisabled(); expect(redo()).toBeDisabled(); expect(increase()).toBeDisabled();
    expect(screen.getByRole("button", { name: "Version history" })).toBeDisabled();
    await user.click(undo()); expect(count()).toHaveTextContent("3");
    await act(async () => pending.resolve(response({ deck: { ...deck, cards: state(3).cards } })));
    expect(undo()).toBeEnabled();
  });

  it("compares history to saved contents rather than unsaved editor changes, and cancel preserves edits and both stacks", async () => {
    const { user } = await mountEditor();
    await user.click(increase()); await user.click(increase()); await user.click(undo());
    await openHistory(user);
    const history = screen.getByRole("region", { name: "Version history" });
    expect(within(history).getByText("Kiyotaka Ijichi (JJK-1-036): 1 → 2 (+1)")).toBeInTheDocument();
    await user.click(within(history).getByRole("button", { name: "Restore this version" }));
    await user.click(screen.getByRole("button", { name: "Cancel restore" }));
    await user.click(screen.getByRole("button", { name: "Close history" }));
    expect(count()).toHaveTextContent("3"); expect(undo()).toBeEnabled(); expect(redo()).toBeEnabled(); expect(save()).toBeEnabled();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("confirmed restoration updates the entire GUI, clears session stacks, and leaves no unsaved changes", async () => {
    const { user } = await mountEditor();
    await user.click(increase());
    await openHistory(user);
    await user.click(screen.getByRole("button", { name: "Restore this version" }));
    fetchMock.mockResolvedValueOnce(response({ deck: restored }));
    await user.click(screen.getByRole("button", { name: "Confirm restore" }));
    await screen.findByRole("heading", { name: version.name });
    expect(screen.getByText("3 / 50")).toBeInTheDocument(); expect(screen.getByText("2 / 3")).toBeInTheDocument();
    expect(count()).toHaveTextContent("1");
    expect(within(screen.getByRole("list", { name: "Selected cards" })).getByText("Yuji Itadori")).toBeInTheDocument();
    expect(screen.getByRole("status", { name: "Deck validation" })).toHaveTextContent("found 3");
    expect(undo()).toBeDisabled(); expect(redo()).toBeDisabled(); expect(save()).toBeDisabled();
    expect(screen.queryByRole("region", { name: "Version history" })).not.toBeInTheDocument();
    expect(screen.getByText(/Previous version restored/)).toBeInTheDocument();
    await user.click(screen.getByRole("link", { name: /Your decks/ }));
    expect(await screen.findByText("Deck list destination")).toBeInTheDocument();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("loads fresh history after restore, including the version the server archived", async () => {
    const { user } = await mountEditor();
    await openHistory(user);
    await user.click(screen.getByRole("button", { name: "Restore this version" }));
    fetchMock.mockResolvedValueOnce(response({ deck: restored }));
    await user.click(screen.getByRole("button", { name: "Confirm restore" }));
    await screen.findByRole("heading", { name: restored.name });
    const replaced: DeckVersion = { ...version, ...deck, id: "replaced-version" };
    await openHistory(user, [replaced, version, older]);
    expect(screen.getByRole("combobox")).toHaveValue(replaced.id);
    expect(screen.getByRole("heading", { name: deck.name })).toBeInTheDocument();
    expect(fetchMock.mock.calls.filter(([path]) => path.endsWith("/versions"))).toHaveLength(2);
  });

  it("failed restoration keeps the current deck and unsaved edits, and closing history restores undo/redo", async () => {
    const { user } = await mountEditor();
    await user.click(increase()); await openHistory(user);
    await user.click(screen.getByRole("button", { name: "Restore this version" }));
    fetchMock.mockRejectedValueOnce(new Error("Restore failed"));
    await user.click(screen.getByRole("button", { name: "Confirm restore" }));
    await screen.findByText("Restore failed");
    expect(screen.getByRole("heading", { name: deck.name })).toBeInTheDocument(); expect(count()).toHaveTextContent("3");
    await user.click(screen.getByRole("button", { name: "Cancel restore" }));
    await user.click(screen.getByRole("button", { name: "Close history" }));
    expect(undo()).toBeEnabled(); expect(save()).toBeEnabled();
    await user.click(undo()); expect(count()).toHaveTextContent("2");
  });

  it("lets the user save and leave from the unsaved dialog while history is open", async () => {
    const { user } = await mountEditor();
    await user.click(increase()); await openHistory(user);
    await user.click(screen.getByRole("link", { name: /Your decks/ }));
    const dialog = await screen.findByRole("alertdialog", { name: "Unsaved changes" });
    expect(within(dialog).getByRole("button", { name: "Save and leave" })).toBeEnabled();
    fetchMock.mockResolvedValueOnce(response({ deck: { ...deck, cards: state(3).cards } }));
    await user.click(within(dialog).getByRole("button", { name: "Save and leave" }));
    expect(await screen.findByText("Deck list destination")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenLastCalledWith(`/decks/${deck.id}`, expect.objectContaining({ method: "PUT" }));
  });

  it("prevents save/discard during an outstanding restore if navigation is attempted", async () => {
    const { user } = await mountEditor();
    await user.click(increase()); await openHistory(user);
    await user.click(screen.getByRole("button", { name: "Restore this version" }));
    const pending = deferred<Response>();
    fetchMock.mockReturnValueOnce(pending.promise);
    await user.click(screen.getByRole("button", { name: "Confirm restore" }));
    await user.click(screen.getByRole("link", { name: /Your decks/ }));
    const dialog = await screen.findByRole("alertdialog", { name: "Unsaved changes" });
    for (const button of within(dialog).getAllByRole("button")) expect(button).toBeDisabled();
    await act(async () => pending.reject(new Error("Restore failed")));
    expect(within(dialog).getByRole("button", { name: "Discard changes" })).toBeEnabled();
    await user.click(within(dialog).getByRole("button", { name: "Continue editing" }));
    expect(count()).toHaveTextContent("3");
  });

  it("blocks leaving after undoing a saved change, and allows leaving after redoing to the saved state", async () => {
    const { user } = await mountEditor();
    await user.click(increase());
    fetchMock.mockResolvedValueOnce(response({ deck: { ...deck, cards: state(3).cards } }));
    await user.click(save()); await screen.findByText("Deck saved successfully.");
    await user.click(undo());
    await user.click(screen.getByRole("link", { name: /Your decks/ }));
    expect(await screen.findByRole("alertdialog", { name: "Unsaved changes" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Continue editing" }));
    await user.click(redo());
    await user.click(screen.getByRole("link", { name: /Your decks/ }));
    expect(await screen.findByText("Deck list destination")).toBeInTheDocument();
  });

  it("warns before browser unload only while undo/redo has left unsaved changes", async () => {
    const { user } = await mountEditor();
    const unload = () => {
      const event = new Event("beforeunload", { cancelable: true });
      window.dispatchEvent(event); return event;
    };
    expect(unload().defaultPrevented).toBe(false);
    await user.click(increase()); expect(unload().defaultPrevented).toBe(true);
    await user.click(undo()); expect(unload().defaultPrevented).toBe(false);
    await user.click(redo()); expect(unload().defaultPrevented).toBe(true);
  });

  it("reloads the current deck and persistent history on a new GUI session without carrying session undo/redo", async () => {
    const first = await mountEditor();
    await first.user.click(increase());
    first.unmount();
    const second = await mountEditor(restored);
    expect(count()).toHaveTextContent("1"); expect(undo()).toBeDisabled(); expect(redo()).toBeDisabled();
    await openHistory(second.user);
    expect(screen.getByRole("combobox")).toHaveValue(version.id);
    expect(fetchMock.mock.calls.filter(([path]) => path === `/decks/${deck.id}`)).toHaveLength(2);
  });

  it("does not carry old history or undo/redo to another deck route", async () => {
    const { user, router } = await mountEditor();
    await user.click(increase());
    const another = { ...deck, id: "second-deck", name: "Second deck", cards: [] };
    fetchMock.mockResolvedValueOnce(response({ deck: another }));
    await user.click(undo());
    await act(async () => { await router.navigate(`/decks/${another.id}/edit`); });
    await screen.findByRole("heading", { name: another.name });
    expect(undo()).toBeDisabled(); expect(redo()).toBeDisabled(); expect(screen.getByText("No cards added yet.")).toBeInTheDocument();
    await waitFor(() => expect(save()).toBeDisabled());
  });
});

import { cardsById } from "../../../shared/src/cards";
import { getStarterDeckCoverCardId, starterDecks } from "../../../shared/src/starterDecks/index";
import { getDeckStatus } from "../../../shared/src/savedDeck";
import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Link } from "react-router-dom";
import type { SavedDeck } from "../../../shared/src/savedDeck";
import { apiFetch, cardImageUrl } from "../lib/api";
import DeckAnalytics from "../components/DeckAnalytics";
import DeckContentsPreview from "../components/DeckContentsPreview";
import "./Decks.css";

const deckViews = ["Active", "Favorited", "Archived", "Starter decks"] as const;
type DeckView = (typeof deckViews)[number];
type DeckSettings = Pick<SavedDeck, "isFavorite" | "isArchived">;

function Decks() {
  const [decks, setDecks] = useState<SavedDeck[]>([]);
  const [view, setView] = useState<DeckView>("Active");
  const [settingsFeedback, setSettingsFeedback] = useState("");
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);
  const [reload, setReload] = useState(0);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [renameName, setRenameName] = useState("");
  const [renameError, setRenameError] = useState("");
  const [renaming, setRenaming] = useState(false);
  const [actionId, setActionId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SavedDeck | null>(null);
  const [actionError, setActionError] = useState("");
  const [analyticsDeckId, setAnalyticsDeckId] = useState<string | null>(null);
  const [inspectedStarterId, setInspectedStarterId] = useState<string | null>(null);
  const inspectionRef = useRef<HTMLElement | null>(null);
  const openAnalyticsRef = useRef<HTMLLIElement | null>(null);
  const busy = saving || renaming || actionId !== null;

  const inspectedStarter = starterDecks.find((starter) => starter.id === inspectedStarterId) ?? null;
  const visibleDecks = decks.filter((deck) =>
    view === "Archived" ? deck.isArchived : !deck.isArchived && (view === "Active" || deck.isFavorite),
  );

  useEffect(() => {
    const controller = new AbortController();
    async function loadDecks() {
      setLoading(true);
      setLoadError("");
      try {
        const response = await apiFetch("/decks", {
          signal: controller.signal,
        });
        const result: { decks: SavedDeck[] } = await response.json();
        if (!controller.signal.aborted) setDecks(result.decks);
      } catch (error) {
        if (!controller.signal.aborted) {
          setLoadError(
            error instanceof Error ? error.message : "Could not load decks.",
          );
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void loadDecks();
    return () => controller.abort();
  }, [reload]);

  useEffect(() => {
    if (inspectedStarterId) {
      inspectionRef.current?.scrollIntoView?.({ behavior: "smooth", block: "start" });
    }
  }, [inspectedStarterId]);

  useEffect(() => {
    if (analyticsDeckId) {
      openAnalyticsRef.current?.scrollIntoView?.({ behavior: "smooth", block: "start" });
    }
  }, [analyticsDeckId]);

  async function createDeck(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const cleanName = name.trim();
    if (!cleanName || [...cleanName].length > 50) {
      setSaveError("Deck name must be 1–50 characters.");
      return;
    }
    setSaving(true);
    setSaveError("");
    try {
      const response = await apiFetch("/decks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: cleanName }),
      });
      const result: { deck: SavedDeck } = await response.json();
      setDecks((current) =>
        [...current, result.deck].sort((a, b) => a.slot - b.slot),
      );
      setName("");
      setView("Active");
    } catch (error) {
      setSaveError(
        error instanceof Error ? error.message : "Could not create deck.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function renameDeck(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !editingId) return;
    const cleanName = renameName.trim();
    if (!cleanName || [...cleanName].length > 50) {
      setRenameError("Deck name must be 1–50 characters.");
      return;
    }
    setRenaming(true);
    setRenameError("");
    try {
      const response = await apiFetch(`/decks/${editingId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: cleanName }),
      });
      const result: { deck: SavedDeck } = await response.json();
      setDecks((current) =>
        current.map((deck) =>
          deck.id === result.deck.id ? result.deck : deck,
        ),
      );
      setEditingId(null);
    } catch (error) {
      setRenameError(
        error instanceof Error ? error.message : "Could not rename deck.",
      );
    } finally {
      setRenaming(false);
    }
  }

  async function duplicateDeck(deck: Pick<SavedDeck, "id">) {
    if (busy) return;
    setActionId(deck.id);
    setActionError("");
    setSettingsFeedback("");
    try {
      const response = await apiFetch(`/decks/${encodeURIComponent(deck.id)}/duplicate`, {
        method: "POST",
      });
      const result: { deck: SavedDeck } = await response.json();
      setDecks((current) =>
        [...current, result.deck].sort((a, b) => a.slot - b.slot),
      );
      setInspectedStarterId(null);
      setView("Active");
      setSettingsFeedback(`Saved ${result.deck.name} in slot ${result.deck.slot}.`);
    } catch (error) {
      setActionError(
        error instanceof Error ? error.message : "Could not duplicate deck.",
      );
    } finally {
      setActionId(null);
    }
  }

  async function updateSettings(deck: SavedDeck, settings: DeckSettings, feedback: string) {
    if (busy || deleteTarget) return;
    setActionId(deck.id);
    setActionError("");
    setSettingsFeedback("");
    try {
      const response = await apiFetch(`/decks/${deck.id}/settings`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });
      const result: { deck: SavedDeck } = await response.json();
      setDecks((current) => current.map((saved) => saved.id === result.deck.id ? result.deck : saved));
      if (settings.isArchived !== undefined && editingId === deck.id) setEditingId(null);
      setSettingsFeedback(`${deck.name} ${feedback}.`);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "Could not save deck settings.");
    } finally {
      setActionId(null);
    }
  }

  async function publishDeck(deck: SavedDeck) {
    if (busy || getDeckStatus(deck) !== "Complete") return;
    setActionId(deck.id);
    setActionError("");
    try {
      await apiFetch("/community-decks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ deckId: deck.id }),
      });
      setActionError(`${deck.name} was published to Community Decks.`);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "Could not publish deck.");
    } finally {
      setActionId(null);
    }
  }

  async function deleteDeck() {
    if (busy || !deleteTarget) return;
    const id = deleteTarget.id;
    setActionId(id);
    setActionError("");
    try {
      await apiFetch(`/decks/${id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm: true }),
      });
      setDecks((current) => current.filter((deck) => deck.id !== id));
      if (editingId === id) setEditingId(null);
      setDeleteTarget(null);
    } catch (error) {
      setActionError(
        error instanceof Error ? error.message : "Could not delete deck.",
      );
    } finally {
      setActionId(null);
    }
  }

  return (
    <main className="decks-screen">
      <Link className="back-link" to="/">← Home</Link>
      <h1>Your decks</h1>
      <form className="deck-create-form" onSubmit={createDeck}>
        <label htmlFor="deck-name">Deck name</label>
        <input
          id="deck-name"
          value={name}
          maxLength={50}
          required
          onChange={(event) => setName(event.target.value)}
          disabled={saving}
        />
        <button
          className="btn-primary"
          type="submit"
          disabled={loading || !!loadError || busy}
        >
          {saving ? "Saving…" : "Create deck"}
        </button>
        {saveError && <p role="alert">{saveError}</p>}
        {!loading && !loadError && (
          <p className="deck-count">{decks.length} saved {decks.length === 1 ? "deck" : "decks"}</p>
        )}
      </form>
      <div className="deck-views" role="group" aria-label="Deck views">
        {deckViews.map((option) => (
          <button key={option} type="button" aria-pressed={view === option} disabled={!!deleteTarget}
            onClick={() => {
              setView(option);
              setEditingId(null);
              setAnalyticsDeckId(null);
              setInspectedStarterId(null);
              setSettingsFeedback("");
            }}>
            {option}
          </button>
        ))}
      </div>
      {settingsFeedback && <p role="status">{settingsFeedback}</p>}
      {actionError && <p role="alert">{actionError}</p>}
      {deleteTarget && (
        <section
          role="alertdialog"
          aria-labelledby="delete-deck-title"
          aria-describedby="delete-deck-description"
        >
          <h2 id="delete-deck-title">Delete deck?</h2>
          <p id="delete-deck-description">
            Delete “{deleteTarget.name}”? This permanently removes the saved
            deck.
          </p>
          <button className="btn-danger" disabled={busy} onClick={() => void deleteDeck()}>
            Confirm delete
          </button>
          <button
            disabled={busy}
            onClick={() => {
              setDeleteTarget(null);
              setActionError("");
            }}
          >
            Keep deck
          </button>
        </section>
      )}
      {view === "Starter decks" ? (
        <>
          {inspectedStarter && (
            <section ref={inspectionRef} className="deck-inspection-panel decks-starter-inspection" aria-label="Deck inspection">
              <div className="deck-inspection-header">
                <h2>{inspectedStarter.name}</h2>
                <button type="button" onClick={() => setInspectedStarterId(null)}>
                  Close deck
                </button>
              </div>
              <DeckContentsPreview deck={inspectedStarter} />
            </section>
          )}
          <ul className="deck-list" aria-label="Built-in decks">
            {starterDecks.map((starter) => {
              const isInspected = inspectedStarterId === starter.id;
              const cardCount = starter.cards.reduce((total, card) => total + card.quantity, 0);
              const coverCardId = getStarterDeckCoverCardId(starter);
              const coverCard = coverCardId ? cardsById[coverCardId] : undefined;
              return (
                <li
                  key={starter.id}
                  className={isInspected ? "deck-starter-card is-inspected" : "deck-starter-card"}
                  onClick={(event) => {
                    if ((event.target as HTMLElement).closest("a, button")) return;
                    setInspectedStarterId((current) => (current === starter.id ? null : starter.id));
                  }}
                >
                  {coverCardId && (
                    <img
                      className="deck-starter-art"
                      src={cardImageUrl(coverCardId)}
                      alt={coverCard?.name ?? starter.name}
                      loading="lazy"
                    />
                  )}
                  <div className="deck-starter-meta">
                    <h2>{starter.name}</h2>
                    <p>{cardCount} cards · Built-in</p>
                    <div className="deck-starter-actions">
                      <button
                        type="button"
                        aria-expanded={isInspected}
                        onClick={() => setInspectedStarterId((current) => (current === starter.id ? null : starter.id))}
                      >
                        {isInspected ? "Close deck" : "Inspect deck"}
                      </button>
                      <button
                        type="button"
                        disabled={busy || loading || !!deleteTarget}
                        onClick={() => void duplicateDeck(starter)}
                      >
                        {actionId === starter.id ? "Copying..." : "Make copy"}
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      ) : loading ? (
        <p role="status">Loading decks…</p>
      ) : loadError ? (
        <div role="alert">
          <p>{loadError}</p>
          <button onClick={() => setReload((value) => value + 1)}>Retry</button>
        </div>
      ) : visibleDecks.length === 0 ? (
        <p>No {view.toLowerCase()} saved decks.</p>
      ) : (
        <ul className="deck-list" aria-label="Saved decks" aria-live="polite">
          {visibleDecks.map((deck) => (
            <li
              key={deck.id}
              ref={analyticsDeckId === deck.id ? openAnalyticsRef : undefined}
              className={
                analyticsDeckId === deck.id ? "analytics-open" : undefined
              }
            >
              {" "}
              <h2>{deck.name}</h2>
              {deck.isFavorite && <p className="deck-favorite"><span aria-hidden="true">★ </span>Favorited</p>}
              <p>Slot {deck.slot}</p>
              <p>
                {deck.cards.reduce((total, card) => total + card.quantity, 0)}{" "}
                cards{getDeckStatus(deck) !== "Complete" ? ` · ${getDeckStatus(deck)}` : ""}
              </p>
              <Link className="deck-edit-link" to={`/decks/${deck.id}/edit`}>
                Edit
              </Link>
              {!deck.isArchived && (
                <button type="button" disabled={busy || deleteTarget !== null}
                  onClick={() => void updateSettings(deck, { isFavorite: !deck.isFavorite },
                    deck.isFavorite ? "removed from favorites" : "added to favorites")}>
                  {deck.isFavorite ? "Unfavorite" : "Favorite"}
                </button>
              )}
              <button type="button" disabled={busy || deleteTarget !== null}
                onClick={() => void updateSettings(deck, { isArchived: !deck.isArchived },
                  deck.isArchived ? "restored" : "archived")}>
                {deck.isArchived ? "Restore" : "Archive"}
              </button>
              {editingId === deck.id ? (
                <form className="deck-create-form" onSubmit={renameDeck}>
                  <label htmlFor="rename-deck">New deck name</label>
                  <input
                    id="rename-deck"
                    value={renameName}
                    maxLength={50}
                    required
                    disabled={renaming}
                    onChange={(event) => setRenameName(event.target.value)}
                  />
                  <button type="submit" disabled={renaming}>
                    {renaming ? "Saving…" : "Save name"}
                  </button>
                  <button
                    type="button"
                    disabled={renaming}
                    onClick={() => setEditingId(null)}
                  >
                    Cancel
                  </button>
                  {renameError && <p role="alert">{renameError}</p>}
                </form>
              ) : (
                <button
                  disabled={busy || deleteTarget !== null}
                  onClick={() => {
                    setEditingId(deck.id);
                    setRenameName(deck.name);
                    setRenameError("");
                  }}
                >
                  Rename
                </button>
              )}
              <button
                disabled={busy || deleteTarget !== null}
                onClick={() => void duplicateDeck(deck)}
              >
                Duplicate
              </button>
              <button
                disabled={busy || deleteTarget !== null || getDeckStatus(deck) !== "Complete"}
                title={getDeckStatus(deck) === "Complete" ? "Publish this deck to the community" : "Only complete decks can be published"}
                onClick={() => void publishDeck(deck)}
              >
                Publish
              </button>
              <button
                className="btn-danger"
                disabled={busy || deleteTarget !== null}
                onClick={() => {
                  setDeleteTarget(deck);
                  setActionError("");
                }}
              >
                Delete
              </button>
              <DeckAnalytics
                entries={deck.cards}
                open={analyticsDeckId === deck.id}
                onOpenChange={(open) => setAnalyticsDeckId(open ? deck.id : null)}
              />
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}

export default Decks;

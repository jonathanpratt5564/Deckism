import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Link } from "react-router-dom";
import type { Deck } from "../../../shared/src/deck";
import { MAX_DECKS } from "../../../shared/src/deckLimits";
import { apiFetch } from "../lib/api";
import "./Decks.css";

function Decks() {
  const [decks, setDecks] = useState<Deck[]>([]);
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
  const atCapacity = decks.length >= MAX_DECKS;

  useEffect(() => {
    const controller = new AbortController();
    async function loadDecks() {
      setLoading(true);
      setLoadError("");
      try {
        const response = await apiFetch("/decks", { signal: controller.signal });
        const result: { decks: Deck[] } = await response.json();
        if (!controller.signal.aborted) setDecks(result.decks);
      } catch (error) {
        if (!controller.signal.aborted) {
          setLoadError(error instanceof Error ? error.message : "Could not load decks.");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void loadDecks();
    return () => controller.abort();
  }, [reload]);

  async function createDeck(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || atCapacity) return;
    const cleanName = name.trim();
    if (!cleanName || cleanName.length > 50) {
      setSaveError("Deck name must be 1–50 characters.");
      return;
    }
    setSaving(true);
    setSaveError("");
    try {
      const response = await apiFetch("/decks", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: cleanName }),
      });
      const result: { deck: Deck } = await response.json();
      setDecks((current) => [...current, result.deck]);
      setName("");
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "Could not create deck.");
    } finally {
      setSaving(false);
    }
  }

  async function renameDeck(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (renaming || !editingId) return;
    const cleanName = renameName.trim();
    if (!cleanName || cleanName.length > 50) {
      setRenameError("Deck name must be 1–50 characters.");
      return;
    }
    setRenaming(true);
    setRenameError("");
    try {
      const response = await apiFetch(`/decks/${editingId}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: cleanName }),
      });
      const result: { deck: Deck } = await response.json();
      setDecks((current) => current.map((deck) => deck.id === result.deck.id ? result.deck : deck));
      setEditingId(null);
    } catch (error) {
      setRenameError(error instanceof Error ? error.message : "Could not rename deck.");
    } finally {
      setRenaming(false);
    }
  }

  return (
    <main className="decks-screen">
      <Link to="/">← Home</Link>
      <h1>Your decks</h1>
      <p>Create a named draft. Your decks are saved to your account.</p>
      {!loading && !loadError && <p>{decks.length} / {MAX_DECKS} decks</p>}
      {atCapacity && <p>Deck capacity reached. You can still rename existing decks.</p>}
      <form className="deck-create-form" onSubmit={createDeck}>
        <label htmlFor="deck-name">Deck name</label>
        <input id="deck-name" value={name} maxLength={50} required
          onChange={(event) => setName(event.target.value)} disabled={saving} />
        <button type="submit" disabled={loading || !!loadError || saving || atCapacity}>
          {saving ? "Saving…" : "Create deck"}
        </button>
        {saveError && <p role="alert">{saveError}</p>}
      </form>
      {loading ? <p role="status">Loading decks…</p> : loadError ? (
        <div role="alert">
          <p>{loadError}</p>
          <button onClick={() => setReload((value) => value + 1)}>Retry</button>
        </div>
      ) : decks.length === 0 ? <p>No saved decks yet.</p> : (
        <ul className="deck-list" aria-label="Saved decks" aria-live="polite">
          {decks.map((deck) => (
            <li key={deck.id}>
              <h2>{deck.name}</h2>
              <p>{deck.cards.reduce((total, card) => total + card.quantity, 0)} cards · Draft</p>
              {editingId === deck.id ? (
                <form className="deck-create-form" onSubmit={renameDeck}>
                  <label htmlFor="rename-deck">New deck name</label>
                  <input id="rename-deck" value={renameName} maxLength={50} required
                    disabled={renaming} onChange={(event) => setRenameName(event.target.value)} />
                  <button type="submit" disabled={renaming}>{renaming ? "Saving…" : "Save name"}</button>
                  <button type="button" disabled={renaming} onClick={() => setEditingId(null)}>Cancel</button>
                  {renameError && <p role="alert">{renameError}</p>}
                </form>
              ) : (
                <button disabled={renaming} onClick={() => {
                  setEditingId(deck.id);
                  setRenameName(deck.name);
                  setRenameError("");
                }}>Rename</button>
              )}
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}

export default Decks;

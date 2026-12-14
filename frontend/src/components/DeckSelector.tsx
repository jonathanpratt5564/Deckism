import { useEffect, useId, useState } from "react";
import { Link } from "react-router-dom";
import { getDeckStatus, getPlayableDeckErrors, type SavedDeck } from "../../../shared/src/savedDeck";
import { isStarterDeckId, starterDecks } from "../../../shared/src/starterDecks/index";
import { apiFetch } from "../lib/api";
import "./DeckSelector.css";

type DeckSource = "saved" | "starter";

export default function DeckSelector({ disabled = false, onReady }: {
  disabled?: boolean;
  onReady: (ready: boolean) => void;
}) {
  const id = useId();
  const [savedDecks, setSavedDecks] = useState<SavedDeck[]>([]);
  const [source, setSource] = useState<DeckSource>("saved");
  const [selected, setSelected] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    onReady(false);
    Promise.all([
      apiFetch("/decks", { signal: controller.signal }).then((res) => res.json()),
      apiFetch("/game-deck", { signal: controller.signal }).then((res) => res.json()),
    ]).then(([list, selection]: [{ decks: SavedDeck[] }, { selectedDeckId: string | null }]) => {
      if (controller.signal.aborted) return;
      const availableSaved = list.decks.filter((deck) => !deck.isArchived);
      setSavedDecks(availableSaved);
      const selectedDeck = [...starterDecks, ...availableSaved].find((deck) => deck.id === selection.selectedDeckId);
      const ready = !!selectedDeck && getPlayableDeckErrors(selectedDeck).length === 0;
      setSelected(ready ? selectedDeck.id : "");
      if (ready && selectedDeck) {
        setSource(isStarterDeckId(selectedDeck.id) ? "starter" : "saved");
      }
      onReady(ready);
    }).catch((err: unknown) => {
      if (!controller.signal.aborted) setLoadError(err instanceof Error ? err.message : "Could not load decks.");
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [onReady, reload]);

  async function selectDeck(deckId: string) {
    onReady(false);
    setSaving(true);
    setSaveError("");
    try {
      const response = await apiFetch("/game-deck", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ deckId }),
      });
      const result: { selectedDeckId: string } = await response.json();
      setSelected(result.selectedDeckId);
      onReady(true);
    } catch (err) {
      setSelected("");
      setSaveError(err instanceof Error ? err.message : "Could not select deck.");
    } finally { setSaving(false); }
  }

  const equippedDeck = selected ? [...starterDecks, ...savedDecks].find((deck) => deck.id === selected) : undefined;
  const equippedOnOtherTab = !!equippedDeck && (isStarterDeckId(equippedDeck.id) ? source !== "starter" : source !== "saved");
  const selectValue = source === "starter"
    ? (isStarterDeckId(selected) ? selected : "")
    : (isStarterDeckId(selected) ? "" : selected);
  const error = loadError || saveError;

  return (
    <section className="game-deck-selector" aria-label="Gameplay deck">
      <div className="game-deck-header">
        <div className="game-deck-tabs" role="group" aria-label="Deck category">
          <button
            type="button"
            aria-pressed={source === "saved"}
            disabled={disabled || loading || saving}
            onClick={() => { setSource("saved"); setSaveError(""); }}
          >
            Your decks
          </button>
          <button
            type="button"
            aria-pressed={source === "starter"}
            disabled={disabled || loading || saving}
            onClick={() => { setSource("starter"); setSaveError(""); }}
          >
            Starter decks
          </button>
        </div>
      </div>
      <select
        id={id}
        aria-label="Deck"
        value={selectValue}
        disabled={disabled || loading || saving || !!loadError}
        onChange={(event) => void selectDeck(event.target.value)}
      >
        <option value="" disabled>
          {loading
            ? "Loading decks..."
            : source === "starter"
              ? "Select a starter deck"
              : savedDecks.length ? "Select a complete deck" : "No saved decks yet"}
        </option>
        {source === "starter"
          ? starterDecks.map((deck) => (
            <option key={deck.id} value={deck.id}>
              {deck.name}
            </option>
          ))
          : savedDecks.map((deck) => {
            const status = getDeckStatus(deck);
            return (
              <option key={deck.id} value={deck.id} disabled={getPlayableDeckErrors(deck).length > 0}>
                {status === "Complete" ? deck.name : `${deck.name} - ${status}`}
              </option>
            );
          })}
      </select>
      {equippedOnOtherTab && equippedDeck && (
        <p className="game-deck-equipped">
          Equipped: <strong>{equippedDeck.name}</strong> ({isStarterDeckId(equippedDeck.id) ? "Starter decks" : "Your decks"})
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      <div className="game-deck-footer">
        <button
          type="button"
          disabled={disabled || loading || saving}
          onClick={() => {
            onReady(false);
            setLoading(true);
            setLoadError("");
            setSaveError("");
            setReload((value) => value + 1);
          }}
        >
          Refresh decks
        </button>
        <Link to="/decks">Edit your decks</Link>
      </div>
    </section>
  );
}

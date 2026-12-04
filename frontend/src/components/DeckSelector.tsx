import { jjkBlueSukunaStarterDeck } from "../../../shared/src/starterDecks/jjkBlueSukunaStarterDeck";
import { useEffect, useId, useState } from "react";
import { Link } from "react-router-dom";
import { getDeckStatus, getPlayableDeckErrors, type SavedDeck } from "../../../shared/src/savedDeck";
import { apiFetch } from "../lib/api";
import "./DeckSelector.css";

export default function DeckSelector({ disabled = false, onReady }: {
  disabled?: boolean;
  onReady: (ready: boolean) => void;
}) {
  const id = useId();
  const [decks, setDecks] = useState<(SavedDeck | typeof jjkBlueSukunaStarterDeck)[]>([jjkBlueSukunaStarterDeck]);
  const [selected, setSelected] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    onReady(false);
    Promise.all([
      apiFetch("/decks", { signal: controller.signal }).then((res) => res.json()),
      apiFetch("/game-deck", { signal: controller.signal }).then((res) => res.json()),
    ]).then(([list, selection]: [{ decks: SavedDeck[] }, { selectedDeckId: string | null }]) => {
      if (controller.signal.aborted) return;
      const availableDecks = [jjkBlueSukunaStarterDeck, ...list.decks.filter((deck) => !deck.isArchived)];
      setDecks(availableDecks);
      const selectedDeck = availableDecks.find((deck) => deck.id === selection.selectedDeckId);
      const ready = !!selectedDeck && getPlayableDeckErrors(selectedDeck).length === 0;
      setSelected(ready ? selectedDeck.id : "");
      onReady(ready);
    }).catch((err: unknown) => {
      if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Could not load decks.");
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [onReady, reload]);

  async function selectDeck(deckId: string) {
    onReady(false);
    setSaving(true);
    setError("");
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
      setError(err instanceof Error ? err.message : "Could not select deck.");
    } finally { setSaving(false); }
  }

  return (
    <section className="game-deck-selector" aria-label="Gameplay deck">
      <label htmlFor={id}>Deck for gameplay</label>
      <select id={id} value={selected} disabled={disabled || loading || saving || !!error}
        onChange={(event) => void selectDeck(event.target.value)}>
        <option value="" disabled>{loading ? "Loading decks..." : "Select a complete deck"}</option>
        {decks.map((deck) => (
          <option key={deck.id} value={deck.id} disabled={getPlayableDeckErrors(deck).length > 0}>
            {deck.name}{deck.id === jjkBlueSukunaStarterDeck.id ? "" : ` - ${getDeckStatus(deck)}`}
          </option>
        ))}
      </select>
      <p>Only complete, valid decks can be played. <Link to="/decks">Edit your decks</Link></p>
      {error && <p role="alert">{error}</p>}
      <button type="button" disabled={disabled || loading || saving} onClick={() => { onReady(false); setLoading(true); setError(""); setReload((value) => value + 1); }}>
        Refresh decks
      </button>
    </section>
  );
}

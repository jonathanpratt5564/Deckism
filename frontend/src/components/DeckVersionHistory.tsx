import { useEffect, useState } from "react";
import type { DeckVersion, SavedDeck } from "../../../shared/src/savedDeck";
import { cardsById } from "../../../shared/src/cards";
import { apiFetch } from "../lib/api";

function quantities(deck: Pick<SavedDeck, "cards" | "apCardIds">) {
  const counts = new Map<string, number>();
  for (const entry of deck.cards) counts.set(entry.cardId, (counts.get(entry.cardId) ?? 0) + entry.quantity);
  for (const id of deck.apCardIds) counts.set(id, (counts.get(id) ?? 0) + 1);
  return counts;
}
const date = (value: string) => new Date(value).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "medium" });

export default function DeckVersionHistory({ deck, isDirty, onRestore, onClose, onBusyChange }: {
  deck: SavedDeck; isDirty: boolean; onRestore: (deck: SavedDeck) => void; onClose: () => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const [versions, setVersions] = useState<DeckVersion[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const selected = versions.find((version) => version.id === selectedId);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await apiFetch(`/decks/${deck.id}/versions`, { signal: controller.signal });
        const result: { versions: DeckVersion[] } = await response.json();
        if (!controller.signal.aborted) {
          setVersions(result.versions);
          setSelectedId(result.versions[0]?.id ?? "");
        }
      } catch (failure) {
        if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : "Could not load history.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [deck.id]);

  async function restore() {
    if (!selected || restoring) return;
    setRestoring(true);
    onBusyChange(true);
    setError("");
    try {
      const response = await apiFetch(`/decks/${deck.id}/versions/${selected.id}/restore`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ confirm: true }),
      });
      const result: { deck: SavedDeck } = await response.json();
      onRestore(result.deck);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not restore deck.");
    } finally {
      setRestoring(false);
      onBusyChange(false);
    }
  }

  const previous = selected ? quantities(selected) : new Map<string, number>();
  const current = quantities(deck);
  const ids = [...new Set([...previous.keys(), ...current.keys()])];
  const changes = ids.filter((id) => (previous.get(id) ?? 0) !== (current.get(id) ?? 0));

  return <section className="deck-version-history" aria-label="Version history">
    <div className="deck-history-heading"><h2>Version history</h2>
      <button type="button" disabled={restoring} onClick={onClose}>Close history</button></div>
    <p>Previous saved versions, newest first. Changes compare the selected version with the current saved deck.</p>
    {loading && <p role="status">Loading version history…</p>}
    {error && <p role="alert">{error}</p>}
    {!loading && !error && versions.length === 0 && <p>No previous versions yet. Saving changes will keep the version they replace here.</p>}
    {versions.length > 0 && <div className="deck-history-layout">
      <div><label htmlFor="deck-version">Previous version</label>
        <select id="deck-version" value={selectedId} disabled={restoring || confirming}
          onChange={(event) => setSelectedId(event.target.value)}>
          {versions.map((version, index) => <option key={version.id} value={version.id}>
            {date(version.savedAt)} — {version.name} (version {versions.length - index})
          </option>)}
        </select></div>
      {selected && <div>
        <h3>{selected.name}</h3>
        <p>Saved <time dateTime={selected.savedAt}>{date(selected.savedAt)}</time> · {selected.isDraft ? "Draft" : "Complete"}</p>
        <h4>Contents ({selected.cards.reduce((sum, entry) => sum + entry.quantity, 0)} main cards, {selected.apCardIds.length} AP cards)</h4>
        {previous.size === 0 ? <p>This version is empty.</p> : <ul>
          {[...previous].map(([id, count]) => <li key={id}>{cardsById[id]?.name ?? id} ({id}){cardsById[id]?.type === "AP" ? " · AP" : ""} × {count}</li>)}
        </ul>}
        <h4>Changes from this version to current saved deck</h4>
        {selected.name !== deck.name && <p>Name: {selected.name} → {deck.name}</p>}
        {selected.isDraft !== (deck.isDraft ?? true) && <p>Status: {selected.isDraft ? "Draft" : "Complete"} → {deck.isDraft !== false ? "Draft" : "Complete"}</p>}
        {changes.length ? <ul>{changes.map((id) => <li key={id}>
          {cardsById[id]?.name ?? id} ({id}): {previous.get(id) ?? 0} → {current.get(id) ?? 0}
          {` (${(current.get(id) ?? 0) - (previous.get(id) ?? 0) > 0 ? "+" : ""}${(current.get(id) ?? 0) - (previous.get(id) ?? 0)})`}
        </li>)}</ul> : <p>No card quantity changes.</p>}
        {!confirming && <button type="button" onClick={() => setConfirming(true)}>Restore this version</button>}
        {confirming && <div role="alertdialog" aria-modal="false" aria-labelledby="restore-version-title" aria-describedby="restore-version-description">
          <h3 id="restore-version-title">Restore this version?</h3>
          <p id="restore-version-description">Replace the current saved deck with the version saved {date(selected.savedAt)}. The current saved version will remain in history.
            {isDirty && " Your unsaved edits will be discarded."}</p>
          <div className="deck-edit-controls">
            <button type="button" disabled={restoring} onClick={() => void restore()}>{restoring ? "Restoring…" : "Confirm restore"}</button>
            <button type="button" disabled={restoring} onClick={() => setConfirming(false)}>Cancel restore</button>
          </div>
        </div>}
      </div>}
    </div>}
  </section>;
}

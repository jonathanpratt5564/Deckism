import { useEffect, useMemo, useState } from "react";
import { Link, useBlocker, useNavigate, useParams } from "react-router-dom";
import type { DeckEntry } from "../../../shared/src/deck";
import type { SavedDeck } from "../../../shared/src/savedDeck";
import { cards, cardsById } from "../../../shared/src/cards";
import { apiFetch } from "../lib/api";
import CardPreview from "../components/CardPreview";
import "./DeckEditor.css";

const MAIN_DECK_LIMIT = 50;
const CARD_COPY_LIMIT = 4;
const AP_CARD_LIMIT = 3;

function DeckEditor() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [deck, setDeck] = useState<SavedDeck | null>(null);
  const [entries, setEntries] = useState<DeckEntry[]>([]);
  const [apCardIds, setApCardIds] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [saveError, setSaveError] = useState("");

  const mainCardCount = entries.reduce((total, entry) => total + entry.quantity, 0);
  const isDirty = !!deck && (
    JSON.stringify(entries) !== JSON.stringify(deck.cards) ||
    JSON.stringify(apCardIds) !== JSON.stringify(deck.apCardIds)
  );
  const blocker = useBlocker(isDirty);

  useEffect(() => {
    const controller = new AbortController();
    async function loadDeck() {
      setLoading(true);
      setLoadError("");
      try {
        if (!id) throw new Error("Missing deck ID.");
        const response = await apiFetch(`/decks/${id}`, { signal: controller.signal });
        const result: { deck: SavedDeck } = await response.json();
        if (!controller.signal.aborted) {
          setDeck(result.deck);
          setEntries(result.deck.cards.map((entry) => ({ ...entry })));
          setApCardIds([...result.deck.apCardIds]);
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setLoadError(error instanceof Error ? error.message : "Could not load deck.");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void loadDeck();
    return () => controller.abort();
  }, [id]);

  useEffect(() => {
    if (!isDirty) return;
    const warnBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warnBeforeUnload);
    return () => window.removeEventListener("beforeunload", warnBeforeUnload);
  }, [isDirty]);

  const filteredCards = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return cards.filter((card) =>
      !query || card.name.toLocaleLowerCase().includes(query) ||
      card.id.toLocaleLowerCase().includes(query),
    ).slice(0, 12);
  }, [search]);

  function changeQuantity(cardId: string, quantity: number) {
    setFeedback("");
    setSaveError("");
    setEntries((current) => {
      const currentEntry = current.find((entry) => entry.cardId === cardId);
      if (quantity > (currentEntry?.quantity ?? 0) &&
          mainCardCount >= MAIN_DECK_LIMIT) return current;
      if (quantity > CARD_COPY_LIMIT) return current;
      return quantity <= 0
        ? current.filter((entry) => entry.cardId !== cardId)
        : currentEntry
          ? current.map((entry) => entry.cardId === cardId ? { ...entry, quantity } : entry)
          : [...current, { cardId, quantity }];
    });
  }

  function addApCard(cardId: string) {
    if (apCardIds.length >= AP_CARD_LIMIT) return;
    setFeedback("");
    setSaveError("");
    setApCardIds((current) => [...current, cardId]);
  }

  function removeApCard(index: number) {
    setFeedback("");
    setSaveError("");
    setApCardIds((current) => current.filter((_, currentIndex) => currentIndex !== index));
  }

  async function saveDeck() {
    if (!deck || saving || !isDirty) return;
    setSaving(true);
    setSaveError("");
    setFeedback("");
    try {
      const response = await apiFetch(`/decks/${deck.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cards: entries, apCardIds }),
      });
      const result: { deck: SavedDeck } = await response.json();
      setDeck(result.deck);
      setEntries(result.deck.cards.map((entry) => ({ ...entry })));
      setApCardIds([...result.deck.apCardIds]);
      setFeedback("Deck saved successfully.");
      if (blocker.state === "blocked") blocker.proceed();
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "Could not save deck.");
    } finally {
      setSaving(false);
    }
  }

  function discardAndLeave() {
    if (blocker.state !== "blocked" || !deck) return;
    setEntries(deck.cards.map((entry) => ({ ...entry })));
    setApCardIds([...deck.apCardIds]);
    blocker.proceed();
  }

  if (loading) {
    return <main className="deck-editor"><p role="status">Loading deck…</p></main>;
  }
  if (loadError || !deck) {
    return (
      <main className="deck-editor">
        <Link to="/decks">← Your decks</Link>
        <p role="alert">{loadError || "Deck not found."}</p>
        <button type="button" onClick={() => navigate("/decks")}>Back to decks</button>
      </main>
    );
  }

  return (
    <main className="deck-editor">
      <header className="deck-editor-header">
        <Link to="/decks">← Your decks</Link>
        <div>
          <p>Deck editor · Slot {deck.slot}</p>
          <h1>{deck.name}</h1>
        </div>
        <button type="button" disabled={!isDirty || saving} onClick={() => void saveDeck()}>
          {saving ? "Saving…" : "Save changes"}
        </button>
      </header>
      <section className="deck-metrics" aria-label="Deck metrics">
        <div><span>Main deck</span><strong>{mainCardCount} / {MAIN_DECK_LIMIT}</strong></div>
        <div><span>Cards remaining</span><strong>{MAIN_DECK_LIMIT - mainCardCount}</strong></div>
        <div><span>Unique cards</span><strong>{entries.length}</strong></div>
        <div><span>AP cards</span><strong>{apCardIds.length} / {AP_CARD_LIMIT}</strong></div>
      </section>
      {feedback && <p className="deck-editor-success" role="status">{feedback}</p>}
      {saveError && <p className="deck-editor-error" role="alert">{saveError}</p>}

      <div className="deck-editor-layout">
        <section className="deck-card-section">
          <h2>Cards in this deck</h2>
          {entries.length === 0 ? <p className="deck-editor-empty">No cards added yet.</p> : (
            <ul className="deck-card-list">
              {entries.map((entry) => {
                const card = cardsById[entry.cardId];
                return (
                  <li key={entry.cardId}>
                    <CardPreview card={card ?? { id: entry.cardId, name: entry.cardId, color: null, type: "Character" }}>
                      <div className="deck-quantity-controls" aria-label={`${card?.name ?? entry.cardId} quantity`}>
                        <button type="button" aria-label={`Decrease ${card?.name ?? entry.cardId}`}
                          disabled={saving} onClick={() => changeQuantity(entry.cardId, entry.quantity - 1)}>−</button>
                        <output aria-label={`${card?.name ?? entry.cardId} count`}>{entry.quantity}</output>
                        <button type="button" aria-label={`Increase ${card?.name ?? entry.cardId}`}
                          disabled={saving || entry.quantity >= CARD_COPY_LIMIT || mainCardCount >= MAIN_DECK_LIMIT}
                          onClick={() => changeQuantity(entry.cardId, entry.quantity + 1)}>+</button>
                      </div>
                      <button className="deck-remove-button" type="button" disabled={saving}
                        onClick={() => changeQuantity(entry.cardId, 0)}>Remove</button>
                    </CardPreview>
                  </li>
                );
              })}
            </ul>
          )}
          <section className="deck-ap-section">
            <h2>AP cards</h2>
            {apCardIds.length === 0 ? <p className="deck-editor-empty">No AP cards added.</p> : (
              <ul className="deck-ap-list">
                {apCardIds.map((cardId, index) => (
                  <li key={`${cardId}-${index}`}>
                    <CardPreview card={cardsById[cardId] ?? { id: cardId, name: cardId, color: null, type: "AP" }}>
                      <button type="button" disabled={saving} onClick={() => removeApCard(index)}>Remove</button>
                    </CardPreview>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </section>

        <aside className="deck-catalog">
          <h2>Add cards</h2>
          <label htmlFor="card-search">Search by name or card ID</label>
          <input id="card-search" type="search" value={search}
            onChange={(event) => setSearch(event.target.value)} placeholder="Search cards…" />
          <ul>
            {filteredCards.map((card) => {
              const quantity = entries.find((entry) => entry.cardId === card.id)?.quantity ?? 0;
              const isAp = card.type === "AP";
              const disabled = saving || (isAp
                ? apCardIds.length >= AP_CARD_LIMIT
                : quantity >= CARD_COPY_LIMIT || mainCardCount >= MAIN_DECK_LIMIT);
              return (
                <li key={card.id}>
                  <CardPreview card={card}>
                    <button type="button" disabled={disabled}
                      onClick={() => isAp ? addApCard(card.id) : changeQuantity(card.id, quantity + 1)}>
                      {isAp ? "Add AP" : quantity ? `Add (${quantity}/4)` : "Add"}
                    </button>
                  </CardPreview>
                </li>
              );
            })}
            {filteredCards.length === 0 && <li className="deck-editor-empty">No matching cards.</li>}
          </ul>
          {cards.length > filteredCards.length && !search.trim() &&
            <p className="deck-catalog-hint">Search to find other cards.</p>}
        </aside>
      </div>

      {blocker.state === "blocked" && (
        <div className="deck-dialog-backdrop">
          <section className="deck-leave-dialog" role="alertdialog" aria-modal="true"
            aria-labelledby="unsaved-title" aria-describedby="unsaved-description">
            <h2 id="unsaved-title">Unsaved changes</h2>
            <p id="unsaved-description">Save your changes before leaving this deck?</p>
            <div>
              <button type="button" disabled={saving} onClick={() => void saveDeck()}>
                {saving ? "Saving…" : "Save and leave"}
              </button>
              <button type="button" disabled={saving} onClick={discardAndLeave}>Discard changes</button>
              <button type="button" disabled={saving} onClick={() => blocker.reset()}>Continue editing</button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}

export default DeckEditor;

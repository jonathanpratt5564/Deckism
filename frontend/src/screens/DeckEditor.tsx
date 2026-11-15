import { useEffect, useState } from "react";
import { Link, useBlocker, useNavigate, useParams } from "react-router-dom";
import {
  MAIN_DECK_LIMIT,
  AP_CARD_LIMIT,
  getCardCopyLimit,
  getTriggerCounts,
  LIMITED_TRIGGERS,
  TRIGGER_LIMIT,
  validateDeck,
} from "../../../shared/src/deck";
import type { DeckEntry } from "../../../shared/src/deck";
import type { SavedDeck } from "../../../shared/src/savedDeck";
import { cardsById } from "../../../shared/src/cards";
import { apiFetch } from "../lib/api";
import CardBrowser from "../components/CardBrowser";
import CardPreview from "../components/CardPreview";
import DeckAnalytics from "../components/DeckAnalytics";
import "./DeckEditor.css";

function DeckEditor() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [deck, setDeck] = useState<SavedDeck | null>(null);
  const [entries, setEntries] = useState<DeckEntry[]>([]);
  const [isDraft, setIsDraft] = useState(true);
  const [apCardIds, setApCardIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [saveError, setSaveError] = useState("");

  const mainCardCount = entries.reduce(
    (total, entry) => total + entry.quantity,
    0,
  );
  const validationErrors = validateDeck({ cards: entries, apCardIds });
  const triggerCounts = getTriggerCounts(entries);
  const savedCompleteDeckInvalid =
    deck?.isDraft === false && validateDeck(deck).length > 0;
  const isDirty =
    !!deck &&
    (JSON.stringify(entries) !== JSON.stringify(deck.cards) ||
      JSON.stringify(apCardIds) !== JSON.stringify(deck.apCardIds) ||
      isDraft !== (deck.isDraft ?? true));
  const blocker = useBlocker(isDirty);

  useEffect(() => {
    const controller = new AbortController();
    async function loadDeck() {
      setLoading(true);
      setLoadError("");
      try {
        if (!id) throw new Error("Missing deck ID.");
        const response = await apiFetch(`/decks/${id}`, {
          signal: controller.signal,
        });
        const result: { deck: SavedDeck } = await response.json();
        if (!controller.signal.aborted) {
          setDeck(result.deck);
          setIsDraft(result.deck.isDraft ?? true);
          setEntries(result.deck.cards.map((entry) => ({ ...entry })));
          setApCardIds([...result.deck.apCardIds]);
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setLoadError(
            error instanceof Error ? error.message : "Could not load deck.",
          );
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

  function changeQuantity(cardId: string, quantity: number) {
    setFeedback("");
    setSaveError("");
    setEntries((current) => {
      const currentEntry = current.find((entry) => entry.cardId === cardId);
      if (
        quantity > (currentEntry?.quantity ?? 0) &&
        mainCardCount >= MAIN_DECK_LIMIT
      )
        return current;
      if (quantity > getCardCopyLimit(cardId)) return current;
      return quantity <= 0
        ? current.filter((entry) => entry.cardId !== cardId)
        : currentEntry
          ? current.map((entry) =>
              entry.cardId === cardId ? { ...entry, quantity } : entry,
            )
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
    setApCardIds((current) =>
      current.filter((_, currentIndex) => currentIndex !== index),
    );
  }

  async function saveDeck() {
    if (!deck || saving || !isDirty) return;
    if (!isDraft && validationErrors.length > 0) {
      setSaveError(
        `Cannot save a complete deck: ${validationErrors.join(" ")}`,
      );
      return;
    }
    setSaving(true);
    setSaveError("");
    setFeedback("");
    try {
      const response = await apiFetch(`/decks/${deck.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cards: entries, apCardIds, isDraft }),
      });
      const result: { deck: SavedDeck } = await response.json();
      setDeck(result.deck);
      setIsDraft(result.deck.isDraft ?? true);
      setEntries(result.deck.cards.map((entry) => ({ ...entry })));
      setApCardIds([...result.deck.apCardIds]);
      setFeedback("Deck saved successfully.");
      if (blocker.state === "blocked") blocker.proceed();
    } catch (error) {
      setSaveError(
        error instanceof Error ? error.message : "Could not save deck.",
      );
    } finally {
      setSaving(false);
    }
  }

  function discardAndLeave() {
    if (blocker.state !== "blocked" || !deck) return;
    setIsDraft(deck.isDraft ?? true);
    setEntries(deck.cards.map((entry) => ({ ...entry })));
    setApCardIds([...deck.apCardIds]);
    blocker.proceed();
  }

  if (loading) {
    return (
      <main className="deck-editor">
        <p role="status">Loading deck…</p>
      </main>
    );
  }
  if (loadError || !deck) {
    return (
      <main className="deck-editor">
        <Link to="/decks">← Your decks</Link>
        <p role="alert">{loadError || "Deck not found."}</p>
        <button type="button" onClick={() => navigate("/decks")}>
          Back to decks
        </button>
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
        <button
          type="button"
          disabled={!isDirty || saving}
          onClick={() => void saveDeck()}
        >
          {saving ? "Saving…" : "Save changes"}
        </button>
      </header>
      <label className="deck-draft-toggle">
        <input
          type="checkbox"
          checked={isDraft}
          disabled={saving}
          onChange={(event) => {
            setIsDraft(event.target.checked);
            setSaveError("");
            setFeedback("");
          }}
        />
        Save as draft
      </label>
      <p className="deck-draft-help">
        Drafts can be unfinished. Complete decks must pass every deck rule.
      </p>
      {(validationErrors.length > 0 || savedCompleteDeckInvalid) && (
        <section
          className="deck-validation"
          role={!isDraft || savedCompleteDeckInvalid ? "alert" : "status"}
          aria-label="Deck validation"
          aria-live="polite"
        >
          <h2>
            {savedCompleteDeckInvalid
              ? "Saved complete deck is invalid"
              : "Deck rule warnings"}
          </h2>
          {savedCompleteDeckInvalid && (
            <p>
              This deck was marked complete but violates deck rules. Fix it or
              save it as a draft.
            </p>
          )}
          <ul>
            {validationErrors.map((error) => (
              <li key={error}>{error}</li>
            ))}
          </ul>
          {isDraft && <p>You can save these edits as a draft.</p>}
        </section>
      )}
      <section className="deck-trigger-counts" aria-label="Limited triggers">
        {LIMITED_TRIGGERS.map((trigger) => (
          <span
            key={trigger}
            className={
              triggerCounts[trigger] > TRIGGER_LIMIT ? "deck-trigger-over" : ""
            }
          >
            {trigger[0].toUpperCase() + trigger.slice(1)} triggers:{" "}
            {triggerCounts[trigger]} / {TRIGGER_LIMIT}
          </span>
        ))}
      </section>
      <section className="deck-metrics" aria-label="Deck metrics">
        <div>
          <span>Main deck</span>
          <strong>
            {mainCardCount} / {MAIN_DECK_LIMIT}
          </strong>
        </div>
        <div>
          <span>Cards remaining</span>
          <strong>{MAIN_DECK_LIMIT - mainCardCount}</strong>
        </div>
        <div>
          <span>Unique cards</span>
          <strong>{entries.length}</strong>
        </div>
        <div>
          <span>AP cards</span>
          <strong>
            {apCardIds.length} / {AP_CARD_LIMIT}
          </strong>
        </div>
      </section>
      <DeckAnalytics entries={entries} />
      {feedback && (
        <p className="deck-editor-success" role="status">
          {feedback}
        </p>
      )}
      {saveError && (
        <p className="deck-editor-error" role="alert">
          {saveError}
        </p>
      )}

      <div className="deck-editor-layout">
        <section className="deck-catalog" aria-label="Add cards">
          <h2>Add cards</h2>
          <CardBrowser
            renderCard={(card) => {
              const quantity =
                entries.find((entry) => entry.cardId === card.id)?.quantity ??
                0;
              const isAp = card.type === "AP";
              const disabled =
                saving ||
                (isAp
                  ? apCardIds.length >= AP_CARD_LIMIT
                  : quantity >= getCardCopyLimit(card.id) ||
                    mainCardCount >= MAIN_DECK_LIMIT);
              return (
                <CardPreview card={card}>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() =>
                      isAp
                        ? addApCard(card.id)
                        : changeQuantity(card.id, quantity + 1)
                    }
                  >
                    {isAp
                      ? "Add AP"
                      : quantity
                        ? `Add (${quantity}/${getCardCopyLimit(card.id)})`
                        : "Add"}
                  </button>
                </CardPreview>
              );
            }}
          />
        </section>

        <section className="deck-card-section">
          <h2>Cards in this deck</h2>
          {entries.length === 0 ? (
            <p className="deck-editor-empty">No cards added yet.</p>
          ) : (
            <ul className="deck-card-list" aria-label="Selected cards">
              {entries.map((entry) => {
                const card = cardsById[entry.cardId];
                return (
                  <li key={entry.cardId}>
                    <CardPreview
                      card={
                        card ?? {
                          id: entry.cardId,
                          name: entry.cardId,
                          color: null,
                          type: "Character",
                        }
                      }
                    >
                      <div
                        className="deck-quantity-controls"
                        aria-label={`${card?.name ?? entry.cardId} quantity`}
                      >
                        <button
                          type="button"
                          aria-label={`Decrease ${card?.name ?? entry.cardId}`}
                          disabled={saving}
                          onClick={() =>
                            changeQuantity(entry.cardId, entry.quantity - 1)
                          }
                        >
                          −
                        </button>
                        <output
                          aria-label={`${card?.name ?? entry.cardId} count`}
                        >
                          {entry.quantity}
                        </output>
                        <button
                          type="button"
                          aria-label={`Increase ${card?.name ?? entry.cardId}`}
                          disabled={
                            saving ||
                            entry.quantity >= getCardCopyLimit(entry.cardId) ||
                            mainCardCount >= MAIN_DECK_LIMIT
                          }
                          onClick={() =>
                            changeQuantity(entry.cardId, entry.quantity + 1)
                          }
                        >
                          +
                        </button>
                      </div>
                      <button
                        className="deck-remove-button"
                        type="button"
                        disabled={saving}
                        onClick={() => changeQuantity(entry.cardId, 0)}
                      >
                        Remove
                      </button>
                    </CardPreview>
                  </li>
                );
              })}
            </ul>
          )}
          <section className="deck-ap-section">
            <h2>AP cards</h2>
            {apCardIds.length === 0 ? (
              <p className="deck-editor-empty">No AP cards added.</p>
            ) : (
              <ul className="deck-ap-list" aria-label="Selected AP cards">
                {apCardIds.map((cardId, index) => (
                  <li key={`${cardId}-${index}`}>
                    <CardPreview
                      card={
                        cardsById[cardId] ?? {
                          id: cardId,
                          name: cardId,
                          color: null,
                          type: "AP",
                        }
                      }
                    >
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => removeApCard(index)}
                      >
                        Remove
                      </button>
                    </CardPreview>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </section>
      </div>

      {blocker.state === "blocked" && (
        <div className="deck-dialog-backdrop">
          <section
            className="deck-leave-dialog"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="unsaved-title"
            aria-describedby="unsaved-description"
          >
            <h2 id="unsaved-title">Unsaved changes</h2>
            <p id="unsaved-description">
              Save your changes before leaving this deck?
            </p>
            <div>
              <button
                type="button"
                disabled={saving}
                onClick={() => void saveDeck()}
              >
                {saving ? "Saving…" : "Save and leave"}
              </button>
              <button type="button" disabled={saving} onClick={discardAndLeave}>
                Discard changes
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => blocker.reset()}
              >
                Continue editing
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}

export default DeckEditor;

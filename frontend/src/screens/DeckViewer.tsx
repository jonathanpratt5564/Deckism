import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { cardsById } from "../../../shared/src/cards";
import { apiFetch } from "../lib/api";
import CardPreview from "../components/CardPreview";
import "./DeckEditor.css";

type DeckContents = { id: string; name: string; author?: string; cards: { cardId: string; quantity: number }[]; apCardIds: string[] };

export default function DeckViewer({ source }: { source: "community" | "profile" | "own" }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const [deck, setDeck] = useState<DeckContents | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    apiFetch(source === "community" ? `/community-decks/${id}` : source === "own" ? `/decks/${id}` : `/users/${id}/profile`)
      .then((response) => response.json())
      .then((result) => {
        if (source === "community" || source === "own") setDeck(result.deck ?? null);
        else setDeck(result.favoriteDeck ? { ...result.favoriteDeck, author: result.username } : null);
      })
      .catch((loadError: unknown) => setError(loadError instanceof Error ? loadError.message : "Could not load deck."))
      .finally(() => setLoading(false));
  }, [id, source]);

  if (loading) return <main className="deck-editor"><p role="status">Loading deck…</p></main>;
  if (error || !deck) return <main className="deck-editor"><Link className="back-link" to="/community">← Community</Link><p role="alert">{error || "Deck not found."}</p></main>;
  const mainCount = deck.cards.reduce((total, entry) => total + entry.quantity, 0);
  const preview = (cardId: string, quantity?: number) => {
    const card = cardsById[cardId];
    return <CardPreview key={cardId} card={card ?? { id: cardId, name: cardId, color: null, type: "Card" }}>{quantity !== undefined && <output>{quantity} copies</output>}</CardPreview>;
  };
  return <main className="deck-editor deck-viewer">
    <header className="deck-editor-header"><button className="back-link" type="button" onClick={() => navigate(-1)}>← Back</button><div><p>READ-ONLY DECK{deck.author ? ` · ${deck.author}` : ""}</p><h1>{deck.name}</h1></div></header>
    <section className="deck-metrics" aria-label="Deck metrics"><div><span>Main deck</span><strong>{mainCount}</strong></div><div><span>Unique cards</span><strong>{deck.cards.length}</strong></div><div><span>AP cards</span><strong>{deck.apCardIds.length}</strong></div></section>
    <section className="deck-card-section"><h2>Cards in this deck</h2><ul className="deck-card-list">{deck.cards.map((entry) => preview(entry.cardId, entry.quantity))}</ul></section>
    {deck.apCardIds.length > 0 && <section className="deck-card-section deck-ap-section"><h2>AP cards</h2><ul className="deck-ap-list">{deck.apCardIds.map((cardId) => preview(cardId))}</ul></section>}
  </main>;
}

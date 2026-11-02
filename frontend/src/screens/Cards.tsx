import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { cards } from "../../../shared/src/cards/index";
import "./Cards.css";

function Cards() {
  const [query, setQuery] = useState("");
  const visibleCards = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return cards.filter((card) =>
      !normalizedQuery ||
      card.name.toLowerCase().includes(normalizedQuery) ||
      card.id.toLowerCase().includes(normalizedQuery) ||
      card.type.toLowerCase().includes(normalizedQuery) ||
      card.color?.toLowerCase().includes(normalizedQuery),
    );
  }, [query]);

  return (
    <main className="cards-page">
      <header className="cards-header">
        <div>
          <Link to="/" className="cards-back">← Home</Link>
          <h1>Card Library</h1>
          <p>Browse the cards available in Deckism.</p>
        </div>
        <label className="cards-search">
          <span className="sr-only">Search cards</span>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search by name, ID, type, or color"
          />
        </label>
      </header>

      <p className="cards-count">{visibleCards.length} cards</p>
      <section className="cards-grid" aria-label="Cards">
        {visibleCards.map((card) => (
          <article className="library-card" key={card.id}>
            {card.imageUrl ? (
              <img src={card.imageUrl} alt={card.name} loading="lazy" />
            ) : (
              <div className="library-card-art">{card.name}</div>
            )}
            <div className="library-card-info">
              <span>{card.id}</span>
              <h2>{card.name}</h2>
              <p>{[card.color, card.type, card.rarity].filter(Boolean).join(" · ")}</p>
              {(card.baseBp != null || card.baseAp != null) && (
                <p>{card.baseBp != null ? `${card.baseBp} BP` : `${card.baseAp} AP`}</p>
              )}
            </div>
          </article>
        ))}
        {visibleCards.length === 0 && <p>No cards match that search.</p>}
      </section>
    </main>
  );
}

export default Cards;

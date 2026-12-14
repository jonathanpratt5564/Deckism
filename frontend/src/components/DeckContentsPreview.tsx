import { cardsById } from "../../../shared/src/cards";
import type { Deck } from "../../../shared/src/deck";
import CardPreview from "./CardPreview";
import "./DeckContentsPreview.css";

export default function DeckContentsPreview({ deck }: { deck: Pick<Deck, "cards" | "apCardIds"> }) {
  const actionPoints = new Map<string, number>();
  for (const id of deck.apCardIds) actionPoints.set(id, (actionPoints.get(id) ?? 0) + 1);

  const renderCard = (cardId: string, quantity: number) => (
    <li key={cardId}>
      <CardPreview card={cardsById[cardId] ?? { id: cardId, name: cardId, type: "Card", color: null }}>
        <span>Quantity {quantity}</span>
      </CardPreview>
    </li>
  );

  return (
    <div className="ready-deck-contents">
      <h3>Main deck</h3>
      {deck.cards.length ? (
        <ul aria-label="Main deck">{deck.cards.map(({ cardId, quantity }) => renderCard(cardId, quantity))}</ul>
      ) : <p>No main deck cards.</p>}
      <h3>Action point cards</h3>
      {actionPoints.size ? (
        <ul aria-label="Action point cards">{[...actionPoints].map(([id, quantity]) => renderCard(id, quantity))}</ul>
      ) : <p>No action point cards.</p>}
    </div>
  );
}

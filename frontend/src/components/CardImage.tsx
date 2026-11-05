import type { Card } from "../../../shared/src/card";
import "./CardImage.css";

export default function CardImage({ card }: { card: Pick<Card, "name" | "imageUrl"> }) {
  return card.imageUrl ? (
    <img className="card-image" src={card.imageUrl} alt={card.name} loading="lazy" />
  ) : (
    <div className="card-image card-image-fallback">{card.name}</div>
  );
}

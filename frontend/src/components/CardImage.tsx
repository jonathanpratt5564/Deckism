import { useState } from "react";
import type { Card } from "../../../shared/src/card";
import { cardImageUrl } from "../lib/api";
import "./CardImage.css";

export default function CardImage({
  card,
}: {
  card: Pick<Card, "id" | "name" | "imageUrl">;
}) {
  const [failed, setFailed] = useState(false);
  return card.imageUrl && !failed ? (
    <img
      className="card-image"
      src={cardImageUrl(card.id)}
      alt={card.name}
      loading="lazy"
      onError={() => setFailed(true)}
    />
  ) : (
    <div className="card-image card-image-fallback">{card.name}</div>
  );
}

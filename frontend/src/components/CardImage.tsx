import { useState } from "react";
import type { Card } from "../../../shared/src/card";
import "./CardImage.css";

export default function CardImage({
  card,
}: {
  card: Pick<Card, "name" | "imageUrl">;
}) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  return card.imageUrl && failedUrl !== card.imageUrl ? (
    <img
      className="card-image"
      src={card.imageUrl}
      alt={card.name}
      loading="lazy"
      onError={() => setFailedUrl(card.imageUrl ?? null)}
    />
  ) : (
    <div className="card-image card-image-fallback">{card.name}</div>
  );
}

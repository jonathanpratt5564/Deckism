import type { ReactNode } from "react";
import type { Card } from "../../../shared/src/card";
import CardImage from "./CardImage";
import "./CardPreview.css";

type CardPreviewProps = {
  card: Pick<Card, "id" | "name" | "imageUrl" | "color" | "type" | "rarity" | "baseBp" | "baseAp">;
  children?: ReactNode;
};

export default function CardPreview({ card, children }: CardPreviewProps) {
  return (
    <article className="library-card">
      <CardImage card={card} />
      <div className="library-card-info">
        <span>{card.id}</span>
        <h2>{card.name}</h2>
        <p>{[card.color, card.type, card.rarity].filter(Boolean).join(" \u00b7 ")}</p>
        {(card.baseBp != null || card.baseAp != null) && (
          <p>{card.baseBp != null ? `${card.baseBp} BP` : `${card.baseAp} AP`}</p>
        )}
      </div>
      {children && <div className="library-card-actions">{children}</div>}
    </article>
  );
}

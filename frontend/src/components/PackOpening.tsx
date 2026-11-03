import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
} from "react";
import { rarityLabel, typeLabel } from "../lib/cosmetics";
import { bestRarity, type PulledCard } from "../lib/gacha";
import "./CosmeticInventory.css"; // rarity colors
import "./PackOpening.css";

// The steps of opening a pack:
//   sealed   -> the pack waits to be torn open
//   tearing  -> the top rips off and light spills out (in the color of the best card inside)
//   dealing  -> the cards fly out and fan out face down, each glowing in its rarity color
//   reveal   -> flip cards one at a time, or "Reveal all"
//   summary  -> everything you got, marked NEW or ALREADY OWNED
type Stage = "sealed" | "tearing" | "dealing" | "reveal" | "summary";

// How long each animation step lasts (ms). Tests pass speed={0} to skip the waiting.
const TEAR_MS = 750;
const DEAL_MS = 650;
const DEAL_STAGGER_MS = 70;
const REVEAL_ALL_STAGGER_MS = 160;
const TEAR_DRAG_PX = 70;

function prefersReducedMotion() {
  return (
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
  );
}

function CardFace({ card }: { card: PulledCard }) {
  const [broken, setBroken] = useState(false);
  return (
    <div className={`pull-face type-${card.type}`}>
      <div className="pull-art">
        {card.imageUrl && !broken ? (
          <img src={card.imageUrl} alt="" onError={() => setBroken(true)} />
        ) : (
          <span className="pull-fallback" aria-hidden="true">
            {card.name.charAt(0)}
          </span>
        )}
        {card.rarity === "legendary" && (
          <span className="foil" aria-hidden="true" />
        )}
        {card.wasFeatured && card.rarity === "legendary" && (
          <span className="pull-featured">FEATURED</span>
        )}
      </div>
      <div className="pull-info">
        <span className="pull-name">{card.name}</span>
        <span className="pull-rarity">{rarityLabel(card.rarity)}</span>
        <span className="pull-type">{typeLabel(card.type)}</span>
      </div>
      <span className={"pull-tag" + (card.duplicate ? " dup" : "")}>
        {card.duplicate ? "OWNED" : "NEW"}
      </span>
    </div>
  );
}

export default function PackOpening({
  packName,
  featured,
  cards,
  onClose,
  onOpenAgain,
  canOpenAgain = true,
  speed = 1,
}: {
  packName: string;
  featured: boolean;
  cards: PulledCard[];
  onClose: () => void;
  onOpenAgain: () => void;
  canOpenAgain?: boolean;
  speed?: number; // 1 = normal, 0 = instant (tests)
}) {
  const scale = prefersReducedMotion() ? 0 : speed;
  const [stage, setStage] = useState<Stage>("sealed");
  const [revealed, setRevealed] = useState<Set<number>>(new Set());
  const [dragStart, setDragStart] = useState<number | null>(null);
  const timers = useRef<number[]>([]);
  const best = bestRarity(cards);

  // Clear any pending animation steps when this closes.
  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach((id) => window.clearTimeout(id));
  }, []);

  const later = (ms: number, step: () => void) => {
    if (ms * scale <= 0) step();
    else timers.current.push(window.setTimeout(step, ms * scale));
  };

  function tear() {
    if (stage !== "sealed") return;
    setStage("tearing");
    later(TEAR_MS, () => {
      setStage("dealing");
      later(DEAL_MS + DEAL_STAGGER_MS * cards.length, () => setStage("reveal"));
    });
  }

  function reveal(index: number) {
    if (stage !== "reveal" && stage !== "dealing") return;
    setRevealed((current) => new Set(current).add(index));
  }

  function revealAll() {
    const hidden = cards
      .map((_, index) => index)
      .filter((index) => !revealed.has(index));
    hidden.forEach((index, order) =>
      later(REVEAL_ALL_STAGGER_MS * order, () => reveal(index)),
    );
  }

  // Dragging across the top of the pack also tears it.
  function onPointerDown(event: PointerEvent) {
    setDragStart(event.clientX);
  }
  function onPointerMove(event: PointerEvent) {
    if (
      dragStart !== null &&
      Math.abs(event.clientX - dragStart) > TEAR_DRAG_PX
    ) {
      setDragStart(null);
      tear();
    }
  }

  const allRevealed = revealed.size === cards.length;
  const newCount = cards.filter((card) => !card.duplicate).length;
  const glow = { "--best": `var(--rarity-${best})` } as CSSProperties;

  return (
    <div
      className={`pack-opening stage-${stage}`}
      role="dialog"
      aria-modal="true"
      aria-label={`Opening ${packName}`}
    >
      <button
        className="pack-skip"
        type="button"
        onClick={() => setStage("summary")}
        hidden={stage === "summary"}
      >
        SKIP
      </button>

      {(stage === "sealed" || stage === "tearing") && (
        <div className="pack-stage" style={glow}>
          <button
            type="button"
            className={
              "pack" +
              (featured ? " featured" : "") +
              (stage === "tearing" ? " torn" : "")
            }
            onClick={tear}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={() => setDragStart(null)}
            onPointerLeave={() => setDragStart(null)}
            aria-label={`Tear open ${packName}`}
          >
            <span className="pack-top" aria-hidden="true">
              <span className="pack-tear-line" />
            </span>
            <span className="pack-body" aria-hidden="true">
              <span className="pack-logo">DECKISM</span>
              <span className="pack-name">{packName}</span>
              <span className="pack-count">
                {cards.length} {cards.length === 1 ? "CARD" : "CARDS"}
              </span>
            </span>
            <span className="pack-light" aria-hidden="true" />
          </button>
          <p className="pack-hint" aria-live="polite">
            {stage === "sealed"
              ? "Click the pack, or drag across the top, to tear it open"
              : " "}
          </p>
        </div>
      )}

      {(stage === "dealing" || stage === "reveal") && (
        <div className="pull-stage">
          <ul className={`pull-cards count-${cards.length}`}>
            {cards.map((card, index) => {
              const offset = index - (cards.length - 1) / 2;
              const isRevealed = revealed.has(index);
              const style = {
                "--i": index,
                "--fan-rot": `${cards.length > 1 ? offset * 2.4 : 0}deg`,
                "--fan-y": `${cards.length > 1 ? Math.abs(offset) * Math.abs(offset) * 2.2 : 0}px`,
              } as CSSProperties;
              return (
                <li key={index} className="pull-slot" style={style}>
                  <button
                    type="button"
                    className={
                      `pull-card rarity-${card.rarity}` +
                      (isRevealed ? " flipped" : "") +
                      (isRevealed && card.rarity === "legendary"
                        ? " burst"
                        : "")
                    }
                    onClick={() => reveal(index)}
                    disabled={isRevealed}
                    aria-label={
                      isRevealed
                        ? `${card.name}, ${rarityLabel(card.rarity)}, ${card.duplicate ? "already owned" : "new"}`
                        : `Reveal card ${index + 1}`
                    }
                  >
                    <span className="pull-inner">
                      <span className="pull-back" aria-hidden="true">
                        <span className="pull-back-mark">D</span>
                      </span>
                      <span className="pull-front">
                        {isRevealed && <CardFace card={card} />}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="pull-actions">
            {allRevealed ? (
              <button
                className="gacha-btn primary"
                type="button"
                onClick={() => setStage("summary")}
              >
                CONTINUE
              </button>
            ) : (
              <button
                className="gacha-btn"
                type="button"
                onClick={revealAll}
                disabled={stage !== "reveal"}
              >
                REVEAL ALL
              </button>
            )}
          </div>
        </div>
      )}

      {stage === "summary" && (
        <div className="pull-summary">
          <h2>YOU GOT</h2>
          <p className="pull-summary-count">
            {newCount} new
            {cards.length - newCount > 0
              ? ` · ${cards.length - newCount} already owned`
              : ""}
          </p>
          <ul className="pull-summary-grid">
            {cards.map((card, index) => (
              <li
                key={index}
                className={`pull-summary-item rarity-${card.rarity}`}
              >
                <CardFace card={card} />
              </li>
            ))}
          </ul>
          <div className="pull-actions">
            <button className="gacha-btn" type="button" onClick={onClose}>
              DONE
            </button>
            <button
              className="gacha-btn primary"
              type="button"
              onClick={onOpenAgain}
              disabled={!canOpenAgain}
            >
              OPEN {cards.length} AGAIN
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

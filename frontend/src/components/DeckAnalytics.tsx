import { useId, useMemo, useState } from "react";
import type { DeckEntry } from "../../../shared/src/deck";
import { analyzeDeck, type Bucket } from "../lib/deckAnalytics";
import "./DeckAnalytics.css";
// Bar colors for the color chart, so each bar matches its card color.
const CARD_COLOR_SWATCHES: Record<string, string> = {
  Red: "#e5484d",
  Blue: "#3e8ef7",
  Green: "#30a46c",
  Yellow: "#f5c542",
  Purple: "#9b6cf5",
};
function formatNumber(value: number) {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}
// One chart: a row per bucket with its label, a bar, and "count (percent)".
// Bars are sized against the biggest bucket so small decks are still readable.
function BarChart({
  title,
  buckets,
  unit = "",
  colored = false,
}: {
  title: string;
  buckets: Bucket[];
  unit?: string;
  colored?: boolean;
}) {
  const largest = Math.max(1, ...buckets.map((bucket) => bucket.count));
  return (
    <section className="analytics-chart" aria-label={title}>
      <h3>{title}</h3>
      {buckets.length === 0 ? (
        <p className="analytics-none">No cards with this stat.</p>
      ) : (
        <ul>
          {buckets.map((bucket) => (
            <li
              key={bucket.label}
              aria-label={`${unit}${bucket.label}: ${bucket.count} cards, ${formatNumber(bucket.percent)}%`}
            >
              <span className="analytics-label">
                {unit}
                {bucket.label}
              </span>
              <span className="analytics-track" aria-hidden="true">
                <span
                  className="analytics-bar"
                  style={{
                    width: `${(bucket.count / largest) * 100}%`,
                    ...(colored && CARD_COLOR_SWATCHES[bucket.label]
                      ? { background: CARD_COLOR_SWATCHES[bucket.label] }
                      : {}),
                  }}
                />
              </span>
              <span className="analytics-value" aria-hidden="true">
                {bucket.count} <small>({formatNumber(bucket.percent)}%)</small>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
// Deck analytics: card type, color, energy cost, AP cost and trigger charts,
// plus a few deck-building numbers. Opens and closes with its header button,
// and recalculates whenever the deck's cards change.
export default function DeckAnalytics({
  entries,
  defaultOpen = false,
  open: controlledOpen,
  onOpenChange,
}: {
  entries: DeckEntry[];
  defaultOpen?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void; // tells the page when the panel opens or closes
}) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen);
  const open = controlledOpen ?? uncontrolledOpen;
  const panelId = useId();
  const stats = useMemo(() => analyzeDeck(entries), [entries]);
  return (
    <section className="deck-analytics">
      <button
        type="button"
        className="analytics-toggle"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => {
          const nextOpen = !open;
          if (controlledOpen === undefined) setUncontrolledOpen(nextOpen);
          onOpenChange?.(nextOpen);
        }}
      >
        <span>DECK ANALYTICS</span>
        <span className="analytics-toggle-hint">{open ? "Hide" : "Show"}</span>
      </button>
      {open && (
        <div id={panelId} className="analytics-panel">
          {stats.totalCards === 0 ? (
            <p className="analytics-empty">
              Add cards to this deck to see its analytics.
            </p>
          ) : (
            <>
              {stats.unknownCards > 0 && (
                <p className="analytics-note">
                  {stats.unknownCards} card
                  {stats.unknownCards === 1 ? " isn't" : "s aren't"} recognized
                  and only appear under card types.
                </p>
              )}
              <dl className="analytics-stats">
                <div>
                  <dt>AVG ENERGY COST</dt>
                  <dd>
                    {stats.averageEnergyCost === null
                      ? "—"
                      : formatNumber(stats.averageEnergyCost)}
                  </dd>
                </div>
                <div>
                  <dt>AVG AP COST</dt>
                  <dd>
                    {stats.averageApCost === null
                      ? "—"
                      : formatNumber(stats.averageApCost)}
                  </dd>
                </div>
                <div>
                  <dt>CHARACTER BP</dt>
                  <dd>
                    {stats.bp ? (
                      <>
                        {stats.bp.min}–{stats.bp.max}
                        <small>avg {stats.bp.average}</small>
                      </>
                    ) : (
                      "—"
                    )}
                  </dd>
                </div>
                <div>
                  <dt>ENERGY GENERATORS</dt>
                  <dd>
                    {stats.energyGenerators}
                    {stats.averageEnergyGeneration !== null && (
                      <small>
                        avg +{formatNumber(stats.averageEnergyGeneration)}{" "}
                        energy each
                      </small>
                    )}
                  </dd>
                </div>
              </dl>
              <div className="analytics-charts">
                <BarChart title="Card types" buckets={stats.cardTypes} />
                <BarChart title="Colors" buckets={stats.colors} colored />
                <BarChart
                  title="Energy cost"
                  buckets={stats.energyCosts}
                  unit="Cost "
                />
                <BarChart title="AP cost" buckets={stats.apCosts} unit="AP " />
                <BarChart title="Triggers" buckets={stats.triggers} />
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}

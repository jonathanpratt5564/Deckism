import { Filter, Trash2 } from "lucide-react";
import { useEffect, useId, useMemo, useState } from "react";
import type { CSSProperties, Dispatch, ReactNode, SetStateAction } from "react";
import type { Card } from "../../../shared/src/card";
import {
  cards,
  getCardSeries,
  seriesNames,
} from "../../../shared/src/cards/index";
import CardImage from "./CardImage";
import "./CardBrowser.css";

type FilterOption = {
  value: string;
  text: string;
  color?: string;
};

function getNumberOptions(
  getValue: (card: Card) => number | undefined,
): FilterOption[] {
  const values = cards
    .map(getValue)
    .filter((value): value is number => value !== undefined);

  return [...new Set(values)]
    .sort((a, b) => a - b)
    .map((value) => ({ value: String(value), text: String(value) }));
}

function getStringOptions(
  getValue: (card: Card) => string | null | undefined,
): FilterOption[] {
  const values = cards
    .map(getValue)
    .filter((value): value is string => value != null && value !== "");

  return [...new Set(values)]
    .sort((a, b) => a.localeCompare(b))
    .map((value) => ({ value, text: value }));
}
// Series that have cards, by full name: "JJK" -> "JUJUTSU KAISEN".
export const ALL_SERIES = "ALL";
export const CARD_PAGE_SIZE = 60;
const seriesOptions = [...new Set(cards.map(getCardSeries))]
  .filter((series) => seriesNames[series])
  .map((series) => ({ value: series, text: seriesNames[series] }))
  .sort((a, b) => a.text.localeCompare(b.text));

const typeOptions = getStringOptions((card) => card.type);
const costOptions = getNumberOptions((card) => card.baseEnergyRequired);
const apOptions = getNumberOptions((card) => card.baseAp);
const energyOptions = getNumberOptions((card) => card.baseEnergyGeneration);
const bpOptions = getNumberOptions((card) => card.baseBp);
const rarityOptions = getStringOptions((card) => card.rarity);
const triggerOptions = getStringOptions((card) => card.trigger);

const colorOptions: FilterOption[] = [
  ...getStringOptions((card) => card.color).map((option) => ({
    ...option,
    color: {
      Red: "#e53935",
      Blue: "#1e88e5",
      Green: "#43a047",
      Yellow: "#fdd835",
      Purple: "#8e24aa",
    }[option.value],
  })),
  ...(cards.some((card) => card.color === null)
    ? [{ value: "None", text: "", color: "#777" }]
    : []),
];

function CardBrowser({
  renderCard,
  defaultSeries = "JJK",
}: {
  renderCard?: (card: Card) => ReactNode;
  defaultSeries?: string; // series shown first; ALL_SERIES shows every card
}) {
  const sortId = useId();
  const [series, setSeries] = useState(defaultSeries);
  const [sortBy, setSortBy] = useState<"name" | "cost" | "bp">("cost");
  const [ascending, setAscending] = useState(true);
  const [search, setSearch] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [page, setPage] = useState(1);
  const [showAll, setShowAll] = useState(false);

  const [types, setTypes] = useState<string[]>([]);
  const [costs, setCosts] = useState<string[]>([]);
  const [aps, setAps] = useState<string[]>([]);
  const [energies, setEnergies] = useState<string[]>([]);
  const [bp, setBp] = useState<string[]>([]);
  const [rarities, setRarities] = useState<string[]>([]);
  const [colors, setColors] = useState<string[]>([]);
  const [triggers, setTriggers] = useState<string[]>([]);

  function clearFilters() {
    setTypes([]);
    setCosts([]);
    setAps([]);
    setEnergies([]);
    setBp([]);
    setRarities([]);
    setColors([]);
    setTriggers([]);
  }

  function toggleFilter(
    setter: Dispatch<SetStateAction<string[]>>,
    value: string,
  ) {
    setter((current) =>
      current.includes(value)
        ? current.filter((item) => item !== value)
        : [...current, value],
    );
  }

  const visibleCards = useMemo(() => {
    const query = search.trim().toLowerCase();

    return cards
      .filter((card) => series === ALL_SERIES || getCardSeries(card) === series)
      .filter((card) => {
        if (!query) return true;

        const searchableText = [
          card.id,
          card.name,
          card.abilityText,
          card.triggerText,
          ...(card.traits ?? []),
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();

        return searchableText.includes(query);
      })
      .filter((card) => types.length === 0 || types.includes(card.type))
      .filter(
        (card) =>
          costs.length === 0 ||
          costs.includes(String(card.baseEnergyRequired ?? "")),
      )
      .filter(
        (card) => aps.length === 0 || aps.includes(String(card.baseAp ?? "")),
      )
      .filter(
        (card) =>
          energies.length === 0 ||
          energies.includes(String(card.baseEnergyGeneration ?? "")),
      )
      .filter(
        (card) => bp.length === 0 || bp.includes(String(card.baseBp ?? "")),
      )
      .filter(
        (card) => rarities.length === 0 || rarities.includes(card.rarity ?? ""),
      )
      .filter(
        (card) => colors.length === 0 || colors.includes(card.color ?? "None"),
      )
      .filter(
        (card) =>
          triggers.length === 0 || triggers.includes(card.trigger ?? ""),
      )
      .sort((a, b) => {
        let result: number;

        if (sortBy === "name") {
          result = a.name.localeCompare(b.name);
        } else if (sortBy === "cost") {
          result = (a.baseEnergyRequired ?? 0) - (b.baseEnergyRequired ?? 0);
        } else {
          result = (a.baseBp ?? 0) - (b.baseBp ?? 0);
        }

        return ascending ? result : -result;
      });
  }, [
    series,
    sortBy,
    ascending,
    search,
    types,
    costs,
    aps,
    energies,
    bp,
    rarities,
    colors,
    triggers,
  ]);

  useEffect(() => {
    setPage(1);
    setShowAll(false);
  }, [series, search, types, costs, aps, energies, bp, rarities, colors, triggers]);

  useEffect(() => {
    setPage(1);
  }, [sortBy, ascending]);

  const totalPages = showAll ? 1 : Math.max(1, Math.ceil(visibleCards.length / CARD_PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pagedCards = useMemo(
    () =>
      showAll
        ? visibleCards
        : visibleCards.slice((currentPage - 1) * CARD_PAGE_SIZE, currentPage * CARD_PAGE_SIZE),
    [visibleCards, currentPage, showAll],
  );

  return (
    <div className="card-browser">
      <div className="card-controls">
        <label>
          IP
          <select
            aria-label="Series"
            value={series}
            onChange={(event) => setSeries(event.target.value)}
          >
            <option value={ALL_SERIES}>All series</option>
            {seriesOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.text}
              </option>
            ))}
          </select>
        </label>

        <div className="sort-control">
          <label htmlFor={sortId}>Sort</label>
          <div className="sort-control-box">
            <select
              id={sortId}
              value={sortBy}
              onChange={(event) =>
                setSortBy(event.target.value as "name" | "cost" | "bp")
              }
            >
              <option value="name">Name</option>
              <option value="cost">Cost</option>
              <option value="bp">BP</option>
            </select>

            <button
              type="button"
              aria-label={ascending ? "Ascending sort" : "Descending sort"}
              onClick={() => setAscending((value) => !value)}
            >
              {ascending ? "↑" : "↓"}
            </button>
          </div>
        </div>

        <label className="control-label">
          <span>Search</span>
          <input
            type="search"
            aria-label="Search cards"
            placeholder="Search cards..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>

        <fieldset className="filter-group">
          <legend>Filters</legend>
          <button
            type="button"
            className="icon-button"
            aria-label={showFilters ? "Hide filters" : "Show filters"}
            aria-expanded={showFilters}
            onClick={() => setShowFilters((visible) => !visible)}
          >
            <Filter size={20} />
          </button>
        </fieldset>
      </div>

      {showFilters && (
        <div className="filter-panel">
          <FilterPills
            label="Type"
            selected={types}
            onChange={(value) => toggleFilter(setTypes, value)}
            options={typeOptions}
          />

          <FilterPills
            label="Cost"
            className="number-filter"
            selected={costs}
            onChange={(value) => toggleFilter(setCosts, value)}
            options={costOptions}
          />

          <FilterPills
            label="AP"
            className="number-filter"
            selected={aps}
            onChange={(value) => toggleFilter(setAps, value)}
            options={apOptions}
          />

          <FilterPills
            label="Energy"
            className="number-filter"
            selected={energies}
            onChange={(value) => toggleFilter(setEnergies, value)}
            options={energyOptions}
          />

          <FilterPills
            label="BP"
            className="number-filter"
            selected={bp}
            onChange={(value) => toggleFilter(setBp, value)}
            options={bpOptions}
          />

          <FilterPills
            label="Rarity"
            selected={rarities}
            onChange={(value) => toggleFilter(setRarities, value)}
            options={rarityOptions}
          />

          <FilterPills
            label="Color"
            selected={colors}
            onChange={(value) => toggleFilter(setColors, value)}
            options={colorOptions}
          />

          <FilterPills
            label="Trigger"
            selected={triggers}
            onChange={(value) => toggleFilter(setTriggers, value)}
            options={triggerOptions.map((option) => ({
              ...option,
              text: option.text.charAt(0).toUpperCase() + option.text.slice(1),
            }))}
          />

          <fieldset className="filter-group">
            <legend>Clear</legend>
            <button
              type="button"
              className="icon-button"
              aria-label="Clear all filters"
              onClick={clearFilters}
            >
              <Trash2 size={20} />
            </button>
          </fieldset>
        </div>
      )}

      <ul className="cards-grid" aria-label="Card catalog">
        {pagedCards.map((card) => (
          <li key={card.id}>
            {renderCard ? (
              renderCard(card)
            ) : (
              <div className="browser-card">
                <CardImage card={card} />
                {card.implemented === false && (
                  <span
                    className="card-not-playable-tag"
                    title="This card's abilities aren't programmed yet, so decks with it can't be played."
                  >
                    Not playable yet
                  </span>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
      {totalPages > 1 && (
        <nav className="card-browser-pagination" aria-label="Card pages">
          <button
            type="button"
            disabled={currentPage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            Previous
          </button>
          <span>
            Page {currentPage} of {totalPages} ({visibleCards.length.toLocaleString()} cards)
          </span>
          <button
            type="button"
            disabled={currentPage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
          >
            Next
          </button>
          <button
            type="button"
            onClick={() => setShowAll(true)}
          >
            Show all
          </button>
        </nav>
      )}
      {visibleCards.length === 0 && (
        <p className="card-browser-empty">No matching cards.</p>
      )}
    </div>
  );
}

function FilterPills({
  label,
  options,
  selected,
  onChange,
  className = "",
}: {
  label: string;
  options: FilterOption[];
  selected: string[];
  onChange: (value: string) => void;
  className?: string;
}) {
  return (
    <fieldset className={`filter-group ${className}`}>
      <legend>{label}</legend>
      <div className="filter-pills">
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            className={`filter-pill ${option.color ? "color-pill" : ""}`}
            style={
              { "--pill-color": option.color ?? "var(--bg-1)" } as CSSProperties
            }
            aria-pressed={selected.includes(option.value)}
            aria-label={option.text || option.value}
            title={option.text || option.value}
            onClick={() => onChange(option.value)}
          >
            {option.text}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export default CardBrowser;

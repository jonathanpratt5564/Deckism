import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { fetchPointsBalance } from "../lib/points";
import {
  COSMETIC_TABS,
  RARITIES,
  SHOP_SORT_OPTIONS,
  fetchShopCosmetics,
  filterCosmetics,
  purchaseCosmetic,
  rarityLabel,
  sortCosmetics,
  typeLabel,
  type CosmeticType,
  type Rarity,
  type ShopCosmetic,
  type ShopSortOption,
} from "../lib/cosmetics";
import Pagination from "../components/Pagination";
import "../components/CosmeticInventory.css";
import "./Store.css";

type StoreTab = CosmeticType | "all";
type AvailabilityFilter = "all" | "unowned" | "affordable";
export const SHOP_PAGE_SIZE = 24;

function Store() {
  const navigate = useNavigate();
  const [pointsBalance, setPointsBalance] = useState<number | null>(null);
  const [items, setItems] = useState<ShopCosmetic[] | null>(null);
  const [selected, setSelected] = useState<ShopCosmetic | null>(null);
  const [tab, setTab] = useState<StoreTab>("all");
  const [search, setSearch] = useState("");
  const [rarity, setRarity] = useState<Rarity | "all">("all");
  const [sort, setSort] = useState<ShopSortOption>("rarity-desc");
  const [availability, setAvailability] = useState<AvailabilityFilter>("all");
  const [page, setPage] = useState(1);
  const [showAll, setShowAll] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [busy, setBusy] = useState(false);

  async function refresh() {
    const [balance, cosmetics] = await Promise.all([fetchPointsBalance(), fetchShopCosmetics()]);
    setPointsBalance(balance);
    setItems(cosmetics);
  }

  useEffect(() => {
    let current = true;
    Promise.all([fetchPointsBalance(), fetchShopCosmetics()])
      .then(([balance, cosmetics]) => {
        if (current) { setPointsBalance(balance); setItems(cosmetics); }
      })
      .catch((loadError: unknown) => {
        if (current) setError(loadError instanceof Error ? loadError.message : "Could not load the shop.");
      });
    return () => { current = false; };
  }, []);

  async function buy(item: ShopCosmetic) {
    setBusy(true);
    setError("");
    setFeedback("");
    try {
      setPointsBalance(await purchaseCosmetic(item.id));
      await refresh();
      setSelected((current) => current?.id === item.id ? { ...item, owned: true } : current);
      setFeedback(`Purchased ${item.name}.`);
    } catch (purchaseError) {
      setError(purchaseError instanceof Error ? purchaseError.message : "Could not purchase item.");
      try { await refresh(); } catch { /* Keep the current shop visible. */ }
    } finally { setBusy(false); }
  }

  const countFor = (target: StoreTab) =>
    items?.filter((item) => target === "all" || item.type === target).length ?? 0;

  const visibleItems = useMemo(() => {
    if (!items) return [];
    const matched = filterCosmetics(items, { type: tab, rarity, query: search }).filter((item) => {
      if (availability === "unowned") return !item.owned;
      if (availability === "affordable") return !item.owned && pointsBalance !== null && item.price <= pointsBalance;
      return true;
    });
    return sortCosmetics(matched, sort);
  }, [items, tab, rarity, search, availability, pointsBalance, sort]);

  useEffect(() => {
    setPage(1);
  }, [tab, rarity, search, availability, sort]);

  const totalPages = showAll ? 1 : Math.max(1, Math.ceil(visibleItems.length / SHOP_PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pagedItems = useMemo(
    () =>
      showAll
        ? visibleItems
        : visibleItems.slice((currentPage - 1) * SHOP_PAGE_SIZE, currentPage * SHOP_PAGE_SIZE),
    [visibleItems, currentPage, showAll],
  );

  const activeSelection = useMemo(() => {
    if (!selected) return null;
    return items?.find((item) => item.id === selected.id) ?? selected;
  }, [items, selected]);

  const hasFilters = tab !== "all" || search !== "" || rarity !== "all" || availability !== "all";
  function resetFilters() {
    setTab("all");
    setSearch("");
    setRarity("all");
    setAvailability("all");
  }

  return (
    <main className="store-screen">
      <button className="store-home-button" type="button" onClick={() => navigate("/")}>← Home</button>
      <h1>STORE</h1>
      <div className="store-topbar">
        <div className="store-points" aria-label={`Current schmeckles balance: ${pointsBalance ?? "loading"}`}>
          <span className="points-coin" aria-hidden="true">S</span>
          <span>{pointsBalance?.toLocaleString() ?? "—"}</span>
          <span className="store-points-label">SCHMECKLES</span>
        </div>
        <button className="store-gacha-button" type="button" onClick={() => navigate("/gacha")}>GACHA</button>
        <button className="store-nav-button" type="button" onClick={() => navigate("/inventory")}>INVENTORY</button>
      </div>

      {error && <p className="store-error" role="alert">{error}</p>}
      {feedback && <p className="store-feedback" role="status">{feedback}</p>}
      {items === null && !error && <p className="store-note">Loading cosmetics...</p>}
      {items?.length === 0 && <p className="store-note">No cosmetics are for sale right now.</p>}

      {items && items.length > 0 && (
        <>
          <div className="inv-tabs store-tabs" role="tablist" aria-label="Store categories">
            <button
              type="button"
              role="tab"
              aria-selected={tab === "all"}
              className={"inv-tab" + (tab === "all" ? " active" : "")}
              onClick={() => setTab("all")}
            >
              All
              <span className="inv-count">{countFor("all")}</span>
            </button>
            {COSMETIC_TABS.map((entry) => (
              <button
                key={entry.type}
                type="button"
                role="tab"
                aria-selected={tab === entry.type}
                className={"inv-tab" + (tab === entry.type ? " active" : "")}
                onClick={() => setTab(entry.type)}
              >
                {entry.label}
                <span className="inv-count">{countFor(entry.type)}</span>
              </button>
            ))}
          </div>

          <div className="inv-controls store-controls">
            <label className="store-search-field">
              SEARCH
              <input
                type="search"
                aria-label="Search store"
                placeholder="Search cosmetics..."
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </label>
            <label>
              SORT
              <select aria-label="Sort store" value={sort} onChange={(event) => setSort(event.target.value as ShopSortOption)}>
                {SHOP_SORT_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </label>
            <label>
              RARITY
              <select aria-label="Filter by rarity" value={rarity} onChange={(event) => setRarity(event.target.value as Rarity | "all")}>
                <option value="all">All rarities</option>
                {RARITIES.map((value) => (
                  <option key={value} value={value}>{rarityLabel(value)}</option>
                ))}
              </select>
            </label>
            <label>
              SHOW
              <select aria-label="Availability" value={availability} onChange={(event) => setAvailability(event.target.value as AvailabilityFilter)}>
                <option value="all">All items</option>
                <option value="unowned">Unowned only</option>
                <option value="affordable">Affordable only</option>
              </select>
            </label>
            {hasFilters && (
              <button type="button" className="store-reset-button" onClick={resetFilters}>
                Reset filters
              </button>
            )}
          </div>

          <section className="store-layout" aria-label="Cosmetics for sale">
            {visibleItems.length === 0 ? (
              <div className="store-empty">
                <p className="store-note">No cosmetics match those filters.</p>
                {hasFilters && (
                  <button type="button" onClick={resetFilters}>Reset filters</button>
                )}
              </div>
            ) : (
              <div className="store-catalog">
                <ul className="store-items">
                  {pagedItems.map((item) => {
                    const unaffordable = !item.owned && pointsBalance !== null && pointsBalance < item.price;
                    const status = item.owned ? "Owned" : unaffordable ? "Unaffordable" : "";
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          className={`store-item rarity-${item.rarity}${status ? " is-unavailable" : ""}${activeSelection?.id === item.id ? " selected" : ""}`}
                          onClick={() => { setSelected(item); setFeedback(""); }}
                          aria-pressed={activeSelection?.id === item.id}
                        >
                          <span className="store-item-art">
                            {item.imageUrl ? <img src={item.imageUrl} alt="" loading="lazy" /> : <span>{item.name.charAt(0)}</span>}
                            {item.rarity === "legendary" && <span className="foil" aria-hidden="true" />}
                          </span>
                          <span className="store-item-name">{item.name}</span>
                          <span className="store-item-meta">{rarityLabel(item.rarity)} · {typeLabel(item.type)}</span>
                          <span className="store-item-price">{item.price.toLocaleString()} S</span>
                          {status && <span className="store-item-status">{status}</span>}
                        </button>
                      </li>
                    );
                  })}
                </ul>
                <Pagination
                  currentPage={currentPage}
                  totalPages={totalPages}
                  totalItems={visibleItems.length}
                  ariaLabel="Store pages"
                  onPageChange={setPage}
                  onShowAll={() => setShowAll(true)}
                />
              </div>
            )}
            <aside className="store-preview" aria-label="Item preview">
              {activeSelection ? <>
                <h2>{activeSelection.name}</h2>
                <div className={`store-preview-art rarity-${activeSelection.rarity}`}>
                  {activeSelection.imageUrl ? <img src={activeSelection.imageUrl} alt={activeSelection.name} /> : <div className="store-preview-fallback">{activeSelection.name.charAt(0)}</div>}
                  {activeSelection.rarity === "legendary" && <span className="foil" aria-hidden="true" />}
                </div>
                <p>{rarityLabel(activeSelection.rarity)} · {typeLabel(activeSelection.type)}</p>
                <p className="store-preview-price">{activeSelection.price.toLocaleString()} Schmeckles</p>
                {activeSelection.owned ? <span className="store-item-status">Owned</span> : (
                  <button className="store-buy-button" type="button" disabled={busy || pointsBalance === null || pointsBalance < activeSelection.price} onClick={() => void buy(activeSelection)}>
                    {pointsBalance !== null && pointsBalance < activeSelection.price ? "Unaffordable" : busy ? "PURCHASING…" : "PURCHASE"}
                  </button>
                )}
              </> : <p>Select an item to preview it.</p>}
            </aside>
          </section>
        </>
      )}
    </main>
  );
}

export default Store;

import { useEffect, useMemo, useState } from "react";
import {
  COSMETIC_TABS,
  RARITIES,
  SORT_OPTIONS,
  equipCosmetic,
  fetchInventory,
  rarityLabel,
  sortCosmetics,
  type Cosmetic,
  type CosmeticType,
  type Inventory,
  type Rarity,
  type SortOption,
} from "../lib/cosmetics";
import Pagination from "./Pagination";
import "./CosmeticInventory.css";

export const INVENTORY_PAGE_SIZE = 24;

// Picture, or the first letter of the name if the image is missing.
function CosmeticImage({ item }: { item: Cosmetic }) {
  const [broken, setBroken] = useState(false);
  if (!item.imageUrl || broken)
    return (
      <span className="inv-fallback" aria-hidden="true">
        {item.name.charAt(0)}
      </span>
    );
  return (
    <img
      src={item.imageUrl}
      alt=""
      loading="lazy"
      onError={() => setBroken(true)}
    />
  );
}

// All of the player's cosmetics, split into tabs by type, with sorting, a rarity filter,
// and an Equip button. `onEquipped` lets the profile page update its avatar/banner right away.
export default function CosmeticInventory({
  tab,
  onTabChange,
  onEquipped,
}: {
  tab: CosmeticType;
  onTabChange: (type: CosmeticType) => void;
  onEquipped?: (type: CosmeticType, item: Cosmetic | null) => void;
}) {
  const [inventory, setInventory] = useState<Inventory | null>(null);
  const [loadError, setLoadError] = useState("");
  const [sort, setSort] = useState<SortOption>("rarity-desc");
  const [rarity, setRarity] = useState<Rarity | "all">("all");
  const [page, setPage] = useState(1);
  const [showAll, setShowAll] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [equipError, setEquipError] = useState("");

  useEffect(() => {
    let isCurrent = true;
    fetchInventory()
      .then((data) => {
        if (isCurrent) setInventory(data);
      })
      .catch((error: unknown) => {
        if (isCurrent)
          setLoadError(
            error instanceof Error
              ? error.message
              : "Could not load cosmetics.",
          );
      });
    return () => {
      isCurrent = false;
    };
  }, []);

  const shown = useMemo(() => {
    const items = (inventory?.items ?? []).filter(
      (item) =>
        item.type === tab && (rarity === "all" || item.rarity === rarity),
    );
    return sortCosmetics(items, sort);
  }, [inventory, tab, sort, rarity]);

  useEffect(() => {
    setPage(1);
  }, [tab, sort, rarity]);

  const totalPages = showAll
    ? 1
    : Math.max(1, Math.ceil(shown.length / INVENTORY_PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pagedShown = useMemo(
    () =>
      showAll
        ? shown
        : shown.slice(
            (currentPage - 1) * INVENTORY_PAGE_SIZE,
            currentPage * INVENTORY_PAGE_SIZE,
          ),
    [shown, currentPage, showAll],
  );

  async function toggleEquip(item: Cosmetic) {
    if (!inventory) return;
    const isEquipped = inventory.equipped[item.type] === item.id;
    const nextId = isEquipped ? null : item.id;
    setBusyId(item.id);
    setEquipError("");
    try {
      await equipCosmetic(item.type, nextId);
      setInventory({
        ...inventory,
        equipped: { ...inventory.equipped, [item.type]: nextId },
      });
      onEquipped?.(item.type, isEquipped ? null : item);
    } catch (error) {
      setEquipError(
        error instanceof Error ? error.message : "Could not equip that.",
      );
    } finally {
      setBusyId(null);
    }
  }

  const countFor = (type: CosmeticType) =>
    inventory?.items.filter((item) => item.type === type).length ?? 0;
  const tabLabel =
    COSMETIC_TABS.find((entry) => entry.type === tab)?.label ?? "";

  return (
    <section className="inventory" aria-labelledby="cosmetics-title">
      <h2 id="cosmetics-title" className="inventory-title">COSMETICS</h2>

      <div className="inv-tabs" role="tablist" aria-label="Cosmetic types">
        {COSMETIC_TABS.map((entry) => (
          <button
            key={entry.type}
            type="button"
            role="tab"
            id={`inv-tab-${entry.type}`}
            aria-selected={tab === entry.type}
            aria-controls="inv-panel"
            className={"inv-tab" + (tab === entry.type ? " active" : "")}
            onClick={() => onTabChange(entry.type)}
          >
            {entry.label}
            <span className="inv-count">{countFor(entry.type)}</span>
          </button>
        ))}
      </div>

      <div className="inv-controls">
        <label>
          SORT
          <select
            value={sort}
            onChange={(event) => setSort(event.target.value as SortOption)}
          >
            {SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          RARITY
          <select
            value={rarity}
            onChange={(event) =>
              setRarity(event.target.value as Rarity | "all")
            }
          >
            <option value="all">All rarities</option>
            {RARITIES.map((value) => (
              <option key={value} value={value}>
                {rarityLabel(value)}
              </option>
            ))}
          </select>
        </label>
      </div>

      {equipError && (
        <p className="inv-note inv-error" role="alert">
          {equipError}
        </p>
      )}

      <div id="inv-panel" role="tabpanel" aria-labelledby={`inv-tab-${tab}`}>
        {loadError ? (
          <p className="inv-note inv-error" role="alert">
            {loadError}
          </p>
        ) : !inventory ? (
          <p className="inv-note">Loading cosmetics...</p>
        ) : shown.length === 0 ? (
          <p className="inv-note">
            {countFor(tab) === 0
              ? `You don't have any ${tabLabel.toLowerCase()} yet. Try the gacha in the Store!`
              : "Nothing matches that rarity."}
          </p>
        ) : (
          <>
            <ul className={`inv-grid inv-${tab}`}>
              {pagedShown.map((item) => {
                const isEquipped = inventory.equipped[item.type] === item.id;
                return (
                  <li
                    key={item.id}
                    className={
                      `inv-item rarity-${item.rarity}` +
                      (isEquipped ? " equipped" : "")
                    }
                  >
                    <div className="inv-art">
                      <CosmeticImage item={item} />
                      {/* Legendaries shimmer; GIF/WebP pictures also play their animation. */}
                      {item.rarity === "legendary" && (
                        <span className="foil" aria-hidden="true" />
                      )}
                      {isEquipped && (
                        <span className="inv-equipped-tag">EQUIPPED</span>
                      )}
                    </div>
                    <div className="inv-info">
                      <span className="inv-name">{item.name}</span>
                      <span className="inv-rarity">
                        {rarityLabel(item.rarity)}
                      </span>
                    </div>
                    <button
                      type="button"
                      className={"inv-equip" + (isEquipped ? " on" : "")}
                      disabled={busyId !== null}
                      aria-label={`${isEquipped ? "Unequip" : "Equip"} ${item.name}`}
                      onClick={() => void toggleEquip(item)}
                    >
                      {busyId === item.id
                        ? "..."
                        : isEquipped
                          ? "UNEQUIP"
                          : "EQUIP"}
                    </button>
                  </li>
                );
              })}
            </ul>
            <Pagination
              currentPage={currentPage}
              totalPages={totalPages}
              totalItems={shown.length}
              ariaLabel="Inventory pages"
              onPageChange={setPage}
              onShowAll={() => setShowAll(true)}
            />
          </>
        )}
      </div>
    </section>
  );
}

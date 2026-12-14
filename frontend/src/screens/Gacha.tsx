import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import PackOpening from "../components/PackOpening";
import {
  COSMETIC_TABS,
  RARITIES,
  filterCosmetics,
  rarityLabel,
  typeLabel,
  type CosmeticType,
  type Rarity,
} from "../lib/cosmetics";
import {
  fetchPacks,
  openPack,
  percent,
  timeLeft,
  type GachaPack,
  type PackItem,
  type PulledCard,
} from "../lib/gacha";
import { fetchPointsBalance } from "../lib/points";
import "../components/CosmeticInventory.css"; // rarity colors & foil
import "./Gacha.css";

function ItemTile({
  item,
  large = false,
}: {
  item: PackItem;
  large?: boolean;
}) {
  const [broken, setBroken] = useState(false);
  return (
    <li
      className={`gacha-item rarity-${item.rarity}` + (large ? " large" : "")}
      title={`${item.name} (${rarityLabel(item.rarity)})`}
    >
      <div className="gacha-item-art">
        {item.imageUrl && !broken ? (
          <img
            src={item.imageUrl}
            alt=""
            loading="lazy"
            onError={() => setBroken(true)}
          />
        ) : (
          <span className="gacha-item-fallback" aria-hidden="true">
            {item.name.charAt(0)}
          </span>
        )}
        {item.rarity === "legendary" && (
          <span className="foil" aria-hidden="true" />
        )}
        {item.isFeatured && <span className="gacha-rate-up">RATE UP</span>}
        {item.gachaOnly && <span className="gacha-only-tag">GACHA ONLY</span>}
      </div>
      <span className="gacha-item-name">{item.name}</span>
      <span className="gacha-item-meta">
        <span className="gacha-item-rarity">{rarityLabel(item.rarity)}</span> ·{" "}
        {typeLabel(item.type)}
      </span>
    </li>
  );
}

// The gacha: pick a pack, see what's in it and your pity, and open 1 or 10 cards.
// `openingSpeed` is passed to the pack animation (tests use 0 to skip waiting).
export default function Gacha({ openingSpeed = 1 }: { openingSpeed?: number }) {
  const navigate = useNavigate();
  const [packs, setPacks] = useState<GachaPack[] | null>(null);
  const [pointsBalance, setPointsBalance] = useState<number | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [prizeSearch, setPrizeSearch] = useState("");
  const [prizeType, setPrizeType] = useState<CosmeticType | "all">("all");
  const [prizeRarity, setPrizeRarity] = useState<Rarity | "all">("all");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  // `pull` counts openings so "Open again" always restarts the animation.
  const [opening, setOpening] = useState<{
    pull: number;
    pack: GachaPack;
    count: number;
    cards: PulledCard[];
  } | null>(null);

  useEffect(() => {
    let isCurrent = true;
    Promise.all([
      fetchPacks(),
      fetchPointsBalance().catch(() => null),
    ])
      .then(([list, balance]) => {
        if (isCurrent) {
          setPacks(list);
          setPointsBalance(balance);
        }
      })
      .catch((loadError: unknown) => {
        if (isCurrent)
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Could not load the gacha.",
          );
      });
    return () => {
      isCurrent = false;
    };
  }, []);

  const pack =
    packs?.find((entry) => entry.id === selectedId) ?? packs?.[0] ?? null;

  async function open(target: GachaPack, count: number) {
    setBusy(true);
    setError("");
    try {
      const result = await openPack(target.id, count);
      // Update this pack's pity right away so the bar is correct when the animation closes.
      setPacks(
        (current) =>
          current?.map((entry) =>
            entry.id === target.id ? { ...entry, pity: result.pity } : entry,
          ) ?? current,
      );
      setOpening((current) => ({
        pull: (current?.pull ?? 0) + 1,
        pack: target,
        count,
        cards: result.cards,
      }));
      fetchPointsBalance()
        .then((balance) => setPointsBalance(balance))
        .catch(() => {});
    } catch (openError) {
      setOpening(null);
      setError(
        openError instanceof Error
          ? openError.message
          : "Could not open the pack.",
      );
    } finally {
      setBusy(false);
    }
  }

  const featuredItems = pack?.items.filter((item) => item.isFeatured) ?? [];
  const filteredPrizes = useMemo(() => {
    if (!pack) return [];
    return filterCosmetics(pack.items, {
      type: prizeType,
      rarity: prizeRarity,
      query: prizeSearch,
    });
  }, [pack, prizeType, prizeRarity, prizeSearch]);
  const pityLeft = pack ? pack.pity.limit - pack.pity.count : 0;

  return (
    <main className="gacha">
      <button className="back-link" type="button" onClick={() => navigate("/")}>
        ← Home
      </button>
      <header className="gacha-header">
        <h1>GACHA</h1>
        <div className="gacha-topbar">
          <div
            className="gacha-points"
            aria-label={`Current schmeckles balance: ${pointsBalance ?? "loading"}`}
          >
            <span className="points-coin" aria-hidden="true">S</span>
            <span>{pointsBalance?.toLocaleString() ?? "—"}</span>
            <span className="gacha-points-label">SCHMECKLES</span>
          </div>
          <button
            className="gacha-btn gacha-nav-btn"
            type="button"
            onClick={() => navigate("/store")}
          >
            STORE
          </button>
          <button
            className="gacha-btn gacha-nav-btn"
            type="button"
            onClick={() => navigate("/inventory")}
          >
            INVENTORY
          </button>
        </div>
      </header>

      {error && (
        <p className="gacha-error" role="alert">
          {error}
        </p>
      )}

      {packs === null && !error && (
        <p className="gacha-note">Loading packs...</p>
      )}
      {packs?.length === 0 && (
        <p className="gacha-note">
          No packs are open right now. Check back soon!
        </p>
      )}

      {packs && packs.length > 0 && pack && (
        <>
          <div className="gacha-packs" role="tablist" aria-label="Packs">
            {packs.map((entry) => (
              <button
                key={entry.id}
                type="button"
                role="tab"
                aria-selected={entry.id === pack.id}
                className={
                  `gacha-pack-tab ${entry.kind}` +
                  (entry.id === pack.id ? " active" : "")
                }
                onClick={() => setSelectedId(entry.id)}
              >
                <span className="gacha-pack-kind">
                  {entry.kind === "featured" ? "FEATURED" : "STANDARD"}
                </span>
                <span className="gacha-pack-name">{entry.name}</span>
                <span className="gacha-pack-time">
                  {timeLeft(entry.endsAt) ?? "Always available"}
                </span>
              </button>
            ))}
          </div>

          <section
            className={`gacha-pack ${pack.kind}`}
            aria-label={pack.name}
            role="tabpanel"
          >
            <div className="gacha-pack-hero">
              <div className="gacha-pack-text">
                <span className="gacha-pack-kind">
                  {pack.kind === "featured" ? "FEATURED PACK" : "STANDARD PACK"}
                </span>
                <h2>{pack.name}</h2>
                {pack.description && <p>{pack.description}</p>}
                {pack.kind === "featured" && pack.endsAt && (
                  <p className="gacha-ends">{timeLeft(pack.endsAt)}</p>
                )}
              </div>

              {featuredItems.length > 0 && (
                <ul className="gacha-featured" aria-label="Featured items">
                  {featuredItems.map((item) => (
                    <ItemTile key={item.id} item={item} large />
                  ))}
                </ul>
              )}
            </div>

            <div className="gacha-pity" aria-label="Pity">
              <div className="gacha-pity-text">
                <span>
                  {pityLeft <= 1
                    ? "Your next card is a guaranteed legendary!"
                    : `Guaranteed legendary within ${pityLeft} cards`}
                </span>
                <span className="gacha-pity-count">
                  {pack.pity.count} / {pack.pity.limit}
                </span>
              </div>
              <div
                className="gacha-pity-bar"
                role="progressbar"
                aria-label="Cards since your last legendary"
                aria-valuemin={0}
                aria-valuemax={pack.pity.limit}
                aria-valuenow={pack.pity.count}
              >
                <span
                  style={{
                    width: `${(pack.pity.count / pack.pity.limit) * 100}%`,
                  }}
                />
              </div>
              {pack.kind === "featured" && pack.pity.guaranteedFeatured && (
                <p className="gacha-guarantee">
                  Your next legendary here is guaranteed to be a featured item.
                </p>
              )}
            </div>

            <div className="gacha-open">
              {pack.pullSizes.map((count) => {
                const totalCost = pack.cost * count;
                const unaffordable =
                  pointsBalance !== null && totalCost > 0 && pointsBalance < totalCost;
                return (
                  <button
                    key={count}
                    type="button"
                    className={"gacha-btn" + (count === 10 ? " primary" : "")}
                    disabled={busy || unaffordable}
                    onClick={() => void open(pack, count)}
                  >
                    OPEN {count}{" "}
                    <span className="gacha-cost">
                      {totalCost > 0
                        ? `${totalCost.toLocaleString()} S${unaffordable ? " · Not enough" : ""}`
                        : "FREE"}
                    </span>
                  </button>
                );
              })}
            </div>

            <details className="gacha-rates">
              <summary>Rates and rules</summary>
              <ul className="gacha-rate-list">
                {RARITIES.filter(
                  (rarity) => pack.odds[rarity] !== undefined,
                ).map((rarity) => (
                  <li key={rarity} className={`rarity-${rarity}`}>
                    <span className="gacha-item-rarity">
                      {rarityLabel(rarity)}
                    </span>
                    <span>{percent(pack.odds[rarity] ?? 0)} per card</span>
                  </li>
                ))}
              </ul>
              <ul className="gacha-rules">
                <li>
                  Pity: if you open {pack.pity.limit - 1} cards in a row without
                  a legendary, the {pack.pity.limit}th is guaranteed legendary.
                  This pack has its own counter.
                </li>
                <li>Every 10-card pull has at least one rare or better.</li>
                {pack.featuredRate !== null && (
                  <li>
                    When you get a legendary here, there's a{" "}
                    {percent(pack.featuredRate)} chance it's a featured item. If
                    it isn't, your next legendary here is guaranteed to be
                    featured.
                  </li>
                )}
                <li>
                  Cosmetics you already own are marked "Owned" and aren't added
                  again.
                </li>
              </ul>
            </details>

            <section className="gacha-contents" aria-label="Possible prizes">
              <div className="gacha-contents-header">
                <h3>POSSIBLE PRIZES</h3>
                <div className="inv-controls gacha-prize-controls">
                  <label className="gacha-search-field">
                    SEARCH
                    <input
                      type="search"
                      aria-label="Search prizes"
                      placeholder="Search prizes..."
                      value={prizeSearch}
                      onChange={(event) => setPrizeSearch(event.target.value)}
                    />
                  </label>
                  <label>
                    TYPE
                    <select
                      aria-label="Filter prizes by type"
                      value={prizeType}
                      onChange={(event) =>
                        setPrizeType(event.target.value as CosmeticType | "all")
                      }
                    >
                      <option value="all">All types</option>
                      {COSMETIC_TABS.map((entry) => (
                        <option key={entry.type} value={entry.type}>
                          {entry.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    RARITY
                    <select
                      aria-label="Filter prizes by rarity"
                      value={prizeRarity}
                      onChange={(event) =>
                        setPrizeRarity(event.target.value as Rarity | "all")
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
              </div>

              {filteredPrizes.length === 0 ? (
                <p className="gacha-note">No prizes match those filters.</p>
              ) : (
                RARITIES.slice()
                  .reverse()
                  .filter((rarity) =>
                    filteredPrizes.some((item) => item.rarity === rarity),
                  )
                  .map((rarity) => (
                    <div key={rarity} className={`gacha-tier rarity-${rarity}`}>
                      <h4>
                        <span className="gacha-item-rarity">
                          {rarityLabel(rarity)}
                        </span>
                        <span className="gacha-tier-odds">
                          {percent(pack.odds[rarity] ?? 0)}
                        </span>
                      </h4>
                      <ul className="gacha-items">
                        {filteredPrizes
                          .filter((item) => item.rarity === rarity)
                          .map((item) => (
                            <ItemTile key={item.id} item={item} />
                          ))}
                      </ul>
                    </div>
                  ))
              )}
            </section>
          </section>
        </>
      )}

      {opening && (
        <PackOpening
          key={opening.pull}
          packName={opening.pack.name}
          featured={opening.pack.kind === "featured"}
          cards={opening.cards}
          speed={openingSpeed}
          canOpenAgain={
            !busy &&
            (pointsBalance === null ||
              opening.pack.cost * opening.count === 0 ||
              pointsBalance >= opening.pack.cost * opening.count)
          }
          onClose={() => setOpening(null)}
          onOpenAgain={() => void open(opening.pack, opening.count)}
        />
      )}
    </main>
  );
}

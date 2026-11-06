import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { fetchPointsBalance } from "../lib/points";
import { fetchShopCosmetics, purchaseCosmetic, rarityLabel, typeLabel, type ShopCosmetic } from "../lib/cosmetics";
import "../components/CosmeticInventory.css";
import "./Store.css";

function Store() {
  const navigate = useNavigate();
  const [pointsBalance, setPointsBalance] = useState<number | null>(null);
  const [items, setItems] = useState<ShopCosmetic[] | null>(null);
  const [selected, setSelected] = useState<ShopCosmetic | null>(null);
  const [error, setError] = useState("");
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
    try {
      setPointsBalance(await purchaseCosmetic(item.id));
      await refresh();
      setSelected((current) => current?.id === item.id ? { ...item, owned: true } : current);
    } catch (purchaseError) {
      setError(purchaseError instanceof Error ? purchaseError.message : "Could not purchase item.");
      try { await refresh(); } catch { /* Keep the current shop visible. */ }
    } finally { setBusy(false); }
  }

  return (
    <main className="store-screen">
      <h1>COSMETIC SHOP</h1>
      <div className="store-topbar">
        <div className="store-points" aria-label={`Current schmeckles balance: ${pointsBalance ?? "loading"}`}>
          <span className="points-coin" aria-hidden="true">S</span>
          <span>{pointsBalance?.toLocaleString() ?? "—"}</span>
          <span className="store-points-label">SCHMECKLES</span>
        </div>
        <button className="store-gacha-button" type="button" onClick={() => navigate("/gacha")}>GACHA</button>
      </div>
      {error && <p className="store-error" role="alert">{error}</p>}
      {items === null && !error && <p className="store-note">Loading cosmetics...</p>}
      {items?.length === 0 && <p className="store-note">No cosmetics are for sale right now.</p>}
      {items && items.length > 0 && (
        <section className="store-layout" aria-label="Cosmetics for sale">
          <ul className="store-items">
            {items.map((item) => {
              const unaffordable = pointsBalance !== null && pointsBalance < item.price;
              const status = item.owned ? "Owned" : unaffordable ? "Unaffordable" : "";
              return (
                <li key={item.id}>
                  <button type="button" className={`store-item rarity-${item.rarity}${status ? " is-unavailable" : ""}${selected?.id === item.id ? " selected" : ""}`} onClick={() => setSelected(item)} aria-pressed={selected?.id === item.id}>
                    <span className="store-item-art">{item.imageUrl ? <img src={item.imageUrl} alt="" loading="lazy" /> : <span>{item.name.charAt(0)}</span>}</span>
                    <span className="store-item-name">{item.name}</span>
                    <span className="store-item-meta">{rarityLabel(item.rarity)} · {typeLabel(item.type)}</span>
                    <span className="store-item-price">{item.price.toLocaleString()} S</span>
                    {status && <span className="store-item-status">{status}</span>}
                  </button>
                </li>
              );
            })}
          </ul>
          <aside className="store-preview" aria-label="Item preview">
            {selected ? <>
              <h2>{selected.name}</h2>
              {selected.imageUrl ? <img src={selected.imageUrl} alt={selected.name} /> : <div className="store-preview-fallback">{selected.name.charAt(0)}</div>}
              <p>{rarityLabel(selected.rarity)} · {typeLabel(selected.type)}</p>
              <p>{selected.price.toLocaleString()} Schmeckles</p>
              {selected.owned ? <span className="store-item-status">Owned</span> : (
                <button className="store-buy-button" type="button" disabled={busy || pointsBalance === null || pointsBalance < selected.price} onClick={() => void buy(selected)}>
                  {pointsBalance !== null && pointsBalance < selected.price ? "Unaffordable" : busy ? "PURCHASING…" : "PURCHASE"}
                </button>
              )}
            </> : <p>Select an item to preview it.</p>}
          </aside>
        </section>
      )}
      <button className="store-home-button" type="button" onClick={() => navigate("/")}>RETURN TO HOME</button>
    </main>
  );
}

export default Store;

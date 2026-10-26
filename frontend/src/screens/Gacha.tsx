import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  fetchGacha,
  rarityLabel,
  rollGacha,
  typeLabel,
  type GachaPrize,
} from "../lib/cosmetics";
import "../components/CosmeticInventory.css"; // rarity colors
import "./Gacha.css";

type RollState =
  | { stage: "idle" }
  | { stage: "rolling" }
  | { stage: "revealed"; prize: GachaPrize; duplicate: boolean };

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function PrizeImage({ prize }: { prize: GachaPrize }) {
  const [broken, setBroken] = useState(false);
  if (!prize.imageUrl || broken)
    return (
      <span className="gacha-fallback" aria-hidden="true">
        {prize.name.charAt(0)}
      </span>
    );
  return <img src={prize.imageUrl} alt="" onError={() => setBroken(true)} />;
}

// 0.123 -> "12.3%", 1 -> "100%"
const percent = (chance: number) => `${Math.round(chance * 1000) / 10}%`;

// Free gacha: roll for a random cosmetic from the prize pool.
// `revealDelayMs` is how long the capsule shakes before the prize shows (0 in tests).
export default function Gacha({
  revealDelayMs = 1400,
}: {
  revealDelayMs?: number;
}) {
  const navigate = useNavigate();
  const [prizes, setPrizes] = useState<GachaPrize[] | null>(null);
  const [roll, setRoll] = useState<RollState>({ stage: "idle" });
  const [error, setError] = useState("");

  useEffect(() => {
    let isCurrent = true;
    fetchGacha()
      .then((list) => {
        if (isCurrent) setPrizes(list);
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

  async function doRoll() {
    setError("");
    setRoll({ stage: "rolling" });
    try {
      // Let the shake animation play even if the server answers quickly.
      const [result] = await Promise.all([rollGacha(), wait(revealDelayMs)]);
      setRoll({
        stage: "revealed",
        prize: result.prize,
        duplicate: result.duplicate,
      });
    } catch (rollError) {
      setRoll({ stage: "idle" });
      setError(
        rollError instanceof Error
          ? rollError.message
          : "Could not roll the gacha.",
      );
    }
  }

  const canRoll = roll.stage !== "rolling" && (prizes?.length ?? 0) > 0;

  return (
    <main className="gacha">
      <header className="gacha-header">
        <h1>COSMETIC GACHA</h1>
        <p>
          Rolls are free for now. Every prize goes straight to your inventory.
        </p>
      </header>

      <section className="gacha-machine" aria-live="polite">
        {roll.stage === "revealed" ? (
          <div className={`gacha-reveal rarity-${roll.prize.rarity}`}>
            <span
              className={"gacha-result-tag" + (roll.duplicate ? " dup" : "")}
            >
              {roll.duplicate ? "ALREADY OWNED" : "NEW!"}
            </span>
            <div className={`gacha-reveal-art type-${roll.prize.type}`}>
              <PrizeImage prize={roll.prize} />
            </div>
            <h2>{roll.prize.name}</h2>
            <p className="gacha-reveal-meta">
              <span className="gacha-rarity">
                {rarityLabel(roll.prize.rarity)}
              </span>{" "}
              · {typeLabel(roll.prize.type)}
            </p>
            {roll.duplicate && (
              <p className="gacha-dup-note">
                You already have this one, so nothing new was added.
              </p>
            )}
          </div>
        ) : (
          <div
            className={
              "gacha-capsule" + (roll.stage === "rolling" ? " shaking" : "")
            }
            aria-hidden="true"
          />
        )}
        {roll.stage === "rolling" && <p className="gacha-status">Rolling...</p>}

        <div className="gacha-actions">
          <button
            className="gacha-roll"
            type="button"
            disabled={!canRoll}
            onClick={() => void doRoll()}
          >
            {roll.stage === "revealed" ? "ROLL AGAIN" : "ROLL"}
          </button>
          {roll.stage === "revealed" && (
            <button
              className="gacha-secondary"
              type="button"
              onClick={() => navigate("/account")}
            >
              VIEW INVENTORY
            </button>
          )}
        </div>
        {error && (
          <p className="gacha-error" role="alert">
            {error}
          </p>
        )}
      </section>

      <section className="gacha-pool" aria-label="Possible prizes">
        <h2 className="gacha-section-title">POSSIBLE PRIZES</h2>
        {prizes === null && !error ? (
          <p className="gacha-note">Loading prizes...</p>
        ) : prizes && prizes.length === 0 ? (
          <p className="gacha-note">
            No prizes are available right now. Check back soon!
          </p>
        ) : (
          <ul className="gacha-pool-list">
            {(prizes ?? []).map((prize) => (
              <li
                key={prize.id}
                className={`gacha-pool-item rarity-${prize.rarity}`}
              >
                <div className="gacha-pool-art">
                  <PrizeImage prize={prize} />
                </div>
                <div className="gacha-pool-info">
                  <span className="gacha-pool-name">{prize.name}</span>
                  <span className="gacha-pool-meta">
                    <span className="gacha-rarity">
                      {rarityLabel(prize.rarity)}
                    </span>{" "}
                    · {typeLabel(prize.type)}
                  </span>
                </div>
                <span className="gacha-chance">{percent(prize.chance)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <button
        className="gacha-back"
        type="button"
        onClick={() => navigate("/store")}
      >
        ‹ STORE
      </button>
    </main>
  );
}

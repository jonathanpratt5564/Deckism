import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { fetchPointsBalance } from "../lib/points";
import "./Store.css";

function Store() {
  const navigate = useNavigate();
  const [pointsBalance, setPointsBalance] = useState<number | null>(null);

  useEffect(() => {
    let current = true;
    fetchPointsBalance()
      .then((balance) => { if (current) setPointsBalance(balance); })
      .catch((error: unknown) => console.error("Could not load points balance:", error));
    return () => { current = false; };
  }, []);

  return (
    <main className="store-screen">
      <h1>STORE</h1>
      <div className="store-points" aria-label={`Current schmeckles balance: ${pointsBalance ?? "loading"}`}>
        <span className="points-coin" aria-hidden="true">S</span>
        <span>{pointsBalance?.toLocaleString() ?? "—"}</span>
        <span className="store-points-label">SCHMECKLES</span>
      </div>
      <button className="store-gacha-button" type="button" onClick={() => navigate("/gacha")}>
        GACHA
      </button>
      <button className="store-home-button" type="button" onClick={() => navigate("/")}>
        RETURN TO HOME
      </button>
    </main>
  );
}

export default Store;

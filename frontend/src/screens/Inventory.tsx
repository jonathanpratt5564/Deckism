import { useNavigate, useSearchParams } from "react-router-dom";
import CosmeticInventory from "../components/CosmeticInventory";
import { COSMETIC_TABS } from "../lib/cosmetics";
import "./Inventory.css";

function Inventory() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab = COSMETIC_TABS.find((entry) => entry.type === params.get("tab"))?.type ?? "avatar";

  return (
    <main className="inventory-screen">
      <div className="inventory-card">
        <CosmeticInventory tab={tab} onTabChange={(type) => setParams({ tab: type }, { replace: true })} />
      </div>
      <div className="inventory-nav">
        <button
          className="inventory-nav-button"
          type="button"
          onClick={() => navigate("/account")}
        >
          PROFILE
        </button>
      </div>
    </main>
  );
}

export default Inventory;

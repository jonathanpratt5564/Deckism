import { useNavigate } from "react-router-dom";
import CosmeticInventory from "../components/CosmeticInventory";
import "./Inventory.css";

function Inventory() {
  const navigate = useNavigate();

  return (
    <main className="inventory-screen">
      <div className="inventory-card">
        <CosmeticInventory />
      </div>
      <div className="inventory-nav">
        <button
          className="inventory-nav-button"
          type="button"
          onClick={() => navigate("/account")}
        >
          ‹ PROFILE
        </button>
      </div>
    </main>
  );
}

export default Inventory;

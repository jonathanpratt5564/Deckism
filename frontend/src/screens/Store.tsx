import { useNavigate } from "react-router-dom";

function Store() {
  const navigate = useNavigate();

  return (
    <>
      <h1> Store^TM</h1>
      <button type="button" onClick={() => navigate("/gacha")}>
        GACHA
      </button>
    </>
  );
}

export default Store;

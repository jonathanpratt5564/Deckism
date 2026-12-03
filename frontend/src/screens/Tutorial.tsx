// The tutorial as its own page. Finishing or skipping marks it as seen,
// so the first-login offer on Home doesn't come back.
import { useNavigate } from "react-router-dom";
import TutorialGuide from "../components/TutorialGuide";
import { useGameSettings } from "../lib/gameSettings";

function Tutorial() {
  const navigate = useNavigate();
  const { settings, updateSettings } = useGameSettings();

  function leave() {
    if (!settings.tutorialSeen) updateSettings({ tutorialSeen: true });
    navigate("/");
  }

  return (
    <main className="tutorial-page">
      <TutorialGuide onClose={leave} onFinish={leave} />
    </main>
  );
}

export default Tutorial;

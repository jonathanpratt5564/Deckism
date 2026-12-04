// Shown on Home the first time a player logs in.
import "./TutorialGuide.css";

function TutorialOffer({ onStart, onSkip }: { onStart: () => void; onSkip: () => void }) {
  return (
    <div className="tutorial-offer" role="dialog" aria-modal="true" aria-labelledby="tutorial-offer-title">
      <div className="tutorial-offer-card">
        <h2 id="tutorial-offer-title">New to Deckism?</h2>
        <p>
          The tutorial walks through the board, the controls, each phase of a match and a glossary of terms.
          You can open it again any time from Home or during a match.
        </p>
        <div className="tutorial-offer-actions">
          <button type="button" onClick={onSkip}>Skip</button>
          <button type="button" className="primary" onClick={onStart}>Start tutorial</button>
        </div>
      </div>
    </div>
  );
}

export default TutorialOffer;

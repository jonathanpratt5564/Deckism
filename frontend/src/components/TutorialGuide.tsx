// The Deckism tutorial: board layout, controls, match flow and a glossary.
// Used as its own page (/tutorial) and as a pop-up during a match.
import { useState } from "react";
import {
  BOARD_AREAS,
  CONTROLS,
  GLOSSARY,
  MATCH_SETUP,
  OFFICIAL_RULES_URL,
  TUTORIAL_SECTIONS,
  TURN_PHASES,
  WIN_CONDITION,
  searchGlossary,
} from "./tutorialContent";
import "./TutorialGuide.css";

const areaNumber = (id: string) => BOARD_AREAS.findIndex((area) => area.id === id) + 1;

// One labeled zone on the board diagram.
function Zone({
  id,
  className,
  selected,
  onSelect,
  children,
}: {
  id: string;
  className: string;
  selected: string;
  onSelect: (id: string) => void;
  children?: React.ReactNode;
}) {
  const area = BOARD_AREAS.find((item) => item.id === id)!;
  return (
    <button
      type="button"
      className={`tz ${className}` + (selected === id ? " on" : "")}
      onClick={() => onSelect(id)}
      aria-label={`${areaNumber(id)}. ${area.label}`}
    >
      <span className="tz-num" aria-hidden="true">{areaNumber(id)}</span>
      <span className="tz-label" aria-hidden="true">{children ?? area.label}</span>
    </button>
  );
}

function BoardSection() {
  const [selected, setSelected] = useState("front-line");
  const zone = (id: string, className: string, label?: string) => (
    <Zone id={id} className={className} selected={selected} onSelect={setSelected}>{label}</Zone>
  );
  return (
    <div className="tutorial-board-section">
      <p>Every match uses the same board. Click an area on the diagram or in the list to read about it.</p>
      <div className="tutorial-board" role="group" aria-label="Labeled board diagram">
        {zone("topbar", "t-top")}
        {zone("phasebar", "t-phase")}
        {zone("player-info", "t-op-info", "Opponent info")}
        {zone("energy-line", "t-op-energy", "Opponent Energy Line")}
        {zone("front-line", "t-op-front", "Opponent Front Line")}
        {zone("combat", "t-combat")}
        {zone("front-line", "t-you-front", "Your Front Line")}
        {zone("energy-line", "t-you-energy", "Your Energy Line")}
        {zone("player-info", "t-you-info", "Your info")}
        {zone("hand", "t-hand")}
        {zone("actions", "t-actions")}
        {zone("inspect", "t-inspect")}
        {zone("controls", "t-controls")}
      </div>
      <ol className="tutorial-legend">
        {BOARD_AREAS.map((area) => (
          <li key={area.id} className={selected === area.id ? "on" : ""}>
            <button type="button" onClick={() => setSelected(area.id)} aria-pressed={selected === area.id}>
              <strong>{area.label}</strong>
              <span>{area.text}</span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}

function ControlsSection() {
  return (
    <div>
      <p>Everything in a match is done with clicks. Only legal moves glow or show a button.</p>
      <dl className="tutorial-controls">
        {CONTROLS.map((control) => (
          <div key={control.action}>
            <dt>{control.action}</dt>
            <dd>{control.how}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function FlowSection() {
  return (
    <div className="tutorial-flow">
      <h3>Before the first turn</h3>
      <ol aria-label="Match setup">
        {MATCH_SETUP.map((step) => (
          <li key={step.name}><strong>{step.name}</strong> {step.text}</li>
        ))}
      </ol>
      <h3>Each turn, in order</h3>
      <ol className="tutorial-phases" aria-label="Turn phases in order">
        {TURN_PHASES.map((phase) => (
          <li key={phase.name}><strong>{phase.name}</strong> {phase.text}</li>
        ))}
      </ol>
      <h3>Winning</h3>
      <p>{WIN_CONDITION}</p>
    </div>
  );
}

function GlossarySection() {
  const [query, setQuery] = useState("");
  const results = searchGlossary(query);
  return (
    <div className="tutorial-glossary">
      <label htmlFor="glossary-search">Search glossary</label>
      <input
        id="glossary-search"
        type="search"
        value={query}
        placeholder="Try raid, AP or trigger"
        onChange={(event) => setQuery(event.target.value)}
      />
      <p className="tutorial-count" role="status">
        {results.length === GLOSSARY.length
          ? `${GLOSSARY.length} terms`
          : `${results.length} matching ${results.length === 1 ? "term" : "terms"}`}
      </p>
      {results.length ? (
        <dl aria-label="Glossary terms">
          {results.map((item) => (
            <div key={item.term}>
              <dt>{item.term}</dt>
              <dd>{item.definition}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p>No terms match "{query.trim()}".</p>
      )}
      <a className="tutorial-rules-link" href={OFFICIAL_RULES_URL} target="_blank" rel="noopener noreferrer">
        Official Union Arena rules (opens in a new tab)
      </a>
    </div>
  );
}

function TutorialGuide({
  embedded = false,
  onClose,
  onFinish = onClose,
}: {
  embedded?: boolean;
  onClose: () => void;
  onFinish?: () => void;
}) {
  const [index, setIndex] = useState(0);
  const section = TUTORIAL_SECTIONS[index];
  const last = index === TUTORIAL_SECTIONS.length - 1;

  return (
    <div className={"tutorial-guide" + (embedded ? " embedded" : "")}>
      <header className="tutorial-header">
        <div>
          <p>TUTORIAL</p>
          <h2>How to play Deckism</h2>
        </div>
        <button type="button" className="tutorial-close" onClick={onClose}>
          {embedded ? "Close" : "Skip tutorial"}
        </button>
      </header>

      <nav className="tutorial-tabs" aria-label="Tutorial sections">
        {TUTORIAL_SECTIONS.map((item, i) => (
          <button
            key={item.id}
            type="button"
            aria-current={i === index ? "step" : undefined}
            className={i === index ? "on" : ""}
            onClick={() => setIndex(i)}
          >
            {i + 1}. {item.title}
          </button>
        ))}
      </nav>

      <section className="tutorial-body" aria-labelledby="tutorial-section-title">
        <h3 id="tutorial-section-title">{section.title}</h3>
        {section.id === "board" && <BoardSection />}
        {section.id === "controls" && <ControlsSection />}
        {section.id === "flow" && <FlowSection />}
        {section.id === "glossary" && <GlossarySection />}
      </section>

      <footer className="tutorial-footer">
        <button type="button" onClick={() => setIndex(index - 1)} disabled={index === 0}>
          Back
        </button>
        <span>Step {index + 1} of {TUTORIAL_SECTIONS.length}</span>
        {last ? (
          <button type="button" className="primary" onClick={onFinish}>Finish</button>
        ) : (
          <button type="button" className="primary" onClick={() => setIndex(index + 1)}>Next</button>
        )}
      </footer>
    </div>
  );
}

export default TutorialGuide;

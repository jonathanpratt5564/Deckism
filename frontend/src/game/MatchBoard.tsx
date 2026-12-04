// One interaction surface for practice, casual, ranked and private matches.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { cardsById } from "../../../shared/src/cards/index";
import { cardImageUrl } from "../lib/api";
import type { LegalGameActions, MatchAction } from "../../../shared/src/match";
import type {
  MatchView,
  MatchPrompt,
  PlayerLook,
  SideView,
  SlotView,
  MatchChoice,
} from "./matchView";
import { EffectPrompt } from "./EffectPrompt";
import { apAvailable, type Line } from "./localEngine";
import { confirmationFor, shouldAutoAdvance, type ConfirmationText } from "./matchPreferences";
import { useGameSettings } from "../lib/gameSettings";
import { soundManager, sfxForAction } from "../lib/sound";
import TutorialGuide from "../components/TutorialGuide";
import "../screens/Match.css";

interface Highlights {
  selectedId: string | null;
  targeting: boolean;
  targetIds: string[];
  pickedIds: string[];
  dropLines: Line[];
  movableIds: string[];
}

type Hover = (id: string | null) => void;

function CardArt({ cardId, className }: { cardId: string; className: string }) {
  const card = cardsById[cardId];
  const [broken, setBroken] = useState(false);

  if (!card?.imageUrl || broken) {
    return <span className="cname">{card?.name ?? cardId}</span>;
  }
  return (
    <img
      className={className}
      src={cardImageUrl(card.id)}
      alt={card.name}
      draggable={false}
      onError={() => setBroken(true)}
    />
  );
}
const KEYWORD_LABELS: Record<string, string> = {
  impact: "Impact",
  damage: "Damage",
  snipe: "Snipe",
  nullifyImpact: "Impact Negate",
  doubleBlock: "Double Block",
  step: "Step",
  doubleAttack: "Double Attack",
};

// e.g. { impact: 1, snipe: true } -> ["Impact 1", "Snipe"]
export function keywordLabels(keywords: SlotView["keywords"]): string[] {
  return Object.entries(keywords ?? {})
    .filter(([, value]) => value !== false && value !== 0 && value != null)
    .map(([key, value]) => {
      const name = KEYWORD_LABELS[key] ?? key;
      return typeof value === "number" ? `${name} ${value}` : name;
    });
}

function CardSlot({
  slot,
  kind,
  hl,
  onClick,
  onHover,
}: {
  slot: SlotView;
  kind: "card" | "energy";
  hl: Highlights;
  onClick: (slot: SlotView) => void;
  onHover: Hover;
}) {
  const base = cardsById[slot.cardId]?.baseBp ?? slot.bp;
  const keywords = keywordLabels(slot.keywords);
  let cls = "mslot " + kind;
  if (!slot.active) cls += " rested";
  if (hl.selectedId === slot.instanceId) cls += " selected";
  else if (hl.movableIds.includes(slot.instanceId)) cls += " movable";
  if (hl.targeting) {
    if (hl.pickedIds.includes(slot.instanceId)) cls += " picked";
    else if (hl.targetIds.includes(slot.instanceId)) cls += " target";
    else cls += " dim";
  }

  return (
    <div
      className={cls}
      role="button"
      tabIndex={0}
      aria-label={`Select ${cardsById[slot.cardId]?.name ?? slot.cardId} (${slot.cardId}) on the ${kind === "energy" ? "energy" : "front"} line`}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onClick(slot);
        }
      }}
      onClick={() => onClick(slot)}
      onMouseEnter={() => onHover(slot.instanceId)}
      onMouseLeave={() => onHover(null)}
    >
      <CardArt key={slot.cardId} cardId={slot.cardId} className="cart" />
      {keywords.length > 0 && (
        <span className="kw-banner" title={keywords.join(", ")}>
          {keywords.map((label) => {
            // "Impact 1" -> name "Impact", number "1"
            const [name, num] = label.split(/ (?=\d+$)/);
            return (
              <span key={label} className="kw-chip">
                {name}
                {num && <b className="kw-num">{num}</b>}
              </span>
            );
          })}
        </span>
      )}
      {kind === "card" ? (
        <span
          className={
            "cbp" + (slot.bp < base ? " down" : slot.bp > base ? " up" : "")
          }
        >
          {slot.bp}
        </span>
      ) : (
        <span className="cbp">+{slot.gen} Energy</span>
      )}
    </div>
  );
}

function CardLine({
  cards,
  kind,
  hl,
  canDrop,
  onCard,
  onHover,
  onDrop,
}: {
  cards: SlotView[];
  kind: "card" | "energy";
  hl: Highlights;
  canDrop: boolean;
  onCard: (slot: SlotView) => void;
  onHover: Hover;
  onDrop: () => void;
}) {
  return (
    <div className="cards">
      {cards.map((c) => (
        <CardSlot
          key={c.instanceId}
          slot={c}
          kind={kind}
          hl={hl}
          onClick={onCard}
          onHover={onHover}
        />
      ))}
      {Array.from({ length: Math.max(0, 4 - cards.length) }).map((_, i) => (
        <div
          key={"e" + i}
          className={"mslot empty " + kind + (canDrop ? " drop" : "")}
          role={canDrop ? "button" : undefined}
          tabIndex={canDrop ? 0 : undefined}
          aria-label={
            canDrop
              ? `Play to ${kind === "energy" ? "energy" : "front"} line slot ${i + 1}`
              : undefined
          }
          onKeyDown={(event) => {
            if (canDrop && (event.key === "Enter" || event.key === " ")) {
              event.preventDefault();
              onDrop();
            }
          }}
          onClick={canDrop ? onDrop : undefined}
        />
      ))}
    </div>
  );
}

function Profile({
  side,
  mine,
  look,
  onViewSideline,
}: {
  side: SideView;
  mine: boolean;
  look?: PlayerLook;
  onViewSideline: () => void;
}) {
  const sidelineCount = side.sidelineCount ?? side.sideline?.length ?? 0;
  return (
    <div className="pinfo">
      <div className={"phead" + (look?.bannerUrl ? " has-banner" : "")}>
        {look?.bannerUrl && (
          <img className="phead-banner" src={look.bannerUrl} alt="" />
        )}
        <div className={"avatar" + (look?.avatarUrl ? " has-img" : "")}>
          {look?.avatarUrl ? <img src={look.avatarUrl} alt="" /> : "TM"}
        </div>
        <div>
          <div className="nm">{side.name}</div>
          <div className="st">
            Hand {side.handCount} - Deck {side.deckCount}
          </div>
        </div>
      </div>

      <div className="plife">
        {Array.from({ length: 7 }).map((_, i) => (
          <span
            key={i}
            className={
              "pip " +
              (mine ? "you" : "op") +
              (i < side.lifeCount ? "" : " off")
            }
          />
        ))}
      </div>

      <div className="pstat">
        <span>Energy</span>
        <strong>
          {side.energyActive}/{side.energyTotal}
        </strong>
      </div>

      <button
        className="pstat pbtn"
        onClick={onViewSideline}
        aria-label={`View ${side.name} sideline (${sidelineCount} cards)`}
      >
        <span>Sideline</span>
        <strong>{sidelineCount}</strong>
      </button>

      <div className="pstat">
        <span>AP</span>
        <strong>
          {apAvailable(side)}/{side.ap.filter((a) => a.faceUp).length}
        </strong>
      </div>
      <div className="aprow">
        {side.ap.map((a, i) => {
          let cls = "apcard";
          if (!a.faceUp) cls += " down";
          else if (!a.active) cls += " rested";
          const back =
            !a.faceUp && look?.cardBackUrl
              ? { backgroundImage: `url("${look.cardBackUrl}")` }
              : undefined;
          return (
            <div key={i} className="apslot">
              <div className={cls + (back ? " has-back" : "")} style={back}>
                {a.faceUp && (a.cardId ? (
                  <CardArt key={a.cardId} cardId={a.cardId} className="apcard-art" />
                ) : "AP")}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Band({
  side,
  mine,
  canControl = mine,
  look,
  hl,
  onCard,
  onHover,
  onDrop,
  onViewSideline,
}: {
  side: SideView;
  mine: boolean;
  canControl?: boolean;
  look?: PlayerLook;
  hl: Highlights;
  onCard: (slot: SlotView) => void;
  onHover: Hover;
  onDrop: (line: Line) => void;
  onViewSideline: () => void;
}) {
  const front = (
    <CardLine
      cards={side.frontLine}
      kind="card"
      hl={hl}
      onCard={onCard}
      onHover={onHover}
      canDrop={canControl && hl.dropLines.includes("frontLine")}
      onDrop={() => onDrop("frontLine")}
    />
  );
  const energy = (
    <CardLine
      cards={side.energyLine}
      kind="energy"
      hl={hl}
      onCard={onCard}
      onHover={onHover}
      canDrop={canControl && hl.dropLines.includes("energyLine")}
      onDrop={() => onDrop("energyLine")}
    />
  );

  return (
    <div
      className={"band" + (look?.boardUrl ? " has-art" : "")}
      role="group"
      aria-label={`${side.name} board`}
      // Map art behind this player's half of the board.
      style={
        look?.boardUrl
          ? { backgroundImage: `url("${look.boardUrl}")` }
          : undefined
      }
    >
      <Profile
        side={side}
        mine={mine}
        look={look}
        onViewSideline={onViewSideline}
      />

      <div className="rows">
        {mine ? (
          <>
            {front}
            {energy}
          </>
        ) : (
          <>
            {energy}
            {front}
          </>
        )}
      </div>

      <div
        className={"deckbox" + (look?.cardBackUrl ? " has-back" : "")}
        // The deck pile shows the player's card art.
        style={
          look?.cardBackUrl
            ? { backgroundImage: `url("${look.cardBackUrl}")` }
            : undefined
        }
      >
        <div className="big">{side.deckCount}</div>DECK
      </div>
    </div>
  );
}

function SidelineModal({
  side,
  onClose,
}: {
  side: SideView;
  onClose: () => void;
}) {
  const count = side.sidelineCount ?? side.sideline?.length ?? 0;
  return (
    <div className="log-modal-overlay" onClick={onClose}>
      <div
        className="log-modal"
        role="dialog"
        aria-modal
        aria-label={`${side.name} sideline`}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="log-modal-header">
          <span className="log-modal-title">
            {side.name} Sideline ({count})
          </span>
          <button className="log-toggle-btn" onClick={onClose}>
            Close
          </button>
        </div>
        {!side.sideline ? (
          <p className="sideline-empty">
            The server isn't sending sideline cards yet, only the count.
          </p>
        ) : side.sideline.length === 0 ? (
          <p className="sideline-empty">No cards in the sideline.</p>
        ) : (
          <div className="sideline-grid">
            {side.sideline.map((card) => (
              <div key={card.instanceId} className="sideline-card">
                <div className="sideline-art">
                  <CardArt cardId={card.cardId} className="cart" />
                </div>
                <span>{cardsById[card.cardId]?.name ?? card.cardId}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

interface MatchBoardProps {
  view: MatchView;
  legal: LegalGameActions;
  prompt?: MatchPrompt;
  waitingForEffect?: boolean;
  controlOpponent?: boolean;
  canAct: boolean;
  error?: string;
  status?: string;
  showDrawPhase?: boolean;
  onAction: (action: MatchAction) => void;
  onConcede: () => void;
  onReset?: () => void;
  extraActions?: ReactNode;
  finishedActions?: ReactNode;
  completed?: boolean;
  result?: MatchOutcome;
  looks?: { you?: PlayerLook; opponent?: PlayerLook };
  reward?: import("../../../shared/src/match").MatchGameView["reward"];
  rankedProgress?: import("../../../shared/src/match").MatchGameView["rankedProgress"];
  currentBalance?: number | null;
  replay?: boolean;
  onReplayLogSelect?: (index: number) => void;
  summary?: string;
  readOnly?: boolean;
}

export interface MatchOutcome {
  outcome: "victory" | "defeat" | "ended";
  detail: string;
}

export function MatchBoard({
  view,
  legal,
  prompt,
  waitingForEffect = false,
  controlOpponent = false,
  canAct,
  error,
  status,
  showDrawPhase,
  onAction,
  onConcede,
  onReset,
  extraActions,
  finishedActions,
  completed = false,
  result,
  looks,
  reward,
  rankedProgress,
  currentBalance,
  replay = false,
  onReplayLogSelect,
  summary,
  readOnly = false,
}: MatchBoardProps) {
  const [confirmConcede, setConfirmConcede] = useState(false);
  const [timerNow, setTimerNow] = useState(() => Date.now());
  const { settings } = useGameSettings();
  const [pendingConfirm, setPendingConfirm] = useState<(ConfirmationText & { action: MatchAction }) | null>(null);
  const [showTutorial, setShowTutorial] = useState(false);
  const autoAdvancedFor = useRef("");
  useEffect(() => {
    if (view.turnDeadlineAt == null && view.opponentDisconnectDeadlineAt == null) return;
    const timer = window.setInterval(() => setTimerNow(Date.now()), 500);
    return () => window.clearInterval(timer);
  }, [view.turnDeadlineAt, view.opponentDisconnectDeadlineAt]);
  const secondsRemaining = (deadline: number | null | undefined) =>
    deadline == null ? null : Math.max(0, Math.ceil((deadline - timerNow) / 1000));
  const formatTimer = (seconds: number) =>
    `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  const turnSeconds = secondsRemaining(view.turnDeadlineAt);
  const disconnectSeconds = secondsRemaining(view.opponentDisconnectDeadlineAt);
  const [resultDismissed, setResultDismissed] = useState(false);
  const [showRankChangeAnimation, setShowRankChangeAnimation] = useState(false);
  const displayedBalance = currentBalance ?? reward?.balance ?? null;
  const [sidelineOf, setSidelineOf] = useState<"you" | "opponent" | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [choiceSelection, setChoiceSelection] = useState<{
    key: string;
    ids: string[];
  }>({
    key: "",
    ids: [],
  });
  const [abilitySource, setAbilitySource] = useState<string | null>(null);
  const [logOpen, setLogOpen] = useState(false);
  const activeSide = controlOpponent ? view.opponent : view.you;
  const otherSide = controlOpponent ? view.you : view.opponent;
  const allSlots = [
    ...view.you.hand,
    ...view.opponent.hand,
    ...view.you.frontLine,
    ...view.you.energyLine,
    ...view.opponent.frontLine,
    ...view.opponent.energyLine,
  ];
  const promptKey = JSON.stringify(prompt);
  const picked = choiceSelection.key === promptKey ? choiceSelection.ids : [];
  const setPicked = (ids: string[]) =>
    setChoiceSelection({ key: promptKey, ids });
  const selectedHand = activeSide.hand.find(
    (card) => card.instanceId === selected,
  );
  const play = legal.plays.find(
    (play) => play.instanceId === selectedHand?.instanceId,
  );
  const selectedMover = legal.moves.includes(selected ?? "");
  const attack = legal.attacks.find((attack) => attack.instanceId === selected);
  const ordinaryActions = canAct && !waitingForEffect && !prompt && !completed;
  const sourceAbilities = legal.abilities.filter(
    (ability) => ability.instanceId === abilitySource,
  );
  const localPrompt: MatchPrompt | undefined =
    ordinaryActions && sourceAbilities.length
      ? {
          status: "requiresChoice",
          message: "Activate this card's main ability?",
          choices: [
            ...sourceAbilities.map((ability) => ({
              id: String(ability.abilityIndex),
              label: ability.label,
            })),
            { id: "cancel", label: "Cancel" },
          ],
        }
      : undefined;
  const activePrompt = prompt ?? localPrompt;
  const isBlock = prompt?.abilityIndex === -2;
  const shownPrompt: MatchPrompt | undefined =
    isBlock && prompt && !(prompt.targetInstanceIds ?? []).length
      ? {
          ...prompt,
          message:
            "You're being attacked, and none of your characters can block.",
        }
      : activePrompt;
  const regularPhase = ["draw", "move", "main", "attack", "end"].some((phase) =>
    view.phase.startsWith(phase),
  );
  const waitingOnOpponent =
    !completed &&
    !prompt &&
    !waitingForEffect &&
    !onReset &&
    !view.yourTurn &&
    regularPhase;
  const showResult = Boolean(completed && result && !resultDismissed);
  const rankChange = rankedProgress?.rankChange ?? null;
  const rankChangeKey = rankChange
    ? `${rankChange.direction}:${rankChange.previousTier}:${rankChange.tier}`
    : "";

  useEffect(() => {
    if (!showResult || !rankChangeKey) {
      setShowRankChangeAnimation(false);
      return;
    }

    setShowRankChangeAnimation(true);
    const timer = window.setTimeout(() => setShowRankChangeAnimation(false), 2600);
    return () => window.clearTimeout(timer);
  }, [showResult, result?.outcome, rankChangeKey]);
  const nameOf = (id: string, cards: SlotView[]) =>
    cardsById[cards.find((card) => card.instanceId === id)?.cardId ?? ""]
      ?.name ?? "a character";
  const targetIds =
    prompt?.status === "requiresTarget"
      ? (prompt.targetInstanceIds ?? [])
      : ordinaryActions
        ? play?.raidTargetIds.length
          ? play.raidTargetIds
          : (attack?.snipeTargetIds ?? [])
        : [];
  const hl: Highlights = {
    selectedId: selected,
    targeting: prompt?.status === "requiresTarget" || targetIds.length > 0,
    targetIds,
    pickedIds: picked,
    dropLines:
      ordinaryActions && !localPrompt
        ? selectedMover
          ? ["frontLine"]
          : (play?.lines ?? [])
        : [],
    movableIds: ordinaryActions ? legal.moves : [],
  };
  const inspected = allSlots.find(
    (card) => card.instanceId === (hovered ?? selected),
  );
  const definition = inspected ? cardsById[inspected.cardId] : undefined;
  const dispatch = (action: MatchAction) => {
    if (!canAct) return;
    setSelected(null);
    setAbilitySource(null);
    setPicked([]);
    soundManager.playSfx(sfxForAction(action));
    onAction(action);
  };
  // Ask first when this action's confirmation prompt is on in Settings.
  const requestAction = (action: MatchAction) => {
    if (!canAct) return;
    const confirmation = confirmationFor(action, settings, view.phase);
    if (confirmation) setPendingConfirm({ ...confirmation, action });
    else dispatch(action);
  };
  function toggleTarget(id: string) {
    if (!canAct || !prompt?.targetInstanceIds?.includes(id)) return;
    const max = prompt.maximumTargets ?? 1;
    setPicked(
      picked.includes(id)
        ? picked.filter((value) => value !== id)
        : max === 1
          ? [id]
          : picked.length < max
            ? [...picked, id]
            : picked,
    );
  }
  function clickHand(slot: SlotView) {
    if (prompt?.status === "requiresTarget") {
      toggleTarget(slot.instanceId);
      return;
    }
    if (!ordinaryActions || localPrompt) return;
    setSelected(selected === slot.instanceId ? null : slot.instanceId);
  }
  function clickBoard(slot: SlotView, mine: boolean) {
    if (prompt?.status === "requiresTarget") {
      toggleTarget(slot.instanceId);
      return;
    }
    if (!ordinaryActions || localPrompt) return;
    if (selectedHand && play?.raidTargetIds.includes(slot.instanceId)) {
      requestAction({
        type: "playCard",
        instanceId: selectedHand.instanceId,
        raidTargetId: slot.instanceId,
      });
      return;
    }
    if (attack?.snipeTargetIds.includes(slot.instanceId)) {
      requestAction({
        type: "attack",
        instanceId: attack.instanceId,
        targetInstanceId: slot.instanceId,
      });
      return;
    }
    setSelected(slot.instanceId);
    if (
      mine !== controlOpponent &&
      legal.abilities.some((ability) => ability.instanceId === slot.instanceId)
    )
      setAbilitySource(slot.instanceId);
  }
  function drop(line: Line) {
    if (!ordinaryActions || !hl.dropLines.includes(line)) return;
    if (selectedMover && selected)
      dispatch({ type: "moveToFront", instanceId: selected });
    else if (selectedHand)
      requestAction({ type: "playCard", instanceId: selectedHand.instanceId, line });
  }
  function submit(choice: MatchChoice) {
    if (prompt) dispatch({ type: "resolveEffect", choice });
    else if (localPrompt) {
      if (choice.option === "cancel") {
        setAbilitySource(null);
        return;
      }
      const ability = sourceAbilities.find(
        (ability) => String(ability.abilityIndex) === choice.option,
      );
      if (ability)
        dispatch({
          type: "activateAbility",
          instanceId: ability.instanceId,
          abilityIndex: ability.abilityIndex,
        });
    }
  }
  const hint =
    selectedHand && ordinaryActions
      ? play
        ? play.event
          ? `Play ${cardsById[selectedHand.cardId]?.name} using the button below.`
          : play.lines.length
            ? `Click a glowing slot to play ${cardsById[selectedHand.cardId]?.name}.`
            : "Click a glowing character to raid onto it."
        : "This card cannot be played right now."
      : selectedMover && ordinaryActions
        ? "Click a glowing front-line slot to move this character."
        : "";
  const canAdvance =
    ordinaryActions &&
    !localPrompt &&
    (controlOpponent || view.yourTurn) &&
    ["draw", "move", "main", "attack", "end"].some((phase) =>
      view.phase.startsWith(phase),
    );
  // Automatic phase change: once per phase, move on when nothing is left to do.
  const phaseKey = `${view.turn}:${view.phase}`;
  const autoAdvance =
    !readOnly &&
    shouldAutoAdvance({
      enabled: settings.autoPhase,
      canAdvance,
      legal,
      busy: Boolean(selected || pendingConfirm || waitingForEffect),
    });
  useEffect(() => {
    if (!autoAdvance || autoAdvancedFor.current === phaseKey) return;
    const timer = window.setTimeout(() => {
      autoAdvancedFor.current = phaseKey;
      dispatch({ type: "advancePhase" });
    }, 700);
    return () => window.clearTimeout(timer);
    // dispatch is recreated every render; the phase key decides when to run.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoAdvance, phaseKey]);
  // Background music plays during a live match.
  useEffect(() => {
    if (readOnly || completed) return;
    soundManager.startMusic();
    return () => soundManager.stopMusic();
  }, [readOnly, completed]);
  // Victory and defeat jingles.
  const outcome = result?.outcome;
  useEffect(() => {
    if (readOnly || !completed) return;
    if (outcome === "victory") soundManager.playSfx("victory");
    else if (outcome === "defeat") soundManager.playSfx("defeat");
  }, [readOnly, completed, outcome]);
  return (
    <div className="match">
      <div className="topbar">
        <div className="tb-left">
          <span className="brand">DECKISM</span>
          <span className="tag">{view.matchType}</span>
          <span className={"badge" + (view.yourTurn ? "your-turn" : "")}>
            {view.yourTurn ? "Your turn" : "Opponent's Turn"}
          </span>
        </div>
        <div className="tb-right">
          <button
            type="button"
            className="badge tb-help"
            onClick={() => setShowTutorial(true)}
          >
            How to play
          </button>
          <span className="badge">Sidelines {view.sidelines}</span>
          <span className="badge">Discards {view.discards}</span>
          {status && (
            <span className="badge" role="status">
              {status}
            </span>
          )}
        </div>
      </div>
      <div className="phasebar">
        {["draw", "move", "main", "attack", "end"].map((phase) => (
          <span
            key={phase}
            className={
              "ph" +
              ((showDrawPhase ? phase === "draw" : view.phase.startsWith(phase))
                ? " on"
                : "")
            }
          >
            {phase[0].toUpperCase() + phase.slice(1)}
          </span>
        ))}
        <span className="ph turn">Turn {view.turn}</span>
        {turnSeconds !== null && (
          <span className={`ph timer${view.yourTurn ? " your-turn" : ""}${view.yourTurn && turnSeconds <= 10 ? " urgent" : ""}`}>
            Turn timer {formatTimer(turnSeconds)}
          </span>
        )}
        {disconnectSeconds !== null && (
          <span className="ph timer disconnect-timer">
            Opponent auto-concedes in {formatTimer(disconnectSeconds)}
          </span>
        )}
      </div>
      <div className="main">
        <div className="board">
          <div className="arena">
            <Band
              side={view.opponent}
              mine={false}
              canControl={controlOpponent}
              look={looks?.opponent}
              hl={hl}
              onCard={(slot) => clickBoard(slot, false)}
              onHover={setHovered}
              onDrop={drop}
              onViewSideline={() => setSidelineOf("opponent")}
            />
            <div className="combat">Combat Area</div>
            <Band
              side={view.you}
              mine
              canControl={!controlOpponent}
              look={looks?.you}
              hl={hl}
              onCard={(slot) => clickBoard(slot, true)}
              onHover={setHovered}
              onDrop={drop}
              onViewSideline={() => setSidelineOf("you")}
            />
          </div>
          <div className="bottom">
            {onReset && <p>Hand controlled this turn: {activeSide.name}</p>}
            <div
              className="hand"
              role="group"
              aria-label={`${activeSide.name} hand`}
            >
              {activeSide.hand.map((slot) => (
                <div
                  key={slot.instanceId}
                  className={
                    "hcard" +
                    (selected === slot.instanceId ? " selected" : "") +
                    (ordinaryActions &&
                    legal.plays.some(
                      (play) => play.instanceId === slot.instanceId,
                    )
                      ? " playable"
                      : "") +
                    (hl.targeting
                      ? targetIds.includes(slot.instanceId)
                        ? picked.includes(slot.instanceId)
                          ? " picked"
                          : " target"
                        : " dim"
                      : "")
                  }
                  role="button"
                  tabIndex={0}
                  aria-label={`Select ${cardsById[slot.cardId]?.name} (${slot.cardId}) from ${activeSide.name} hand`}
                  onClick={() => clickHand(slot)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      clickHand(slot);
                    }
                  }}
                  onMouseEnter={() => setHovered(slot.instanceId)}
                  onMouseLeave={() => setHovered(null)}
                >
                  <CardArt cardId={slot.cardId} className="cart" />
                </div>
              ))}
            </div>
          </div>
        </div>
        <aside className="sidebar">
          {shownPrompt && (
            <fieldset
              disabled={!canAct}
              style={{ border: 0, padding: 0, minWidth: 0 }}
            >
              <EffectPrompt
                key={JSON.stringify(shownPrompt)}
                prompt={shownPrompt}
                onSubmit={submit}
                selectedIds={picked}
                onSelectionChange={setPicked}
                {...(isBlock && {
                  heading: "You're being attacked",
                  confirmLabel: "Block",
                  skipLabel: "Take the hit",
                  urgent: true,
                })}
              />
            </fieldset>
          )}
          {waitingForEffect && !prompt && (
            <p className="hint waiting">
              Waiting for your opponent to respond...
            </p>
          )}
          {waitingOnOpponent && (
            <p className="hint waiting">
              Opponent's turn. Waiting for them to play...
            </p>
          )}
          {error && (
            <p className="prompt-error" role="alert">
              {error}
            </p>
          )}
          {hint && !activePrompt && <p className="hint">{hint}</p>}
          <section className="panel">
            <div className="panel-title">
              {onReset ? "Local effect testing" : "Match actions"}
            </div>
            {onReset && (
              <p>You control both players. Current turn: {activeSide.name}.</p>
            )}
            {ordinaryActions && !localPrompt && (
              <>
                {play?.event && selectedHand && (
                  <button
                    className="mbtn primary"
                    onClick={() =>
                      requestAction({
                        type: "playCard",
                        instanceId: selectedHand.instanceId,
                      })
                    }
                  >
                    Play {cardsById[selectedHand.cardId]?.name}
                  </button>
                )}
                {play?.raidTargetIds.map((id) => (
                  <button
                    className="mbtn"
                    key={id}
                    onClick={() =>
                      requestAction({
                        type: "playCard",
                        instanceId: play.instanceId,
                        raidTargetId: id,
                      })
                    }
                  >
                    Raid onto{" "}
                    {nameOf(
                      id,
                      activeSide.frontLine.concat(activeSide.energyLine),
                    )}
                  </button>
                ))}
                {legal.abilities.map((ability) => (
                  <button
                    className="mbtn"
                    key={`${ability.instanceId}:${ability.abilityIndex}`}
                    onClick={() =>
                      dispatch({
                        type: "activateAbility",
                        instanceId: ability.instanceId,
                        abilityIndex: ability.abilityIndex,
                      })
                    }
                  >
                    {ability.label}
                  </button>
                ))}
                {legal.attacks.map((attack) => (
                  <div key={attack.instanceId}>
                    <button
                      className="mbtn"
                      onClick={() =>
                        requestAction({
                          type: "attack",
                          instanceId: attack.instanceId,
                        })
                      }
                    >
                      Attack with{" "}
                      {nameOf(attack.instanceId, activeSide.frontLine)}
                    </button>
                    {attack.snipeTargetIds.map((id) => (
                      <button
                        className="mbtn"
                        key={id}
                        onClick={() =>
                          requestAction({
                            type: "attack",
                            instanceId: attack.instanceId,
                            targetInstanceId: id,
                          })
                        }
                      >
                        Snipe {nameOf(id, otherSide.frontLine)}
                      </button>
                    ))}
                  </div>
                ))}
              </>
            )}
            {extraActions}
            {onReset && (
              <button
                className="mbtn"
                onClick={() => {
                  setSelected(null);
                  setAbilitySource(null);
                  setPicked([]);
                  onReset();
                }}
              >
                Reset practice
              </button>
            )}
          </section>
          <section className={"panel inspect" + (definition ? "" : " empty")}>
            <div className="panel-title">Card Inspect</div>
            {definition && inspected ? (
              <>
                <div key={inspected.instanceId} className="inspect-card">
                  <CardArt cardId={definition.id} className="inspect-img" />
                </div>
                <div className="inspect-name">{definition.name}</div>
                <div className="inspect-stats">
                  <span>BP {inspected.bp}</span>
                  <span>AP {inspected.apCost ?? definition.baseAp ?? 0}</span>
                  <span>
                    Energy required{" "}
                    {inspected.energyRequired ??
                      definition.baseEnergyRequired ??
                      0}
                  </span>
                  <span>Energy generation {inspected.gen}</span>
                </div>
                {definition.abilityText && definition.abilityText !== "-" && (
                  <p className="inspect-effect">{definition.abilityText}</p>
                )}
                {definition.triggerText && definition.triggerText !== "-" && (
                  <p className="inspect-effect trigger">
                    {definition.triggerText}
                  </p>
                )}
              </>
            ) : (
              <div className="inspect-text">
                Hover or click a card to see its details.
              </div>
            )}
          </section>
          <section className="panel log">
            {summary && <p className="match-log-summary">{summary}</p>}
            <div className="panel-title log-header">
              <span>Match Log</span>
              <button
                className="log-toggle-btn"
                onClick={() => setLogOpen(true)}
              >
                Open Log
              </button>
            </div>
            {summary && <p className="match-log-summary">{summary}</p>}
            <ul className="log-list">
              {view.log.map((entry, i) => (
                <li
                  key={i}
                  className={
                    entry.includes("Event played:") ? "log-event" : undefined
                  }
                  onClick={onReplayLogSelect ? () => onReplayLogSelect(i) : undefined}
                  role={onReplayLogSelect ? "button" : undefined}
                  tabIndex={onReplayLogSelect ? 0 : undefined}
                >
                  {entry}
                </li>
              ))}
            </ul>
          </section>
          {readOnly ? null : completed ? (
            !showResult && finishedActions
          ) : (
            <div className="ctrls">
              {legal.apDraw && (
                <button
                  className="mbtn apdraw"
                  disabled={!canAct}
                  onClick={() => dispatch({ type: "apDraw" })}
                  title="Rest 1 AP to draw 1 more card"
                >
                  AP Draw · −1 AP
                </button>
              )}
              {!replay && <button
                className="mbtn primary"
                disabled={!canAdvance}
                onClick={() => requestAction({ type: "advancePhase" })}
              >
                {view.phase.startsWith("end")
                  ? "End turn"
                  : view.phase.startsWith("draw")
                    ? "Skip AP Draw"
                    : "End Phase"}{" "}
              </button>}
              <button
                className="mbtn"
                disabled={replay || !canAct}
                onClick={() => replay ? onConcede() : setConfirmConcede(true)}
              >
                {replay ? "Exit Replay" : "Concede"}
              </button>
            </div>
          )}
        </aside>
      </div>
      {pendingConfirm && !completed && (
        <div
          className="match-overlay"
          role="dialog"
          aria-modal="true"
          aria-label={pendingConfirm.title}
        >
          <div className="match-dialog">
            <div className="panel-title">{pendingConfirm.title}</div>
            <p className="prompt-msg">{pendingConfirm.message}</p>
            <div className="prompt-actions">
              <button className="mbtn" onClick={() => setPendingConfirm(null)}>
                Cancel
              </button>
              <button
                className="mbtn primary"
                onClick={() => {
                  const { action } = pendingConfirm;
                  setPendingConfirm(null);
                  dispatch(action);
                }}
              >
                {pendingConfirm.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
      {showTutorial && (
        <div
          className="match-overlay tutorial-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="How to play"
        >
          <TutorialGuide embedded onClose={() => setShowTutorial(false)} />
        </div>
      )}
      {confirmConcede && !completed && (
        <div
          className="match-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Concede match"
        >
          <div className="match-dialog">
            <div className="panel-title">Concede match?</div>
            <p className="prompt-msg">
              This ends the match and counts as a loss.
            </p>
            <div className="prompt-actions">
              <button className="mbtn" onClick={() => setConfirmConcede(false)}>
                Keep playing
              </button>
              <button
                className="mbtn danger"
                onClick={() => {
                  setConfirmConcede(false);
                  onConcede();
                }}
              >
                Concede
              </button>
            </div>
          </div>
        </div>
      )}
      {!replay && showResult && result && (
        <div
          className="match-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Match result"
        >
          <div className="match-dialog match-result">
            {showRankChangeAnimation && rankChange ? (
              <div
                className={`rank-change-animation ${rankChange.direction}`}
                role="status"
                aria-live="polite"
                aria-label={`${rankChange.direction === "promotion" ? "Rank up" : "Rank down"}: ${rankChange.previousTierName} to ${rankChange.tierName}`}
              >
                <span className="rank-change-kicker">
                  {rankChange.direction === "promotion" ? "RANK UP" : "RANK DOWN"}
                </span>
                <div className="rank-change-badges" aria-hidden="true">
                  <div className="rank-change-old">
                    <img src={rankChange.previousTierImageUrl} alt="" />
                    <span>{rankChange.previousTierName}</span>
                  </div>
                  <span className="rank-change-arrow">›</span>
                  <div className="rank-change-new">
                    <img src={rankChange.tierImageUrl} alt="" />
                    <span>{rankChange.tierName}</span>
                  </div>
                </div>
              </div>
            ) : <>
            <div className="result-label">Match over</div>
            <div className={"result-title " + result.outcome}>
              {result.outcome === "victory"
                ? "Victory"
                : result.outcome === "defeat"
                  ? "Defeat"
                  : "Game over"}
            </div>
            <p className="result-detail">{result.detail}</p>
            {rankedProgress && (
              <div className="result-ranked-progress" aria-label="Ranked points update">
                {!rankedProgress.isRanked ? (
                  <>
                    {rankedProgress.tierImageUrl && (
                      <img className="result-ranked-image" src={rankedProgress.tierImageUrl} alt="Unranked" />
                    )}
                    <span className="result-ranked-change">
                      {rankedProgress.placementGamesRemaining} placement {rankedProgress.placementGamesRemaining === 1 ? "game" : "games"} remaining
                    </span>
                  </>
                ) : <>
                {rankedProgress.tierImageUrl && (
                  <img
                    className="result-ranked-image"
                    src={rankedProgress.tierImageUrl}
                    alt={`${rankedProgress.tierName} rank`}
                  />
                )}
                <div className="result-ranked-name-row">
                  <strong className="result-ranked-name">{rankedProgress.tierName}</strong>
                  {rankedProgress.top100 && <span className="result-ranked-top100">TOP 100</span>}
                </div>
                {rankedProgress.displayedPointsChange !== null ? (
                  <span className="result-ranked-change">
                    {rankedProgress.displayedPointsChange > 0 ? "+" : ""}
                    {rankedProgress.displayedPointsChange} rank points
                  </span>
                ) : <span className="result-ranked-change">Rank revealed after placements</span>}
                {rankedProgress.displayedPoints !== null && (
                  <span className="result-ranked-total">
                    {rankedProgress.displayedPoints.toLocaleString()} RP · Tier {rankedProgress.tier}
                  </span>
                )}
                </>}
              </div>
            )}
            {reward && (
              <div className="result-reward">
                <span className="result-reward-balance">
                  <span className="result-coin" aria-hidden="true">
                    S
                  </span>{" "}
                  Reward earned: {reward.points} schmeckles
                </span>
                <span
                  className="result-reward-breakdown"
                  tabIndex={0}
                  aria-label={`Reward calculation: ${reward.outcome}, ${reward.endingRound} rounds, ${reward.modeRate} schmeckles per round, capped at ${reward.modeCap}.`}
                >
                  How was this calculated?
                  <span className="result-reward-tooltip" role="tooltip">
                    {reward.wasConceded && reward.endingRound <= 1
                      ? "Round 1 concession: both players earn 0 schmeckles."
                      : `${reward.modeRate} ${reward.mode === "private" ? "custom lobby" : reward.mode} schmeckles per round x ${reward.endingRound} rounds, capped at ${reward.modeCap} = ${reward.victorySchmeckles} victory schmeckles. ${reward.outcome === "defeat" ? `Defeat reward: floor(${reward.victorySchmeckles} x 75%) = ${reward.points} schmeckles.` : `Victory reward: ${reward.points} schmeckles.`}`}
                  </span>
                </span>
              </div>
            )}
            {displayedBalance !== null && (
              <div className="result-reward-current-balance">
                Current balance:{" "}
                <span className="result-coin" aria-hidden="true">
                  S
                </span>{" "}
                {displayedBalance.toLocaleString()} schmeckles
              </div>
            )}
            {finishedActions}
            <button
              className="mbtn ghost"
              onClick={() => setResultDismissed(true)}
            >
              View final board
            </button>
            </>}
          </div>
        </div>
      )}
      {sidelineOf && (
        <SidelineModal
          side={sidelineOf === "you" ? view.you : view.opponent}
          onClose={() => setSidelineOf(null)}
        />
      )}
      {logOpen && (
        <div className="log-modal-overlay" onClick={() => setLogOpen(false)}>
          <div
            className="log-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="log-modal-header">
              <span className="log-modal-title">Match Action Log</span>
              <button
                className="log-toggle-btn"
                onClick={() => setLogOpen(false)}
              >
                Close
              </button>
            </div>
            <ul className="log-modal-list">
              {view.log.map((entry, i) => (
                <li
                  key={i}
                  className={
                    entry.includes("Event played:") ? "log-event" : undefined
                  }
                >
                  {entry}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}

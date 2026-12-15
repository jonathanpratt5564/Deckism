// One interaction surface for practice, casual, ranked and private matches.
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Snowflake } from "lucide-react";
import { cardsById } from "../../../shared/src/cards/index";
import { cardImageUrl } from "../lib/api";
import type { ActiveAttackView, LegalGameActions, MatchAction } from "../../../shared/src/match";
import type { LifeReveal } from "../../../shared/src/effectTypes";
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
  actionableIds: string[];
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
  nullifyImpact: "Nullify Impact",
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
  else if (hl.actionableIds.includes(slot.instanceId)) cls += " actionable";
  if (slot.armedEffects?.length) cls += " armed";
  if (slot.frozen) cls += " frozen";
  if (hl.targeting) {
    if (hl.pickedIds.includes(slot.instanceId)) cls += " picked";
    else if (hl.targetIds.includes(slot.instanceId)) cls += " target";
    else if (hl.selectedId !== slot.instanceId) cls += " dim";
  }

  return (
    <div
      className={cls}
      data-inspect-card={slot.instanceId}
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
      {!!slot.underCount && <span style={{ position: "absolute", top: 2, right: 2, zIndex: 2, background: "#171a29", color: "white", padding: "2px 5px", borderRadius: 5, fontSize: 11 }}>
        {slot.underCount} under
      </span>}
      {slot.frozen && (
        <span className="frozen-banner" aria-label="Frozen">
          <Snowflake size={12} strokeWidth={2.4} aria-hidden="true" />
          <span>Frozen</span>
        </span>
      )}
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
  sidelineActionable,
  onViewSideline,
  onViewRemoval,
}: {
  side: SideView;
  mine: boolean;
  look?: PlayerLook;
  sidelineActionable?: boolean;
  onViewSideline: () => void;
  onViewRemoval: () => void;
}) {
  const sidelineCount = side.sidelineCount ?? side.sideline?.length ?? 0;
  const removalCount = side.removalCount ?? side.removal?.length ?? 0;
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
        className={`pstat pbtn${sidelineActionable ? " actionable" : ""}`}
        onClick={onViewSideline}
        aria-label={`View ${side.name} sideline (${sidelineCount} cards)`}
      >
        <span>Sideline</span>
        <strong>{sidelineCount}</strong>
      </button>

      <button
        className="pstat pbtn"
        onClick={onViewRemoval}
        aria-label={`View ${side.name} removal (${removalCount} cards)`}
      >
        <span>Removal</span>
        <strong>{removalCount}</strong>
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

function AttackCutIn({
  attack,
  mine,
}: {
  attack: ActiveAttackView;
  mine: boolean;
}) {
  const card = cardsById[attack.cardId];
  const name = card?.name ?? attack.cardId;
  const delta = attack.bp - attack.baseBp;
  const bpClass = delta > 0 ? " up" : delta < 0 ? " down" : "";
  const modifiers = keywordLabels(attack.keywords);
  return (
    <aside
      key={`${attack.instanceId}-${attack.bp}`}
      className={`attack-cutin${mine ? " mine" : " opp"}`}
      role="status"
      aria-label="Attacking card cut-in"
    >
      <div className="attack-cutin-art">
        <CardArt cardId={attack.cardId} className="attack-cutin-img" />
      </div>
      <div className="attack-cutin-body">
        <div className="attack-cutin-eyebrow">
          {attack.snipeTargetName ? `SNIPE → ${attack.snipeTargetName}` : "ATTACKING"}
        </div>
        <div className="attack-cutin-name">{name}</div>
        <div className="attack-cutin-bp-row">
          <span className={`attack-cutin-bp${bpClass}`}>{attack.bp}</span>
          <span className="attack-cutin-unit">BP</span>
        </div>
        {delta !== 0 && (
          <div className="attack-cutin-delta-row">
            <span className={`attack-cutin-delta${bpClass}`}>
              {delta > 0 ? `+${delta}` : delta}
            </span>
            <span className="attack-cutin-base">Base {attack.baseBp}</span>
          </div>
        )}
        {modifiers.length > 0 && (
          <div className="attack-cutin-mods">
            {modifiers.map((label) => (
              <span key={label} className="attack-cutin-chip">
                {label}
              </span>
            ))}
          </div>
        )}
      </div>
    </aside>
  );
}

function Band({
  side,
  mine,
  canControl = mine,
  look,
  hl,
  sidelineActionable,
  activeAttack,
  onCard,
  onHover,
  onDrop,
  onViewSideline,
  onViewRemoval,
}: {
  side: SideView;
  mine: boolean;
  canControl?: boolean;
  look?: PlayerLook;
  hl: Highlights;
  sidelineActionable?: boolean;
  activeAttack?: ActiveAttackView;
  onCard: (slot: SlotView) => void;
  onHover: Hover;
  onDrop: (line: Line) => void;
  onViewSideline: () => void;
  onViewRemoval: () => void;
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
        sidelineActionable={sidelineActionable}
        onViewSideline={onViewSideline}
        onViewRemoval={onViewRemoval}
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

      {activeAttack && <AttackCutIn attack={activeAttack} mine={mine} />}
    </div>
  );
}

function PileModal({
  abilities,
  onActivate,
  side,
  zone,
  onClose,
}: {
  side: SideView;
  zone: "sideline" | "removal";
  abilities: LegalGameActions["abilities"];
  onActivate: (id: string, index: number) => void;
  onClose: () => void;
}) {
  const cards = zone === "sideline" ? side.sideline : side.removal;
  const count = (zone === "sideline" ? side.sidelineCount : side.removalCount) ?? cards?.length ?? 0;
  const zoneTitle = zone === "sideline" ? "Sideline" : "Removal";
  return (
    <div className="log-modal-overlay" onClick={onClose}>
      <div
        className="log-modal"
        role="dialog"
        aria-modal
        aria-label={`${side.name} ${zone}`}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="log-modal-header">
          <span className="log-modal-title">
            {side.name} {zoneTitle} ({count})
          </span>
          <button className="log-toggle-btn" onClick={onClose}>
            Close
          </button>
        </div>
        {!cards ? (
          <p className="sideline-empty">
            The server isn't sending {zone} cards yet, only the count.
          </p>
        ) : cards.length === 0 ? (
          <p className="sideline-empty">No cards in the {zone}.</p>
        ) : (
          <div className="sideline-grid">
            {cards.map((card) => (
              <div key={card.instanceId} className="sideline-card">
                <div className="sideline-art">
                  <CardArt cardId={card.cardId} className="cart" />
                </div>
                <span>{cardsById[card.cardId]?.name ?? card.cardId}</span>
                {abilities.filter(ability => ability.instanceId === card.instanceId).map(ability => (
                  <button className="mbtn" key={ability.abilityIndex} onClick={() => onActivate(card.instanceId, ability.abilityIndex)}>
                    {ability.label}
                  </button>
                ))}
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
  lifeReveal?: LifeReveal;
  onLifeRevealDone?: (id: number) => void;
  legal: LegalGameActions;
  prompt?: MatchPrompt;
  waitingForEffect?: boolean;
  controlOpponent?: boolean;
  canAct: boolean;
  error?: string;
  status?: string;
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

const LIFE_REVEAL_MS = 2500;
const LIFE_REVEAL_FADE_MS = 260;

function LifeRevealBanner({ reveal, onDone }: {
  reveal: LifeReveal;
  onDone: (id: number) => void;
}) {
  const card = cardsById[reveal.cardId];
  const trigger = card?.triggerText?.trim();
  useEffect(() => {
    const timer = window.setTimeout(() => onDone(reveal.id), LIFE_REVEAL_MS + LIFE_REVEAL_FADE_MS);
    return () => window.clearTimeout(timer);
  }, [onDone, reveal.id]);

  return (
    <div
      className="match-life-reveal"
      role="status"
      aria-label="Life card revealed"
      style={{
        "--life-reveal-time": `${LIFE_REVEAL_MS}ms`,
        "--life-reveal-fade": `${LIFE_REVEAL_FADE_MS}ms`,
      } as CSSProperties}
    >
      <h2 className="life-reveal-title">{card?.name ?? reveal.cardId}</h2>
      <div className="life-reveal-art">
        <CardArt cardId={reveal.cardId} className="life-reveal-image" />
      </div>
      {trigger && trigger !== "-" && <p className="life-reveal-trigger">{trigger}</p>}
      <span className="life-reveal-countdown" aria-hidden="true" />
    </div>
  );
}

export function MatchBoard({
  view,
  lifeReveal,
  onLifeRevealDone,
  legal,
  prompt,
  waitingForEffect = false,
  controlOpponent = false,
  canAct,
  error,
  status,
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
  const [pileView, setPileView] = useState<{ side: "you" | "opponent"; zone: "sideline" | "removal" } | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [underOrder, setUnderOrder] = useState<Record<string, string[]>>({});
  const [hovered, setHovered] = useState<string | null>(null);
  const [choiceSelection, setChoiceSelection] = useState<{
    key: string;
    ids: string[];
  }>({
    key: "",
    ids: [],
  });
  const [snipeTarget, setSnipeTarget] = useState<string | null>(null);
  const [logOpen, setLogOpen] = useState(false);
  const [logPreviewOpen, setLogPreviewOpen] = useState(false);
  const activeSide = controlOpponent ? view.opponent : view.you;
  const otherSide = controlOpponent ? view.you : view.opponent;
  const fieldSlots = [
    ...view.you.frontLine,
    ...view.you.energyLine,
    ...view.opponent.frontLine,
    ...view.opponent.energyLine,
  ];
  const allSlots = [...view.you.hand, ...view.opponent.hand, ...fieldSlots];
  const fieldIds = fieldSlots.map((slot) => slot.instanceId);
  const handIds = activeSide.hand.map((slot) => slot.instanceId);
  const sidelineIds = (activeSide.sideline ?? []).map((card) => card.instanceId);
  const sidelineChoiceCards =
    prompt?.status === "requiresTarget" && !prompt.arrange
      ? (prompt.choiceCards ?? []).filter((card) => sidelineIds.includes(card.instanceId))
      : [];
  const directChoiceIds =
    prompt?.status === "requiresTarget" && !prompt.arrange
      ? [fieldIds, handIds, sidelineIds]
          .filter((ids) => prompt.targetInstanceIds?.some((id) => ids.includes(id)))
          .flat()
      : undefined;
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
  const moveDestination = activeSide.frontLine.some(card => card.instanceId === selected) ? "energyLine" : "frontLine";
  const selectedMover = legal.moves.includes(selected ?? "");
  const fullDestination = selectedMover && activeSide[moveDestination].length >= 4;
  const frontCap = Math.max(
    0,
    4 -
      activeSide.frontLine.reduce(
        (sum, slot) => sum + (cardsById[slot.cardId]?.frontLineCapacityReduction ?? 0),
        0,
      ) -
      (selectedHand && !activeSide.frontLine.some((slot) => slot.instanceId === selectedHand.instanceId)
        ? cardsById[selectedHand.cardId]?.frontLineCapacityReduction ?? 0
        : 0),
  );
  const playFullLines =
    play && !play.event
      ? play.lines.filter((line) =>
          line === "frontLine"
            ? activeSide.frontLine.length >= frontCap
            : activeSide.energyLine.length >= 4,
        )
      : [];
  const ordinaryActions = canAct && !waitingForEffect && !prompt && !completed;
  const ownSidelineCount = view.you.sidelineCount ?? view.sidelines;
  const ownRemovalCount = view.you.removalCount ?? view.discards;
  const ownSidelineActionable =
    ordinaryActions &&
    legal.abilities.some((ability) =>
      view.you.sideline?.some((card) => card.instanceId === ability.instanceId),
    );
  const attack = ordinaryActions ? legal.attacks.find((action) => action.instanceId === selected) : undefined;
  const sourceAbilities = ordinaryActions ? legal.abilities.filter((ability) => ability.instanceId === selected) : [];
  const reviewedTarget = attack?.snipeTargetIds.find((id) => id === snipeTarget);
  const attackAction: MatchAction | undefined = attack && {
    type: "attack",
    instanceId: attack.instanceId,
    ...(reviewedTarget && { targetInstanceId: reviewedTarget }),
  };
  const attackConfirmation = attackAction && confirmationFor(attackAction, settings, view.phase);
  const reviewingCardAction = Boolean(attack || sourceAbilities.length);
  const previewTitle = attack ? "Attack preview" : sourceAbilities.length ? "Ability preview" : "Card inspect";
  const sidebar = useRef<HTMLElement>(null);
  const board = useRef<HTMLDivElement>(null);
  const cardInspect = useRef<HTMLElement>(null);

  useEffect(() => {
    const boardElement = board.current;
    if (!boardElement) return;

    function scrollInspect(event: WheelEvent) {
      const preview = cardInspect.current;
      const card = event.target instanceof Element && event.target.closest("[data-inspect-card]");
      if (!preview || !card || card.getAttribute("data-inspect-card") !== preview.dataset.previewCard ||
          event.ctrlKey || Math.abs(event.deltaY) <= Math.abs(event.deltaX) ||
          preview.scrollHeight <= preview.clientHeight) return;

      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? preview.clientHeight : 1;
      event.preventDefault();
      preview.scrollTop += event.deltaY * unit;
    }

    boardElement.addEventListener("wheel", scrollInspect, { passive: false });
    return () => boardElement.removeEventListener("wheel", scrollInspect);
  }, []);
  useEffect(() => {
    if (reviewingCardAction && sidebar.current) sidebar.current.scrollTop = 0;
  }, [selected, reviewingCardAction]);
  const isBlock = prompt?.abilityIndex === -2;
  const shownPrompt: MatchPrompt | undefined =
    isBlock && prompt && !(prompt.targetInstanceIds ?? []).length
      ? {
          ...prompt,
          message:
            "You're being attacked, and none of your characters can block.",
        }
      : prompt;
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
  const abilityDropLines = sourceAbilities
    .map((ability) => ability.playLine)
    .filter((line): line is "frontLine" | "energyLine" => Boolean(line));
  const hl: Highlights = {
    selectedId: selected,
    targeting: prompt?.status === "requiresTarget" || targetIds.length > 0,
    targetIds,
    pickedIds: reviewedTarget ? [reviewedTarget] : picked,
    dropLines:
      ordinaryActions
        ? selectedMover
          ? [moveDestination]
          : abilityDropLines.length
            ? abilityDropLines
            : (play?.lines ?? [])
        : [],
    movableIds: ordinaryActions ? legal.moves : [],
    actionableIds: ordinaryActions
      ? [...legal.abilities.map((ability) => ability.instanceId), ...legal.attacks.map((action) => action.instanceId)]
      : [],
  };
  const inspected = allSlots.find(
    (card) => card.instanceId === (reviewingCardAction ? selected : hovered ?? selected),
  );
  const under = inspected && [...activeSide.frontLine, ...activeSide.energyLine].includes(inspected)
    ? [...(inspected.privateUnder ?? [])] : [];
  const order = underOrder[inspected?.instanceId ?? ""] ?? [];
  under.sort((a,b) => order.indexOf(a.instanceId) - order.indexOf(b.instanceId));
  const definition = inspected ? cardsById[inspected.cardId] : undefined;
  const dispatch = (action: MatchAction) => {
    if (!canAct) return;
    setSelected(null);
    setSnipeTarget(null);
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
    if (max === 1 && !prompt.arrange) {
      submit({ targetInstanceIds: [id] });
      return;
    }
    setPicked(
      picked.includes(id)
        ? picked.filter((value) => value !== id)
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
    if (!ordinaryActions) return;
    setSnipeTarget(null);
    setSelected(selected === slot.instanceId ? null : slot.instanceId);
  }
  function clickBoard(slot: SlotView) {
    if (prompt?.status === "requiresTarget") {
      toggleTarget(slot.instanceId);
      return;
    }
    if (!ordinaryActions) return;
    if (selectedHand && play?.raidTargetIds.includes(slot.instanceId)) {
      requestAction({
        type: "playCard",
        instanceId: selectedHand.instanceId,
        raidTargetId: slot.instanceId,
      });
      return;
    }
    if (attack?.snipeTargetIds.includes(slot.instanceId)) {
      if (settings.confirmAttack) {
        setSnipeTarget(reviewedTarget === slot.instanceId ? null : slot.instanceId);
      } else {
        dispatch({ type: "attack", instanceId: attack.instanceId, targetInstanceId: slot.instanceId });
      }
      return;
    }
    const clickedAttack = legal.attacks.find((action) => action.instanceId === slot.instanceId);
    if (!settings.confirmAttack && clickedAttack && !clickedAttack.snipeTargetIds.length) {
      dispatch({ type: "attack", instanceId: slot.instanceId });
      return;
    }
    setSnipeTarget(null);
    setSelected(selected === slot.instanceId ? null : slot.instanceId);
  }
  function drop(line: Line) {
    if (!ordinaryActions || !hl.dropLines.includes(line)) return;
    const abilityForLine = sourceAbilities.find((ability) => ability.playLine === line);
    if (abilityForLine)
      dispatch({ type: "activateAbility", instanceId: abilityForLine.instanceId, abilityIndex: abilityForLine.abilityIndex });
    else if (selectedMover && selected)
      dispatch({ type: moveDestination === "energyLine" ? "moveToEnergy" : "moveToFront", instanceId: selected });
    else if (selectedHand)
      requestAction({ type: "playCard", instanceId: selectedHand.instanceId, line });
  }
  function submit(choice: MatchChoice) {
    if (!prompt) return;
    const isSkip =
      (choice.targetInstanceIds && choice.targetInstanceIds.length === 0) ||
      choice.option === "no";
    if (settings.confirmEffect && !isSkip) {
      setPendingConfirm({
        title: "Confirm effect choice?",
        message: prompt.message,
        confirmLabel: "Confirm",
        action: { type: "resolveEffect", choice },
      });
      return;
    }
    dispatch({ type: "resolveEffect", choice });
  }
  const centerEffect = view.activeEffect;
  const centerEffectCard = centerEffect?.sourceCardId ? cardsById[centerEffect.sourceCardId] : undefined;
  const hint =
    selectedHand && ordinaryActions
      ? abilityDropLines.length
        ? `Click a glowing ${abilityDropLines[0] === "frontLine" ? "front-line" : "energy-line"} slot to activate ${cardsById[selectedHand.cardId]?.name}.`
        : play
          ? play.event
            ? `Play ${cardsById[selectedHand.cardId]?.name} using the button below.`
            : play.lines.length
              ? `Click a glowing slot to play ${cardsById[selectedHand.cardId]?.name}.`
              : "Click a glowing character to raid onto it."
          : "This card cannot be played right now."
      : selectedMover && ordinaryActions
        ? fullDestination ? "Choose how to make room on the other line." : moveDestination === "frontLine" ? "Click a glowing front-line slot to move this character." : "Click a glowing energy-line slot to use Step."
        : "";
  const canAdvance =
    ordinaryActions &&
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
    <div className={view.yourTurn && !completed && !readOnly ? "match match-your-turn" : "match"}>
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
          <button
            type="button"
            className={`badge badge-btn${ownSidelineActionable ? " actionable" : ""}`}
            onClick={() => setPileView({ side: "you", zone: "sideline" })}
          >
            Sideline {ownSidelineCount}
          </button>
          <button
            type="button"
            className="badge badge-btn"
            onClick={() => setPileView({ side: "you", zone: "removal" })}
          >
            Removal {ownRemovalCount}
          </button>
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
              (view.phase.startsWith(phase)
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
        {lifeReveal && onLifeRevealDone && !readOnly && (
          <LifeRevealBanner key={lifeReveal.id} reveal={lifeReveal} onDone={onLifeRevealDone} />
        )}
        <div className="board" ref={board}>
          <div className="arena">
            <Band
              side={view.opponent}
              mine={false}
              canControl={controlOpponent}
              look={looks?.opponent}
              hl={hl}
              activeAttack={view.activeAttack?.side === "opponent" ? view.activeAttack : undefined}
              onCard={clickBoard}
              onHover={setHovered}
              onDrop={drop}
              onViewSideline={() => setPileView({ side: "opponent", zone: "sideline" })}
              onViewRemoval={() => setPileView({ side: "opponent", zone: "removal" })}
            />
            {centerEffect ? (
              <div className="center-effect-banner" role="status" aria-live="polite">
                {centerEffect.sourceCardId && (
                  <div className="center-effect-art">
                    <CardArt cardId={centerEffect.sourceCardId} className="center-effect-img" />
                  </div>
                )}
                <div className="center-effect-body">
                  <div className="center-effect-head">
                    <strong>{centerEffectCard?.name ?? "Effect"}</strong>
                    <span>
                      {centerEffect.actor === "you" ? view.you.name : view.opponent.name}
                    </span>
                  </div>
                  <p className="center-effect-msg">{centerEffect.message}</p>
                  {centerEffectCard?.abilityText && centerEffectCard.abilityText !== "-" && (
                    <p className="center-effect-text">{centerEffectCard.abilityText}</p>
                  )}
                </div>
              </div>
            ) : (
              <div className="combat">Combat Area</div>
            )}
            <Band
              side={view.you}
              mine
              canControl={!controlOpponent}
              look={looks?.you}
              hl={hl}
              sidelineActionable={ownSidelineActionable}
              activeAttack={view.activeAttack?.side === "you" ? view.activeAttack : undefined}
              onCard={clickBoard}
              onHover={setHovered}
              onDrop={drop}
              onViewSideline={() => setPileView({ side: "you", zone: "sideline" })}
              onViewRemoval={() => setPileView({ side: "you", zone: "removal" })}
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
                  data-inspect-card={slot.instanceId}
                  className={
                    "hcard" +
                    (selected === slot.instanceId ? " selected" : "") +
                    (ordinaryActions &&
                    legal.plays.some(
                      (play) => play.instanceId === slot.instanceId,
                    )
                      ? " playable"
                      : "") +
                    (hl.actionableIds.includes(slot.instanceId)
                      ? " actionable"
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
                  aria-pressed={prompt?.status === "requiresTarget" && targetIds.includes(slot.instanceId) ? picked.includes(slot.instanceId) : undefined}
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
        <aside className="sidebar" ref={sidebar}>
          {ordinaryActions && fullDestination && (
            <button className="mbtn primary" onClick={() => drop(moveDestination)}>
              Move to {moveDestination === "energyLine" ? "energy" : "front"} line
            </button>
          )}
          {ordinaryActions && playFullLines.map((line) => (
            <button key={line} className="mbtn primary" onClick={() => drop(line)}>
              Play to {line === "energyLine" ? "energy" : "front"} line
            </button>
          ))}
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
                directChoiceIds={directChoiceIds}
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
          <section
            className={`panel inspect${reviewingCardAction ? " card-action-preview" : ""}${definition ? "" : " empty"}`}
            aria-label={previewTitle}
            ref={cardInspect}
            data-preview-card={inspected?.instanceId}
          >
            <div className="panel-title">
              {previewTitle}
            </div>
            {!!view.revealedUnder?.length && (
              <div role="status">Revealed from underneath
                {view.revealedUnder.map((id, index) => <div key={index}>{cardsById[id]?.name} ({id})</div>)}
              </div>
            )}
            {definition && inspected ? (
              <>
                <div key={`art-${inspected.instanceId}`} className="inspect-card">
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
                {!!inspected.armedEffects?.length && (
                  <div className="inspect-armed" role="status">
                    <strong>Active / Ready Effects</strong>
                    <ul>
                      {inspected.armedEffects.map((effect) => (
                        <li key={effect}>{effect}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {definition.abilityText && definition.abilityText !== "-" && (
                  <p className="inspect-effect">{definition.abilityText}</p>
                )}
                {attackAction && (
                  <div className="card-action-details">
                    <strong>{reviewedTarget ? `Snipe ${nameOf(reviewedTarget, otherSide.frontLine)}` : "Declare attack"}</strong>
                    {attackConfirmation && <p>{attackConfirmation.message}</p>}
                    {attack?.snipeTargetIds.length && !reviewedTarget ? (
                      <p>Select a highlighted enemy to preview a Snipe attack.</p>
                    ) : null}
                  </div>
                )}
                {!reviewingCardAction && definition.triggerText && definition.triggerText !== "-" && (
                  <p className="inspect-effect trigger">
                    {definition.triggerText}
                  </p>
                )}
                {reviewingCardAction && (
                  <div className="card-action-controls">
                    {sourceAbilities.filter((ability) => !ability.playLine).map(({ instanceId, abilityIndex }) => (
                      <button
                        key={abilityIndex}
                        className="mbtn primary"
                        type="button"
                        onClick={() => dispatch({ type: "activateAbility", instanceId, abilityIndex })}
                      >
                        {sourceAbilities.length === 1 ? "Activate ability" : `Activate ability ${abilityIndex + 1}`}
                      </button>
                    ))}
                    {attackAction && (
                      <button className="mbtn primary" type="button" onClick={() => dispatch(attackAction)}>
                        {reviewedTarget ? "Snipe" : "Attack"}
                      </button>
                    )}
                    <button className="mbtn" type="button" onClick={() => {
                      setSnipeTarget(null);
                      if (!reviewedTarget) setSelected(null);
                    }}>Back</button>
                  </div>
                )}
                {under.length > 0 && (
                  <details key={`under-${inspected.instanceId}`} className="inspect-under">
                    <summary>Inspect {under.length} face-down (private)</summary>
                    {under.map((base, index) => (
                      <div key={base.instanceId} className="inspect-under-entry">
                        <div className="inspect-under-card">
                          <CardArt cardId={base.cardId} className="inspect-img" />
                        </div>
                        <div className="inspect-under-meta">
                          <span>{cardsById[base.cardId]?.name} - {base.cardId}</span>
                          {index > 0 && <button type="button" className="mbtn" onClick={() => {
                            const ids = under.map(c => c.instanceId);
                            [ids[index-1], ids[index]] = [ids[index], ids[index-1]];
                            setUnderOrder(prev => ({ ...prev, [inspected.instanceId]: ids }));
                          }}>Move up</button>}
                        </div>
                      </div>
                    ))}
                  </details>
                )}
              </>
            ) : (
              <div className="inspect-text">
                Hover or click a card to see its details.
              </div>
            )}
          </section>
          {hint && !prompt && <p className="hint">{hint}</p>}
          {(onReset || extraActions || (ordinaryActions && (play?.event || play?.raidTargetIds.length))) ? (
          <section className="panel">
            <div className="panel-title">
              {onReset ? "Local effect testing" : "Match actions"}
            </div>
            {onReset && (
              <p>You control both players. Current turn: {activeSide.name}.</p>
            )}
            {ordinaryActions && (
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
              </>
            )}
            {extraActions}
            {onReset && (
              <button
                className="mbtn"
                onClick={() => {
                  setSelected(null);
                  setSnipeTarget(null);
                  setPicked([]);
                  onReset();
                }}
              >
                Reset practice
              </button>
            )}
          </section>
          ) : null}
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
                onClick={() => (replay || !settings.confirmConcede ? onConcede() : setConfirmConcede(true))}
              >
                {replay ? "Exit Replay" : "Concede"}
              </button>
            </div>
          )}
          <div className="log-disclosure">
            <button
              type="button"
              className="log-toggle-btn"
              aria-expanded={logPreviewOpen}
              onClick={() => setLogPreviewOpen(!logPreviewOpen)}
            >
              Match Log
            </button>
            {logPreviewOpen && (
              <section className="panel log" aria-label="Match log preview">
                <div className="panel-title log-header">
                  <span>Match Log</span>
                  <button type="button" className="log-toggle-btn" onClick={() => setLogOpen(true)}>
                    Open Log
                  </button>
                </div>
                {summary && <p className="match-log-summary">{summary}</p>}
                <ul className="log-list">
                  {view.log.map((entry, i) => (
                    <li
                      key={i}
                      className={entry.includes("Event played:") ? "log-event" : undefined}
                      onClick={onReplayLogSelect ? () => onReplayLogSelect(i) : undefined}
                      role={onReplayLogSelect ? "button" : undefined}
                      tabIndex={onReplayLogSelect ? 0 : undefined}
                    >
                      {entry}
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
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
      {sidelineChoiceCards.length > 0 && prompt && canAct && !pendingConfirm && (
        <div className="log-modal-overlay">
          <div className="log-modal sideline-picker-modal" role="dialog" aria-modal aria-label={prompt.message}>
            <div className="log-modal-header">
              <span className="log-modal-title">{prompt.message}</span>
              {prompt.optional && (prompt.maximumTargets ?? 1) > 0 && (
                <button className="log-toggle-btn" type="button" onClick={() => submit({ targetInstanceIds: [] })}>
                  Skip
                </button>
              )}
            </div>
            <div className="sideline-grid">
              {sidelineChoiceCards.map((card) => {
                const eligible = prompt.targetInstanceIds?.includes(card.instanceId) ?? false;
                const isPicked = picked.includes(card.instanceId);
                const name = (card.cardId ? cardsById[card.cardId]?.name : undefined) ?? card.instanceId;
                return (
                  <button
                    key={card.instanceId}
                    type="button"
                    disabled={!eligible}
                    aria-pressed={isPicked}
                    aria-label={`Select ${name} from sideline`}
                    className={`sideline-card sideline-picker-card${isPicked ? " selected" : ""}`}
                    onClick={() => toggleTarget(card.instanceId)}
                  >
                    <div className="sideline-art">
                      {card.cardId ? <CardArt cardId={card.cardId} className="cart" /> : <span>{name}</span>}
                    </div>
                    <span>{name}</span>
                  </button>
                );
              })}
            </div>
            {(prompt.maximumTargets ?? 1) > 1 && (
              <div className="sideline-picker-actions">
                <span className="sideline-picker-count">
                  Selected {picked.length} of {prompt.minimumTargets ?? 0}–{prompt.maximumTargets}
                </span>
                <button
                  type="button"
                  className="mbtn primary"
                  disabled={picked.length < (prompt.minimumTargets ?? 0) || picked.length > (prompt.maximumTargets ?? 1)}
                  onClick={() => submit({ targetInstanceIds: picked })}
                >
                  Confirm selection
                </button>
              </div>
            )}
          </div>
        </div>
      )}
      {pileView && (
        <PileModal
          abilities={ordinaryActions ? legal.abilities : []}
          onActivate={(instanceId, abilityIndex) => {
            setPileView(null);
            dispatch({ type: "activateAbility", instanceId, abilityIndex });
          }}
          side={pileView.side === "you" ? view.you : view.opponent}
          zone={pileView.zone}
          onClose={() => setPileView(null)}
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

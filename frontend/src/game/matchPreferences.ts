// Rules for the gameplay settings: which actions ask "are you sure?" first,
// and when the turn moves on to the next phase by itself.
import type { LegalGameActions, MatchAction } from "../../../shared/src/match";
import type { GameSettings } from "../lib/gameSettings";

export interface ConfirmationText {
  title: string;
  message: string;
  confirmLabel: string;
}

// Conceding is never covered by a setting. It always asks first.
export const CONCEDE_ALWAYS_CONFIRMS = true;

const PHASE_NAMES: Record<string, string> = {
  draw: "Draw",
  move: "Movement",
  main: "Main",
  attack: "Attack",
  end: "End",
};

export function phaseName(phase: string) {
  const key = Object.keys(PHASE_NAMES).find((name) => phase.startsWith(name));
  return key ? PHASE_NAMES[key] : phase;
}

// Returns the dialog text when this action needs a confirmation,
// or null when it should happen immediately.
export function confirmationFor(
  action: MatchAction,
  settings: GameSettings,
  phase: string,
): ConfirmationText | null {
  if (action.type === "advancePhase") {
    if (phase.startsWith("end")) {
      return settings.confirmEndTurn
        ? { title: "End your turn?", message: "Your opponent will take their turn next.", confirmLabel: "End turn" }
        : null;
    }
    if (!settings.confirmEndPhase) return null;
    if (phase.startsWith("draw")) {
      return { title: "Skip AP Draw?", message: "You won't be able to AP Draw again this turn.", confirmLabel: "Skip AP Draw" };
    }
    return {
      title: `End the ${phaseName(phase)} Phase?`,
      message: "You can't go back to this phase this turn.",
      confirmLabel: "End Phase",
    };
  }
  if (action.type === "attack" && settings.confirmAttack) {
    return {
      title: action.targetInstanceId ? "Snipe this character?" : "Declare this attack?",
      message: "Once declared, the attack can't be taken back.",
      confirmLabel: action.targetInstanceId ? "Snipe" : "Attack",
    };
  }
  if (action.type === "playCard" && settings.confirmPlayCard) {
    return {
      title: action.raidTargetId ? "Raid with this card?" : "Play this card?",
      message: "The card's cost will be paid when it is played.",
      confirmLabel: action.raidTargetId ? "Raid" : "Play",
    };
  }
  return null;
}

// True when the player has anything they could still do this phase.
export function hasLegalActions(legal: LegalGameActions) {
  return (
    legal.plays.length > 0 ||
    legal.moves.length > 0 ||
    legal.abilities.length > 0 ||
    legal.attacks.length > 0 ||
    Boolean(legal.apDraw)
  );
}

// Auto phase moves on only when it's on, the player is allowed to advance,
// nothing is waiting on them, and there is no legal action left.
export function shouldAutoAdvance({
  enabled,
  canAdvance,
  legal,
  busy,
}: {
  enabled: boolean;
  canAdvance: boolean;
  legal: LegalGameActions;
  busy: boolean;
}) {
  return enabled && canAdvance && !busy && !hasLegalActions(legal);
}

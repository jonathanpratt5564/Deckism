export type SlotView = import("../../../shared/src/match").MatchCardView;

export type ApCard = import("../../../shared/src/match").MatchApCardView;
export interface PublicCard {
  instanceId: string;
  cardId: string;
}

export interface SideView {
  name: string;
  handCount: number;
  hand: SlotView[];
  deckCount: number;
  lifeCount: number;
  frontLine: SlotView[];
  energyLine: SlotView[];
  energyActive: number;
  energyTotal: number;
  ap: ApCard[];
  sideline?: PublicCard[];
  sidelineCount?: number;
  removal?: PublicCard[];
  removalCount?: number;
}

// A player's equipped cosmetics, as image URLs. Any of them can be missing,
// in which case the board uses its default look.
export interface PlayerLook {
  avatarUrl?: string; // profile picture, shown in the player box
  bannerUrl?: string; // profile banner, shown behind the player name and avatar
  boardUrl?: string; // map art, shown behind that player's half of the board
  cardBackUrl?: string; // card art, shown on that player's deck and face-down AP cards
}

export interface MatchView {
  revealedUnder?: string[];
  activeEffect?: {
    sourceCardId?: string;
    actor: "you" | "opponent";
    message: string;
  };
  activeAttack?: import("../../../shared/src/match").ActiveAttackView;
  engineState?: import("../../../shared/src/gameTypes").GameState;
  turn: number;
  phase: string;
  yourTurn: boolean;
  turnDeadlineAt?: number | null;
  opponentDisconnectDeadlineAt?: number | null;
  matchType: string;
  sidelines: number;
  discards: number;
  log: string[];
  abilitiesUsed: string[];
  you: SideView;
  opponent: SideView;
}

export type MatchViewReplay = {
  id: string;
  initial: Omit<MatchView, "engineState">;
  logEntries: { id: number; turn: number; text: string; message: string; snapshot: Omit<MatchView, "engineState"> }[];
};

export type MatchPrompt = Omit<
  import("../../../shared/src/effectTypes").EffectResolution,
  "sourceInstanceId" | "abilityIndex" | "status" | "message"
> & {
  status: "requiresTarget" | "requiresChoice";
  message: string;
  abilityIndex?: number;
};
export type MatchChoice =
  import("../../../shared/src/effectTypes").EffectChoice;

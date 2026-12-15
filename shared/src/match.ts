import type { MatchLogEntry } from "./matchLog";
import type { Deck } from "./deck";

export interface PreMatchState {
  id: string;
  mode: "casual" | "ranked" | "private";
  revision: number;
  cancelled?: string;
  players: {
    id: string;
    username: string;
    deck: Deck | null;
    ready: boolean;
    connected: boolean;
  }[];
}

export type MatchAction =
  | { type: "resolveEffect"; choice: import("./effectTypes").EffectChoice }
  | { type: "activateAbility"; instanceId: string; abilityIndex: number }
  | { type: "attack"; instanceId: string; targetInstanceId?: string }
  | {
      type: "playCard";
      instanceId: string;
      line?: "frontLine" | "energyLine";
      raidTargetId?: string;
    }
  | { type: "chooseFirstPlayer"; wantsFirst: boolean }
  | { type: "mulligan"; wantsMulligan: boolean }
  | { type: "advancePhase" }
  | { type: "apDraw" }
  | { type: "moveToFront" | "moveToEnergy"; instanceId: string }
  | {
      type: "playCharacter";
      instanceId: string;
      line: "frontLine" | "energyLine";
    };

export interface MatchActionRequest {
  matchId: string;
  requestId: string;
  expectedVersion: number;
  action: MatchAction;
}

// Legal interactions for the receiving player; no opponent hand information belongs here.
export interface LegalGameActions {
  plays: {
    instanceId: string;
    lines: ("frontLine" | "energyLine")[];
    raidTargetIds: string[];
    event: boolean;
  }[];
  moves: string[];
  abilities: { instanceId: string; abilityIndex: number; label: string; playLine?: "frontLine" | "energyLine" }[];
  attacks: { instanceId: string; snipeTargetIds: string[] }[];
  apDraw?: boolean;
}

export interface MatchGameView {
  revealedUnder?: string[];
  rankedProgress?: {
    displayedPointsChange: number | null;
    displayedPoints: number | null;
    gamesPlayed: number;
    placementGamesRemaining: number;
    isRanked: boolean;
    tier: number | null;
    tierName: string | null;
    tierImageUrl: string;
    rankChange: null | {
      direction: "promotion" | "demotion";
      previousTier: number;
      previousTierName: string;
      previousTierImageUrl: string;
      tier: number;
      tierName: string;
      tierImageUrl: string;
    };
    top100: boolean;
  };
  reward?: {
    points: number;
    balance: number | null;
    mode: "ranked" | "casual" | "private" | "tournament";
    modeRate: number;
    modeCap: number;
    endingRound: number;
    victorySchmeckles: number;
    outcome: "victory" | "defeat";
    defeatRate: number;
    wasConceded: boolean;
  };
  legalActions?: LegalGameActions;
  waitingForEffect?: boolean;
  activeEffect?: {
    sourceCardId?: string;
    actor: "you" | "opponent";
    message: string;
  };
  activeAttack?: ActiveAttackView;
  pendingEffect?: import("./effectTypes").EffectResolution;
  availableAbilities?: {
    instanceId: string;
    abilityIndex: number;
    label: string;
  }[];
  version: number;
  phase: string;
  turn: number;
  yourTurn: boolean;
  turnDeadlineAt?: number | null;
  opponentDisconnectDeadlineAt?: number | null;
  canChooseFirstPlayer: boolean;
  canMulligan: boolean;
  you: {
    name: string;
    hand: MatchCardView[];
    deckCount: number;
    lifeCount: number;
    ap: MatchApCardView[];
    frontLine: MatchCardView[];
    energyLine: MatchCardView[];
    energyActive: number;
    energyTotal: number;
    sideline?: { instanceId: string; cardId: string }[];
    sidelineCount: number;
    removal?: { instanceId: string; cardId: string }[];
    removalCount: number;
  };
  opponent: {
    name: string;
    handCount: number;
    deckCount: number;
    lifeCount: number;
    ap: MatchApCardView[];
    frontLine: MatchCardView[];
    energyLine: MatchCardView[];
    energyActive: number;
    energyTotal: number;
    sideline?: { instanceId: string; cardId: string }[];
    sidelineCount: number;
    removal?: { instanceId: string; cardId: string }[];
    removalCount: number;
  };
}

export interface ActiveAttackView {
  side: "you" | "opponent";
  instanceId: string;
  cardId: string;
  bp: number;
  baseBp: number;
  keywords?: Partial<
    Record<import("./abilityTypes").KeywordName, number | boolean>
  >;
  snipeTargetName?: string;
}

export interface MatchCardView {
  underCount?: number;
  privateUnder?: { instanceId: string; cardId: string }[];
  armedEffects?: string[];
  frozen?: boolean;
  apCost?: number;
  energyRequired?: number;
  keywords?: Partial<
    Record<import("./abilityTypes").KeywordName, number | boolean>
  >;
  cannotAttack?: boolean;
  instanceId: string;
  cardId: string;
  bp: number;
  gen: number;
  active: boolean;
}

export interface MatchGameUpdate {
  matchId?: string;
  view: MatchGameView;
  events: string[];
  lifeReveals?: import("./effectTypes").LifeReveal[];
}

export interface MatchActionReply {
  ok: boolean;
  requestId: string;
  version?: number;
  error?: string;
  view?: MatchGameView;
  events?: string[];
  lifeReveals?: import("./effectTypes").LifeReveal[];
}

// Public match metadata and the server-generated match history.
export interface MatchApCardView {
  faceUp: boolean;
  active: boolean;
  cardId?: string; // Revealed AP card art
}

export interface MatchPlayerSummary {
  id: string;
  username: string;
  connected: boolean;
  disconnectDeadlineAt?: number | null;
  disconnectCount?: number;
  disconnectTimerDisabled?: boolean;
  standardPlayTimerOnly?: boolean;
}

export interface MatchResult {
  winnerId: string | null;
  loserId: string;
  reason: "resigned" | "disconnect_timeout" | "life" | "play_timeout";
}

export interface PublicMatchState {
  id: string;
  matchId: string;
  status: "waiting" | "ready" | "completed";
  matchType: "casual" | "ranked" | "private" | "tournament";
  tournamentCode?: string | null;
  turn: number;
  round: number;
  phase: string;
  players: MatchPlayerSummary[];
  // Player IDs that have already requested a rematch for this completed match.
  rematchRequestedBy?: string[];
  log: string[];
  logEntries: MatchLogEntry[];
  result?: MatchResult;
}

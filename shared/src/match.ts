import type { MatchLogEntry } from "./matchLog";

export type MatchAction =
  | { type: "resolveEffect"; choice: import("./effectTypes").EffectChoice }
  | { type: "activateAbility"; instanceId: string; abilityIndex: number }
  | { type: "attack"; instanceId: string; targetInstanceId?: string }
  | { type: "playCard"; instanceId: string; line?: "frontLine" | "energyLine"; raidTargetId?: string }
  | { type: "chooseFirstPlayer"; wantsFirst: boolean }
  | { type: "mulligan"; wantsMulligan: boolean }
  | { type: "advancePhase" }
  | { type: "moveToFront"; instanceId: string }
  | { type: "playCharacter"; instanceId: string; line: "frontLine" | "energyLine" };

export interface MatchActionRequest {
  matchId: string;
  requestId: string;
  expectedVersion: number;
  action: MatchAction;
}

export interface MatchGameView {
  waitingForEffect?: boolean;
  pendingEffect?: import("./effectTypes").EffectResolution;
  availableAbilities?: { instanceId: string; abilityIndex: number; label: string }[];
  version: number;
  phase: string;
  turn: number;
  yourTurn: boolean;
  canChooseFirstPlayer: boolean;
  canMulligan: boolean;
  you: {
    name: string;
    hand: { instanceId: string; cardId: string; bp: number; gen: number; active: boolean }[];
    deckCount: number;
    lifeCount: number;
    ap: { faceUp: boolean; active: boolean }[];
    frontLine: MatchCardView[];
    energyLine: MatchCardView[];
    energyActive: number;
    energyTotal: number;
    sidelineCount: number;
    removalCount: number;
  };
  opponent: {
    name: string;
    handCount: number;
    deckCount: number;
    lifeCount: number;
    ap: { faceUp: boolean; active: boolean }[];
    frontLine: MatchCardView[];
    energyLine: MatchCardView[];
    energyActive: number;
    energyTotal: number;
    sidelineCount: number;
    removalCount: number;
  };
}

export interface MatchCardView {
  keywords?: Partial<Record<import("./abilityTypes").KeywordName, number | boolean>>;
  cannotAttack?: boolean;
  instanceId: string;
  cardId: string;
  bp: number;
  gen: number;
  active: boolean;
}

export interface MatchGameUpdate {
  view: MatchGameView;
  events: string[];
}

export interface MatchActionReply {
  ok: boolean;
  requestId: string;
  version?: number;
  error?: string;
  view?: MatchGameView;
  events?: string[];
}

// Public match metadata and the server-generated match history.
export interface MatchPlayerSummary {
  id: string;
  username: string;
  connected: boolean;
}

export interface MatchResult {
  winnerId: string | null;
  loserId: string;
  reason: "resigned" | "disconnect_timeout" | "life";
}

export interface PublicMatchState {
  id: string;
  matchId: string;
  status: "waiting" | "ready" | "completed";
  matchType: "casual" | "ranked" | "private";
  turn: number;
  phase: string;
  players: MatchPlayerSummary[];
  // Player IDs that have already requested a rematch for this completed match.
  rematchRequestedBy?: string[];
  log: string[];
  logEntries: MatchLogEntry[];
  result?: MatchResult;
}

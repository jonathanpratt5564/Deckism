export type MatchAction =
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

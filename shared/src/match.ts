import type { CardEffectTiming, CardInstance } from './card.js';
import type { GameState } from './gameTypes.js';

export type Seat = 'player1' | 'player2';
export interface MatchState {
  game: GameState;
  winner?: Seat;
  pendingAttack?: string;
  pendingLifeTrigger?: {
    controller: Seat;
    source: CardInstance;
    remainingDamage: number;
    message: string;
    choices?: ("hand" | "raid")[];
    targetInstanceIds?: string[];
    raidAction?: "raid";
  };
  pendingEffect?: {
    controller: Seat;
    source: CardInstance;
    timing: CardEffectTiming;
    effectIndex: number;
    message: string;
    targetInstanceIds?: string[];
    minimumTargets?: number;
    maximumTargets?: number;
    optional?: boolean;
    choices?: { id: string; label: string }[];
    minimumChoices?: number;
    maximumChoices?: number;
    choiceCards?: CardInstance[];
    option?: string;
    options?: string[];
    stage?: string;
    afterLifeDamage?: { attacker: Seat; defender: Seat; remainingDamage: number };
  };
  log: string[];
}
export interface VisiblePlayer {
  hand: CardInstance[];
  handCount: number;
  deckCount: number;
  lifeCount: number;
  frontLine: CardInstance[];
  energyLine: CardInstance[];
  event: CardInstance[];
  sideline: CardInstance[];
  ap: CardInstance[];
  playedEventThisTurn: boolean;
  usedMainEffects: string[];
}
export interface MatchView {
  id: string;
  version: number;
  seat: Seat;
  state: Omit<MatchState, 'game'> & {
    game: Omit<GameState, 'player1' | 'player2'> & Record<Seat, VisiblePlayer>;
  };
}
export type MatchAction = {
  type: 'first' | 'mulligan' | 'next' | 'play' | 'move' | 'attack' | 'block' | 'trigger' | 'effect' | 'main' | 'concede';
  cardId?: string;
  target?: 'frontLine' | 'energyLine' | 'event';
  choice?: boolean;
  targetInstanceId?: string;
  raidAction?: 'hand' | 'raid';
  targetInstanceIds?: string[];
  option?: string;
  options?: string[];
  stage?: string;
};
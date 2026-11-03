export type RewardMode = "ranked" | "casual" | "private" | "tournament";
export type MatchOutcome = "victory" | "defeat";

export interface RewardInput {
  mode: RewardMode;
  outcome: MatchOutcome;
  endingRound: number;
  wasConceded: boolean;
}

const SCHMECKLES_PER_ROUND: Record<RewardMode, number> = {
  ranked: 20,
  tournament: 1,
  casual: 10,
  private: 1,
};

const MODE_CAP: Record<RewardMode, number> = {
  ranked: 200,
  casual: 100,
  tournament: 10,
  private: 10,
};

export interface RewardBreakdown {
  points: number;
  mode: RewardMode;
  modeRate: number;
  modeCap: number;
  endingRound: number;
  victorySchmeckles: number;
  outcome: MatchOutcome;
  defeatRate: number;
  wasConceded: boolean;
}

export function calculateMatchReward(input: RewardInput): RewardBreakdown {
  const modeRate = SCHMECKLES_PER_ROUND[input.mode];
  const endingRound = Math.max(0, Math.floor(input.endingRound));
  const victorySchmeckles = Math.min(endingRound * modeRate, MODE_CAP[input.mode]);
  const points = input.wasConceded && endingRound <= 1
    ? 0
    : input.outcome === "victory"
      ? victorySchmeckles
      : Math.floor(victorySchmeckles * 0.75);

  return {
    points,
    mode: input.mode,
    modeRate,
    modeCap: MODE_CAP[input.mode],
    endingRound,
    victorySchmeckles,
    outcome: input.outcome,
    defeatRate: 0.75,
    wasConceded: input.wasConceded,
  };
}

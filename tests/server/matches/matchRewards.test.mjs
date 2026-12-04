// npm test -- tests/server/matches/matchRewards.test.mjs
// - Caps rewards per round and per match at 20/200 for ranked, 10/100 for casual, and 1/10 for tournament and
//   private.
// - Awards round-three victories 60 points in ranked, 30 in casual, and 3 in tournament and private.
// - Floors defeat rewards at 75 percent of the victory reward in ranked, casual, tournament, and private games.
// - Awards no points to either player for round-one concessions in ranked, casual, tournament, and private
//   games.

import { describe, expect, it } from "vitest";
import { calculateMatchReward } from "../../../server/services/matchRewards.ts";

describe("schmeckle match rewards", () => {
  it.each([
    ["ranked", 20, 200],
    ["casual", 10, 100],
    ["tournament", 1, 10],
    ["private", 1, 10],
  ])("caps %s rewards at %i per round and %i total", (mode, rate, cap) => {
    const reward = calculateMatchReward({
      mode,
      outcome: "victory",
      endingRound: 12,
      wasConceded: false,
    });

    expect(reward.modeRate).toBe(rate);
    expect(reward.modeCap).toBe(cap);
    expect(reward.points).toBe(cap);
    expect(reward.victorySchmeckles).toBe(cap);
  });

  it.each([
    ["ranked", 3, 60],
    ["casual", 3, 30],
    ["tournament", 3, 3],
    ["private", 3, 3],
  ])("awards %s victory reward by round", (mode, endingRound, expected) => {
    const reward = calculateMatchReward({
      mode,
      outcome: "victory",
      endingRound,
      wasConceded: false,
    });

    expect(reward.points).toBe(expected);
  });

  it.each([
    ["ranked", 3, 45],
    ["casual", 3, 22],
    ["tournament", 3, 2],
    ["private", 3, 2],
  ])("floors defeat rewards to 75 percent for %s", (mode, endingRound, expected) => {
    const reward = calculateMatchReward({
      mode,
      outcome: "defeat",
      endingRound,
      wasConceded: false,
    });

    expect(reward.points).toBe(expected);
  });

  it.each(["ranked", "casual", "tournament", "private"])(
    "awards zero to both outcomes for a %s round 1 concession",
    (mode) => {
      for (const outcome of ["victory", "defeat"]) {
        expect(
          calculateMatchReward({
            mode,
            outcome,
            endingRound: 1,
            wasConceded: true,
          }).points,
        ).toBe(0);
      }
    },
  );
});

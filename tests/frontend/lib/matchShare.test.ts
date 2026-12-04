// npm --prefix frontend test -- tests/frontend/lib/matchShare.test.ts
// - Round trips a UUID through a short pasteable code.
// - Rejects malformed codes and summarizes a match log.

import { describe, expect, it } from "vitest";
import { matchIdFromCode, matchShareCode, matchSummaryText } from "../../../frontend/src/lib/matchShare";

describe("shared match helpers", () => {
  it("round trips a UUID through a short pasteable code", () => {
    const id = "f47ac10b-58cc-4372-a567-0e02b2c3d479";
    expect(matchIdFromCode(matchShareCode(id))).toBe(id);
  });
  it("rejects malformed codes and summarizes a match log", () => {
    expect(matchIdFromCode("not a code!@")).toBeNull();
    expect(matchSummaryText(["Turn 1 - You played a card.", "Turn 2 - Opponent attacked."])).toContain("2 actions across 2 turns");
  });
});

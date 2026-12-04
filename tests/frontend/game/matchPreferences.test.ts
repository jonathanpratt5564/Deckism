import { describe, expect, it } from "vitest";
import type { LegalGameActions } from "../../../shared/src/match";
import {
  DEFAULT_GAME_SETTINGS,
  type GameSettings,
} from "../../../frontend/src/lib/gameSettings";
import {
  CONCEDE_ALWAYS_CONFIRMS,
  confirmationFor,
  hasLegalActions,
  shouldAutoAdvance,
} from "../../../frontend/src/game/matchPreferences";

const allOn: GameSettings = {
  ...DEFAULT_GAME_SETTINGS,
  confirmEndPhase: true,
  confirmEndTurn: true,
  confirmAttack: true,
  confirmPlayCard: true,
};
const allOff: GameSettings = {
  ...DEFAULT_GAME_SETTINGS,
  confirmEndPhase: false,
  confirmEndTurn: false,
  confirmAttack: false,
  confirmPlayCard: false,
};
const nothing: LegalGameActions = {
  plays: [],
  moves: [],
  abilities: [],
  attacks: [],
};

describe("confirmation prompts", () => {
  it("asks before each kind of action when its prompt is on", () => {
    expect(
      confirmationFor({ type: "advancePhase" }, allOn, "endFirstPlayer")
        ?.confirmLabel,
    ).toBe("End turn");
    expect(
      confirmationFor({ type: "advancePhase" }, allOn, "mainFirstPlayer")
        ?.title,
    ).toBe("End the Main Phase?");
    expect(
      confirmationFor({ type: "advancePhase" }, allOn, "drawFirstPlayer")
        ?.confirmLabel,
    ).toBe("Skip AP Draw");
    expect(
      confirmationFor(
        { type: "attack", instanceId: "a" },
        allOn,
        "attackFirstPlayer",
      )?.confirmLabel,
    ).toBe("Attack");
    expect(
      confirmationFor(
        { type: "attack", instanceId: "a", targetInstanceId: "b" },
        allOn,
        "attackFirstPlayer",
      )?.confirmLabel,
    ).toBe("Snipe");
    expect(
      confirmationFor(
        { type: "playCard", instanceId: "c", line: "frontLine" },
        allOn,
        "mainFirstPlayer",
      )?.confirmLabel,
    ).toBe("Play");
  });

  it("lets the action happen immediately when its prompt is off", () => {
    expect(
      confirmationFor({ type: "advancePhase" }, allOff, "endFirstPlayer"),
    ).toBeNull();
    expect(
      confirmationFor({ type: "advancePhase" }, allOff, "mainFirstPlayer"),
    ).toBeNull();
    expect(
      confirmationFor(
        { type: "attack", instanceId: "a" },
        allOff,
        "attackFirstPlayer",
      ),
    ).toBeNull();
    expect(
      confirmationFor(
        { type: "playCard", instanceId: "c" },
        allOff,
        "mainFirstPlayer",
      ),
    ).toBeNull();
  });

  it("turns each prompt off on its own", () => {
    const onlyTurn = { ...allOff, confirmEndTurn: true };
    expect(
      confirmationFor({ type: "advancePhase" }, onlyTurn, "endFirstPlayer"),
    ).not.toBeNull();
    expect(
      confirmationFor({ type: "advancePhase" }, onlyTurn, "mainFirstPlayer"),
    ).toBeNull();
    expect(
      confirmationFor(
        { type: "attack", instanceId: "a" },
        onlyTurn,
        "attackFirstPlayer",
      ),
    ).toBeNull();
  });

  it("never lets concede skip its confirmation", () => {
    expect(CONCEDE_ALWAYS_CONFIRMS).toBe(true);
    expect("confirmConcede" in DEFAULT_GAME_SETTINGS).toBe(false);
  });
});

describe("auto phase", () => {
  it("moves on when it is enabled and there are no legal actions", () => {
    expect(hasLegalActions(nothing)).toBe(false);
    expect(
      shouldAutoAdvance({
        enabled: true,
        canAdvance: true,
        legal: nothing,
        busy: false,
      }),
    ).toBe(true);
  });

  it("waits while any legal action is left", () => {
    const options: LegalGameActions[] = [
      {
        ...nothing,
        plays: [
          {
            instanceId: "c",
            lines: ["frontLine"],
            raidTargetIds: [],
            event: false,
          },
        ],
      },
      { ...nothing, moves: ["c"] },
      {
        ...nothing,
        abilities: [{ instanceId: "c", abilityIndex: 0, label: "Use" }],
      },
      { ...nothing, attacks: [{ instanceId: "c", snipeTargetIds: [] }] },
      { ...nothing, apDraw: true },
    ];
    for (const legal of options) {
      expect(
        shouldAutoAdvance({
          enabled: true,
          canAdvance: true,
          legal,
          busy: false,
        }),
      ).toBe(false);
    }
  });

  it("does nothing when off, not the player's turn, or a prompt is open", () => {
    expect(
      shouldAutoAdvance({
        enabled: false,
        canAdvance: true,
        legal: nothing,
        busy: false,
      }),
    ).toBe(false);
    expect(
      shouldAutoAdvance({
        enabled: true,
        canAdvance: false,
        legal: nothing,
        busy: false,
      }),
    ).toBe(false);
    expect(
      shouldAutoAdvance({
        enabled: true,
        canAdvance: true,
        legal: nothing,
        busy: true,
      }),
    ).toBe(false);
  });
});

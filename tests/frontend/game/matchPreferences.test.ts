import { describe, expect, it } from "vitest";
import type { LegalGameActions } from "../../../shared/src/match";
import {
  DEFAULT_GAME_SETTINGS,
  type GameSettings,
} from "../../../frontend/src/lib/gameSettings";
import {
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
  confirmEffect: true,
  confirmConcede: true,
};
const allOff: GameSettings = {
  ...DEFAULT_GAME_SETTINGS,
  confirmEndPhase: false,
  confirmEndTurn: false,
  confirmAttack: false,
  confirmPlayCard: false,
  confirmEffect: false,
  confirmConcede: false,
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

  it("defaults concede confirmation on and supports toggling it", () => {
    expect(DEFAULT_GAME_SETTINGS.confirmConcede).toBe(true);
    expect(allOff.confirmConcede).toBe(false);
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

describe("gameplay preference combinations", () => {
  it.each(Array.from({length:32},(_,n)=>n))("keeps JJK match actions independent under mask %i", mask => {
    const settings = { ...DEFAULT_GAME_SETTINGS, confirmPlayCard: !!(mask & 1), confirmAttack: !!(mask & 2),
      confirmEndPhase: !!(mask & 4), confirmEndTurn: !!(mask & 8), autoPhase: !!(mask & 16) };
    for (const suffix of ["FirstPlayer", "SecondPlayer"]) {
      expect(!!confirmationFor({type:"playCard",instanceId:"JJK-1-017",raidTargetId:"panda"},settings,"main"+suffix)).toBe(settings.confirmPlayCard);
      expect(!!confirmationFor({type:"attack",instanceId:"JJK-3-026",targetInstanceId:"target"},settings,"attack"+suffix)).toBe(settings.confirmAttack);
      for (const phase of ["draw","move","main","attack","end"])
        expect(!!confirmationFor({type:"advancePhase"},settings,phase+suffix)).toBe(phase==="end"?settings.confirmEndTurn:settings.confirmEndPhase);
      for (const busy of [false,true]) for (const canAdvance of [false,true]) for (const available of [false,true]) {
        const legal = {...nothing, abilities: available ? [{instanceId:"JJK-3-039",abilityIndex:0,label:"Activate"}] : []};
        expect(shouldAutoAdvance({enabled:settings.autoPhase,busy,canAdvance,legal})).toBe(settings.autoPhase && !busy && canAdvance && !available);
      }
    }
  });
});

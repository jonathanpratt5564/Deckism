import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { LegalGameActions } from "../../../shared/src/match";
import { MatchBoard } from "../../../frontend/src/game/MatchBoard";
import type { MatchView } from "../../../frontend/src/game/matchView";
import {
  DEFAULT_GAME_SETTINGS,
  SettingsContext,
  type GameSettings,
} from "../../../frontend/src/lib/gameSettings";

// MatchBoard loads card art through lib/api, which needs Supabase settings.
vi.mock("../../../frontend/src/lib/api", () => ({
  apiFetch: vi.fn(),
  cardImageUrl: (id: string) => `/card-images/${id}`,
}));

const side = (name: string) => ({
  name,
  hand: [],
  handCount: 0,
  deckCount: 40,
  lifeCount: 7,
  frontLine: [],
  energyLine: [],
  energyActive: 0,
  energyTotal: 0,
  ap: [],
  sideline: [],
  sidelineCount: 0,
});
const view = (phase: string): MatchView => ({
  turn: 3,
  phase,
  yourTurn: true,
  matchType: "casual",
  sidelines: 0,
  discards: 0,
  log: [],
  abilitiesUsed: [],
  you: side("You"),
  opponent: side("Rival"),
});
const noActions: LegalGameActions = {
  plays: [],
  moves: [],
  abilities: [],
  attacks: [],
};
const allOff: Partial<GameSettings> = {
  confirmEndPhase: false,
  confirmEndTurn: false,
  confirmAttack: false,
  confirmPlayCard: false,
};

function renderBoard(
  phase: string,
  settings: Partial<GameSettings>,
  legal: LegalGameActions = noActions,
) {
  const onAction = vi.fn();
  const onConcede = vi.fn();
  render(
    <SettingsContext.Provider
      value={{
        settings: { ...DEFAULT_GAME_SETTINGS, ...settings },
        loaded: true,
        saveError: "",
        updateSettings: () => {},
      }}
    >
      <MatchBoard
        view={view(phase)}
        legal={legal}
        canAct
        onAction={onAction}
        onConcede={onConcede}
      />
    </SettingsContext.Provider>,
  );
  return { user: userEvent.setup(), onAction, onConcede };
}

afterEach(() => vi.useRealTimers());

describe("match confirmation prompts", () => {
  it("asks before ending the turn when that prompt is on", async () => {
    const { user, onAction } = renderBoard("endFirstPlayer", {
      confirmEndTurn: true,
    });
    await user.click(screen.getByRole("button", { name: "End turn" }));
    expect(onAction).not.toHaveBeenCalled();
    const dialog = screen.getByRole("dialog", { name: "End your turn?" });
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(dialog).not.toBeInTheDocument();
    expect(onAction).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "End turn" }));
    await user.click(
      screen.getAllByRole("button", { name: "End turn" }).at(-1)!,
    );
    expect(onAction).toHaveBeenCalledWith({ type: "advancePhase" });
  });

  it("does the action immediately when its prompt is off", async () => {
    const attacks = {
      ...noActions,
      attacks: [{ instanceId: "a1", snipeTargetIds: [] }],
    };
    const { user, onAction } = renderBoard(
      "attackFirstPlayer",
      allOff,
      attacks,
    );
    await user.click(screen.getByRole("button", { name: /Attack with/ }));
    expect(onAction).toHaveBeenCalledWith({ type: "attack", instanceId: "a1" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("asks before attacking when that prompt is on", async () => {
    const attacks = {
      ...noActions,
      attacks: [{ instanceId: "a1", snipeTargetIds: [] }],
    };
    const { user, onAction } = renderBoard(
      "attackFirstPlayer",
      { ...allOff, confirmAttack: true },
      attacks,
    );
    await user.click(screen.getByRole("button", { name: /Attack with/ }));
    expect(onAction).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Attack" }));
    expect(onAction).toHaveBeenCalledWith({ type: "attack", instanceId: "a1" });
  });

  it("always confirms a concede, even with every prompt turned off", async () => {
    const { user, onConcede } = renderBoard("mainFirstPlayer", allOff, {
      ...noActions,
      moves: ["x"],
    });
    await user.click(screen.getByRole("button", { name: "Concede" }));
    expect(onConcede).not.toHaveBeenCalled();
    expect(
      screen.getByRole("dialog", { name: "Concede match" }),
    ).toBeInTheDocument();
    await user.click(
      screen.getAllByRole("button", { name: "Concede" }).at(-1)!,
    );
    expect(onConcede).toHaveBeenCalledTimes(1);
  });
});

describe("automatic phase change", () => {
  it("moves to the next phase when there are no legal actions", () => {
    vi.useFakeTimers();
    const { onAction } = renderBoard("mainFirstPlayer", {
      ...allOff,
      autoPhase: true,
    });
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(onAction).toHaveBeenCalledWith({ type: "advancePhase" });
    expect(onAction).toHaveBeenCalledTimes(1);
  });

  it("waits while the player still has a legal action", () => {
    vi.useFakeTimers();
    const { onAction } = renderBoard(
      "attackFirstPlayer",
      { ...allOff, autoPhase: true },
      {
        ...noActions,
        attacks: [{ instanceId: "a1", snipeTargetIds: [] }],
      },
    );
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(onAction).not.toHaveBeenCalled();
  });

  it("stays off unless it is turned on", () => {
    vi.useFakeTimers();
    const { onAction } = renderBoard("mainFirstPlayer", {
      ...allOff,
      autoPhase: false,
    });
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(onAction).not.toHaveBeenCalled();
  });
});

describe("tutorial during a match", () => {
  it("opens the tutorial from the top bar", async () => {
    const { user } = renderBoard("mainFirstPlayer", allOff, {
      ...noActions,
      moves: ["x"],
    });
    await user.click(screen.getByRole("button", { name: "How to play" }));
    expect(
      screen.getByRole("dialog", { name: "How to play" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Board layout" }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Close" }));
    expect(
      screen.queryByRole("dialog", { name: "How to play" }),
    ).not.toBeInTheDocument();
  });
});

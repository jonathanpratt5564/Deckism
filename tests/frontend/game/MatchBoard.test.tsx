import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { LegalGameActions } from "../../../shared/src/match";
import { MatchBoard } from "../../../frontend/src/game/MatchBoard";
import type { MatchView, SlotView } from "../../../frontend/src/game/matchView";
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
const attacker: SlotView = { instanceId: "a1", cardId: "JJK-1-063", active: true, bp: 3500, gen: 1 };
const target: SlotView = { ...attacker, instanceId: "target", cardId: "JJK-2-007" };

const view = (phase: string): MatchView => ({
  turn: 3,
  phase,
  yourTurn: true,
  matchType: "casual",
  sidelines: 0,
  discards: 0,
  log: [],
  abilitiesUsed: [],
  you: { ...side("You"), frontLine: [attacker] },
  opponent: { ...side("Rival"), frontLine: [target] },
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

it("opens the sidebar log preview before opening the full log", async () => {
  const { user } = renderBoard("mainFirstPlayer", allOff);
  const toggle = screen.getByRole("button", { name: "Match Log" });
  expect(screen.queryByRole("region", { name: "Match log preview" })).not.toBeInTheDocument();
  await user.click(toggle);
  expect(toggle).toHaveAttribute("aria-expanded", "true");
  const preview = screen.getByRole("region", { name: "Match log preview" });
  await user.click(within(preview).getByRole("button", { name: "Open Log" }));
  expect(screen.getByText("Match Action Log")).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Close", exact: true }));
  await user.click(toggle);
  expect(preview).not.toBeInTheDocument();
});

it("scrolls the Card Inspect panel from the card being previewed", async () => {
  const { user } = renderBoard("mainFirstPlayer", allOff);
  const card = screen.getByRole("button", { name: /Select .*JJK-1-063.*front line/ });
  await user.hover(card);
  const preview = screen.getByRole("region", { name: "Card inspect" });
  Object.defineProperties(preview, { clientHeight: { value: 100 }, scrollHeight: { value: 400 } });

  expect(fireEvent.wheel(card, { deltaY: 50, cancelable: true })).toBe(false);
  expect(preview.scrollTop).toBe(50);
  expect(fireEvent.wheel(card, { deltaY: 50, ctrlKey: true, cancelable: true })).toBe(true);
  expect(preview.scrollTop).toBe(50);
});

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

  it("attacks as soon as the card is clicked when confirmation is off", async () => {
    const attacks = {
      ...noActions,
      attacks: [{ instanceId: "a1", snipeTargetIds: [] }],
    };
    const { user, onAction } = renderBoard(
      "attackFirstPlayer",
      allOff,
      attacks,
    );
    expect(screen.queryByRole("region", { name: "Attack preview" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Select .*JJK-1-063.*front line/ }));
    expect(onAction).toHaveBeenCalledWith({ type: "attack", instanceId: "a1" });
    expect(screen.queryByRole("region", { name: "Attack preview" })).not.toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("confirms an attack inside the selected card preview", async () => {
    const attacks = {
      ...noActions,
      attacks: [{ instanceId: "a1", snipeTargetIds: [] }],
    };
    const { user, onAction } = renderBoard(
      "attackFirstPlayer",
      { ...allOff, confirmAttack: true },
      attacks,
    );
    await user.click(screen.getByRole("button", { name: /Select .*JJK-1-063.*front line/ }));
    expect(onAction).not.toHaveBeenCalled();
    const preview = screen.getByRole("region", { name: "Attack preview" });
    expect(within(preview).getByText(/can't be taken back/)).toBeInTheDocument();
    await user.click(within(preview).getByRole("button", { name: "Attack" }));
    expect(onAction).toHaveBeenCalledWith({ type: "attack", instanceId: "a1" });
  });

  it("previews legal abilities for the selected card and activates the chosen ability", async () => {
    const { user, onAction } = renderBoard("mainFirstPlayer", allOff, {
      ...noActions,
      abilities: [{ instanceId: "a1", abilityIndex: 0, label: "Activate" }],
    });
    expect(screen.queryByRole("button", { name: "Activate ability" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Select .*JJK-1-063.*front line/ }));
    const preview = screen.getByRole("region", { name: "Ability preview" });
    expect(onAction).not.toHaveBeenCalled();
    await user.hover(screen.getByRole("button", { name: /Select .*JJK-2-007.*front line/ }));
    await user.click(within(preview).getByRole("button", { name: "Activate ability" }));
    expect(onAction).toHaveBeenCalledWith({ type: "activateAbility", instanceId: "a1", abilityIndex: 0 });
  });

  it("previews a selected Snipe target before declaring the attack", async () => {
    const { user, onAction } = renderBoard("attackFirstPlayer", { ...allOff, confirmAttack: true }, {
      ...noActions,
      attacks: [{ instanceId: "a1", snipeTargetIds: ["target"] }],
    });
    await user.click(screen.getByRole("button", { name: /Select .*JJK-1-063.*front line/ }));
    await user.click(screen.getByRole("button", { name: /Select .*JJK-2-007.*front line/ }));
    expect(onAction).not.toHaveBeenCalled();
    const preview = screen.getByRole("region", { name: "Attack preview" });
    await user.click(within(preview).getByRole("button", { name: "Snipe" }));
    expect(onAction).toHaveBeenCalledWith({ type: "attack", instanceId: "a1", targetInstanceId: "target" });
  });

  it("declares Snipe on target click when confirmation is off", async () => {
    const { user, onAction } = renderBoard("attackFirstPlayer", allOff, {
      ...noActions,
      attacks: [{ instanceId: "a1", snipeTargetIds: ["target"] }],
    });
    await user.click(screen.getByRole("button", { name: /Select .*JJK-1-063.*front line/ }));
    expect(onAction).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: /Select .*JJK-2-007.*front line/ }));
    expect(onAction).toHaveBeenCalledWith({ type: "attack", instanceId: "a1", targetInstanceId: "target" });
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
  it("keeps Draw active while AP Draw is available", () => {
    vi.useFakeTimers();
    const { onAction } = renderBoard("drawFirstPlayer", { ...allOff, autoPhase: true }, {
      ...noActions,
      apDraw: true,
    });
    act(() => vi.advanceTimersByTime(1000));
    expect(screen.getByText("Draw", { selector: ".ph" })).toHaveClass("on");
    expect(screen.getByRole("button", { name: /^AP Draw/i })).toBeEnabled();
    expect(onAction).not.toHaveBeenCalled();
  });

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

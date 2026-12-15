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
  confirmEffect: false,
  confirmConcede: false,
};

function renderBoard(
  phase: string,
  settings: Partial<GameSettings>,
  legal: LegalGameActions = noActions,
  board = view(phase),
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
        view={board}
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

it("inspects and reorders only the local player's hidden cards", async () => {
  const board = view("mainFirstPlayer");
  const stack = { underCount: 2, privateUnder: [
    { instanceId: "first", cardId: "KGR-1-022" }, { instanceId: "second", cardId: "KGR-1-023" },
  ] };
  board.you.frontLine = [{ ...attacker, ...stack }];
  board.opponent.frontLine = [{ ...target, ...stack }];
  const { user } = renderBoard(board.phase, allOff, noActions, board);
  await user.click(screen.getByRole("button", { name: /Select .*JJK-1-063.*front line/ }));
  await user.click(screen.getByText(/Inspect 2 face-down/));
  await user.click(screen.getByText("Move up"));
  expect(screen.getAllByText(/Sazanami - KGR/)[0]).toHaveTextContent("KGR-1-023");
  await user.hover(screen.getByRole("button", { name: /Select .*JJK-2-007.*front line/ }));
  expect(screen.queryByText(/Inspect 2 face-down/)).toBeNull();
});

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

  it("confirms a concede when confirmConcede is on, and concedes immediately when off", async () => {
    const { user, onConcede } = renderBoard("mainFirstPlayer", { ...allOff, confirmConcede: true }, {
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

    const off = renderBoard("mainFirstPlayer", allOff, {
      ...noActions,
      moves: ["x"],
    });
    await off.user.click(screen.getAllByRole("button", { name: "Concede" }).at(-1)!);
    expect(screen.queryByRole("dialog", { name: "Concede match" })).not.toBeInTheDocument();
    expect(off.onConcede).toHaveBeenCalledTimes(1);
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

describe("movement preferences on a full board", () => {
  for (const autoPhase of [true, false]) {
    it.each(["front", "energy"])(`offers a move into a full %s line with autoPhase=${autoPhase}`, (line) => {
      vi.useFakeTimers();
      const board = view("moveFirstPlayer");
      const full = Array.from({length: 4}, (_, i) => ({...attacker, instanceId: "full-" + i}));
      const step = {...attacker, cardId: "KMY-1-016", instanceId: "step"};
      board.you.frontLine = line === "front" ? full : [step];
      board.you.energyLine = line === "energy" ? full : [step];
      const { onAction } = renderBoard(board.phase, {...allOff, autoPhase}, {...noActions, moves: ["step"]}, board);
      act(() => vi.advanceTimersByTime(1000));
      expect(onAction).not.toHaveBeenCalled();
      fireEvent.click(screen.getByRole("button", {name: /Select .*KMY-1-016/}));
      fireEvent.click(screen.getByRole("button", {name: `Move to ${line} line`}));
      expect(onAction).toHaveBeenCalledExactlyOnceWith({
        type: line === "front" ? "moveToFront" : "moveToEnergy",
        instanceId: "step",
      });
    });
  }
});

describe("viewing sideline and removal", () => {
  it("opens removal modal with the same controls as sideline", async () => {
    const board = view("mainFirstPlayer");
    board.you.removal = [{ instanceId: "rem-1", cardId: "JJK-1-038" }];
    board.you.removalCount = 1;
    board.opponent.removal = [];
    board.opponent.removalCount = 0;
    const { user } = renderBoard("mainFirstPlayer", allOff, noActions, board);

    await user.click(screen.getByRole("button", { name: "View You removal (1 cards)" }));
    const youDialog = screen.getByRole("dialog", { name: "You removal" });
    expect(within(youDialog).getByText("You Removal (1)")).toBeInTheDocument();
    expect(within(youDialog).getByText("Yuji Itadori")).toBeInTheDocument();
    await user.click(within(youDialog).getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog", { name: "You removal" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "View Rival removal (0 cards)" }));
    const rivalDialog = screen.getByRole("dialog", { name: "Rival removal" });
    expect(within(rivalDialog).getByText("No cards in the removal.")).toBeInTheDocument();
  });

  it("opens sideline and removal modals when clicking the top-right Sideline and Removal badges", async () => {
    const board = view("mainFirstPlayer");
    board.you.sideline = [{ instanceId: "side-1", cardId: "SLG-1-030" }];
    board.you.sidelineCount = 1;
    board.you.removal = [{ instanceId: "rem-1", cardId: "JJK-1-038" }];
    board.you.removalCount = 1;
    const { user } = renderBoard("mainFirstPlayer", allOff, noActions, board);

    await user.click(screen.getByRole("button", { name: "Sideline 1" }));
    const sidelineDialog = screen.getByRole("dialog", { name: "You sideline" });
    expect(within(sidelineDialog).getByText("You Sideline (1)")).toBeInTheDocument();
    expect(within(sidelineDialog).getByText("Shadow Soldiers")).toBeInTheDocument();
    await user.click(within(sidelineDialog).getByRole("button", { name: "Close" }));

    await user.click(screen.getByRole("button", { name: "Removal 1" }));
    const removalDialog = screen.getByRole("dialog", { name: "You removal" });
    expect(within(removalDialog).getByText("You Removal (1)")).toBeInTheDocument();
    expect(within(removalDialog).getByText("Yuji Itadori")).toBeInTheDocument();
  });
});

describe("effect prompts and center banner", () => {
  it("hides 0-to-1 counter, confirms single targets when confirmEffect is on, and resolves immediately when off", async () => {
    const board = view("mainFirstPlayer");
    board.opponent.frontLine = [{ instanceId: "opp-1", cardId: "JJK-1-038", bp: 3000, gen: 1, active: true }];
    const prompt = {
      status: "requiresTarget" as const,
      message: "Choose one opponent character to sideline.",
      targetInstanceIds: ["opp-1"],
      minimumTargets: 1,
      maximumTargets: 1,
    };

    const user = userEvent.setup();
    const onActionConfirm = vi.fn();
    const first = render(
      <SettingsContext.Provider
        value={{
          settings: { ...DEFAULT_GAME_SETTINGS, ...allOff, confirmEffect: true },
          loaded: true,
          saveError: "",
          updateSettings: () => {},
        }}
      >
        <MatchBoard
          view={board}
          legal={noActions}
          canAct
          prompt={prompt}
          onAction={onActionConfirm}
          onConcede={vi.fn()}
        />
      </SettingsContext.Provider>,
    );

    expect(screen.queryByText(/Selected 0; choose 1 to 1/i)).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Select Yuji Itadori/ }));
    expect(onActionConfirm).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog", { name: "Confirm effect choice?" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Confirm" }));
    expect(onActionConfirm).toHaveBeenCalledWith({
      type: "resolveEffect",
      choice: { targetInstanceIds: ["opp-1"] },
    });
    first.unmount();

    const onActionImmediate = vi.fn();
    render(
      <SettingsContext.Provider
        value={{
          settings: { ...DEFAULT_GAME_SETTINGS, ...allOff, confirmEffect: false },
          loaded: true,
          saveError: "",
          updateSettings: () => {},
        }}
      >
        <MatchBoard
          view={board}
          legal={noActions}
          canAct
          prompt={prompt}
          onAction={onActionImmediate}
          onConcede={vi.fn()}
        />
      </SettingsContext.Provider>,
    );
    await user.click(screen.getByRole("button", { name: /Select Yuji Itadori/ }));
    expect(onActionImmediate).toHaveBeenCalledWith({
      type: "resolveEffect",
      choice: { targetInstanceIds: ["opp-1"] },
    });
  });

  it("shows a center-board banner with the card and effect message when an effect is active", () => {
    const board = view("mainFirstPlayer");
    board.activeEffect = {
      sourceCardId: "JJK-1-038",
      actor: "opponent",
      message: "Choosing a character to sideline.",
    };
    renderBoard("mainFirstPlayer", allOff, noActions, board);

    const banner = screen.getByRole("status");
    expect(within(banner).getByText("Yuji Itadori")).toBeInTheDocument();
    expect(within(banner).getByText("Rival")).toBeInTheDocument();
    expect(within(banner).getByText("Choosing a character to sideline.")).toBeInTheDocument();
  });

  it("shows a visual sideline picker GUI for sideline-play prompts and marks sideline button actionable", async () => {
    const board = view("mainFirstPlayer");
    board.you.sideline = [{ instanceId: "side-1", cardId: "SLG-1-030" }];
    board.you.sidelineCount = 1;
    const onAction = vi.fn();
    const user = userEvent.setup();

    const first = render(
      <SettingsContext.Provider
        value={{
          settings: { ...DEFAULT_GAME_SETTINGS, ...allOff, confirmEffect: false },
          loaded: true,
          saveError: "",
          updateSettings: () => {},
        }}
      >
        <MatchBoard
          view={board}
          legal={{ ...noActions, abilities: [{ instanceId: "side-1", abilityIndex: 0, label: "Return to hand" }] }}
          canAct
          onAction={onAction}
          onConcede={vi.fn()}
        />
      </SettingsContext.Provider>,
    );
    expect(screen.getByRole("button", { name: "View You sideline (1 cards)" })).toHaveClass("actionable");
    first.unmount();

    render(
      <SettingsContext.Provider
        value={{
          settings: { ...DEFAULT_GAME_SETTINGS, ...allOff, confirmEffect: false },
          loaded: true,
          saveError: "",
          updateSettings: () => {},
        }}
      >
        <MatchBoard
          view={board}
          legal={noActions}
          canAct
          prompt={{
            status: "requiresTarget",
            message: "Choose a card to play from your sideline",
            targetInstanceIds: ["side-1"],
            choiceCards: [{ instanceId: "side-1", cardId: "SLG-1-030" }],
            minimumTargets: 0,
            maximumTargets: 1,
            optional: true,
          }}
          onAction={onAction}
          onConcede={vi.fn()}
        />
      </SettingsContext.Provider>,
    );

    const picker = screen.getByRole("dialog", { name: "Choose a card to play from your sideline" });
    await user.click(within(picker).getByRole("button", { name: "Select Shadow Soldiers from sideline" }));
    expect(onAction).toHaveBeenCalledWith({
      type: "resolveEffect",
      choice: { targetInstanceIds: ["side-1"] },
    });
  });

  it("glows actionable hand cards and lights up drop slots when activating a playLine ability", async () => {
    const board = view("attackFirstPlayer");
    board.you.hand = [{ instanceId: "togo-1", cardId: "KGR-1-050", bp: 4000, gen: 1, active: true }];
    const { user, onAction } = renderBoard(
      "attackFirstPlayer",
      allOff,
      {
        ...noActions,
        abilities: [{ instanceId: "togo-1", abilityIndex: 0, label: "Activate Togo Shiba (ability 1)", playLine: "frontLine" }],
      },
      board,
    );

    const togoBtn = screen.getByRole("button", { name: /Select Togo Shiba \(KGR-1-050\) from You hand/ });
    expect(togoBtn).toHaveClass("actionable");
    await user.click(togoBtn);
    await user.click(screen.getByRole("button", { name: "Play to front line slot 1" }));
    expect(onAction).toHaveBeenCalledWith({
      type: "activateAbility",
      instanceId: "togo-1",
      abilityIndex: 0,
    });
  });

  it("highlights cards with armedEffects in red and lists them in Card Inspect", async () => {
    const board = view("mainFirstPlayer");
    board.you.frontLine = [
      {
        instanceId: "chihiro-1",
        cardId: "KGR-1-060",
        bp: 4000,
        gen: 1,
        active: true,
        armedEffects: ["Granted: When Attacking ready (Once Per Turn)"],
      },
    ];
    const { user } = renderBoard("mainFirstPlayer", allOff, noActions, board);

    const chihiroBtn = screen.getByRole("button", {
      name: /Select Chihiro Rokuhira \(KGR-1-060\) on the front line/,
    });
    expect(chihiroBtn).toHaveClass("armed");
    await user.hover(chihiroBtn);
    expect(screen.getByText("Active / Ready Effects")).toBeInTheDocument();
    expect(
      screen.getByText("Granted: When Attacking ready (Once Per Turn)"),
    ).toBeInTheDocument();
  });

  it("shows an attacker cut-in in the attacker's band with enlarged BP and modifiers", () => {
    const board = view("attackFirstPlayer");
    board.activeAttack = {
      side: "opponent",
      instanceId: "opp-atk",
      cardId: "KGR-1-060",
      bp: 6000,
      baseBp: 4000,
      keywords: { impact: 1, doubleAttack: true },
      snipeTargetName: "Yuji Itadori",
    };
    renderBoard("attackFirstPlayer", allOff, noActions, board);

    const oppBoard = screen.getByRole("group", { name: "Rival board" });
    const cutin = within(oppBoard).getByRole("status", { name: "Attacking card cut-in" });
    expect(within(cutin).getByText("SNIPE → Yuji Itadori")).toBeInTheDocument();
    expect(within(cutin).getByText("Chihiro Rokuhira")).toBeInTheDocument();
    expect(within(cutin).getByText("6000")).toBeInTheDocument();
    expect(within(cutin).getByText("+2000")).toBeInTheDocument();
    expect(within(cutin).getByText("Base 4000")).toBeInTheDocument();
    expect(within(cutin).getByText("Impact 1")).toBeInTheDocument();
    expect(within(cutin).getByText("Double Attack")).toBeInTheDocument();
    expect(
      within(screen.getByRole("group", { name: "You board" })).queryByRole("status", {
        name: "Attacking card cut-in",
      }),
    ).not.toBeInTheDocument();
  });

  it("displays a Frozen banner with snowflake icon on frozen cards", () => {
    const board = view("mainFirstPlayer");
    board.opponent.frontLine = [
      {
        instanceId: "frz-1",
        cardId: "BLC-1-001",
        bp: 2000,
        gen: 1,
        active: false,
        frozen: true,
        armedEffects: ["Frozen: stays resting until end of owner's next attack phase"],
      },
    ];
    renderBoard("mainFirstPlayer", allOff, noActions, board);

    const cardBtn = screen.getByRole("button", { name: /BLC-1-001.*on the front line/i });
    expect(cardBtn).toHaveClass("frozen");
    const banner = within(cardBtn).getByLabelText("Frozen");
    expect(within(banner).getByText("Frozen")).toBeInTheDocument();
    expect(banner.querySelector("svg")).not.toBeNull();
  });

  it("offers Play to front/energy line buttons when lines are full", async () => {
    const board = view("mainFirstPlayer");
    board.you.frontLine = ["f1", "f2", "f3", "f4"].map((id) => ({
      instanceId: id,
      cardId: "JJK-1-038",
      bp: 3000,
      gen: 1,
      active: true,
    }));
    board.you.energyLine = ["e1", "e2", "e3", "e4"].map((id) => ({
      instanceId: id,
      cardId: "JJK-1-036",
      bp: 1000,
      gen: 1,
      active: true,
    }));
    board.you.hand = [
      { instanceId: "h-new", cardId: "JJK-1-038", bp: 3000, gen: 1, active: true },
    ];
    const { user, onAction } = renderBoard(
      "mainFirstPlayer",
      allOff,
      {
        ...noActions,
        plays: [
          {
            instanceId: "h-new",
            lines: ["frontLine", "energyLine"],
            raidTargetIds: [],
            event: false,
          },
        ],
      },
      board,
    );

    await user.click(screen.getByRole("button", { name: /Select Yuji Itadori.*from You hand/i }));
    await user.click(screen.getByRole("button", { name: "Play to front line" }));
    expect(onAction).toHaveBeenCalledWith({
      type: "playCard",
      instanceId: "h-new",
      line: "frontLine",
    });

    await user.click(screen.getByRole("button", { name: /Select Yuji Itadori.*from You hand/i }));
    await user.click(screen.getByRole("button", { name: "Play to energy line" }));
    expect(onAction).toHaveBeenCalledWith({
      type: "playCard",
      instanceId: "h-new",
      line: "energyLine",
    });
  });
});

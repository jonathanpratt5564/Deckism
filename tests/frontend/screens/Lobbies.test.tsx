import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, expect, it, vi } from "vitest";
import Lobbies from "../../../frontend/src/screens/Lobbies";

const { emit, onDeckReady } = vi.hoisted(() => ({
  emit: vi.fn(),
  onDeckReady: vi.fn(),
}));

vi.mock("../../../frontend/src/lib/socket", () => ({
  socket: { connected: true, emit, on: vi.fn(), off: vi.fn() },
}));

vi.mock("../../../frontend/src/components/DeckSelector", () => ({
  default: ({ onReady }: { onReady: (ready: boolean) => void }) => {
    onDeckReady.mockImplementation(onReady);
    return <button onClick={() => onReady(true)}>Select deck</button>;
  },
}));

type SocketReply = (reply: { ok: boolean; queued?: boolean; match?: { status: string } }) => void;

function renderLobbies(mode: "casual" | "ranked", autoQueue = true) {
  render(
    <MemoryRouter initialEntries={[{ pathname: "/lobbies", hash: `#${mode}`, state: { autoQueue } }]}>
      <Lobbies />
    </MemoryRouter>,
  );
}

function recoveryReply(event: string): SocketReply {
  return emit.mock.calls.find(([name]) => name === event)?.[2];
}

beforeEach(() => {
  emit.mockReset();
  emit.mockImplementation((event: string, _mode: unknown, reply: SocketReply) => {
    if (event === "match:find") reply({ ok: true, queued: true });
  });
});

it.each(["casual", "ranked"] as const)("queues %s once after the deck and match recovery are ready", async (mode) => {
  renderLobbies(mode);
  await userEvent.click(screen.getByRole("button", { name: "Select deck" }));
  act(() => recoveryReply("match:reconnect")({ ok: false }));
  expect(emit.mock.calls.filter(([event]) => event === "match:find")).toHaveLength(0);

  act(() => recoveryReply("match:readyGet")({ ok: false }));
  expect(await screen.findByText(`Searching for ${mode} match...`)).toBeInTheDocument();
  expect(emit.mock.calls.filter(([event]) => event === "match:find")).toEqual([
    ["match:find", mode, expect.any(Function)],
  ]);
});

it("waits for a playable deck before quick queuing", async () => {
  renderLobbies("ranked");
  act(() => {
    recoveryReply("match:readyGet")({ ok: false });
    recoveryReply("match:reconnect")({ ok: false });
  });
  expect(emit.mock.calls.filter(([event]) => event === "match:find")).toHaveLength(0);
  await userEvent.click(screen.getByRole("button", { name: "Select deck" }));
  expect(await screen.findByText("Searching for ranked match...")).toBeInTheDocument();
});

it("shows an existing match instead of starting another search", async () => {
  renderLobbies("casual");
  act(() => {
    onDeckReady(true);
    recoveryReply("match:readyGet")({ ok: false });
    recoveryReply("match:reconnect")({ ok: true, match: { status: "active" } });
  });
  expect(await screen.findByText("MATCH IN PROGRESS")).toBeInTheDocument();
  expect(emit.mock.calls.filter(([event]) => event === "match:find")).toHaveLength(0);
});

it("leaves a plain lobby link ready for manual matchmaking", async () => {
  renderLobbies("casual", false);
  act(() => {
    onDeckReady(true);
    recoveryReply("match:readyGet")({ ok: false });
    recoveryReply("match:reconnect")({ ok: false });
  });
  expect(emit.mock.calls.filter(([event]) => event === "match:find")).toHaveLength(0);
  expect(screen.queryByRole("button", { name: "LOCAL EFFECT PRACTICE" })).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "CASUAL" }));
  await waitFor(() => expect(emit).toHaveBeenCalledWith("match:find", "casual", expect.any(Function)));
});

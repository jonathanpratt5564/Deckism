// npm --prefix frontend test -- tests/frontend/screens/Match.test.tsx
// - Plays Yuji and completes all three search choices in the GUI.
// - Offers the raid move and waits for an authoritative reply after choosing either Yes or No.
// - Uses the same click-and-highlight interactions in casual, ranked, and private matches.
// - Shows deck AP art on face-up cards, including rested cards, and keeps unrevealed AP slots blank.
// - Clicks a glowing slot and runs Yuji's search using authoritative replies.
// - Uses effective costs and full-line legality rather than printed base stats.
// - Highlights only the energy line when the front line is full.
// - Selects a movable energy character before clicking a glowing front slot.
// - Allows board targeting when the chooser is not the active player.
// - Shows rematch controls after completion, waits for the opponent, and opens the rematch ready check after
//   acceptance.

import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import Match from "../../../frontend/src/screens/Match";
import { createPracticeMatch } from "../../../frontend/src/game/localEngine";
import { processGameAction } from "../../../engine/src/actionProcessor";
import { move } from "../../../engine/src/gameActions";
import { resolveCardEffects } from "../../../engine/src/effectResolver";
import { MatchService } from "../../../server/services/matchService.js";
import type { MatchActionReply, MatchActionRequest } from "../../../shared/src/match";
const socketMock = vi.hoisted(() => ({
    connected: true,
    on: vi.fn(),
    off: vi.fn(),
    emit: vi.fn(),
    connect: vi.fn(),
}));
vi.mock("../../../frontend/src/lib/socket", () => ({ socket: socketMock }));
beforeEach(() => {
    vi.clearAllMocks();
});
beforeAll(() => {
    Element.prototype.scrollIntoView = vi.fn();
});

describe("practice match screen", () => {
    it("plays Yuji and completes all three search choices in the GUI", async () => {
        const user = userEvent.setup();
        render(
            <MemoryRouter>
                <Match />
            </MemoryRouter>,
        );
        await user.click(
            screen.getByRole("button", { name: "Select Yuji Itadori (JJK-1-038) from You hand" }),
        );
        await user.click(screen.getByRole("button", { name: "Play to energy line slot 1" }));
        let prompt = within(screen.getByRole("region", { name: "Ability choice" }));
        expect(prompt.getAllByRole("img")).toHaveLength(5);
        expect(
            prompt
                .getAllByRole("button", { name: /^Select / })
                .filter((button) => !button.hasAttribute("disabled")),
        ).toHaveLength(1);
        await user.click(prompt.getByRole("button", { name: /Select Sukuna's Finger/ }));
        await user.click(prompt.getByRole("button", { name: "Confirm selection" }));
        prompt = within(screen.getByRole("region", { name: "Ability choice" }));
        expect(prompt.getAllByRole("img")).toHaveLength(4);
        await user.click(prompt.getAllByRole("button", { name: /, down$/ })[0]);
        await user.click(prompt.getByRole("button", { name: "Confirm order" }));
        prompt = within(screen.getByRole("region", { name: "Ability choice" }));
        expect(prompt.getByText(/from your hand.*bottom of your deck/i)).toBeInTheDocument();
        await user.click(prompt.getByRole("button", { name: /Select Sukuna's Finger/ }));
        await user.click(prompt.getByRole("button", { name: "Confirm selection" }));
        expect(screen.queryByRole("region", { name: "Ability choice" })).not.toBeInTheDocument();
        expect(
            within(screen.getByRole("group", { name: "You hand" })).getAllByRole("button"),
        ).toHaveLength(4);
        await user.click(screen.getByRole("button", { name: "Reset practice" }));
        expect(
            within(screen.getByRole("group", { name: "You hand" })).getAllByRole("button"),
        ).toHaveLength(5);
    });
});

function onlineFixture(
    configure?: (game: NonNullable<ReturnType<typeof createPracticeMatch>["engineState"]>) => void,
    matchType: "casual" | "ranked" | "private" = "casual",
) {
    const game = createPracticeMatch().engineState!;
    configure?.(game);
    const service = new MatchService(null, 1000, {
        createGameState: () => game,
        processGameAction,
    });
    const publicMatch = service.createMatchForPlayers(
        [
            { id: "one", username: "You", socketIds: [] },
            { id: "two", username: "Opponent", socketIds: [] },
        ],
        matchType,
    );
    const match = service.matches.get(publicMatch.id)!;
    const listeners = new Map<string, (...args: any[]) => void>();
    const requests: { request: MatchActionRequest; callback: (reply: MatchActionReply) => void }[] =
        [];
    socketMock.on.mockImplementation((name, callback) => listeners.set(name, callback));
    socketMock.emit.mockImplementation((name, payload, callback) => {
        if (name === "match:reconnect")
            callback({
                ok: true,
                match: service.getMatchState(match),
                gameView: service.getPlayerGameView(match, "one"),
            });
        if (name === "match:action") requests.push({ request: payload, callback });
        if (name === "match:rematchRequest") callback({ ok: true, waiting: true });
    });
    render(
        <MemoryRouter initialEntries={[`/match/${match.id}`]}>
            <Routes>
                <Route path="/match/:matchId" element={<Match />} />
                <Route path="/pre-match/:id" element={<h1>Rematch ready check</h1>} />
            </Routes>
        </MemoryRouter>,
    );
    return {
        game,
        match,
        service,
        listeners,
        requests,
        async acknowledge(index = requests.length - 1) {
            await act(async () => {
                const { request, callback } = requests[index];
                const reply = await service.processPlayerAction("one", request);
                callback(reply);
                listeners.get("match:updated")?.(service.getMatchState(match));
            });
        },
    };
}

describe("casual match uses the practice board", () => {
    it("shows deck art only on revealed AP cards", async () => {
        const { match, service } = onlineFixture((game) => {
            game.player2.ap[0].faceUp = true;
            game.player2.ap[0].active = true;
            game.player2.ap[1].faceUp = true;
            game.player2.ap[1].active = false;
            game.player2.ap[2].faceUp = false;
            game.player2.ap[2].active = false;
        });
        const panel = (await screen.findByText("Opponent", { selector: ".nm" })).closest(".pinfo")!;
        const slots = panel.querySelectorAll(".apcard");
        expect(slots[0].querySelector("img")).toHaveAttribute("src", expect.stringContaining("/card-images/JJK-1-AP01"));
        expect(slots[1]).toHaveClass("rested");
        expect(slots[1].querySelector("img")).toHaveAttribute("src", expect.stringContaining("/card-images/JJK-1-AP01"));
        expect(slots[2]).toBeEmptyDOMElement();
        expect(service.getPlayerGameView(match, "one").opponent.ap[2]).not.toHaveProperty("cardId");
    });

    it.each(["Yes", "No"])("offers the raid move and waits for the server after choosing %s", async (answer) => {
        const fixture = onlineFixture((game) => {
            const base = game.player1.hand.find((card) => card.card.id === "JJK-1-037")!;
            move(base, base.location, game.player1.energyLine, "top");
        });
        const user = userEvent.setup();
        await user.click(await screen.findByRole("button", {
            name: "Select Yuji Itadori (JJK-1-040) from You hand",
        }));
        await user.click(screen.getAllByRole("button", {
            name: "Select Yuji Itadori (JJK-1-037) on the energy line",
        }).find((button) => button.classList.contains("target"))!);
        await fixture.acknowledge();
        let prompt = within(screen.getByRole("region", { name: "Ability choice" }));
        expect(prompt.getByText("Move to the front line?")).toBeInTheDocument();
        const raider = fixture.match.gameState.player1.energyLine.find((card: any) => card.card.id === "JJK-1-040")!;
        expect(raider.active).toBe(true);
        await user.click(prompt.getByRole("button", { name: answer }));
        expect(raider.location).toBe(fixture.match.gameState.player1.energyLine);
        await fixture.acknowledge();
        const game = fixture.match.gameState;
        const line = answer === "Yes" ? "frontLine" : "energyLine";
        expect(game.player1[line].some((card: any) => card.card.id === "JJK-1-040")).toBe(true);
        prompt = within(screen.getByRole("region", { name: "Ability choice" }));
        expect(prompt.queryByText("Move to the front line?")).not.toBeInTheDocument();
        expect(prompt.getByText(/4000 or less BP/)).toBeInTheDocument();
    });
    it.each(["casual", "ranked", "private"] as const)(
        "%s uses the same click-and-highlight interaction",
        async (matchType) => {
            onlineFixture(undefined, matchType);
            const user = userEvent.setup();
            await user.click(
                await screen.findByRole("button", {
                    name: "Select Yuji Itadori (JJK-1-038) from You hand",
                }),
            );
            expect(screen.getByRole("button", { name: "Play to energy line slot 1" })).toHaveClass(
                "drop",
            );
            expect(screen.getByRole("button", { name: "Play to front line slot 1" })).toHaveClass(
                "drop",
            );
        },
    );

    it("clicks a glowing slot and runs Yuji's search using authoritative replies", async () => {
        const fixture = onlineFixture(),
            user = userEvent.setup();
        await user.click(
            await screen.findByRole("button", {
                name: "Select Yuji Itadori (JJK-1-038) from You hand",
            }),
        );
        const slot = screen.getByRole("button", { name: "Play to energy line slot 1" });
        expect(slot).toHaveClass("drop");
        expect(screen.getByRole("button", { name: "Play to front line slot 1" })).toHaveClass(
            "drop",
        );
        expect(
            screen.queryByRole("button", { name: "Play to front line" }),
        ).not.toBeInTheDocument();
        await user.click(slot);
        expect(fixture.requests).toHaveLength(1);
        expect(fixture.requests[0].request.action).toMatchObject({
            type: "playCard",
            line: "energyLine",
        });
        expect(fixture.requests[0].request.expectedVersion).toBe(0);
        // No optimistic movement or local practice engine mutation before server approval.
        expect(
            within(screen.getByRole("group", { name: "You hand" })).getAllByRole("button"),
        ).toHaveLength(5);
        await fixture.acknowledge();
        let prompt = within(screen.getByRole("region", { name: "Ability choice" }));
        expect(prompt.getAllByRole("img")).toHaveLength(5);
        await user.click(prompt.getByRole("button", { name: /Select Sukuna's Finger/ }));
        await user.click(prompt.getByRole("button", { name: "Confirm selection" }));
        await fixture.acknowledge();
        prompt = within(screen.getByRole("region", { name: "Ability choice" }));
        await user.click(prompt.getByRole("button", { name: "Confirm order" }));
        await fixture.acknowledge();
        prompt = within(screen.getByRole("region", { name: "Ability choice" }));
        await user.click(prompt.getByRole("button", { name: /Select Sukuna's Finger/ }));
        await user.click(prompt.getByRole("button", { name: "Confirm selection" }));
        await fixture.acknowledge();
        expect(screen.queryByRole("region", { name: "Ability choice" })).not.toBeInTheDocument();
        expect(
            within(screen.getByRole("group", { name: "You hand" })).getAllByRole("button"),
        ).toHaveLength(4);
        expect(fixture.match.gameVersion).toBe(4);
    });
    it("uses effective costs and full-line legality rather than printed base stats", async () => {
        onlineFixture((game) => {
            game.player1.hand
                .find((card) => card.card.id === "JJK-1-038")!
                .statModifiers.push({ stat: "cost", value: 10, duration: "thisTurn" });
        });
        const user = userEvent.setup();
        await user.click(
            await screen.findByRole("button", {
                name: "Select Yuji Itadori (JJK-1-038) from You hand",
            }),
        );
        expect(
            screen.queryByRole("button", { name: "Play to energy line slot 1" }),
        ).not.toBeInTheDocument();
        expect(
            screen.queryByRole("button", { name: "Play to front line slot 1" }),
        ).not.toBeInTheDocument();
        expect(screen.getByText("This card cannot be played right now.")).toBeInTheDocument();
    });
    it("highlights only the energy line when the front line is full", async () => {
        onlineFixture((game) => {
            const card = game.player1.deck.find((card) => card.card.type === "Character")!;
            move(card, card.location, game.player1.frontLine, "top");
        });
        const user = userEvent.setup();
        await user.click(
            await screen.findByRole("button", {
                name: "Select Yuji Itadori (JJK-1-038) from You hand",
            }),
        );
        expect(
            screen.queryByRole("button", { name: /^Play to front line/ }),
        ).not.toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Play to energy line slot 1" })).toHaveClass(
            "drop",
        );
    });
    it("selects a movable energy character before clicking a glowing front slot", async () => {
        const fixture = onlineFixture((game) => {
                game.gamePhase = "moveFirstPlayer";
            }),
            user = userEvent.setup();
        const ownBoard = within(await screen.findByRole("group", { name: "You board" }));
        const energy = ownBoard.getAllByRole("button", {
            name: "Select Kiyotaka Ijichi (JJK-1-036) on the energy line",
        })[0];
        expect(energy).toHaveClass("movable");
        await user.click(energy);
        expect(fixture.requests).toHaveLength(0);
        await user.click(ownBoard.getByRole("button", { name: "Play to front line slot 1" }));
        expect(fixture.requests[0].request.action.type).toBe("moveToFront");
        await fixture.acknowledge();
        expect(fixture.match.gameState.player1.frontLine).toHaveLength(4);
    });
    it("allows board targeting when the chooser is not the active player", async () => {
        const fixture = onlineFixture((game) => {
                game.activePlayer = "player2";
                game.gamePhase = "mainSecondPlayer";
                const source = game.player2.frontLine[0];
                source.card.abilities = [
                    {
                        timing: "onPlay",
                        steps: [
                            {
                                do: "select",
                                side: "opponent",
                                zones: ["frontLine"],
                                min: 1,
                                max: 1,
                                chooser: "opponent",
                                prompt: "Opponent chooses a character",
                            },
                            {
                                do: "act",
                                target: { ref: "selected" },
                                action: { action: "toHand" },
                            },
                        ],
                    },
                ];
                resolveCardEffects(game, "player2", source, "onPlay");
            }),
            user = userEvent.setup();
        const ownBoard = within(await screen.findByRole("group", { name: "You board" }));
        const target = ownBoard.getByRole("button", {
            name: "Select Shoko Ieiri (JJK-1-035) on the front line",
        });
        expect(target).toHaveClass("target");
        await user.click(target);
        expect(target).toHaveClass("picked");
        await user.click(screen.getByRole("button", { name: "Confirm selection" }));
        await fixture.acknowledge();
        expect(fixture.match.gameState.player1.frontLine).toHaveLength(2);
    });
    it("retains the pulled rematch controls after a match completes", async () => {
        const fixture = onlineFixture();
        await act(async () => {
            fixture.match.status = "completed";
            fixture.match.result = { winnerId: "one", loserId: "two", reason: "life" };
            fixture.listeners.get("match:updated")?.(fixture.service.getMatchState(fixture.match));
        });
        const user = userEvent.setup();
        await user.click(screen.getByRole("button", { name: "Request rematch" }));
        expect(socketMock.emit).toHaveBeenCalledWith(
            "match:rematchRequest",
            { matchId: fixture.match.id },
            expect.any(Function),
        );
        expect(screen.getByRole("button", { name: "Waiting for opponent..." })).toBeDisabled();
        expect(screen.queryByRole("button", { name: "Reset practice" })).not.toBeInTheDocument();
        act(() => fixture.listeners.get("match:rematchStarted")?.({
            previousMatchId: fixture.match.id,
            preMatch: { id: "rematch" },
        }));
        expect(screen.getByRole("heading", { name: "Rematch ready check" })).toBeInTheDocument();
    });
});

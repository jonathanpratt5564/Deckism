// npm --prefix frontend test -- tests/frontend/game/EffectPrompt.test.tsx
// - Submits modes in the user's chosen order.
// - Submits an explicit empty selection when skipping an optional target.
// - Reorders bottom-only cards without offering top placement.
// - Shows the whole looked-at group but only enables eligible picks.
// - Shows a Continue action for a search with no legal picks.
// - Uses board-controlled selections when submitting a target choice.

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { EffectPrompt } from "../../../frontend/src/game/EffectPrompt";

describe("EffectPrompt", () => {
    it("submits modes in the user's chosen order", async () => {
        const user = userEvent.setup(),
            submit = vi.fn();
        render(
            <EffectPrompt
                prompt={{
                    status: "requiresChoice",
                    minimumTargets: 2,
                    maximumTargets: 2,
                    choices: [
                        { id: "0", label: "Draw" },
                        { id: "1", label: "Bounce" },
                    ],
                }}
                onSubmit={submit}
            />,
        );
        await user.click(screen.getByRole("button", { name: "Bounce" }));
        expect(screen.getByRole("button", { name: "Resolve selected abilities" })).toBeDisabled();
        await user.click(screen.getByRole("button", { name: "Draw" }));
        await user.click(screen.getByRole("button", { name: "Resolve selected abilities" }));
        expect(submit).toHaveBeenCalledWith({ options: ["1", "0"] });
    });
    it("submits an explicit empty selection when skipping an optional target", async () => {
        const user = userEvent.setup(),
            submit = vi.fn();
        render(
            <EffectPrompt
                prompt={{
                    status: "requiresTarget",
                    minimumTargets: 0,
                    maximumTargets: 1,
                    targetInstanceIds: ["a"],
                    optional: true,
                }}
                onSubmit={submit}
            />,
        );
        await user.click(screen.getByRole("button", { name: "Skip" }));
        expect(submit).toHaveBeenCalledWith({ targetInstanceIds: [] });
    });
    it("reorders bottom-only cards without offering top placement", async () => {
        const user = userEvent.setup(),
            submit = vi.fn();
        render(
            <EffectPrompt
                prompt={{
                    status: "requiresChoice",
                    arrange: true,
                    bottomOnly: true,
                    targetInstanceIds: ["a", "b"],
                }}
                onSubmit={submit}
            />,
        );
        expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
        await user.click(screen.getAllByRole("button", { name: /, down$/ })[0]);
        await user.click(screen.getByRole("button", { name: "Confirm order" }));
        expect(submit).toHaveBeenCalledWith({ topInstanceIds: [], bottomInstanceIds: ["b", "a"] });
    });
});

it("shows the whole looked-at group but only enables eligible picks", async () => {
    const user = userEvent.setup(),
        submit = vi.fn();
    render(
        <EffectPrompt
            prompt={{
                status: "requiresTarget",
                targetInstanceIds: ["finger"],
                choiceCards: [
                    { instanceId: "shoko", cardId: "JJK-1-035" },
                    { instanceId: "finger", cardId: "JJK-1-063" },
                ],
                minimumTargets: 0,
                maximumTargets: 1,
            }}
            onSubmit={submit}
        />,
    );
    expect(screen.getByRole("img", { name: "Shoko Ieiri" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Select Shoko/ })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: /Select Sukuna's Finger/ }));
    await user.click(screen.getByRole("button", { name: "Confirm selection" }));
    expect(submit).toHaveBeenCalledWith({ targetInstanceIds: ["finger"] });
});
it("shows a Continue action for a search with no legal picks", async () => {
    const user = userEvent.setup(),
        submit = vi.fn();
    render(
        <EffectPrompt
            prompt={{
                status: "requiresTarget",
                targetInstanceIds: [],
                choiceCards: [{ instanceId: "shoko", cardId: "JJK-1-035" }],
                minimumTargets: 0,
                maximumTargets: 0,
            }}
            onSubmit={submit}
        />,
    );
    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect(submit).toHaveBeenCalledWith({ targetInstanceIds: [] });
});
it("uses board-controlled selections when submitting a target choice", async () => {
    const user = userEvent.setup(),
        submit = vi.fn();
    render(
        <EffectPrompt
            prompt={{
                status: "requiresTarget",
                targetInstanceIds: ["target"],
                minimumTargets: 1,
                maximumTargets: 1,
            }}
            selectedIds={["target"]}
            onSelectionChange={vi.fn()}
            onSubmit={submit}
        />,
    );
    await user.click(screen.getByRole("button", { name: "Confirm selection" }));
    expect(submit).toHaveBeenCalledWith({ targetInstanceIds: ["target"] });
});

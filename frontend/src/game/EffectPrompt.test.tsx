import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { EffectPrompt } from "./EffectPrompt";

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
        await user.click(screen.getAllByRole("button", { name: "Down" })[0]);
        await user.click(screen.getByRole("button", { name: "Confirm order" }));
        expect(submit).toHaveBeenCalledWith({ topInstanceIds: [], bottomInstanceIds: ["b", "a"] });
    });
});

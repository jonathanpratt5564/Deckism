// npm --prefix frontend test -- tests/frontend/components/TutorialGuide.test.tsx
// - Opens on the labeled board diagram and explains every area.
// - Moves between sections with Next, Back and the section tabs.
// - Lists the controls and every phase in play order.
// - Searches the glossary by term or definition and links to the official rules in a new tab.
// - Can be skipped.
// - Matches every word of a search, ignoring case and spaces.

import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import TutorialGuide from "../../../frontend/src/components/TutorialGuide";
import { BOARD_AREAS, GLOSSARY, OFFICIAL_RULES_URL, TURN_PHASES, searchGlossary } from "../../../frontend/src/components/tutorialContent";

function open() {
  const onClose = vi.fn();
  const onFinish = vi.fn();
  render(<TutorialGuide onClose={onClose} onFinish={onFinish} />);
  return { user: userEvent.setup(), onClose, onFinish };
}

describe("tutorial", () => {
  it("opens on the labeled board diagram and explains every area", async () => {
    const { user } = open();
    expect(screen.getByRole("heading", { name: "Board layout" })).toBeInTheDocument();
    const diagram = screen.getByRole("group", { name: "Labeled board diagram" });
    BOARD_AREAS.forEach((area, index) => {
      expect(within(diagram).getAllByRole("button", { name: `${index + 1}. ${area.label}` }).length).toBeGreaterThan(0);
      expect(screen.getByText(area.text)).toBeInTheDocument();
    });
    // Clicking an area on the diagram highlights its explanation.
    expect(screen.queryByText(/Combat Area/)).not.toBeInTheDocument();
    await user.click(within(diagram).getAllByRole("button", { name: /Energy Line/ })[0]);
    expect(screen.getByRole("button", { name: /Energy Line.*generating Energy/ })).toHaveAttribute("aria-pressed", "true");
  });

  it("moves between sections with Next, Back and the section tabs", async () => {
    const { user, onFinish } = open();
    expect(screen.getByRole("button", { name: "Back" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByRole("heading", { name: "Controls" })).toBeInTheDocument();
    expect(screen.getByText("Step 2 of 4")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Back" }));
    expect(screen.getByRole("heading", { name: "Board layout" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "4. Glossary" }));
    expect(screen.getByRole("heading", { name: "Glossary" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "4. Glossary" })).toHaveAttribute("aria-current", "step");
    await user.click(screen.getByRole("button", { name: "Finish" }));
    expect(onFinish).toHaveBeenCalledTimes(1);
  });

  it("lists the controls and every phase in play order", async () => {
    const { user } = open();
    await user.click(screen.getByRole("button", { name: "2. Controls" }));
    for (const action of ["Play an event", "Raid", "Attack", "Block", "AP Draw", "End Phase / End turn", "Concede"]) {
      expect(screen.getByText(action)).toBeInTheDocument();
    }
    await user.click(screen.getByRole("button", { name: "3. Match flow" }));
    const phases = within(screen.getByRole("list", { name: "Turn phases in order" })).getAllByRole("listitem");
    expect(phases.map((item) => item.querySelector("strong")?.textContent)).toEqual(TURN_PHASES.map((phase) => phase.name));
    expect(phases.map((item) => item.querySelector("strong")?.textContent)).toEqual([
      "Draw Phase", "Movement Phase", "Main Phase", "Attack Phase", "End Phase",
    ]);
    expect(screen.getByText(/reaches 0 Life/i)).toBeInTheDocument();
    expect(screen.getByText(/automatic win condition/i)).toBeInTheDocument();
  });

  it("searches the glossary by term or definition and links to the official rules in a new tab", async () => {
    const { user } = open();
    await user.click(screen.getByRole("button", { name: "4. Glossary" }));
    expect(screen.getByText(`${GLOSSARY.length} terms`)).toBeInTheDocument();

    const search = screen.getByLabelText("Search glossary");
    await user.type(search, "RAID");
    const terms = within(screen.getByLabelText("Glossary terms"));
    expect(terms.getByText("Raid")).toBeInTheDocument();
    expect(terms.getByText(/on top of the character its card names/)).toBeInTheDocument();
    expect(terms.queryByText("Snipe")).not.toBeInTheDocument();

    await user.clear(search);
    await user.type(search, "life cards");
    expect(screen.getByText(/matching term/)).toBeInTheDocument();
    expect(within(screen.getByLabelText("Glossary terms")).getByText("Impact")).toBeInTheDocument();

    await user.clear(search);
    await user.type(search, "zzzz");
    expect(screen.getByText('No terms match "zzzz".')).toBeInTheDocument();

    const link = screen.getByRole("link", { name: /Official Union Arena rules/ });
    expect(link).toHaveAttribute("href", OFFICIAL_RULES_URL);
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", expect.stringContaining("noopener"));
  });

  it("can be skipped", async () => {
    const { user, onClose } = open();
    await user.click(screen.getByRole("button", { name: "Skip tutorial" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("matches every word of a search, ignoring case and spaces", () => {
    expect(searchGlossary("  ").length).toBe(GLOSSARY.length);
    expect(searchGlossary("ap draw").map((term) => term.term)).toContain("AP Draw");
    expect(searchGlossary("TRIGGER").every((term) => /trigger/i.test(term.term + term.definition))).toBe(true);
  });
});

import { act, fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import PackOpening from "../../../frontend/src/components/PackOpening";
import type { PulledCard } from "../../../frontend/src/lib/gacha";

const card: PulledCard = {
  id: "test-card",
  slug: "test-card",
  name: "Moon Banner",
  type: "banner",
  rarity: "legendary",
  imageUrl: "",
  isFeatured: true,
  wasFeatured: true,
  wasPity: false,
  duplicate: false,
};

function openFixture(speed: number) {
  const onOpenAgain = vi.fn();
  render(<PackOpening packName="Standard" featured={false} cards={[card]}
    speed={speed} onClose={vi.fn()} onOpenAgain={onOpenAgain} />);
  return { onOpenAgain, seam: screen.getByRole("button", { name: "Tear open Standard" }) };
}

it("tears from left to right, then reveals the issued reward", () => {
  const { seam, onOpenAgain } = openFixture(0);
  Object.defineProperties(seam, {
    clientWidth: { value: 200 },
    setPointerCapture: { value: vi.fn() },
  });
  fireEvent.pointerDown(seam, { pointerId: 1, button: 0, clientX: 100 });
  fireEvent.pointerMove(seam, { pointerId: 1, clientX: 0 });
  fireEvent.pointerUp(seam, { pointerId: 1, clientX: 0 });
  fireEvent.click(seam, { detail: 1 });
  expect(seam).toBeInTheDocument();

  fireEvent.pointerDown(seam, { pointerId: 2, button: 0, clientX: 100 });
  fireEvent.pointerMove(seam, { pointerId: 2, clientX: 245 });
  fireEvent.click(screen.getByRole("button", { name: "Reveal card 1" }));
  expect(screen.getByText("Moon Banner")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "CONTINUE" }));
  fireEvent.click(screen.getByRole("button", { name: "OPEN 1 AGAIN" }));
  expect(onOpenAgain).toHaveBeenCalledOnce();
});

it("keeps the summary open when skipping mid-tear", () => {
  vi.useFakeTimers();
  try {
    const { seam } = openFixture(1);
    fireEvent.click(seam);
    fireEvent.click(screen.getByRole("button", { name: "SKIP" }));
    act(() => vi.runAllTimers());
    expect(screen.getByRole("heading", { name: "YOU GOT" })).toBeInTheDocument();
    expect(screen.getByText("Moon Banner")).toBeInTheDocument();
  } finally {
    vi.useRealTimers();
  }
});

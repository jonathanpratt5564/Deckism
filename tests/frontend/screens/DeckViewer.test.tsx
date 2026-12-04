// npm --prefix frontend test -- tests/frontend/screens/DeckViewer.test.tsx
// - Renders a community deck's cards and quantities without edit controls.

import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { apiFetchMock } = vi.hoisted(() => ({ apiFetchMock: vi.fn() }));
vi.mock("../../../frontend/src/lib/api", () => ({
  apiFetch: apiFetchMock,
  cardImageUrl: (id: string) => `/card-images/${id}`,
}));
import DeckViewer from "../../../frontend/src/screens/DeckViewer";

describe("read-only deck viewer", () => {
  beforeEach(() => apiFetchMock.mockReset());

  it("renders a community deck's cards and quantities without edit controls", async () => {
    apiFetchMock.mockResolvedValue({ json: async () => ({ deck: {
      id: "12345678-1234-1234-1234-123456789abc", name: "Public deck", author: "Chance",
      cards: [{ cardId: "JJK-1-051", quantity: 3 }], apCardIds: [],
    } }) });
    render(<MemoryRouter initialEntries={["/community-decks/12345678-1234-1234-1234-123456789abc/view"]}><Routes><Route path="/community-decks/:id/view" element={<DeckViewer source="community" />} /></Routes></MemoryRouter>);
    expect(await screen.findByRole("heading", { name: "Public deck" })).toBeInTheDocument();
    expect(screen.getByText("3 copies")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /save changes/i })).not.toBeInTheDocument();
    expect(apiFetchMock).toHaveBeenCalledWith("/community-decks/12345678-1234-1234-1234-123456789abc");
  });
});

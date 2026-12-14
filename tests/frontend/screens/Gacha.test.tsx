import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import Gacha from "../../../frontend/src/screens/Gacha";
import { fetchPacks, type GachaPack } from "../../../frontend/src/lib/gacha";
import { fetchPointsBalance } from "../../../frontend/src/lib/points";

vi.mock("../../../frontend/src/lib/points", () => ({ fetchPointsBalance: vi.fn() }));
vi.mock("../../../frontend/src/lib/gacha", async () => {
  const actual = await vi.importActual<typeof import("../../../frontend/src/lib/gacha")>("../../../frontend/src/lib/gacha");
  return {
    ...actual,
    fetchPacks: vi.fn(),
  };
});

const samplePack: GachaPack = {
  id: "pack-1",
  slug: "standard",
  name: "Standard Pack",
  kind: "standard",
  description: "Permanent collection",
  artUrl: "",
  cost: 100,
  endsAt: null,
  odds: { legendary: 0.02, epic: 0.1 },
  featuredRate: null,
  pity: { count: 10, limit: 80, guaranteedFeatured: false },
  pullSizes: [1, 10],
  items: [
    { id: "l1", slug: "l1", name: "Gacha Exclusive Dragon", type: "banner", rarity: "legendary", imageUrl: "", isFeatured: false, gachaOnly: true },
    { id: "l2", slug: "l2", name: "Shoppable Hero", type: "avatar", rarity: "legendary", imageUrl: "", isFeatured: false, gachaOnly: false },
    { id: "e1", slug: "e1", name: "Shadow Board", type: "board", rarity: "epic", imageUrl: "", isFeatured: false, gachaOnly: false },
  ],
};

describe("Gacha", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(fetchPointsBalance).mockResolvedValue(250);
    vi.mocked(fetchPacks).mockResolvedValue([samplePack]);
  });

  it("displays balance, gacha-only badges, unaffordable pull state, and prize filters", async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><Gacha openingSpeed={0} /></MemoryRouter>);

    expect(await screen.findByText("250")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^OPEN 1\b/ })).toBeEnabled();
    expect(screen.getByRole("button", { name: /^OPEN 10\b/ })).toBeDisabled();

    const prizes = screen.getByRole("region", { name: "Possible prizes" });
    expect(within(prizes).getByText("GACHA ONLY")).toBeInTheDocument();
    expect(within(prizes).getByText("Gacha Exclusive Dragon")).toBeInTheDocument();
    expect(within(prizes).getByText("Shoppable Hero")).toBeInTheDocument();

    // Filter prizes by type
    await user.selectOptions(within(prizes).getByLabelText("Filter prizes by type"), "board");
    expect(within(prizes).getByText("Shadow Board")).toBeInTheDocument();
    expect(within(prizes).queryByText("Gacha Exclusive Dragon")).not.toBeInTheDocument();

    // Search prizes
    await user.selectOptions(within(prizes).getByLabelText("Filter prizes by type"), "all");
    await user.type(within(prizes).getByLabelText("Search prizes"), "exclusive");
    expect(within(prizes).getByText("Gacha Exclusive Dragon")).toBeInTheDocument();
    expect(within(prizes).queryByText("Shadow Board")).not.toBeInTheDocument();
  });
});

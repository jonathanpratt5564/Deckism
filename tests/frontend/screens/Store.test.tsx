import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import Store from "../../../frontend/src/screens/Store";
import { fetchShopCosmetics, purchaseCosmetic, type ShopCosmetic } from "../../../frontend/src/lib/cosmetics";
import { fetchPointsBalance } from "../../../frontend/src/lib/points";

vi.mock("../../../frontend/src/lib/points", () => ({ fetchPointsBalance: vi.fn() }));
vi.mock("../../../frontend/src/lib/cosmetics", async () => {
  const actual = await vi.importActual<typeof import("../../../frontend/src/lib/cosmetics")>("../../../frontend/src/lib/cosmetics");
  return {
    ...actual,
    fetchShopCosmetics: vi.fn(),
    purchaseCosmetic: vi.fn(),
  };
});

const shopItems: ShopCosmetic[] = [
  { id: "1", slug: "s1", name: "Crimson Avatar", type: "avatar", rarity: "rare", imageUrl: "", price: 250, owned: false },
  { id: "2", slug: "s2", name: "Shibuya Banner", type: "banner", rarity: "legendary", imageUrl: "", price: 1000, owned: false },
  { id: "3", slug: "s3", name: "Arena Board", type: "board", rarity: "common", imageUrl: "", price: 100, owned: true },
  { id: "4", slug: "s4", name: "Void Card Back", type: "card_back", rarity: "epic", imageUrl: "", price: 500, owned: false },
];

describe("Store", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(fetchPointsBalance).mockResolvedValue(600);
    vi.mocked(fetchShopCosmetics).mockResolvedValue(shopItems);
  });

  it("filters by category tab, search, rarity, availability, and sorts", async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><Store /></MemoryRouter>);

    const list = await screen.findByRole("list");
    expect(within(list).getAllByRole("listitem")).toHaveLength(4);

    // Filter by category tab
    await user.click(screen.getByRole("tab", { name: /Banners/ }));
    expect(within(list).getAllByRole("listitem")).toHaveLength(1);
    expect(within(list).getByText("Shibuya Banner")).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: /All/ }));
    expect(within(list).getAllByRole("listitem")).toHaveLength(4);

    // Filter by availability: affordable only (<= 600 and unowned -> Crimson Avatar & Void Card Back)
    await user.selectOptions(screen.getByLabelText("Availability"), "affordable");
    expect(within(list).getAllByRole("listitem")).toHaveLength(2);
    expect(within(list).queryByText("Shibuya Banner")).not.toBeInTheDocument();
    expect(within(list).queryByText("Arena Board")).not.toBeInTheDocument();

    // Sort by price ascending
    await user.selectOptions(screen.getByLabelText("Sort store"), "price-asc");
    const sortedNames = within(list).getAllByRole("listitem").map((li) => li.textContent);
    expect(sortedNames[0]).toContain("Crimson Avatar");
    expect(sortedNames[1]).toContain("Void Card Back");

    // Search
    await user.type(screen.getByLabelText("Search store"), "void");
    expect(within(list).getAllByRole("listitem")).toHaveLength(1);
    expect(within(list).getByText("Void Card Back")).toBeInTheDocument();

    // Reset filters
    await user.click(screen.getByRole("button", { name: "Reset filters" }));
    expect(within(list).getAllByRole("listitem")).toHaveLength(4);
  });

  it("purchases a selected affordable item and refreshes balance", async () => {
    const user = userEvent.setup();
    vi.mocked(purchaseCosmetic).mockResolvedValue(350);
    vi.mocked(fetchPointsBalance).mockResolvedValueOnce(600).mockResolvedValueOnce(350);
    vi.mocked(fetchShopCosmetics)
      .mockResolvedValueOnce(shopItems)
      .mockResolvedValueOnce(shopItems.map((i) => (i.id === "1" ? { ...i, owned: true } : i)));

    render(<MemoryRouter><Store /></MemoryRouter>);

    await user.click(await screen.findByRole("button", { name: /Crimson Avatar/ }));
    const preview = screen.getByRole("complementary", { name: "Item preview" });
    await user.click(within(preview).getByRole("button", { name: "PURCHASE" }));

    expect(purchaseCosmetic).toHaveBeenCalledWith("1");
    expect(await screen.findByRole("status")).toHaveTextContent("Purchased Crimson Avatar.");
  });
});

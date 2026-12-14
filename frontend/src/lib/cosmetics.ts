import { apiFetch } from "./api";

// ================= Types =================

export type CosmeticType = "avatar" | "banner" | "board" | "card_back";
export type Rarity = "common" | "rare" | "epic" | "legendary";

export type Cosmetic = {
  id: string;
  slug: string;
  name: string;
  type: CosmeticType;
  rarity: Rarity;
  imageUrl: string;
  acquiredAt?: string | null;
};

export type ShopCosmetic = Cosmetic & { price: number; owned: boolean };

export async function fetchShopCosmetics(): Promise<ShopCosmetic[]> {
  const response = await apiFetch("/cosmetics/shop", { cache: "no-store" });
  const body: { items?: ShopCosmetic[] } = await response.json();
  return body.items ?? [];
}

export async function purchaseCosmetic(cosmeticId: string): Promise<number> {
  const response = await apiFetch("/cosmetics/purchase", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ cosmeticId }),
  });
  const body: { pointsBalance: number } = await response.json();
  return body.pointsBalance;
}

export type Inventory = {
  items: Cosmetic[];
  equipped: Record<CosmeticType, string | null>;
};

// ================= Labels =================
// Add a new cosmetic type here to give it its own inventory tab.

export const COSMETIC_TABS: {
  type: CosmeticType;
  label: string;
  single: string;
}[] = [
  { type: "avatar", label: "Profile Pictures", single: "Profile Picture" },
  { type: "banner", label: "Banners", single: "Banner" },
  { type: "board", label: "Map Art", single: "Map Art" },
  { type: "card_back", label: "Card Art", single: "Card Art" },
];

export const RARITIES: Rarity[] = ["common", "rare", "epic", "legendary"];

export const rarityLabel = (rarity: string) =>
  rarity[0].toUpperCase() + rarity.slice(1);

// Name for one item of this type, e.g. "Banner".
export const typeLabel = (type: string) =>
  COSMETIC_TABS.find((tab) => tab.type === type)?.single ?? type;

// ================= Sorting =================

export type SortOption =
  | "rarity-desc"
  | "rarity-asc"
  | "name-asc"
  | "name-desc"
  | "newest";

export type ShopSortOption =
  | "rarity-desc"
  | "rarity-asc"
  | "price-asc"
  | "price-desc"
  | "name-asc"
  | "name-desc";

export const SORT_OPTIONS: { value: SortOption; label: string }[] = [
  { value: "rarity-desc", label: "Rarity: high to low" },
  { value: "rarity-asc", label: "Rarity: low to high" },
  { value: "name-asc", label: "Name: A to Z" },
  { value: "name-desc", label: "Name: Z to A" },
  { value: "newest", label: "Newest first" },
];

export const SHOP_SORT_OPTIONS: { value: ShopSortOption; label: string }[] = [
  { value: "rarity-desc", label: "Rarity: high to low" },
  { value: "rarity-asc", label: "Rarity: low to high" },
  { value: "price-asc", label: "Price: low to high" },
  { value: "price-desc", label: "Price: high to low" },
  { value: "name-asc", label: "Name: A to Z" },
  { value: "name-desc", label: "Name: Z to A" },
];

const rarityRank = (rarity: string) => {
  const rank = RARITIES.indexOf(rarity as Rarity);
  return rank === -1 ? 0 : rank;
};

export function filterCosmetics<T extends Pick<Cosmetic, "name" | "type" | "rarity">>(
  items: readonly T[],
  {
    type = "all",
    rarity = "all",
    query = "",
  }: {
    type?: CosmeticType | "all";
    rarity?: Rarity | "all";
    query?: string;
  },
): T[] {
  const needle = query.trim().toLowerCase();
  return items.filter((item) => {
    if (type !== "all" && item.type !== type) return false;
    if (rarity !== "all" && item.rarity !== rarity) return false;
    if (needle && !item.name.toLowerCase().includes(needle)) return false;
    return true;
  });
}

// Returns a new sorted list; ties fall back to name so the order is stable.
export function sortCosmetics<T extends Cosmetic & { price?: number }>(
  items: readonly T[],
  sort: SortOption | ShopSortOption,
): T[] {
  const byName = (a: T, b: T) => a.name.localeCompare(b.name);
  return [...items].sort((a, b) => {
    switch (sort) {
      case "rarity-desc":
        return rarityRank(b.rarity) - rarityRank(a.rarity) || byName(a, b);
      case "rarity-asc":
        return rarityRank(a.rarity) - rarityRank(b.rarity) || byName(a, b);
      case "price-asc":
        return (a.price ?? 0) - (b.price ?? 0) || byName(a, b);
      case "price-desc":
        return (b.price ?? 0) - (a.price ?? 0) || byName(a, b);
      case "name-desc":
        return byName(b, a);
      case "newest":
        return (
          (b.acquiredAt ?? "").localeCompare(a.acquiredAt ?? "") || byName(a, b)
        );
      default:
        return byName(a, b);
    }
  });
}

// ================= Server calls =================

export async function fetchInventory(): Promise<Inventory> {
  const response = await apiFetch("/cosmetics");
  return response.json();
}

export async function equipCosmetic(
  type: CosmeticType,
  cosmeticId: string | null,
): Promise<void> {
  await apiFetch("/cosmetics/equip", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ type, cosmeticId }),
  });
}

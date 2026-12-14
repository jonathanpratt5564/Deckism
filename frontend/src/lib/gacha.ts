import { apiFetch } from "./api";
import type { Cosmetic, Rarity } from "./cosmetics";

// ================= What the server sends =================

// A cosmetic that can come out of a pack.
export type PackItem = Omit<Cosmetic, "acquiredAt"> & {
  isFeatured: boolean;
  gachaOnly?: boolean;
};

export type PityState = {
  count: number; // cards opened since the last legendary
  limit: number; // 80: that card is guaranteed legendary
  guaranteedFeatured: boolean; // next Featured legendary is guaranteed to be a featured item
};

export type GachaPack = {
  id: string;
  slug: string;
  name: string;
  kind: "standard" | "featured";
  description: string;
  artUrl: string;
  cost: number; // per card, 0 = free
  endsAt: string | null;
  items: PackItem[];
  odds: Partial<Record<Rarity, number>>; // chance per card, 0–1
  featuredRate: number | null; // e.g. 0.5 for Featured packs with rate-up items
  pity: PityState;
  pullSizes: number[];
};

// One card that came out of a pack.
export type PulledCard = PackItem & {
  wasPity: boolean; // legendary forced by pity
  wasFeatured: boolean;
  duplicate: boolean; // already owned
};

export type OpenResult = { cards: PulledCard[]; pity: PityState };

// ================= Server calls =================

export async function fetchPacks(): Promise<GachaPack[]> {
  const response = await apiFetch("/gacha/packs");
  const body: { packs?: GachaPack[] } = await response.json();
  return body.packs ?? [];
}

export async function openPack(
  packId: string,
  count: number,
): Promise<OpenResult> {
  const response = await apiFetch(
    `/gacha/packs/${encodeURIComponent(packId)}/open`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ count }),
    },
  );
  return response.json();
}

// ================= Display helpers =================

// 0.02 -> "2%", 0.1234 -> "12.3%"
export const percent = (chance: number) => `${Math.round(chance * 1000) / 10}%`;

// "Ends in 3d 4h" style countdown, or null for packs that never end.
export function timeLeft(
  endsAt: string | null,
  now = Date.now(),
): string | null {
  if (!endsAt) return null;
  const ms = new Date(endsAt).getTime() - now;
  if (!Number.isFinite(ms) || ms <= 0) return "Ending now";
  const hours = Math.floor(ms / 3_600_000);
  const days = Math.floor(hours / 24);
  if (days > 0) return `Ends in ${days}d ${hours % 24}h`;
  const minutes = Math.floor((ms % 3_600_000) / 60_000);
  return hours > 0 ? `Ends in ${hours}h ${minutes}m` : `Ends in ${minutes}m`;
}

const RANK: Record<string, number> = {
  common: 0,
  rare: 1,
  epic: 2,
  legendary: 3,
};

// The rarest rarity in a pull, used to color the pack's glow before the cards come out.
export function bestRarity(cards: { rarity: string }[]): Rarity {
  return cards.reduce<Rarity>(
    (best, card) =>
      (RANK[card.rarity] ?? 0) > RANK[best] ? (card.rarity as Rarity) : best,
    "common",
  );
}

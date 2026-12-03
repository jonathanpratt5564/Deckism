import { useEffect, useState } from "react";
import { apiFetch } from "./api";

// One equipped cosmetic as other players see it.
export type EquippedCosmetic = {
  id: string;
  name: string;
  rarity: string;
  imageUrl: string;
};

// What anyone can see about a player (no email or account details).
export type PublicProfile = {
  id: string;
  username: string;
  description: string;
  online: boolean | null;
  isPrivate: boolean;
  statistics: { matchesPlayed: number; wins: number; losses: number; winRate: number } | null;
  favoriteCardId: string | null;
  favoriteDeck: { id: string; name: string; cards: { cardId: string; quantity: number }[]; apCardIds: string[] } | null;
  showcaseCardIds: string[];
  avatar: EquippedCosmetic | null;
  banner: EquippedCosmetic | null;
  board: EquippedCosmetic | null; // map art
  cardBack: EquippedCosmetic | null; // card art
  rankedPoints: number | null;
  rank: { tier: number | null; name: string | null; imageUrl: string; gamesPlayed: number; placementGamesRemaining: number };
};

export async function fetchPublicProfile(
  userId: string,
): Promise<PublicProfile> {
  const response = await apiFetch(
    `/users/${encodeURIComponent(userId)}/profile`,
  );
  return response.json();
}

// Loads public profiles for several players at once, e.g. both players in a match.
// Returns { [userId]: profile }. Players that fail to load are simply left out,
// so the match board falls back to its default look instead of breaking.
export function usePublicProfiles(
  userIds: (string | null | undefined)[],
): Record<string, PublicProfile> {
  const [profiles, setProfiles] = useState<Record<string, PublicProfile>>({});
  // Join the IDs into one string so the effect only reruns when the players change.
  const key = userIds
    .filter((id): id is string => !!id)
    .sort()
    .join(",");

  useEffect(() => {
    if (!key) return;
    let isCurrent = true;
    Promise.allSettled(key.split(",").map(fetchPublicProfile)).then(
      (results) => {
        if (!isCurrent) return;
        const loaded: Record<string, PublicProfile> = {};
        for (const result of results) {
          if (result.status === "fulfilled")
            loaded[result.value.id] = result.value;
        }
        setProfiles(loaded);
      },
    );
    return () => {
      isCurrent = false;
    };
  }, [key]);

  return profiles;
}

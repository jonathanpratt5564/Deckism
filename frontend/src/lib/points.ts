import { apiFetch } from "./api";

export async function fetchPointsBalance(): Promise<number> {
  const response = await apiFetch("/profile?summary=1", { cache: "no-store" });
  const profile: unknown = await response.json();
  if (
    typeof profile !== "object" ||
    profile === null ||
    !("points_balance" in profile) ||
    typeof profile.points_balance !== "number"
  ) {
    throw new Error("The profile response did not include a points balance.");
  }
  return profile.points_balance;
}

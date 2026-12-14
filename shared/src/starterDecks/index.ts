import { jjkBlueSukunaStarterDeck } from "./jjkBlueSukunaStarterDeck.js";
import { rankedStarterDecks, type StarterDeck } from "./rankedStarterDecks.js";

export type { StarterDeck };
export { jjkBlueSukunaStarterDeck };
export * from "./rankedStarterDecks.js";

export const starterDecks: readonly StarterDeck[] = [
  jjkBlueSukunaStarterDeck,
  ...rankedStarterDecks,
];

export const starterDeckCoverCardIds: Record<string, string> = {
  "starter-jjk-blue-sukuna": "JJK-1-105",
  "starter-sao-purple-yuno": "SAO-2-031",
  "starter-sao-green-sinon": "SAO-1-091",
  "starter-jjk-purple-todo": "JJK-1-081",
  "starter-aot-red-attack-titan": "AOT-1-094",
  "starter-aot-historia": "AOT-1-022",
  "starter-rez-yellow-rem-ram": "REZ-1-020",
  "starter-rez-blue-subaru-rem": "REZ-1-053",
  "starter-slg-purple-sung-jinwoo": "SLG-1-021",
  "starter-slg-purple-shadow-army": "SLG-1-022",
  "starter-rnk-red-kenshin": "RNK-1-106",
  "starter-rnk-purple-saito": "RNK-1-040",
  "starter-tkg-purple-tsukiyama": "TKG-1-052",
  "starter-tkg-red-ccg": "TKG-1-084",
  "starter-tkg-purple-kaneki": "TKG-1-042",
  "starter-smd-yellow-sakamoto": "SMD-1-026",
  "starter-smd-purple-hybrid": "SMD-1-046",
  "starter-kgr-red-chihiro": "KGR-1-060",
  "starter-kgr-purple-chihiro-kyora": "KGR-1-001",
  "starter-htr-green-kurapika": "HTR-1-074",
  "starter-htr-yellow-razor": "HTR-2-008",
  "starter-blc-purple-ichigo-rukia": "BLC-1-041",
  "starter-blc-green-kenpachi-toshiro": "BLC-2-067",
  "starter-tsk-blue-rimuru-soei": "TSK-1-060",
  "starter-tsk-purple-team-reborn": "TSK-2-044",
  "starter-csm-purple-reze": "CSM-1-017",
  "starter-csm-red-chainsaw-man": "CSM-1-048",
  "starter-iys-red-inuyasha": "IYS-1-046",
  "starter-iys-purple-sesshomaru": "IYS-1-009",
  "starter-kj8-yellow-reno-mina": "KJ8-1-005",
  "starter-kj8-yellow-kikoru": "KJ8-1-020",
  "starter-rly-green-kusuri-nano": "RLY-1-053",
  "starter-rly-green-nano-shizuka": "RLY-1-067",
  "starter-bcv-red-asta": "BCV-1-075",
  "starter-bcv-green-vermillion": "BCV-1-042",
  "starter-eva-yellow-evangelion": "EVA-1-005",
  "starter-eva-purple-gaius-spear": "EVA-1-033",
  "starter-fma-blue-mustang": "FMA-1-055",
  "starter-fma-purple-bradley": "FMA-1-093",
  "starter-nik-yellow-modernia": "NIK-1-019",
  "starter-nik-purple-pilgrim": "NIK-1-043",
  "starter-opm-yellow-saitama": "OPM-1-018",
  "starter-opm-green-saitama": "OPM-1-062",
  "starter-yyh-purple-toguro": "YYH-1-025",
  "starter-yyh-red-hiei-kurama": "YYH-1-092",
  "starter-cgh-green-lancelot": "CGH-1-060",
  "starter-cgh-purple-black-knights": "CGH-1-023",
  "starter-kmy-yellow-tanjiro-nezuko": "KMY-1-008",
  "starter-kmy-purple-muzan": "KMY-3-049",
};

export function getStarterDeckCoverCardId(deck: Pick<StarterDeck, "id" | "cards">): string | undefined {
  return starterDeckCoverCardIds[deck.id] ?? deck.cards[0]?.cardId;
}

export const starterDecksById: Record<string, StarterDeck> = Object.fromEntries(
  starterDecks.map((deck) => [deck.id, deck]),
);

export function findStarterDeck(deckId: string | null | undefined): StarterDeck | undefined {
  return deckId ? starterDecksById[deckId] : undefined;
}

export function isStarterDeckId(deckId: string | null | undefined): boolean {
  return Boolean(findStarterDeck(deckId));
}

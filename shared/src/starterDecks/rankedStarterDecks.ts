import type { Deck } from "../deck.js";

export type StarterDeck = Deck & { isDraft: false };

function buildStarterDeck(
  id: string,
  name: string,
  apCardIds: [string, string, string],
  entries: readonly (readonly [cardId: string, quantity: number])[],
): StarterDeck {
  return {
    id,
    name,
    isDraft: false,
    cards: entries.map(([cardId, quantity]) => ({ cardId, quantity })),
    apCardIds: [...apCardIds],
  };
}

// Ranked decks curated from JosephWriterAnderson ("Every ... Deck, Ranked") for each implemented IP.
export const saoPurpleYunoStarterDeck = buildStarterDeck(
  "starter-sao-purple-yuno",
  "Purple Yuno",
  ["SAO-1-AP01", "SAO-1-AP02", "SAO-1-AP03"],
  [
    ["SAO-2-028", 4], ["SAO-2-035", 4], ["SAO-2-055", 4], ["SAO-2-029", 4],
    ["SAO-2-039", 4], ["SAO-2-030", 4], ["SAO-2-032", 4], ["SAO-2-031", 2],
    ["SAO-2-033", 3], ["SAO-2-036", 4], ["SAO-2-061", 4], ["SAO-2-057", 4],
    ["SAO-2-062", 1], ["SAO-2-060", 4],
  ],
);

export const saoGreenSinonStarterDeck = buildStarterDeck(
  "starter-sao-green-sinon",
  "Green Sinon",
  ["SAO-1-AP04", "SAO-1-AP05", "SAO-1-AP06"],
  [
    ["SAO-1-078", 4], ["SAO-1-084", 4], ["SAO-2-066", 4], ["SAO-2-072", 4],
    ["SAO-1-073", 3], ["SAO-2-071", 4], ["SAO-1-086", 4], ["SAO-1-090", 4],
    ["SAO-1-091", 4], ["SAO-2-073", 4], ["SAO-1-087", 3], ["SAO-1-098", 4],
    ["SAO-1-097", 4],
  ],
);

export const jjkPurpleTodoStarterDeck = buildStarterDeck(
  "starter-jjk-purple-todo",
  "JJK Purple Todo",
  ["JJK-1-AP04", "JJK-1-AP05", "JJK-1-AP06"],
  [
    ["JJK-3-029", 3], ["JJK-1-076", 4], ["JJK-1-079", 4], ["JJK-1-075", 4],
    ["JJK-1-074", 4], ["JJK-3-028", 4], ["JJK-3-030", 4], ["JJK-2-010", 4],
    ["JJK-1-081", 4], ["JJK-3-027", 4], ["JJK-3-026", 1], ["JJK-1-098", 4],
    ["JJK-1-100", 4], ["JJK-1-096", 2],
  ],
);

export const aotRedAttackTitanStarterDeck = buildStarterDeck(
  "starter-aot-red-attack-titan",
  "AOT Red Attack Titan",
  ["AOT-1-AP01", "AOT-1-AP02", "AOT-1-AP03"],
  [
    ["AOT-1-075", 4], ["AOT-1-085", 4], ["AOT-1-090", 4], ["AOT-2-070", 4],
    ["AOT-1-087", 2], ["AOT-1-069", 4], ["AOT-1-106", 4], ["AOT-1-077", 2],
    ["AOT-2-072", 4], ["AOT-1-094", 4], ["AOT-1-095", 2], ["AOT-1-098", 4],
    ["AOT-1-097", 4], ["AOT-1-096", 4],
  ],
);

export const aotHistoriaStarterDeck = buildStarterDeck(
  "starter-aot-historia",
  "AOT Historia",
  ["AOT-1-AP04", "AOT-1-AP05", "AOT-1-AP06"],
  [
    ["AOT-1-012", 4], ["AOT-1-023", 4], ["AOT-2-044", 4], ["AOT-1-020", 2],
    ["AOT-2-046", 4], ["AOT-1-013", 4], ["AOT-1-021", 4], ["AOT-2-045", 4],
    ["AOT-1-014", 4], ["AOT-1-022", 4], ["AOT-1-030", 4], ["AOT-1-031", 2],
    ["AOT-1-033", 4], ["AOT-2-048", 2],
  ],
);

export const rezYellowRemRamStarterDeck = buildStarterDeck(
  "starter-rez-yellow-rem-ram",
  "Re:ZERO Yellow Rem & Ram",
  ["REZ-1-AP01", "REZ-1-AP02", "REZ-1-AP03"],
  [
    ["REZ-1-007", 4], ["REZ-1-013", 4], ["REZ-1-103", 4], ["REZ-1-009", 4],
    ["REZ-1-008", 3], ["REZ-1-010", 4], ["REZ-1-018", 4], ["REZ-1-011", 4],
    ["REZ-1-019", 4], ["REZ-1-104", 3], ["REZ-1-020", 4], ["REZ-1-030", 4],
    ["REZ-1-031", 4],
  ],
);

export const rezBlueSubaruRemStarterDeck = buildStarterDeck(
  "starter-rez-blue-subaru-rem",
  "Re:ZERO Blue Subaru & Rem",
  ["REZ-1-AP04", "REZ-1-AP05", "REZ-1-AP06"],
  [
    ["REZ-1-037", 2], ["REZ-1-038", 4], ["REZ-1-039", 4], ["REZ-1-048", 2],
    ["REZ-1-049", 4], ["REZ-1-110", 4], ["REZ-1-041", 3], ["REZ-1-050", 4],
    ["REZ-1-040", 4], ["REZ-1-052", 3], ["REZ-1-051", 4], ["REZ-1-053", 4],
    ["REZ-1-061", 4], ["REZ-1-063", 4],
  ],
);

export const slgPurpleSungJinwooStarterDeck = buildStarterDeck(
  "starter-slg-purple-sung-jinwoo",
  "Solo Leveling Purple Sung Jinwoo",
  ["SLG-1-AP01", "SLG-1-AP02", "SLG-1-AP03"],
  [
    ["SLG-1-002", 3], ["SLG-1-009", 2], ["SLG-1-015", 3], ["SLG-1-008", 4],
    ["SLG-1-003", 4], ["SLG-1-017", 4], ["SLG-1-016", 4], ["SLG-1-011", 4],
    ["SLG-1-020", 4], ["SLG-1-021", 4], ["SLG-1-034", 2], ["SLG-1-036", 2],
    ["SLG-1-038", 4], ["SLG-1-037", 2], ["SLG-1-040", 4],
  ],
);

// Adjusted SLG-1-035 (Monarch's Domain) from 4 to 2 to satisfy the NA 2-copy limit, adding +1 Tank and +1 Iron.
export const slgPurpleShadowArmyStarterDeck = buildStarterDeck(
  "starter-slg-purple-shadow-army",
  "Solo Leveling Purple Shadow Army",
  ["SLG-1-AP04", "SLG-1-AP05", "SLG-1-AP06"],
  [
    ["SLG-1-030", 12], ["SLG-1-019", 2], ["SLG-1-032", 4], ["SLG-1-017", 2],
    ["SLG-1-027", 4], ["SLG-1-018", 4], ["SLG-1-029", 3], ["SLG-1-031", 3],
    ["SLG-1-028", 2], ["SLG-1-022", 4], ["SLG-1-035", 2], ["SLG-1-038", 4],
    ["SLG-1-039", 4],
  ],
);

export const rnkRedKenshinStarterDeck = buildStarterDeck(
  "starter-rnk-red-kenshin",
  "Rurouni Kenshin Red Kenshin",
  ["RNK-1-AP01", "RNK-1-AP02", "RNK-1-AP03"],
  [
    ["RNK-1-068", 4], ["RNK-1-085", 4], ["RNK-1-087", 4], ["RNK-1-086", 4],
    ["RNK-1-105", 2], ["RNK-1-071", 4], ["RNK-1-101", 4], ["RNK-1-088", 4],
    ["RNK-1-089", 2], ["RNK-1-106", 4], ["RNK-1-090", 4], ["RNK-1-100", 4],
    ["RNK-1-096", 4], ["RNK-1-098", 2],
  ],
);

export const rnkPurpleSaitoStarterDeck = buildStarterDeck(
  "starter-rnk-purple-saito",
  "Rurouni Kenshin Purple Saito",
  ["RNK-1-AP04", "RNK-1-AP05", "RNK-1-AP06"],
  [
    ["RNK-1-035", 4], ["RNK-1-045", 4], ["RNK-1-036", 4], ["RNK-1-047", 2],
    ["RNK-1-112", 2], ["RNK-1-038", 4], ["RNK-1-046", 4], ["RNK-1-037", 4],
    ["RNK-1-048", 4], ["RNK-1-039", 4], ["RNK-1-040", 4], ["RNK-1-042", 2],
    ["RNK-1-064", 4], ["RNK-1-063", 4],
  ],
);

export const tkgPurpleTsukiyamaStarterDeck = buildStarterDeck(
  "starter-tkg-purple-tsukiyama",
  "Tokyo Ghoul Purple Tsukiyama",
  ["TKG-1-AP01", "TKG-1-AP02", "TKG-1-AP03"],
  [
    ["TKG-1-038", 4], ["TKG-1-049", 4], ["TKG-1-055", 4], ["TKG-1-039", 4],
    ["TKG-1-050", 4], ["TKG-1-037", 4], ["TKG-1-059", 4], ["TKG-1-102", 4],
    ["TKG-1-104", 2], ["TKG-1-052", 4], ["TKG-1-064", 4], ["TKG-1-062", 4],
    ["TKG-1-066", 4],
  ],
);

export const tkgRedCcgStarterDeck = buildStarterDeck(
  "starter-tkg-red-ccg",
  "Tokyo Ghoul Red CCG",
  ["TKG-1-AP04", "TKG-1-AP05", "TKG-1-AP06"],
  [
    ["TKG-1-080", 4], ["TKG-1-087", 4], ["TKG-1-091", 4], ["TKG-1-081", 4],
    ["TKG-1-088", 4], ["TKG-1-113", 4], ["TKG-1-082", 3], ["TKG-1-094", 4],
    ["TKG-1-083", 4], ["TKG-1-089", 4], ["TKG-1-084", 3], ["TKG-1-096", 4],
    ["TKG-1-100", 4],
  ],
);

export const tkgPurpleKanekiStarterDeck = buildStarterDeck(
  "starter-tkg-purple-kaneki",
  "Tokyo Ghoul Purple Kaneki",
  ["TKG-1-AP01", "TKG-1-AP02", "TKG-1-AP03"],
  [
    ["TKG-1-038", 4], ["TKG-1-045", 4], ["TKG-1-055", 3], ["TKG-1-039", 4],
    ["TKG-1-057", 2], ["TKG-1-037", 4], ["TKG-1-059", 4], ["TKG-1-040", 4],
    ["TKG-1-041", 3], ["TKG-1-042", 4], ["TKG-1-107", 2], ["TKG-1-061", 4],
    ["TKG-1-063", 4], ["TKG-1-065", 4],
  ],
);

export const smdYellowSakamotoStarterDeck = buildStarterDeck(
  "starter-smd-yellow-sakamoto",
  "Sakamoto Days Yellow Sakamoto",
  ["SMD-1-AP01", "SMD-1-AP02", "SMD-1-AP03"],
  [
    ["SMD-1-011", 4], ["SMD-1-021", 2], ["SMD-1-028", 2], ["SMD-1-014", 4],
    ["SMD-1-022", 4], ["SMD-1-019", 2], ["SMD-1-024", 4], ["SMD-1-015", 2],
    ["SMD-1-023", 2], ["SMD-1-031", 4], ["SMD-1-025", 4], ["SMD-1-026", 4],
    ["SMD-1-030", 2], ["SMD-1-035", 2], ["SMD-1-039", 4], ["SMD-1-038", 4],
  ],
);

export const smdPurpleHybridStarterDeck = buildStarterDeck(
  "starter-smd-purple-hybrid",
  "Sakamoto Days Purple Hybrid",
  ["SMD-1-AP04", "SMD-1-AP05", "SMD-1-AP06"],
  [
    ["SMD-1-042", 4], ["SMD-1-052", 4], ["SMD-1-057", 4], ["SMD-1-049", 4],
    ["SMD-1-060", 2], ["SMD-1-058", 2], ["SMD-1-044", 4], ["SMD-1-048", 4],
    ["SMD-1-045", 2], ["SMD-1-051", 4], ["SMD-1-061", 4], ["SMD-1-046", 4],
    ["SMD-1-075", 4], ["SMD-1-079", 4],
  ],
);

export const kgrRedChihiroStarterDeck = buildStarterDeck(
  "starter-kgr-red-chihiro",
  "Kagurabachi Red Chihiro",
  ["KGR-1-AP01", "KGR-1-AP02", "KGR-1-AP03"],
  [
    ["KGR-1-044", 4], ["KGR-1-055", 4], ["KGR-1-042", 3], ["KGR-1-045", 2],
    ["KGR-1-056", 4], ["KGR-1-046", 2], ["KGR-1-054", 2], ["KGR-1-043", 4],
    ["KGR-1-058", 4], ["KGR-1-047", 4], ["KGR-1-050", 4], ["KGR-1-060", 4],
    ["KGR-1-059", 1], ["KGR-1-077", 4], ["KGR-1-082", 4],
  ],
);

export const kgrPurpleChihiroKyoraStarterDeck = buildStarterDeck(
  "starter-kgr-purple-chihiro-kyora",
  "Kagurabachi Purple Chihiro & Kyora",
  ["KGR-1-AP04", "KGR-1-AP05", "KGR-1-AP06"],
  [
    ["KGR-1-022", 4], ["KGR-1-012", 4], ["KGR-1-024", 4], ["KGR-1-013", 4],
    ["KGR-1-025", 4], ["KGR-1-030", 4], ["KGR-1-015", 4], ["KGR-1-023", 4],
    ["KGR-1-001", 4], ["KGR-1-034", 4], ["KGR-1-037", 4], ["KGR-1-035", 2],
    ["KGR-1-041", 4],
  ],
);

export const htrGreenKurapikaStarterDeck = buildStarterDeck(
  "starter-htr-green-kurapika",
  "Hunter x Hunter Kurapika",
  ["HTR-1-AP01", "HTR-1-AP02", "HTR-1-AP03"],
  [
    ["HTR-1-081", 4], ["HTR-1-071", 4], ["HTR-1-104", 4], ["HTR-P-003", 4],
    ["HTR-1-085", 4], ["HTR-1-072", 4], ["HTR-1-086", 4], ["HTR-2-077", 4],
    ["HTR-1-073", 4], ["HTR-1-084", 2], ["HTR-1-074", 4], ["HTR-1-096", 4],
    ["HTR-1-099", 4],
  ],
);

export const htrYellowRazorStarterDeck = buildStarterDeck(
  "starter-htr-yellow-razor",
  "Hunter x Hunter Razor",
  ["HTR-2-AP01", "HTR-2-AP02", "HTR-2-AP03"],
  [
    ["HTR-2-011", 14], ["HTR-2-005", 4], ["HTR-2-010", 4], ["HTR-2-006", 4],
    ["HTR-2-009", 4], ["HTR-2-007", 4], ["HTR-2-008", 4], ["HTR-2-036", 4],
    ["HTR-2-034", 4], ["HTR-2-030", 2], ["HTR-2-035", 2],
  ],
);

export const blcPurpleIchigoRukiaStarterDeck = buildStarterDeck(
  "starter-blc-purple-ichigo-rukia",
  "Bleach Purple Ichigo & Rukia",
  ["BLC-1-AP01", "BLC-1-AP02", "BLC-1-AP03"],
  [
    ["BLC-1-034", 4], ["BLC-1-039", 4], ["BLC-2-055", 2], ["BLC-1-040", 4],
    ["BLC-1-035", 2], ["BLC-2-054", 4], ["BLC-2-058", 2], ["BLC-1-103", 4],
    ["BLC-2-051", 4], ["BLC-1-104", 4], ["BLC-1-053", 4], ["BLC-1-041", 4],
    ["BLC-1-064", 4], ["BLC-1-066", 4],
  ],
);

export const blcGreenKenpachiToshiroStarterDeck = buildStarterDeck(
  "starter-blc-green-kenpachi-toshiro",
  "Bleach Green Kenpachi & Toshiro",
  ["BLC-1-AP04", "BLC-1-AP05", "BLC-1-AP06"],
  [
    ["BLC-1-083", 4], ["BLC-2-066", 4], ["BLC-2-071", 4], ["BLC-2-064", 3],
    ["BLC-1-084", 3], ["BLC-2-062", 2], ["BLC-1-078", 4], ["BLC-1-080", 4],
    ["BLC-2-065", 2], ["BLC-1-085", 4], ["BLC-2-067", 4], ["BLC-1-081", 4],
    ["BLC-1-100", 4], ["BLC-2-073", 4],
  ],
);

export const tskBlueRimuruSoeiStarterDeck = buildStarterDeck(
  "starter-tsk-blue-rimuru-soei",
  "Slime Blue Rimuru & Soei",
  ["TSK-1-AP01", "TSK-1-AP02", "TSK-1-AP03"],
  [
    ["TSK-1-040", 4], ["TSK-1-058", 4], ["TSK-2-017", 4], ["TSK-2-021", 3],
    ["TSK-P-004", 4], ["TSK-1-059", 4], ["TSK-P-002", 3], ["TSK-1-053", 2],
    ["TSK-1-060", 4], ["TSK-1-107", 4], ["TSK-2-018", 2], ["TSK-2-024", 4],
    ["TSK-1-062", 4], ["TSK-1-065", 4],
  ],
);

export const tskPurpleTeamRebornStarterDeck = buildStarterDeck(
  "starter-tsk-purple-team-reborn",
  "Slime Purple Team Reborn",
  ["TSK-1-AP04", "TSK-1-AP05", "TSK-1-AP06"],
  [
    ["TSK-2-041", 4], ["TSK-2-050", 4], ["TSK-2-054", 4], ["TSK-2-042", 4],
    ["TSK-2-052", 4], ["TSK-2-043", 2], ["TSK-2-036", 4], ["TSK-2-030", 3],
    ["TSK-2-044", 4], ["TSK-2-053", 4], ["TSK-P-005", 3], ["TSK-2-055", 2],
    ["TSK-2-056", 4], ["TSK-2-058", 4],
  ],
);

export const csmPurpleRezeStarterDeck = buildStarterDeck(
  "starter-csm-purple-reze",
  "Chainsaw Man Purple Reze",
  ["CSM-1-AP01", "CSM-1-AP02", "CSM-1-AP03"],
  [
    ["CSM-1-003", 4], ["CSM-1-025", 4], ["CSM-1-006", 4], ["CSM-1-026", 4],
    ["CSM-1-004", 4], ["CSM-1-008", 4], ["CSM-1-028", 4], ["CSM-1-030", 4],
    ["CSM-1-031", 4], ["CSM-1-016", 2], ["CSM-1-017", 4], ["CSM-1-036", 4],
    ["CSM-1-039", 4],
  ],
);

export const csmRedChainsawManStarterDeck = buildStarterDeck(
  "starter-csm-red-chainsaw-man",
  "Chainsaw Man Red Denji",
  ["CSM-1-AP04", "CSM-1-AP05", "CSM-1-AP06"],
  [
    ["CSM-1-049", 4], ["CSM-1-057", 4], ["CSM-1-067", 4], ["CSM-1-050", 4],
    ["CSM-1-059", 2], ["CSM-1-051", 4], ["CSM-1-060", 4], ["CSM-1-047", 4],
    ["CSM-1-061", 4], ["CSM-1-048", 4], ["CSM-1-076", 4], ["CSM-1-074", 4],
    ["CSM-1-080", 4],
  ],
);

export const iysRedInuyashaStarterDeck = buildStarterDeck(
  "starter-iys-red-inuyasha",
  "Inuyasha Red Inuyasha",
  ["IYS-1-AP01", "IYS-1-AP02", "IYS-1-AP03"],
  [
    ["IYS-1-042", 4], ["IYS-1-063", 4], ["IYS-1-065", 4], ["IYS-1-043", 4],
    ["IYS-1-045", 4], ["IYS-1-049", 4], ["IYS-1-044", 2], ["IYS-1-046", 4],
    ["IYS-1-054", 2], ["IYS-1-066", 4], ["IYS-1-072", 2], ["IYS-1-074", 4],
    ["IYS-1-076", 4], ["IYS-1-079", 4],
  ],
);

export const iysPurpleSesshomaruStarterDeck = buildStarterDeck(
  "starter-iys-purple-sesshomaru",
  "Inuyasha Purple Sesshomaru",
  ["IYS-1-AP04", "IYS-1-AP05", "IYS-1-AP06"],
  [
    ["IYS-1-004", 4], ["IYS-1-016", 4], ["IYS-1-003", 4], ["IYS-1-005", 4],
    ["IYS-1-013", 4], ["IYS-1-001", 4], ["IYS-1-006", 4], ["IYS-1-007", 2],
    ["IYS-1-019", 4], ["IYS-1-008", 4], ["IYS-1-009", 4], ["IYS-1-040", 4],
    ["IYS-1-037", 4],
  ],
);

export const kj8YellowRenoMinaStarterDeck = buildStarterDeck(
  "starter-kj8-yellow-reno-mina",
  "Kaiju No. 8 Yellow Reno & Mina",
  ["KJ8-1-AP01", "KJ8-1-AP02", "KJ8-1-AP03"],
  [
    ["KJ8-1-001", 4], ["KJ8-1-009", 4], ["KJ8-1-029", 4], ["KJ8-1-002", 4],
    ["KJ8-1-010", 4], ["KJ8-1-003", 4], ["KJ8-1-022", 4], ["KJ8-1-012", 4],
    ["KJ8-1-004", 2], ["KJ8-1-031", 2], ["KJ8-1-005", 4], ["KJ8-1-036", 4],
    ["KJ8-1-038", 2], ["KJ8-1-035", 4],
  ],
);

export const kj8YellowKikoruStarterDeck = buildStarterDeck(
  "starter-kj8-yellow-kikoru",
  "Kaiju No. 8 Yellow Kikoru",
  ["KJ8-1-AP04", "KJ8-1-AP05", "KJ8-1-AP06"],
  [
    ["KJ8-1-006", 2], ["KJ8-1-016", 4], ["KJ8-1-026", 2], ["KJ8-1-009", 4],
    ["KJ8-1-010", 4], ["KJ8-1-018", 4], ["KJ8-1-024", 4], ["KJ8-1-028", 2],
    ["KJ8-1-019", 4], ["KJ8-1-011", 1], ["KJ8-1-012", 4], ["KJ8-1-020", 4],
    ["KJ8-1-033", 1], ["KJ8-1-038", 4], ["KJ8-1-040", 4], ["KJ8-1-036", 2],
  ],
);

export const rlyGreenKusuriNanoStarterDeck = buildStarterDeck(
  "starter-rly-green-kusuri-nano",
  "100 Girlfriends Kusuri & Nano",
  ["RLY-1-AP01", "RLY-1-AP02", "RLY-1-AP03"],
  [
    ["RLY-1-047", 4], ["RLY-1-054", 4], ["RLY-1-068", 4], ["RLY-1-048", 4],
    ["RLY-1-056", 4], ["RLY-1-050", 2], ["RLY-1-059", 4], ["RLY-1-060", 4],
    ["RLY-1-053", 4], ["RLY-1-058", 4], ["RLY-1-076", 2], ["RLY-1-079", 2],
    ["RLY-1-080", 4], ["RLY-1-082", 4],
  ],
);

export const rlyGreenNanoShizukaStarterDeck = buildStarterDeck(
  "starter-rly-green-nano-shizuka",
  "100 Girlfriends Nano & Shizuka",
  ["RLY-1-AP04", "RLY-1-AP05", "RLY-1-AP06"],
  [
    ["RLY-1-047", 4], ["RLY-1-061", 4], ["RLY-1-062", 4], ["RLY-1-048", 3],
    ["RLY-1-063", 3], ["RLY-1-049", 4], ["RLY-1-050", 4], ["RLY-1-052", 4],
    ["RLY-1-065", 2], ["RLY-1-067", 4], ["RLY-1-051", 2], ["RLY-1-053", 4],
    ["RLY-1-082", 4], ["RLY-1-077", 4],
  ],
);

export const bcvRedAstaStarterDeck = buildStarterDeck(
  "starter-bcv-red-asta",
  "Black Clover Red Asta",
  ["BCV-1-AP01", "BCV-1-AP02", "BCV-1-AP03"],
  [
    ["BCV-1-073", 3], ["BCV-1-080", 4], ["BCV-1-089", 4], ["BCV-1-102", 4],
    ["BCV-1-072", 4], ["BCV-1-074", 4], ["BCV-1-105", 4], ["BCV-1-079", 3],
    ["BCV-1-103", 4], ["BCV-1-075", 4], ["BCV-1-083", 4], ["BCV-1-096", 4],
    ["BCV-1-100", 4],
  ],
);

export const bcvGreenVermillionStarterDeck = buildStarterDeck(
  "starter-bcv-green-vermillion",
  "Black Clover Green Vermillion",
  ["BCV-1-AP04", "BCV-1-AP05", "BCV-1-AP06"],
  [
    ["BCV-1-040", 4], ["BCV-1-048", 4], ["BCV-1-061", 4], ["BCV-1-050", 4],
    ["BCV-1-051", 4], ["BCV-1-041", 4], ["BCV-1-037", 4], ["BCV-1-039", 2],
    ["BCV-1-052", 4], ["BCV-1-053", 4], ["BCV-1-042", 4], ["BCV-1-064", 4],
    ["BCV-1-066", 4],
  ],
);

export const evaYellowEvangelionStarterDeck = buildStarterDeck(
  "starter-eva-yellow-evangelion",
  "Evangelion Yellow",
  ["EVA-1-AP01", "EVA-1-AP02", "EVA-1-AP03"],
  [
    ["EVA-1-006", 3], ["EVA-1-014", 4], ["EVA-1-110", 4], ["EVA-1-003", 2],
    ["EVA-1-017", 4], ["EVA-1-004", 2], ["EVA-1-111", 3], ["EVA-1-008", 4],
    ["EVA-1-012", 4], ["EVA-1-005", 4], ["EVA-1-013", 4], ["EVA-1-018", 4],
    ["EVA-1-023", 4], ["EVA-1-020", 4],
  ],
);

export const evaPurpleGaiusSpearStarterDeck = buildStarterDeck(
  "starter-eva-purple-gaius-spear",
  "Evangelion Purple Gaius",
  ["EVA-1-AP04", "EVA-1-AP05", "EVA-1-AP06"],
  [
    ["EVA-1-027", 4], ["EVA-1-044", 4], ["EVA-1-054", 4], ["EVA-1-045", 4],
    ["EVA-1-029", 4], ["EVA-1-046", 2], ["EVA-1-056", 4], ["EVA-1-053", 3],
    ["EVA-1-031", 4], ["EVA-1-042", 3], ["EVA-1-051", 1], ["EVA-1-057", 2],
    ["EVA-1-033", 4], ["EVA-1-059", 1], ["EVA-1-064", 1], ["EVA-1-067", 1],
    ["EVA-1-061", 2], ["EVA-1-065", 1], ["EVA-1-063", 1],
  ],
);

export const fmaBlueMustangStarterDeck = buildStarterDeck(
  "starter-fma-blue-mustang",
  "FMA Blue Mustang",
  ["FMA-1-AP01", "FMA-1-AP02", "FMA-1-AP03"],
  [
    ["FMA-1-056", 4], ["FMA-1-052", 4], ["FMA-1-048", 3], ["FMA-1-111", 2],
    ["FMA-1-050", 2], ["FMA-1-053", 3], ["FMA-1-046", 4], ["FMA-1-049", 4],
    ["FMA-1-040", 2], ["FMA-1-054", 4], ["FMA-1-051", 4], ["FMA-1-055", 4],
    ["FMA-1-064", 2], ["FMA-1-065", 4], ["FMA-1-067", 4],
  ],
);

export const fmaPurpleBradleyStarterDeck = buildStarterDeck(
  "starter-fma-purple-bradley",
  "FMA Purple King Bradley",
  ["FMA-1-AP04", "FMA-1-AP05", "FMA-1-AP06"],
  [
    ["FMA-1-070", 4], ["FMA-1-088", 4], ["FMA-1-091", 4], ["FMA-1-071", 4],
    ["FMA-1-092", 2], ["FMA-1-072", 4], ["FMA-1-086", 4], ["FMA-1-113", 4],
    ["FMA-1-073", 4], ["FMA-1-093", 4], ["FMA-1-099", 4], ["FMA-1-097", 4],
    ["FMA-1-098", 4],
  ],
);

export const nikYellowModerniaStarterDeck = buildStarterDeck(
  "starter-nik-yellow-modernia",
  "NIKKE Yellow Modernia",
  ["NIK-1-AP01", "NIK-1-AP02", "NIK-1-AP03"],
  [
    ["NIK-1-007", 4], ["NIK-1-009", 4], ["NIK-1-016", 3], ["NIK-1-010", 4],
    ["NIK-P-001", 2], ["NIK-1-008", 3], ["NIK-1-017", 4], ["NIK-1-006", 4],
    ["NIK-1-106", 4], ["NIK-1-018", 2], ["NIK-1-019", 4], ["NIK-1-029", 4],
    ["NIK-1-030", 4], ["NIK-1-031", 4],
  ],
);

export const nikPurplePilgrimStarterDeck = buildStarterDeck(
  "starter-nik-purple-pilgrim",
  "NIKKE Purple Pilgrim",
  ["NIK-1-AP04", "NIK-1-AP05", "NIK-1-AP06"],
  [
    ["NIK-1-034", 3], ["NIK-1-040", 4], ["NIK-1-044", 4], ["NIK-1-047", 4],
    ["NIK-1-038", 4], ["NIK-1-041", 4], ["NIK-1-048", 3], ["NIK-1-042", 4],
    ["NIK-1-049", 4], ["NIK-1-052", 2], ["NIK-1-043", 4], ["NIK-1-063", 4],
    ["NIK-1-066", 4], ["NIK-1-062", 2],
  ],
);

export const opmYellowSaitamaStarterDeck = buildStarterDeck(
  "starter-opm-yellow-saitama",
  "One-Punch Man Yellow Saitama",
  ["OPM-1-AP01", "OPM-1-AP02", "OPM-1-AP03"],
  [
    ["OPM-1-004", 4], ["OPM-1-005", 4], ["OPM-1-019", 4], ["OPM-1-020", 1],
    ["OPM-1-006", 4], ["OPM-1-021", 2], ["OPM-1-007", 4], ["OPM-1-017", 4],
    ["OPM-1-101", 2], ["OPM-1-023", 3], ["OPM-1-102", 4], ["OPM-1-018", 4],
    ["OPM-1-032", 4], ["OPM-1-029", 4], ["OPM-1-108", 2],
  ],
);

export const opmGreenSaitamaStarterDeck = buildStarterDeck(
  "starter-opm-green-saitama",
  "One-Punch Man Green Saitama",
  ["OPM-1-AP04", "OPM-1-AP05", "OPM-1-AP06"],
  [
    ["OPM-1-039", 4], ["OPM-1-046", 4], ["OPM-1-034", 3], ["OPM-1-035", 2],
    ["OPM-1-040", 4], ["OPM-1-047", 4], ["OPM-1-056", 2], ["OPM-1-041", 4],
    ["OPM-1-049", 4], ["OPM-1-111", 2], ["OPM-1-061", 4], ["OPM-1-062", 3],
    ["OPM-1-065", 4], ["OPM-1-064", 4], ["OPM-1-063", 2],
  ],
);

export const yyhPurpleToguroStarterDeck = buildStarterDeck(
  "starter-yyh-purple-toguro",
  "Yu Yu Hakusho Purple Toguro",
  ["YYH-1-AP01", "YYH-1-AP02", "YYH-1-AP03"],
  [
    ["YYH-1-006", 4], ["YYH-1-022", 4], ["YYH-1-010", 3], ["YYH-1-023", 4],
    ["YYH-1-021", 3], ["YYH-1-011", 4], ["YYH-1-007", 4], ["YYH-1-024", 4],
    ["YYH-1-111", 4], ["YYH-1-008", 4], ["YYH-1-025", 4], ["YYH-1-033", 4],
    ["YYH-1-032", 4],
  ],
);

export const yyhRedHieiKuramaStarterDeck = buildStarterDeck(
  "starter-yyh-red-hiei-kurama",
  "Yu Yu Hakusho Red Hiei & Kurama",
  ["YYH-1-AP04", "YYH-1-AP05", "YYH-1-AP06"],
  [
    ["YYH-1-080", 4], ["YYH-1-087", 4], ["YYH-1-088", 4], ["YYH-1-081", 4],
    ["YYH-1-071", 4], ["YYH-1-072", 4], ["YYH-1-113", 4], ["YYH-1-091", 4],
    ["YYH-1-083", 4], ["YYH-1-092", 3], ["YYH-1-093", 3], ["YYH-1-094", 4],
    ["YYH-1-097", 4],
  ],
);

export const cghGreenLancelotStarterDeck = buildStarterDeck(
  "starter-cgh-green-lancelot",
  "Code Geass Green Lancelot",
  ["CGH-1-AP01", "CGH-1-AP02", "CGH-1-AP03"],
  [
    ["CGH-1-034", 4], ["CGH-1-038", 4], ["CGH-2-053", 4], ["CGH-1-042", 4],
    ["CGH-2-052", 4], ["CGH-1-035", 4], ["CGH-1-036", 4], ["CGH-1-055", 4],
    ["CGH-1-059", 4], ["CGH-1-060", 4], ["CGH-1-062", 4], ["CGH-1-063", 4],
    ["CGH-1-066", 2],
  ],
);

export const cghPurpleBlackKnightsStarterDeck = buildStarterDeck(
  "starter-cgh-purple-black-knights",
  "Code Geass Purple Black Knights",
  ["CGH-1-AP04", "CGH-1-AP05", "CGH-1-AP06"],
  [
    ["CGH-1-002", 4], ["CGH-1-005", 3], ["CGH-1-009", 4], ["CGH-1-003", 2],
    ["CGH-1-006", 2], ["CGH-1-016", 3], ["CGH-1-004", 1], ["CGH-1-015", 2],
    ["CGH-1-101", 2], ["CGH-2-038", 4], ["CGH-2-046", 2], ["CGH-1-022", 4],
    ["CGH-1-023", 4], ["CGH-1-107", 3], ["CGH-2-042", 2], ["CGH-1-029", 4],
    ["CGH-1-030", 4],
  ],
);

export const kmyYellowTanjiroNezukoStarterDeck = buildStarterDeck(
  "starter-kmy-yellow-tanjiro-nezuko",
  "Demon Slayer Yellow Tanjiro & Nezuko",
  ["KMY-1-AP01", "KMY-1-AP02", "KMY-1-AP03"],
  [
    ["KMY-3-003", 4], ["KMY-1-005", 4], ["KMY-1-009", 4], ["KMY-2-002", 4],
    ["KMY-1-001", 2], ["KMY-1-102", 2], ["KMY-1-011", 4], ["KMY-2-001", 4],
    ["KMY-3-008", 4], ["KMY-3-002", 4], ["KMY-1-008", 4], ["KMY-1-103", 2],
    ["KMY-1-029", 4], ["KMY-1-033", 4],
  ],
);

export const kmyPurpleMuzanStarterDeck = buildStarterDeck(
  "starter-kmy-purple-muzan",
  "Demon Slayer Purple Muzan",
  ["KMY-1-AP04", "KMY-1-AP05", "KMY-1-AP06"],
  [
    ["KMY-1-041", 4], ["KMY-3-051", 4], ["KMY-3-058", 4], ["KMY-3-057", 4],
    ["KMY-1-044", 4], ["KMY-1-036", 4], ["KMY-1-035", 4], ["KMY-1-045", 3],
    ["KMY-3-052", 4], ["KMY-3-049", 4], ["KMY-1-064", 3], ["KMY-1-067", 4],
    ["KMY-3-061", 4],
  ],
);

export const rankedStarterDecks: readonly StarterDeck[] = [
  saoPurpleYunoStarterDeck,
  saoGreenSinonStarterDeck,
  jjkPurpleTodoStarterDeck,
  aotRedAttackTitanStarterDeck,
  aotHistoriaStarterDeck,
  rezYellowRemRamStarterDeck,
  rezBlueSubaruRemStarterDeck,
  slgPurpleSungJinwooStarterDeck,
  slgPurpleShadowArmyStarterDeck,
  rnkRedKenshinStarterDeck,
  rnkPurpleSaitoStarterDeck,
  tkgPurpleTsukiyamaStarterDeck,
  tkgRedCcgStarterDeck,
  tkgPurpleKanekiStarterDeck,
  smdYellowSakamotoStarterDeck,
  smdPurpleHybridStarterDeck,
  kgrRedChihiroStarterDeck,
  kgrPurpleChihiroKyoraStarterDeck,
  htrGreenKurapikaStarterDeck,
  htrYellowRazorStarterDeck,
  blcPurpleIchigoRukiaStarterDeck,
  blcGreenKenpachiToshiroStarterDeck,
  tskBlueRimuruSoeiStarterDeck,
  tskPurpleTeamRebornStarterDeck,
  csmPurpleRezeStarterDeck,
  csmRedChainsawManStarterDeck,
  iysRedInuyashaStarterDeck,
  iysPurpleSesshomaruStarterDeck,
  kj8YellowRenoMinaStarterDeck,
  kj8YellowKikoruStarterDeck,
  rlyGreenKusuriNanoStarterDeck,
  rlyGreenNanoShizukaStarterDeck,
  bcvRedAstaStarterDeck,
  bcvGreenVermillionStarterDeck,
  evaYellowEvangelionStarterDeck,
  evaPurpleGaiusSpearStarterDeck,
  fmaBlueMustangStarterDeck,
  fmaPurpleBradleyStarterDeck,
  nikYellowModerniaStarterDeck,
  nikPurplePilgrimStarterDeck,
  opmYellowSaitamaStarterDeck,
  opmGreenSaitamaStarterDeck,
  yyhPurpleToguroStarterDeck,
  yyhRedHieiKuramaStarterDeck,
  cghGreenLancelotStarterDeck,
  cghPurpleBlackKnightsStarterDeck,
  kmyYellowTanjiroNezukoStarterDeck,
  kmyPurpleMuzanStarterDeck,
];

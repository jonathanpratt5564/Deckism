// index of all our cards that can easily be grabbed/read
// Author: Jonathan Pratt, Codex

import { applyBleach } from "./bleach.js";
import { applySlime } from "./slime.js";
import { applyChainsawMan } from "./chainsawMan.js";
import { applySoloLeveling } from "./soloLeveling.js";
import { applyKagurabachi } from "./kagurabachi.js";
import { applyReZeroScript } from "./reZero.js";
import { applyJjkCard } from "./jjkColors.js";
import { applyTokyoGhoulScript } from "./tokyoGhoul.js";
import { applyHunterXHunterScript } from "./hunterXHunter.js";
import { applySakamotoDaysScript } from "./sakamotoDays.js";
import { applyRurouniKenshinScript } from "./rurouniKenshin.js";
import { applyAttackOnTitanScript } from "./attackOnTitan.js";
import { applySwordArtOnlineScript } from "./swordArtOnline.js";
import { applyInuyashaScript } from "./inuyasha.js";
import { applyKaijuNo8Script } from "./kaijuNo8.js";
import { applyHundredGirlfriendsScript } from "./hundredGirlfriends.js";
import { applyBlackCloverScript } from "./blackClover.js";
import { applyEvangelionScript } from "./evangelion.js";
import { applyFullmetalAlchemistScript } from "./fullmetalAlchemist.js";
import { applyNikkeScript } from "./nikke.js";
import { applyOnePunchManScript } from "./onePunchMan.js";
import { applyYuYuHakushoScript } from "./yuYuHakusho.js";
import { applyCodeGeassScript } from "./codeGeass.js";
import { applyDemonSlayerScript } from "./demonSlayer.js";
import type { Card } from "../card.js";
import { importedCardToCard } from "./importedCard.js";
import { UA_ENGLISH_CARDS, UA_ENGLISH_SERIES } from "./uaEnglishCards.js";
import { JJK_1_035 } from "./JJK_1_035.js";
import { JJK_1_036 } from "./JJK_1_036.js";
import { JJK_1_037 } from "./JJK_1_037.js";
import { JJK_1_038 } from "./JJK_1_038.js";
import { JJK_1_039 } from "./JJK_1_039.js";
import { JJK_1_040 } from "./JJK_1_040.js";
import { JJK_1_041 } from "./JJK_1_041.js";
import { JJK_1_042 } from "./JJK_1_042.js";
import { JJK_1_043 } from "./JJK_1_043.js";
import { JJK_1_044 } from "./JJK_1_044.js";
import { JJK_1_045 } from "./JJK_1_045.js";
import { JJK_1_046 } from "./JJK_1_046.js";
import { JJK_1_047 } from "./JJK_1_047.js";
import { JJK_1_048 } from "./JJK_1_048.js";
import { JJK_1_049 } from "./JJK_1_049.js";
import { JJK_1_050 } from "./JJK_1_050.js";
import { JJK_1_051 } from "./JJK_1_051.js";
import { JJK_1_052 } from "./JJK_1_052.js";
import { JJK_1_053 } from "./JJK_1_053.js";
import { JJK_1_054 } from "./JJK_1_054.js";
import { JJK_1_055 } from "./JJK_1_055.js";
import { JJK_1_056 } from "./JJK_1_056.js";
import { JJK_1_057 } from "./JJK_1_057.js";
import { JJK_1_058 } from "./JJK_1_058.js";
import { JJK_1_059 } from "./JJK_1_059.js";
import { JJK_1_060 } from "./JJK_1_060.js";
import { JJK_1_061 } from "./JJK_1_061.js";
import { JJK_1_062 } from "./JJK_1_062.js";
import { JJK_1_063 } from "./JJK_1_063.js";
import { JJK_1_064 } from "./JJK_1_064.js";
import { JJK_1_065 } from "./JJK_1_065.js";
import { JJK_1_066 } from "./JJK_1_066.js";
import { JJK_1_067 } from "./JJK_1_067.js";
import { JJK_1_101 } from "./JJK_1_101.js";
import { JJK_1_102 } from "./JJK_1_102.js";
import { JJK_1_103 } from "./JJK_1_103.js";
import { JJK_1_104 } from "./JJK_1_104.js";
import { JJK_1_105 } from "./JJK_1_105.js";
import { JJK_1_106 } from "./JJK_1_106.js";
import { JJK_1_107 } from "./JJK_1_107.js";
import { JJK_1_108 } from "./JJK_1_108.js";
import { JJK_1_109 } from "./JJK_1_109.js";
import { JJK_1_AP01 } from "./JJK_1_AP01.js";
import { JJK_2_006 } from "./JJK_2_006.js";
import { JJK_2_007 } from "./JJK_2_007.js";
import { JJK_2_008 } from "./JJK_2_008.js";
import { JJK_3_013 } from "./JJK_3_013.js";
import { JJK_3_014 } from "./JJK_3_014.js";
import { JJK_3_015 } from "./JJK_3_015.js";
import { JJK_3_016 } from "./JJK_3_016.js";
import { JJK_3_017 } from "./JJK_3_017.js";
import { JJK_3_018 } from "./JJK_3_018.js";
import { JJK_3_019 } from "./JJK_3_019.js";
import { JJK_3_020 } from "./JJK_3_020.js";
import { JJK_3_021 } from "./JJK_3_021.js";
import { JJK_3_022 } from "./JJK_3_022.js";
import { JJK_3_023 } from "./JJK_3_023.js";
import { JJK_3_024 } from "./JJK_3_024.js";

// Cards with hand-written files and programmed abilities.
const programmedCards: Card[] = [
  JJK_1_035,
  JJK_1_036,
  JJK_1_037,
  JJK_1_038,
  JJK_1_039,
  JJK_1_040,
  JJK_1_041,
  JJK_1_042,
  JJK_1_043,
  JJK_1_044,
  JJK_1_045,
  JJK_1_046,
  JJK_1_047,
  JJK_1_048,
  JJK_1_049,
  JJK_1_050,
  JJK_1_051,
  JJK_1_052,
  JJK_1_053,
  JJK_1_054,
  JJK_1_055,
  JJK_1_056,
  JJK_1_057,
  JJK_1_058,
  JJK_1_059,
  JJK_1_060,
  JJK_1_061,
  JJK_1_062,
  JJK_1_063,
  JJK_1_064,
  JJK_1_065,
  JJK_1_066,
  JJK_1_067,
  JJK_1_101,
  JJK_1_102,
  JJK_1_103,
  JJK_1_104,
  JJK_1_105,
  JJK_1_106,
  JJK_1_107,
  JJK_1_108,
  JJK_1_109,
  JJK_1_AP01,
  JJK_2_006,
  JJK_2_007,
  JJK_2_008,
  JJK_3_013,
  JJK_3_014,
  JJK_3_015,
  JJK_3_016,
  JJK_3_017,
  JJK_3_018,
  JJK_3_019,
  JJK_3_020,
  JJK_3_021,
  JJK_3_022,
  JJK_3_023,
  JJK_3_024,
];
// Every English card: the programmed ones above, plus the rest of the imported
// English card list. A programmed card always replaces its imported copy.
const programmedIds = new Set(programmedCards.map((card) => card.id));
const SERIES_APPLIERS: Record<string, (card: Card) => Card> = {
  BLC: applyBleach,
  TSK: applySlime,
  CSM: applyChainsawMan,
  SLG: applySoloLeveling,
  KGR: applyKagurabachi,
  REZ: applyReZeroScript,
  TKG: applyTokyoGhoulScript,
  HTR: applyHunterXHunterScript,
  SMD: applySakamotoDaysScript,
  RNK: applyRurouniKenshinScript,
  AOT: applyAttackOnTitanScript,
  SAO: applySwordArtOnlineScript,
  IYS: applyInuyashaScript,
  KJ8: applyKaijuNo8Script,
  RLY: applyHundredGirlfriendsScript,
  BCV: applyBlackCloverScript,
  EVA: applyEvangelionScript,
  FMA: applyFullmetalAlchemistScript,
  NIK: applyNikkeScript,
  OPM: applyOnePunchManScript,
  YYH: applyYuYuHakushoScript,
  CGH: applyCodeGeassScript,
  KMY: applyDemonSlayerScript,
};

export const cards: Card[] = [
  ...programmedCards.map(applyJjkCard),
  ...UA_ENGLISH_CARDS.filter((row) => !programmedIds.has(row.id)).map((row) => {
    const prefix = row.id.split("-")[0];
    const applier = SERIES_APPLIERS[prefix] ?? applyJjkCard;
    return applier(importedCardToCard(row));
  }),
];
// Whether a card's abilities are programmed, so it can be used in a match.
export function isCardPlayable(card: Pick<Card, "implemented">) {
  return card.implemented !== false;
}
// The series a card belongs to, from its number: "JJK-1-036" -> "JJK".
export function getCardSeries(card: Pick<Card, "id">) {
  return card.id.split("/").pop()!.split("-")[0];
}
// Full series names, e.g. "JJK" -> "JUJUTSU KAISEN".
export const seriesNames: Record<string, string> = UA_ENGLISH_SERIES;

export const cardsById: Record<string, Card> = Object.fromEntries(
  cards.map((card) => [card.id, card]),
);

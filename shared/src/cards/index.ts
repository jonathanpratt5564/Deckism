// index of all our cards that can easily be grabbed/read
// Author: Jonathan Pratt, Codex

import type { Card } from "../card.js";
import { JJK_1_105 } from "./JJK_1_105.js";
import { UE03BT_JJK_1_035 } from "./UE03BT_JJK_1_035.js";
import { UE03BT_JJK_1_036 } from "./UE03BT_JJK_1_036.js";
import { UE03BT_JJK_1_037 } from "./UE03BT_JJK_1_037.js";
import { UE03BT_JJK_1_038 } from "./UE03BT_JJK_1_038.js";
import { UE03BT_JJK_1_039 } from "./UE03BT_JJK_1_039.js";
import { UE03BT_JJK_1_040 } from "./UE03BT_JJK_1_040.js";
import { UE03BT_JJK_1_041 } from "./UE03BT_JJK_1_041.js";
import { UE03BT_JJK_1_042 } from "./UE03BT_JJK_1_042.js";
import { UE03BT_JJK_1_043 } from "./UE03BT_JJK_1_043.js";
import { UE03BT_JJK_1_044 } from "./UE03BT_JJK_1_044.js";
import { UE03BT_JJK_1_045 } from "./UE03BT_JJK_1_045.js";
import { UE03BT_JJK_1_046 } from "./UE03BT_JJK_1_046.js";
import { UE03BT_JJK_1_047 } from "./UE03BT_JJK_1_047.js";
import { UE03BT_JJK_1_048 } from "./UE03BT_JJK_1_048.js";
import { UE03BT_JJK_1_049 } from "./UE03BT_JJK_1_049.js";
import { UE03BT_JJK_1_050 } from "./UE03BT_JJK_1_050.js";
import { UE03BT_JJK_1_051 } from "./UE03BT_JJK_1_051.js";
import { UE03BT_JJK_1_052 } from "./UE03BT_JJK_1_052.js";
import { UE03BT_JJK_1_053 } from "./UE03BT_JJK_1_053.js";
import { UE03BT_JJK_1_054 } from "./UE03BT_JJK_1_054.js";
import { UE03BT_JJK_1_055 } from "./UE03BT_JJK_1_055.js";
import { UE03BT_JJK_1_056 } from "./UE03BT_JJK_1_056.js";
import { UE03BT_JJK_1_057 } from "./UE03BT_JJK_1_057.js";
import { UE03BT_JJK_1_058 } from "./UE03BT_JJK_1_058.js";
import { UE03BT_JJK_1_059 } from "./UE03BT_JJK_1_059.js";
import { UE03BT_JJK_1_060 } from "./UE03BT_JJK_1_060.js";
import { UE03BT_JJK_1_061 } from "./UE03BT_JJK_1_061.js";
import { UE03BT_JJK_1_062 } from "./UE03BT_JJK_1_062.js";
import { UE03BT_JJK_1_063 } from "./UE03BT_JJK_1_063.js";
import { UE03BT_JJK_1_064 } from "./UE03BT_JJK_1_064.js";
import { UE03BT_JJK_1_065 } from "./UE03BT_JJK_1_065.js";
import { UE03BT_JJK_1_066 } from "./UE03BT_JJK_1_066.js";
import { UE03BT_JJK_1_067 } from "./UE03BT_JJK_1_067.js";
import { UE03BT_JJK_1_AP01 } from "./UE03BT_JJK_1_AP01.js";
import { UE03ST_JJK_1_036 } from "./UE03ST_JJK_1_036.js";
import { UE03ST_JJK_1_037 } from "./UE03ST_JJK_1_037.js";
import { UE03ST_JJK_1_044 } from "./UE03ST_JJK_1_044.js";
import { UE03ST_JJK_1_045 } from "./UE03ST_JJK_1_045.js";
import { UE03ST_JJK_1_056 } from "./UE03ST_JJK_1_056.js";
import { UE03ST_JJK_1_058 } from "./UE03ST_JJK_1_058.js";
import { UE03ST_JJK_1_062 } from "./UE03ST_JJK_1_062.js";
import { UE03ST_JJK_1_063 } from "./UE03ST_JJK_1_063.js";
import { UE03ST_JJK_1_067 } from "./UE03ST_JJK_1_067.js";
import { UE03ST_JJK_1_101 } from "./UE03ST_JJK_1_101.js";
import { UE03ST_JJK_1_102 } from "./UE03ST_JJK_1_102.js";
import { UE03ST_JJK_1_103 } from "./UE03ST_JJK_1_103.js";
import { UE03ST_JJK_1_104 } from "./UE03ST_JJK_1_104.js";
import { UE03ST_JJK_1_105 } from "./UE03ST_JJK_1_105.js";
import { UE03ST_JJK_1_106 } from "./UE03ST_JJK_1_106.js";
import { UE03ST_JJK_1_107 } from "./UE03ST_JJK_1_107.js";
import { UE03ST_JJK_1_108 } from "./UE03ST_JJK_1_108.js";
import { UE03ST_JJK_1_109 } from "./UE03ST_JJK_1_109.js";
import { UEPR_JJK_1_035 } from "./UEPR_JJK_1_035.js";
import { UEPR_JJK_1_036 } from "./UEPR_JJK_1_036.js";
import { UEPR_JJK_1_037 } from "./UEPR_JJK_1_037.js";
import { UEPR_JJK_1_038 } from "./UEPR_JJK_1_038.js";
import { UEPR_JJK_1_039 } from "./UEPR_JJK_1_039.js";
import { UEPR_JJK_1_040 } from "./UEPR_JJK_1_040.js";
import { UEPR_JJK_1_041 } from "./UEPR_JJK_1_041.js";
import { UEPR_JJK_1_042 } from "./UEPR_JJK_1_042.js";
import { UEPR_JJK_1_043 } from "./UEPR_JJK_1_043.js";
import { UEPR_JJK_1_044 } from "./UEPR_JJK_1_044.js";
import { UEPR_JJK_1_045 } from "./UEPR_JJK_1_045.js";
import { UEPR_JJK_1_049 } from "./UEPR_JJK_1_049.js";
import { UEPR_JJK_1_051 } from "./UEPR_JJK_1_051.js";
import { UEPR_JJK_1_052 } from "./UEPR_JJK_1_052.js";
import { UEPR_JJK_1_053 } from "./UEPR_JJK_1_053.js";
import { UEPR_JJK_1_055 } from "./UEPR_JJK_1_055.js";
import { UEPR_JJK_1_056 } from "./UEPR_JJK_1_056.js";
import { UEPR_JJK_1_057 } from "./UEPR_JJK_1_057.js";
import { UEPR_JJK_1_058 } from "./UEPR_JJK_1_058.js";
import { UEPR_JJK_1_059 } from "./UEPR_JJK_1_059.js";
import { UEPR_JJK_1_061 } from "./UEPR_JJK_1_061.js";
import { UEPR_JJK_1_063 } from "./UEPR_JJK_1_063.js";
import { UEPR_JJK_1_064 } from "./UEPR_JJK_1_064.js";
import { UEPR_JJK_1_065 } from "./UEPR_JJK_1_065.js";
import { UEPR_JJK_1_066 } from "./UEPR_JJK_1_066.js";
import { UEPR_JJK_1_067 } from "./UEPR_JJK_1_067.js";
import { UEPR_JJK_1_101 } from "./UEPR_JJK_1_101.js";
import { UEPR_JJK_2_007 } from "./UEPR_JJK_2_007.js";
import { UEPR_JJK_3_014 } from "./UEPR_JJK_3_014.js";
import { UEPR_JJK_3_015 } from "./UEPR_JJK_3_015.js";
import { UEPR_JJK_3_016 } from "./UEPR_JJK_3_016.js";
import { UEPR_JJK_3_017 } from "./UEPR_JJK_3_017.js";
import { UEPR_JJK_3_018 } from "./UEPR_JJK_3_018.js";
import { UEPR_JJK_3_020 } from "./UEPR_JJK_3_020.js";
import { UEPR_JJK_3_021 } from "./UEPR_JJK_3_021.js";
import { UEPR_JJK_3_022 } from "./UEPR_JJK_3_022.js";
import { UEPR_JJK_3_023 } from "./UEPR_JJK_3_023.js";
import { UEPR_JJK_3_024 } from "./UEPR_JJK_3_024.js";
import { UEX02BT_JJK_2_006 } from "./UEX02BT_JJK_2_006.js";
import { UEX02BT_JJK_2_007 } from "./UEX02BT_JJK_2_007.js";
import { UEX02BT_JJK_2_008 } from "./UEX02BT_JJK_2_008.js";
import { UEX02BT_JJK_3_013 } from "./UEX02BT_JJK_3_013.js";
import { UEX02BT_JJK_3_014 } from "./UEX02BT_JJK_3_014.js";
import { UEX02BT_JJK_3_015 } from "./UEX02BT_JJK_3_015.js";
import { UEX02BT_JJK_3_016 } from "./UEX02BT_JJK_3_016.js";
import { UEX02BT_JJK_3_017 } from "./UEX02BT_JJK_3_017.js";
import { UEX02BT_JJK_3_018 } from "./UEX02BT_JJK_3_018.js";
import { UEX02BT_JJK_3_019 } from "./UEX02BT_JJK_3_019.js";
import { UEX02BT_JJK_3_020 } from "./UEX02BT_JJK_3_020.js";
import { UEX02BT_JJK_3_021 } from "./UEX02BT_JJK_3_021.js";
import { UEX02BT_JJK_3_022 } from "./UEX02BT_JJK_3_022.js";
import { UEX02BT_JJK_3_023 } from "./UEX02BT_JJK_3_023.js";
import { UEX02BT_JJK_3_024 } from "./UEX02BT_JJK_3_024.js";

export const cards: Card[] = [
  JJK_1_105,
  UE03BT_JJK_1_035,
  UE03BT_JJK_1_036,
  UE03BT_JJK_1_037,
  UE03BT_JJK_1_038,
  UE03BT_JJK_1_039,
  UE03BT_JJK_1_040,
  UE03BT_JJK_1_041,
  UE03BT_JJK_1_042,
  UE03BT_JJK_1_043,
  UE03BT_JJK_1_044,
  UE03BT_JJK_1_045,
  UE03BT_JJK_1_046,
  UE03BT_JJK_1_047,
  UE03BT_JJK_1_048,
  UE03BT_JJK_1_049,
  UE03BT_JJK_1_050,
  UE03BT_JJK_1_051,
  UE03BT_JJK_1_052,
  UE03BT_JJK_1_053,
  UE03BT_JJK_1_054,
  UE03BT_JJK_1_055,
  UE03BT_JJK_1_056,
  UE03BT_JJK_1_057,
  UE03BT_JJK_1_058,
  UE03BT_JJK_1_059,
  UE03BT_JJK_1_060,
  UE03BT_JJK_1_061,
  UE03BT_JJK_1_062,
  UE03BT_JJK_1_063,
  UE03BT_JJK_1_064,
  UE03BT_JJK_1_065,
  UE03BT_JJK_1_066,
  UE03BT_JJK_1_067,
  UE03BT_JJK_1_AP01,
  UE03ST_JJK_1_036,
  UE03ST_JJK_1_037,
  UE03ST_JJK_1_044,
  UE03ST_JJK_1_045,
  UE03ST_JJK_1_056,
  UE03ST_JJK_1_058,
  UE03ST_JJK_1_062,
  UE03ST_JJK_1_063,
  UE03ST_JJK_1_067,
  UE03ST_JJK_1_101,
  UE03ST_JJK_1_102,
  UE03ST_JJK_1_103,
  UE03ST_JJK_1_104,
  UE03ST_JJK_1_105,
  UE03ST_JJK_1_106,
  UE03ST_JJK_1_107,
  UE03ST_JJK_1_108,
  UE03ST_JJK_1_109,
  UEPR_JJK_1_035,
  UEPR_JJK_1_036,
  UEPR_JJK_1_037,
  UEPR_JJK_1_038,
  UEPR_JJK_1_039,
  UEPR_JJK_1_040,
  UEPR_JJK_1_041,
  UEPR_JJK_1_042,
  UEPR_JJK_1_043,
  UEPR_JJK_1_044,
  UEPR_JJK_1_045,
  UEPR_JJK_1_049,
  UEPR_JJK_1_051,
  UEPR_JJK_1_052,
  UEPR_JJK_1_053,
  UEPR_JJK_1_055,
  UEPR_JJK_1_056,
  UEPR_JJK_1_057,
  UEPR_JJK_1_058,
  UEPR_JJK_1_059,
  UEPR_JJK_1_061,
  UEPR_JJK_1_063,
  UEPR_JJK_1_064,
  UEPR_JJK_1_065,
  UEPR_JJK_1_066,
  UEPR_JJK_1_067,
  UEPR_JJK_1_101,
  UEPR_JJK_2_007,
  UEPR_JJK_3_014,
  UEPR_JJK_3_015,
  UEPR_JJK_3_016,
  UEPR_JJK_3_017,
  UEPR_JJK_3_018,
  UEPR_JJK_3_020,
  UEPR_JJK_3_021,
  UEPR_JJK_3_022,
  UEPR_JJK_3_023,
  UEPR_JJK_3_024,
  UEX02BT_JJK_2_006,
  UEX02BT_JJK_2_007,
  UEX02BT_JJK_2_008,
  UEX02BT_JJK_3_013,
  UEX02BT_JJK_3_014,
  UEX02BT_JJK_3_015,
  UEX02BT_JJK_3_016,
  UEX02BT_JJK_3_017,
  UEX02BT_JJK_3_018,
  UEX02BT_JJK_3_019,
  UEX02BT_JJK_3_020,
  UEX02BT_JJK_3_021,
  UEX02BT_JJK_3_022,
  UEX02BT_JJK_3_023,
  UEX02BT_JJK_3_024
];

export const cardsById: Record<string, Card> = Object.fromEntries(
  cards.map((card) => [card.id, card]),
);

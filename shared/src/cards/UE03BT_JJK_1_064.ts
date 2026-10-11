import type { Card } from "../card";

export const UE03BT_JJK_1_064: Card = {
  "id": "JJK-1-064",
  "name": "Ratio Technique: Collapse",
  "type": "Event",
  "color": "Blue",
  "baseAp": 1,
  "baseEnergyRequired": 4,
  "effects": [{"effectId":"collapse","timing":"onPlay"}],
  "trigger": "special",
  "effectText": "Choose one character with 5000 or less BP on your opponent's front line. Place it on {your opponent's choice} of the top or bottom of their deck. If <Kento Nanami> is on your field, {your choice} instead.",
  "triggerText": "[SPECIAL] Choose one character on your opponent's front line and sideline it.",
  "imageUrl": "https://www.unionarena-tcg.com/na/images/cardlist/card/UE03BT_JJK-1-064.png?v3",
  "rarity": "U",

  numericModifiers: new Map(),
  booleanModifiers: new Set()
};

export default UE03BT_JJK_1_064;

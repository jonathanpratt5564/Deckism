import type { Card } from "../card";

export const UE03ST_JJK_1_062: Card = {
  "id": "JJK-1-062",
  "name": "Divergent Fist",
  "type": "Event",
  "color": "Blue",
  "baseAp": 1,
  "baseEnergyRequired": 4,
  "effects": [{"effectId":"divergentFist","timing":"onPlay"}],
  "trigger": "special",
  "effectText": "Choose one character with 5000 or less BP on your opponent's front line and {return it to their hand}. If <Yuji Itadori> is on your field, {sideline it} instead.",
  "triggerText": "[SPECIAL] Choose one character on your opponent's front line and sideline it.",
  "imageUrl": "https://www.unionarena-tcg.com/na/images/cardlist/card/UE03ST_JJK-1-062.png?v3",
  "rarity": "R",

  numericModifiers: new Map(),
  booleanModifiers: new Set()
};

export default UE03ST_JJK_1_062;

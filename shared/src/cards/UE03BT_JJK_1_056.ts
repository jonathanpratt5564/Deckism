import type { Card } from "../card";

export const UE03BT_JJK_1_056: Card = {
  "id": "JJK-1-056",
  "name": "Megumi Fushiguro",
  "type": "Character",
  "color": "Blue",
  "baseBp": 2000,
  "baseAp": 1,
  "baseEnergyRequired": 1,
  "baseEnergyGeneration": 1,
  "effects": [{"effectId":"minus1000BPOnPlay","timing":"onPlay"}],
  "effectText": "[When Played] Choose up to one character with 1500 or more BP on your opponent's field. It loses 1000 BP until the end of the turn.",
  "triggerText": "-",
  "imageUrl": "https://www.unionarena-tcg.com/na/images/cardlist/card/UE03BT_JJK-1-056.png?v3",
  "rarity": "C",

  numericModifiers: new Map(),
  booleanModifiers: new Set()
};

export default UE03BT_JJK_1_056;

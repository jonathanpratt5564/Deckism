import type { Card } from "../card";

export const UE03ST_JJK_1_107: Card = {
  "id": "JJK-1-107",
  "name": "Megumi Fushiguro",
  "type": "Character",
  "color": "Blue",
  "baseBp": 4000,
  "baseAp": 2,
  "baseEnergyRequired": 4,
  "baseEnergyGeneration": 1,
  "effects": [{"effectId":"bounce3000BPOnPlay","timing":"onPlay"}],
  "effectText": "[When Played] Choose up to one character with 3000 or less BP on your opponent's field and return it to their hand.",
  "triggerText": "-",
  "imageUrl": "https://www.unionarena-tcg.com/na/images/cardlist/card/UE03ST_JJK-1-107.png?v3",
  "rarity": "SR",

  numericModifiers: new Map(),
  booleanModifiers: new Set()
};

export default UE03ST_JJK_1_107;

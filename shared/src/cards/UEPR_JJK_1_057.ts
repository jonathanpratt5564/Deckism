import type { Card } from "../card";

export const UEPR_JJK_1_057: Card = {
  "id": "JJK-1-057",
  "name": "Megumi Fushiguro",
  "type": "Character",
  "color": "Blue",
  "baseBp": 3500,
  "baseAp": 1,
  "baseEnergyRequired": 4,
  "baseEnergyGeneration": 1,
  "effects": [{"effectId":"bottomDeckFieldOnPlay","timing":"onPlay"}],
  "effectText": "[When Played] Choose up to one site on your opponent's field and place it on the bottom of their deck.",
  "triggerText": "-",
  "imageUrl": "https://www.unionarena-tcg.com/na/images/cardlist/card/UEPR_JJK-1-057.png?v3",
  "rarity": "U",

  numericModifiers: new Map(),
  booleanModifiers: new Set()
};

export default UEPR_JJK_1_057;

import type { Card } from "../card";

export const UE03ST_JJK_1_045: Card = {
  "id": "JJK-1-045",
  "name": "Satoru Gojo",
  "type": "Character",
  "color": "Blue",
  "baseBp": 2500,
  "baseAp": 1,
  "baseEnergyRequired": 2,
  "baseEnergyGeneration": 1,
  "effects": [{"effectId":"energyGenerationIfActive","timing":"continuous"}],
  "effectText": "If this character is active, it gains [Blue] energy generation.",
  "triggerText": "-",
  "imageUrl": "https://www.unionarena-tcg.com/na/images/cardlist/card/UE03ST_JJK-1-045.png?v3",
  "rarity": "U",

  numericModifiers: new Map(),
  booleanModifiers: new Set()
};

export default UE03ST_JJK_1_045;

import type { Card } from "../card";

export const UE03BT_JJK_1_046: Card = {
  "id": "JJK-1-046",
  "name": "Satoru Gojo",
  "type": "Character",
  "color": "Blue",
  "baseBp": 3500,
  "baseAp": 1,
  "baseEnergyRequired": 4,
  "baseEnergyGeneration": 1,
  "effects": [{"effectId":"drawOnAttack","timing":"whenAttacking"}],
  "effectText": "[When Attacking] Draw a card.",
  "triggerText": "-",
  "imageUrl": "https://www.unionarena-tcg.com/na/images/cardlist/card/UE03BT_JJK-1-046.png?v3",
  "rarity": "R",

  numericModifiers: new Map(),
  booleanModifiers: new Set()
};

export default UE03BT_JJK_1_046;

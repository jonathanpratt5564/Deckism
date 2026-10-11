import type { Card } from "../card";

export const UE03ST_JJK_1_104: Card = {
  "id": "JJK-1-104",
  "name": "Sasaki & Iguchi",
  "type": "Character",
  "color": "Blue",
  "baseBp": 1000,
  "baseAp": 1,
  "baseEnergyRequired": 0,
  "baseEnergyGeneration": 1,
  "effects": [{"effectId":"drawOnAttack","timing":"whenAttacking"},{"effectId":"drawAndSidelineOnAttack","timing":"whenAttacking"}],
  "effectText": "[When Attacking] Draw a card, then place one card from your hand into your sideline.",
  "triggerText": "-",
  "imageUrl": "https://www.unionarena-tcg.com/na/images/cardlist/card/UE03ST_JJK-1-104.png?v3",
  "rarity": "C",

  numericModifiers: new Map(),
  booleanModifiers: new Set()
};

export default UE03ST_JJK_1_104;

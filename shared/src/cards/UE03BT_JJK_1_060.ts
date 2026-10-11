import type { Card } from "../card";

export const UE03BT_JJK_1_060: Card = {
  "id": "JJK-1-060",
  "name": "Aoi Todo",
  "type": "Character",
  "color": "Blue",
  "baseBp": 4000,
  "baseAp": 1,
  "baseEnergyRequired": 5,
  "baseEnergyGeneration": 1,
  "effects": [{"effectId":"swapOnAttack","timing":"whenAttacking","optional":true}],
  "trigger": "active",
  "effectText": "[When Attacking] You may choose one other character on both your front line and energy line and swap them.",
  "triggerText": "[Active] Choose one character on your field and switch it to active. It gains 3000 BP until the end of the turn.",
  "imageUrl": "https://www.unionarena-tcg.com/na/images/cardlist/card/UE03BT_JJK-1-060.png?v3",
  "rarity": "R",
  "traits": ["Kyoto Jujutsu High"],

  numericModifiers: new Map(),
  booleanModifiers: new Set()
};

export default UE03BT_JJK_1_060;

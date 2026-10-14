import type { Card } from "../card";

// No abilities: the [Get] trigger comes from SHARED_TRIGGERS via card.trigger.
export const JJK_1_051: Card = {
  "id": "JJK-1-051",
  "name": "Kento Nanami",
  "type": "Character",
  "color": "Blue",
  "baseBp": 1500,
  "baseAp": 1,
  "baseEnergyRequired": 0,
  "baseEnergyGeneration": 1,
  "trigger": "get",
  "abilityText": "-",
  "triggerText": "[Get] Add this card to your hand.",
  "imageUrl": "https://www.unionarena-tcg.com/na/images/cardlist/card/UE03BT_JJK-1-051.png?v3",
  "rarity": "C",

  numericModifiers: new Map(),
  booleanModifiers: new Set()
};

export default JJK_1_051;
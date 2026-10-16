import type { Card } from "../card";

// No abilities: the [Active] trigger comes from SHARED_TRIGGERS via card.trigger.
export const JJK_1_102: Card = {
  "id": "JJK-1-102",
  "name": "Nobara Kugisaki",
  "type": "Character",
  "color": "Blue",
  "baseBp": 3000,
  "baseAp": 1,
  "baseEnergyRequired": 3,
  "baseEnergyGeneration": 2,
  "trigger": "active",
  "abilityText": "-",
  "triggerText": "[Active] Choose one character on your field and switch it to active. It gains 3000 BP until the end of the turn.",
  "imageUrl": "https://www.unionarena-tcg.com/na/images/cardlist/card/UE03ST_JJK-1-102.png?v3",
  "rarity": "C",

  numericModifiers: new Map(),
  booleanModifiers: new Set()
};

export default JJK_1_102;

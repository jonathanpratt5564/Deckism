import type { Card } from "../card";
import { keywords } from "../abilityShortcuts";

export const JJK_1_055: Card = {
  "id": "JJK-1-055",
  "name": "Panda",
  "type": "Character",
  "color": "Blue",
  "baseBp": 2500,
  "baseAp": 1,
  "baseEnergyRequired": 1,
  "baseEnergyGeneration": 1,
  "abilityText": "[Nullify Impact] (The character battling this character loses [Impact] for the duration of this battle.)",
  "triggerText": "-",
  "imageUrl": "https://www.unionarena-tcg.com/na/images/cardlist/card/UE03BT_JJK-1-055.png?v3",
  "rarity": "U",

  ...keywords({ nullifyImpact: true }),
};

export default JJK_1_055;
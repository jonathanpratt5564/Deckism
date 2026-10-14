import { keywords } from "../abilityShortcuts";
import type { Card } from "../card";

export const JJK_3_014: Card = {
  "id": "JJK-3-014",
  "name": "Toge Inumaki",
  "type": "Character",
  "color": "Blue",
  "baseBp": 2000,
  "baseAp": 1,
  "baseEnergyRequired": 0,
  "baseEnergyGeneration": 1,
  abilities: [],
  "abilityText": "[Nullify Impact] (The character battling this character loses [Impact] for the duration of this battle.)",
  "triggerText": "-",
  "imageUrl": "https://www.unionarena-tcg.com/na/images/cardlist/card/UEX02BT_JJK-3-014.png?v3",
  "rarity": "C",

  ...keywords({ nullifyImpact: true }),
};

export default JJK_3_014;

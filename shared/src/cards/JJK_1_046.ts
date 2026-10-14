import type { Card } from "../card";
import { drawCards, whenAttacking } from "../abilityShortcuts";

export const JJK_1_046: Card = {
  "id": "JJK-1-046",
  "name": "Satoru Gojo",
  "type": "Character",
  "color": "Blue",
  "baseBp": 3500,
  "baseAp": 1,
  "baseEnergyRequired": 4,
  "baseEnergyGeneration": 1,
  abilities: [
    whenAttacking([drawCards(1)]),
  ],
  "abilityText": "[When Attacking] Draw a card.",
  "triggerText": "-",
  "imageUrl": "https://www.unionarena-tcg.com/na/images/cardlist/card/UE03BT_JJK-1-046.png?v3",
  "rarity": "R",

  numericModifiers: new Map(),
  booleanModifiers: new Set()
};

export default JJK_1_046;
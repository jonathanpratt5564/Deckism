import type { Card } from "../card";
import { drawCards, whenSidelined } from "../abilityShortcuts";

export const JJK_1_059: Card = {
  "id": "JJK-1-059",
  "name": "Junpei Yoshino",
  "type": "Character",
  "color": "Blue",
  "baseBp": 1000,
  "baseAp": 1,
  "baseEnergyRequired": 0,
  "baseEnergyGeneration": 1,
  abilities: [
    whenSidelined([drawCards(1)]),
  ],
  "abilityText": "[When Sidelined] Draw a card.",
  "triggerText": "-",
  "imageUrl": "https://www.unionarena-tcg.com/na/images/cardlist/card/UE03BT_JJK-1-059.png?v3",
  "rarity": "C",

  numericModifiers: new Map(),
  booleanModifiers: new Set()
};

export default JJK_1_059;
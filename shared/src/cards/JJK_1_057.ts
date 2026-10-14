import type { Card } from "../card";
import { onPlay, oppField, toDeckBottom } from "../abilityShortcuts";

export const JJK_1_057: Card = {
  "id": "JJK-1-057",
  "name": "Megumi Fushiguro",
  "type": "Character",
  "color": "Blue",
  "baseBp": 3500,
  "baseAp": 1,
  "baseEnergyRequired": 4,
  "baseEnergyGeneration": 1,
  abilities: [
    onPlay([
      oppField({ types: ["Field"] }, 0, 1, "Choose up to one site on your opponent's field"),
      toDeckBottom,
    ]),
  ],
  "abilityText": "[When Played] Choose up to one site on your opponent's field and place it on the bottom of their deck.",
  "triggerText": "-",
  "imageUrl": "https://www.unionarena-tcg.com/na/images/cardlist/card/UE03BT_JJK-1-057.png?v3",
  "rarity": "U",

  numericModifiers: new Map(),
  booleanModifiers: new Set()
};

export default JJK_1_057;
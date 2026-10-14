import type { Card } from "../card";
import { bounce, onPlay, oppField } from "../abilityShortcuts";

export const JJK_1_107: Card = {
  "id": "JJK-1-107",
  "name": "Megumi Fushiguro",
  "type": "Character",
  "color": "Blue",
  "baseBp": 4000,
  "baseAp": 2,
  "baseEnergyRequired": 4,
  "baseEnergyGeneration": 1,
  abilities: [
    onPlay([
      oppField({ bp: { max: 3000 } }, 0, 1, "Choose up to one character with 3000 or less BP on your opponent's field"),
      bounce,
    ]),
  ],
  "abilityText": "[When Played] Choose up to one character with 3000 or less BP on your opponent's field and return it to their hand.",
  "triggerText": "-",
  "imageUrl": "https://www.unionarena-tcg.com/na/images/cardlist/card/UE03ST_JJK-1-107.png?v3",
  "rarity": "SR",

  numericModifiers: new Map(),
  booleanModifiers: new Set()
};

export default JJK_1_107;
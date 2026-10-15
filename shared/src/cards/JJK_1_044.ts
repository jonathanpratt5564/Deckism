import { bounce, bounceSelf, ifDid, onPlay, ownField } from "../abilityShortcuts";
import type { Card } from "../card";

export const JJK_1_044: Card = {
  "id": "JJK-1-044",
  "name": "Nobara Kugisaki",
  "type": "Character",
  "color": "Blue",
  "baseBp": 1500,
  "baseAp": 1,
  "baseEnergyRequired": 1,
  "baseEnergyGeneration": 2,
  abilities: [
    onPlay([
     ownField({ other: true, energy: { max: 1 } }, 1, 1, "Choose one other character on your field with 1 or less required energy"),
     ifDid([bounce], [bounceSelf]),
    ]),
  ],
  "abilityText": "[When Played] Return one other character on your field with 1 or less required energy to your hand. If you cannot, return this character to your hand.",
  "triggerText": "-",
  "imageUrl": "https://www.unionarena-tcg.com/na/images/cardlist/card/UE03BT_JJK-1-044.png?v3",
  "rarity": "U",

  numericModifiers: new Map(),
  booleanModifiers: new Set()
};

export default JJK_1_044;

import type { Card } from "../card";
import { onPlay, rearrangeTop } from "../abilityShortcuts";

export const JJK_3_016: Card = {
  "id": "JJK-3-016",
  "name": "Naobito Zen'in",
  "type": "Character",
  "color": "Blue",
  "baseBp": 4000,
  "baseAp": 1,
  "baseEnergyRequired": 4,
  "baseEnergyGeneration": 1,
  abilities: [
    onPlay([rearrangeTop(2)]),
  ],
  "abilityText": "[When Played] Look at the top two cards of your deck. Place any number of them on the top of your deck in any order, then place any remaining cards on the bottom of your deck in any order.",
  "triggerText": "-",
  "imageUrl": "https://www.unionarena-tcg.com/na/images/cardlist/card/UEX02BT_JJK-3-016.png?v3",
  "rarity": "C",

  numericModifiers: new Map(),
  booleanModifiers: new Set(),

};

export default JJK_3_016;
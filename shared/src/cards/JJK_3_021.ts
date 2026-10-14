import type { Card } from "../card";
import { whenSidelined, may, drawCards, nanamiOnField } from "../abilityShortcuts";

export const JJK_3_021: Card = {
  "id": "JJK-3-021",
  "name": "Yu Haibara",
  "type": "Character",
  "color": "Blue",
  "baseBp": 2500,
  "baseAp": 1,
  "baseEnergyRequired": 1,
  "baseEnergyGeneration": 1,
  abilities: [
    whenSidelined(
      [may("Draw a card?", [drawCards(1)], [])],
      { condition: nanamiOnField },
    ),
  ],
  "abilityText": "[When Sidelined] If <Kento Nanami> is on your field, draw up to one card.",
  "triggerText": "-",
  "imageUrl": "https://www.unionarena-tcg.com/na/images/cardlist/card/UEX02BT_JJK-3-021.png?v3",
  "rarity": "C",

  numericModifiers: new Map(),
  booleanModifiers: new Set(),

};

export default JJK_3_021;
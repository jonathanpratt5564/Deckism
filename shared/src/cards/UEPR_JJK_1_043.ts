import type { Card } from "../card";

export const UEPR_JJK_1_043: Card = {
  "id": "JJK-1-043",
  "name": "Nobara Kugisaki",
  "type": "Character",
  "color": "Blue",
  "baseBp": 1500,
  "baseAp": 1,
  "baseEnergyRequired": 0,
  "baseEnergyGeneration": 1,
  "effects": [{"effectId":"drawAndSidelineOnPlay","timing":"onPlay"}],
  "trigger": "draw",
  "effectText": "[When Played] Draw a card, then place one card from your hand into your sideline.",
  "triggerText": "[Draw] Draw a card.",
  "imageUrl": "https://www.unionarena-tcg.com/na/images/cardlist/card/UEPR_JJK-1-043.png?v3",
  "rarity": "C",

  numericModifiers: new Map(),
  booleanModifiers: new Set()
};

export default UEPR_JJK_1_043;

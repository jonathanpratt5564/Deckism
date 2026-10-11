import type { Card } from "../card";

export const UEX02BT_JJK_2_006: Card = {
  "id": "JJK-2-006",
  "name": "Yuji Itadori",
  "type": "Character",
  "color": "Blue",
  "baseBp": 3500,
  "baseAp": 1,
  "baseEnergyRequired": 3,
  "baseEnergyGeneration": 1,
  "effects": [{"effectId":"fingerEnergyGeneration","timing":"continuous"}],
  "trigger": "color",
  "effectText": "If you have a <Sukuna's Finger> card in your sideline, this character gains [Blue] energy generation.",
  "triggerText": "[COLOR] Choose one character with 3500 or less BP on your opponent's front line and return it to their hand.",
  "imageUrl": "https://www.unionarena-tcg.com/na/images/cardlist/card/UEX02BT_JJK-2-006.png?v3",
  "rarity": "R",

  numericModifiers: new Map(),
  booleanModifiers: new Set()
};

export default UEX02BT_JJK_2_006;

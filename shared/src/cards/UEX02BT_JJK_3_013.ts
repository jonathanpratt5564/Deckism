import type { Card } from "../card";

export const UEX02BT_JJK_3_013: Card = {
  "id": "JJK-3-013",
  "name": "Yuji Itadori",
  "type": "Character",
  "color": "Blue",
  "baseBp": 4000,
  "baseAp": 1,
  "baseEnergyRequired": 5,
  "baseEnergyGeneration": 1,
  "effects": [{"effectId":"sukunaEnergyCostReduction","timing":"continuous"},{"effectId":"drawAndSidelineOnPlay","timing":"onPlay"}],
  "trigger": "active",
  "effectText": "[During Your Turn] [If on the Front Line] If you have one or more <Sukuna's Finger> cards in your sideline, reduce the required energy of all <Sukuna> cards in your hand by [Blue×1] . If you have four or more <Sukuna's Finger> cards in your sideline, [Blue×2] instead. [When Played] Draw a card, then place one card from your hand into your sideline.",
  "triggerText": "[Active] Choose one character on your field and switch it to active. It gains 3000 BP until the end of the turn.",
  "imageUrl": "https://www.unionarena-tcg.com/na/images/cardlist/card/UEX02BT_JJK-3-013.png?v3",
  "rarity": "R",

  numericModifiers: new Map(),
  booleanModifiers: new Set()
};

export default UEX02BT_JJK_3_013;

import type { Card } from "../card";

export const UEX02BT_JJK_2_008: Card = {
  "id": "JJK-2-008",
  "name": "Kento Nanami",
  "type": "Character",
  "color": "Blue",
  "baseBp": 2000,
  "baseAp": 1,
  "baseEnergyRequired": 1,
  "baseEnergyGeneration": 1,
  "effects": [{"effectId":"sidelineTopDeckOnSidelinePlus1000BP","timing":"whenSidelined","optional":true}],
  "trigger": "active",
  "effectText": "[When Sidelined] You may place the top card of your deck into your sideline. If you do, choose up to one character on your field. It gains 1000 BP until the end of the turn.",
  "triggerText": "[Active] Choose one character on your field and switch it to active. It gains 3000 BP until the end of the turn.",
  "imageUrl": "https://www.unionarena-tcg.com/na/images/cardlist/card/UEX02BT_JJK-2-008.png?v3",
  "rarity": "R",

  numericModifiers: new Map(),
  booleanModifiers: new Set()
};

export default UEX02BT_JJK_2_008;

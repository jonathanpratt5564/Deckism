import type { Card } from "../card";

export const UEX02BT_JJK_2_007: Card = {
  "id": "JJK-2-007",
  "name": "Sukuna",
  "type": "Character",
  "color": "Blue",
  "baseBp": 3500,
  "baseAp": 2,
  "baseEnergyRequired": 4,
  "baseEnergyGeneration": 1,
  "effects": [{"effectId":"doubleBlock","timing":"continuous"},{"effectId":"playActive","timing":"onPlay"},{"effectId":"gain500BPOnYourTurn","timing":"continuous"},{"effectId":"sukunaMultiMinus1000BPOnAttack","timing":"whenAttacking"}],
  "trigger": "active",
  "effectText": "Play this character set to active onto your field. [Double Block] [During Your Turn] This character gains 500 BP. [When Attacking] Choose up to {one} character with 1500 or more BP on your opponent's field. It loses 1000 BP until the end of the turn. Add {one} character for each <Sukuna's Finger> card in your sideline.",
  "triggerText": "[Active] Choose one character on your field and switch it to active. It gains 3000 BP until the end of the turn.",
  "imageUrl": "https://www.unionarena-tcg.com/na/images/cardlist/card/UEX02BT_JJK-2-007.png?v3",
  "rarity": "U",

  numericModifiers: new Map(),
  booleanModifiers: new Set()
};

export default UEX02BT_JJK_2_007;

import type { Card } from "../card";

export const UE03BT_JJK_1_039: Card = {
  "id": "JJK-1-039",
  "name": "Yuji Itadori",
  "type": "Character",
  "color": "Blue",
  "baseBp": 3000,
  "baseAp": 2,
  "baseEnergyRequired": 3,
  "baseEnergyGeneration": 1,
  "effects": [{"effectId":"bounce3500BPOrSidelineOnPlay","timing":"onPlay"}],
  "trigger": "color",
  "effectText": "[When Played] Choose up to one character with 3500 or less BP on your opponent's front line. If you have one to two <Sukuna's Finger> cards in your sideline, return the chosen character to their hand. If you have three or more <Sukuna's Finger> cards in your sideline, sideline the chosen character.",
  "triggerText": "[COLOR] Choose one character with 3500 or less BP on your opponent's front line and return it to their hand.",
  "imageUrl": "https://www.unionarena-tcg.com/na/images/cardlist/card/UE03BT_JJK-1-039.png?v3",
  "rarity": "R",

  numericModifiers: new Map(),
  booleanModifiers: new Set()
};

export default UE03BT_JJK_1_039;

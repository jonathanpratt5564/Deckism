import type { Card } from "../card";

export const UE03BT_JJK_1_063: Card = {
  "id": "JJK-1-063",
  "name": "Sukuna's Finger",
  "type": "Event",
  "color": "Blue",
  "baseAp": 1,
  "baseEnergyRequired": 1,
  "effects": [{"effectId":"sukunaFinger","timing":"continuous"},{"effectId":"sukunaFingerApRefresh","timing":"onPlay"}],
  "trigger": "draw",
  "effectText": "You cannot use this card unless you place one card from your life into your sideline or switch one active <Yuji Itadori> card on your field to resting. Draw a card. Choose up to one of your AP cards and switch it to active.",
  "triggerText": "[Draw] Draw a card.",
  "imageUrl": "https://www.unionarena-tcg.com/na/images/cardlist/card/UE03BT_JJK-1-063.png?v3",
  "rarity": "C",

  numericModifiers: new Map(),
  booleanModifiers: new Set()
};

export default UE03BT_JJK_1_063;

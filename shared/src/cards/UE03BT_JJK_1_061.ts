import type { Card } from "../card";

export const UE03BT_JJK_1_061: Card = {
  "id": "JJK-1-061",
  "name": "Malevolent Shrine",
  "type": "Field",
  "color": "Blue",
  "baseAp": 1,
  "baseEnergyRequired": 4,
  "baseEnergyGeneration": 1,
  "effects": [{"effectId":"playActive","timing":"onPlay"},{"effectId":"shrineGrantSukunaAbilities","timing":"main"},{"effectId":"shrine","timing":"continuous"}],
  "trigger": "get",
  "effectText": "Play this site set to active onto your field. [Activate: Main] [Switch to Resting] Choose one <Sukuna> card on your field. Until the end of the turn, it gains all abilities listed below if you have the required number of <Sukuna's Finger> cards in your sideline. ・Two or more: [Damage (2)] ・Three or more: [Snipe] ・Four or more: [Impact (+1)] ([Snipe] : You may target a character on your opponent's front line and attack it with this character. If you do, your opponent cannot block.)",
  "triggerText": "[Get] Add this card to your hand.",
  "imageUrl": "https://www.unionarena-tcg.com/na/images/cardlist/card/UE03BT_JJK-1-061.png?v3",
  "rarity": "U",

  numericModifiers: new Map(),
  booleanModifiers: new Set()
};

export default UE03BT_JJK_1_061;

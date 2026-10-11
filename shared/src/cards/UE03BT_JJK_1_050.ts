import type { Card } from "../card";

export const UE03BT_JJK_1_050: Card = {
  "id": "JJK-1-050",
  "name": "Maki Zen'in",
  "type": "Character",
  "color": "Blue",
  "baseBp": 1500,
  "baseAp": 1,
  "baseEnergyRequired": 2,
  "baseEnergyGeneration": 1,
  "effects": [{"effectId":"gain1500BPIfToolOrEvent","timing":"continuous"},{"effectId":"scryTwo","timing":"onPlay"}],
  "effectText": "[During Opponent's Turn] If you have one or more [Cursed Tool] affinity cards or four or more event cards in your sideline, this character gains 1500 BP. [When Played] Look at the top two cards of your deck. Add one of those cards to your hand and place the remaining card into your sideline.",
  "triggerText": "-",
  "imageUrl": "https://www.unionarena-tcg.com/na/images/cardlist/card/UE03BT_JJK-1-050.png?v3",
  "rarity": "SR",

  numericModifiers: new Map(),
  booleanModifiers: new Set()
};

export default UE03BT_JJK_1_050;

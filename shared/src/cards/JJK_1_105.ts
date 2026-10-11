import type { Card } from "../card";

export const JJK_1_105: Card = {
  "id": "JJK-1-105",
  "name": "Sukuna",
  "type": "Character",
  "color": "Blue",
  "baseBp": 4000,
  "baseAp": 1,
  "baseEnergyRequired": 4,
  "baseEnergyGeneration": 1,
  "raid": true,
  "raidTarget": "Yuji Itadori",
  "effects": [{"effectId":"drawTwoAndSidelineOnPlay","timing":"onPlay"}],
  "trigger": "raid",
  "effectText": "[Raid] <Itadori Yuji> \n[Your Turn] If there is 1 or more <Sukuna's Finger> in your Outside Area, this character gets +1000 BP. If there are 2 or more, this character gets [Impact (1) ]. \n[On Play] Draw 2 cards and place 1 card from your hand to the Outside Area.",
  "triggerText": "Add this card to your hand or Raid it if you have the required energy.",
  "imageUrl": "https://www.unionarena-tcg.com/na/images/cardlist/card/UE03ST_JJK-1-105.png?v3",
  "rarity": "SR",

  numericModifiers: new Map(),
  booleanModifiers: new Set()
};

export default JJK_1_105;
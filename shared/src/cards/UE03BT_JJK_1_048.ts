import type { Card } from "../card";

export const UE03BT_JJK_1_048: Card = {
  "id": "JJK-1-048",
  "name": "Sukuna",
  "type": "Character",
  "color": "Blue",
  "baseBp": 4000,
  "baseAp": 2,
  "baseEnergyRequired": 6,
  "baseEnergyGeneration": 1,
  "effects": [{"effectId":"impact","timing":"continuous"},{"effectId":"sukunaBounceCards","timing":"onPlay"}],
  "trigger": "get",
  "effectText": "[Impact (1)] (When this character attacks and wins a battle, deal 1 damage to your opponent.) [When Played] [If on the Front Line] Your opponent returns {one} character on their front line to their hand. If two to three copies of <Sukuna's Finger> are in your sideline, {two} instead. If four or more copies of <Sukuna's Finger> are in your sideline, {three} instead.",
  "triggerText": "[Get] Add this card to your hand.",
  "imageUrl": "https://www.unionarena-tcg.com/na/images/cardlist/card/UE03BT_JJK-1-048.png?v3",
  "rarity": "SR",

  numericModifiers: new Map(),
  booleanModifiers: new Set()
};

export default UE03BT_JJK_1_048;

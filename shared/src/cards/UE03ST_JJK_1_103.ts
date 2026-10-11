import type { Card } from "../card";

export const UE03ST_JJK_1_103: Card = {
  "id": "JJK-1-103",
  "name": "Satoru Gojo",
  "type": "Character",
  "color": "Blue",
  "baseBp": 4000,
  "baseAp": 2,
  "baseEnergyRequired": 5,
  "baseEnergyGeneration": 1,
  "effects": [{"effectId":"impact","timing":"continuous"},{"effectId":"bounceOnPlay","timing":"onPlay"}],
  "trigger": "get",
  "effectText": "[Impact (1)] (When this character attacks and wins a battle, deal 1 damage to your opponent.) [When Played] [If on the Front Line] Your opponent returns one character on their front line to their hand.",
  "triggerText": "[Get] Add this card to your hand.",
  "imageUrl": "https://www.unionarena-tcg.com/na/images/cardlist/card/UE03ST_JJK-1-103.png?v3",
  "rarity": "R",

  numericModifiers: new Map(),
  booleanModifiers: new Set()
};

export default UE03ST_JJK_1_103;

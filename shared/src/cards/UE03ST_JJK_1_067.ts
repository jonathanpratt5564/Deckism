import type { Card } from "../card";

export const UE03ST_JJK_1_067: Card = {
  "id": "JJK-1-067",
  "name": "Domain Expansion",
  "type": "Event",
  "color": "Blue",
  "baseAp": 1,
  "baseEnergyRequired": 3,
  "effects": [{"effectId":"domainExpansion","timing":"onPlay"}],
  "trigger": "final",
  "effectText": "Choose up to two of your AP cards and switch them to active.",
  "triggerText": "[FINAL] If you have 0 life, place the top card of your deck into your life area.",
  "imageUrl": "https://www.unionarena-tcg.com/na/images/cardlist/card/UE03ST_JJK-1-067.png?v3",
  "rarity": "U",

  numericModifiers: new Map(),
  booleanModifiers: new Set()
};

export default UE03ST_JJK_1_067;

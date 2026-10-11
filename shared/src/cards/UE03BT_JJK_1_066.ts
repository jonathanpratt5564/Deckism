import type { Card } from "../card";

export const UE03BT_JJK_1_066: Card = {
  "id": "JJK-1-066",
  "name": "Playful Cloud",
  "type": "Event",
  "color": "Blue",
  "baseAp": 1,
  "baseEnergyRequired": 2,
  "effects": [{"effectId":"playfulCloud","timing":"onPlay"},{"effectId":"tool","timing":"continuous"}],
  "trigger": "active",
  "effectText": "Choose one character with 2500 or less BP on your opponent's front line and sideline it.",
  "triggerText": "[Active] Choose one character on your field and switch it to active. It gains 3000 BP until the end of the turn.",
  "imageUrl": "https://www.unionarena-tcg.com/na/images/cardlist/card/UE03BT_JJK-1-066.png?v3",
  "rarity": "C",
  "traits": ["Cursed Tool"],

  numericModifiers: new Map(),
  booleanModifiers: new Set()
};

export default UE03BT_JJK_1_066;

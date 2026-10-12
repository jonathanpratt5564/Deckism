import type { Card } from "../card";

export const JJK_1_035: Card = {
  "id": "JJK-1-035", "name": "Shoko Ieiri", "type": "Character", "color": "Blue",
  "baseBp": 3000, "baseAp": 1, "baseEnergyRequired": 3, "baseEnergyGeneration": 1,
  abilities: [{
    zone: "hand",
    condition: { condition: "count", spec: { side: "opponent", zones: ["area"], filter: { colors: ["Yellow", "Purple"] } }, op: ">=", n: 1},
    mods: [{ mod: "costReduction", n: 1}],
  }],
  "abilityText": "If there is a yellow or purple card on your opponent's field, reduce this card's required energy by [Blue×1] while in your hand.",
  "triggerText": "-",
  "imageUrl": "https://www.unionarena-tcg.com/na/images/cardlist/card/UE03BT_JJK-1-035.png?v3",
  "rarity": "C",

  numericModifiers: new Map(),
  booleanModifiers: new Set()
};

export default JJK_1_035;
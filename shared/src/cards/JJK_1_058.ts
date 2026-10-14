import type { Card } from "../card";
import { bpThisTurn, costs, mainAbility, ownField } from "../abilityShortcuts";

export const JJK_1_058: Card = {
  "id": "JJK-1-058",
  "name": "Masamichi Yaga",
  "type": "Character",
  "color": "Blue",
  "baseBp": 2500,
  "baseAp": 1,
  "baseEnergyRequired": 2,
  "baseEnergyGeneration": 1,
  abilities: [
    mainAbility([costs.restSelf], [
      ownField({ other: true }, 1, 1, "Choose one other character on your field"),
      bpThisTurn(1000),
    ]),
  ],
  "abilityText": "[Activate: Main] [Switch to Resting] Choose one other character on your field. It gains 1000 BP until the end of the turn.",
  "triggerText": "-",
  "imageUrl": "https://www.unionarena-tcg.com/na/images/cardlist/card/UE03BT_JJK-1-058.png?v3",
  "rarity": "U",

  numericModifiers: new Map(),
  booleanModifiers: new Set()
};

export default JJK_1_058;
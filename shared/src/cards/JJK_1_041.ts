import { bpThisTurn, build, mainAbility, oncePerTurn, onFrontLine, oppField } from "../abilityShortcuts";
import type { Card } from "../card";

export const JJK_1_041: Card = {
  "id": "JJK-1-041",
  "name": "Toge Inumaki",
  "type": "Character",
  "color": "Blue",
  "baseBp": 3500,
  "baseAp": 1,
  "baseEnergyRequired": 3,
  "baseEnergyGeneration": 1,
  abilities: [
    build(
      mainAbility([], [
        oppField({bp: {min: 1000} }, 0, 1, "Choose up to one character with 1000 or more BP on your opponent's field"),
        bpThisTurn(-500),
      ]),
      oncePerTurn,
      onFrontLine,
    ),
  ],
  "abilityText": "[Activate: Main] [If on the Front Line] [Once Per Turn] Choose up to one character with 1000 or more BP on your opponent's field. It loses 500 BP until the end of the turn.",
  "triggerText": "-",
  "imageUrl": "https://www.unionarena-tcg.com/na/images/cardlist/card/UE03BT_JJK-1-041.png?v3",
  "rarity": "U",

  numericModifiers: new Map(),
  booleanModifiers: new Set()
};

export default JJK_1_041;

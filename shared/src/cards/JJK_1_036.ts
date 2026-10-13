import type { Card } from "../card";
import { build, mainAbility, costs, oncePerTurn, selfSidelineAtEndOfMain, selfEnergyGen } from "../abilityShortcuts";

export const JJK_1_036: Card = {
  "id": "JJK-1-036",
  "name": "Kiyotaka Ijichi",
  "type": "Character",
  "color": "Blue",
  "baseBp": 1000,
  "baseAp": 1,
  "baseEnergyRequired": 0,
  "baseEnergyGeneration": 1,
  abilities: [
    build(
      mainAbility([costs.restSelf], [
        selfEnergyGen,
        selfSidelineAtEndOfMain
      ]),
      oncePerTurn,

    ),
  ],
  "abilityText": "[Activate: Main] [Switch to Resting] [Once Per Turn] This character gains [Blue] energy generation until the end of the turn. At the end of the main phase, sideline this character.",
  "triggerText": "-",
  "imageUrl": "https://www.unionarena-tcg.com/na/images/cardlist/card/UE03BT_JJK-1-036.png?v3",
  "rarity": "C",

  numericModifiers: new Map(),
  booleanModifiers: new Set()
};

export default JJK_1_036;

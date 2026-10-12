import type { Card } from "../card";

export const JJK_1_036: Card = {
  "id": "JJK-1-036",
  "name": "Kiyotaka Ijichi",
  "type": "Character",
  "color": "Blue",
  "baseBp": 1000,
  "baseAp": 1,
  "baseEnergyRequired": 0,
  "baseEnergyGeneration": 1,
  abilities: [{
    timing: "main",
    oncePerTurn: true,               // [Once Per Turn]
    costs: [ { cost: "restSelf" } ],                    // things paid before the effect
    steps: [ 
      { do: "act", target: { ref: "self" }, action: {action: "energyGen", n: 1, duration: "turn" } },
      { do: "act", target: { ref: "self" }, action: {action: "retireAtEndOfMain" } } 
    ],
  }],
  "abilityText": "[Activate: Main] [Switch to Resting] [Once Per Turn] This character gains [Blue] energy generation until the end of the turn. At the end of the main phase, sideline this character.",
  "triggerText": "-",
  "imageUrl": "https://www.unionarena-tcg.com/na/images/cardlist/card/UE03BT_JJK-1-036.png?v3",
  "rarity": "C",

  numericModifiers: new Map(),
  booleanModifiers: new Set()
};

export default JJK_1_036;

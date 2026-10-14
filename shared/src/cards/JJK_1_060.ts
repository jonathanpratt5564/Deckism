import type { Card } from "../card";
import { may, pickOnePerLine, swapChosenPair, whenAttacking } from "../abilityShortcuts";

export const JJK_1_060: Card = {
  "id": "JJK-1-060",
  "name": "Aoi Todo",
  "type": "Character",
  "color": "Blue",
  "baseBp": 4000,
  "baseAp": 1,
  "baseEnergyRequired": 5,
  "baseEnergyGeneration": 1,
  abilities: [
    whenAttacking([
      may("Swap one other front line character with one other energy line character?", [], [
        pickOnePerLine("Choose one other character on your front line and one other on your energy line"),
        swapChosenPair,
      ]),
    ]),
  ],
  "trigger": "active",
  "abilityText": "[When Attacking] You may choose one other character on both your front line and energy line and swap them.",
  "triggerText": "[Active] Choose one character on your field and switch it to active. It gains 3000 BP until the end of the turn.",
  "imageUrl": "https://www.unionarena-tcg.com/na/images/cardlist/card/UE03BT_JJK-1-060.png?v3",
  "rarity": "R",
  "traits": ["Kyoto Jujutsu High"],

  numericModifiers: new Map(),
  booleanModifiers: new Set()
};

export default JJK_1_060;
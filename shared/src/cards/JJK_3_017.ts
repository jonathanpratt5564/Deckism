import type { Card } from "../card";
import { onPlay, recoverFromSideline } from "../abilityShortcuts";

export const JJK_3_017: Card = {
  "id": "JJK-3-017",
  "name": "Maki Zen'in",
  "type": "Character",
  "color": "Blue",
  "baseBp": 3000,
  "baseAp": 1,
  "baseEnergyRequired": 3,
  "baseEnergyGeneration": 1,
  abilities: [
    onPlay([
      recoverFromSideline(
        { types: ["Event"], notTriggers: ["special", "final"] },
        "Choose an event card without [Special Trigger] or [Final Trigger] to add to your hand",
      ),
    ]),
  ],
  "abilityText": "[When Played] Add up to one event card with neither [Special Trigger] nor [Final Trigger] from your sideline to your hand.",
  "triggerText": "-",
  "imageUrl": "https://www.unionarena-tcg.com/na/images/cardlist/card/UEX02BT_JJK-3-017.png?v3",
  "rarity": "U",

  numericModifiers: new Map(),
  booleanModifiers: new Set(),

};

export default JJK_3_017;
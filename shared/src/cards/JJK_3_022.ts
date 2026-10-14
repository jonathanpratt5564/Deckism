import type { Card } from "../card";
import { mainAbility, costs, recoverFromSideline } from "../abilityShortcuts";

export const JJK_3_022: Card = {
  "id": "JJK-3-022",
  "name": "Yu Haibara",
  "type": "Character",
  "color": "Blue",
  "baseBp": 500,
  "baseAp": 1,
  "baseEnergyRequired": 0,
  "baseEnergyGeneration": 1,
  abilities: [
    mainAbility(
      [costs.restSelf, costs.sidelineSelf],
      [recoverFromSideline(
        { types: ["Character"], names: ["Kento Nanami"] },
        "Choose a Kento Nanami card to add to your hand",
      )],
    ),
  ],
  "abilityText": "[Activate: Main] [Switch to Resting] [Sideline This Card] Add up to one <Kento Nanami> card from your sideline to your hand.",
  "triggerText": "-",
  "imageUrl": "https://www.unionarena-tcg.com/na/images/cardlist/card/UEX02BT_JJK-3-022.png?v3",
  "rarity": "U",

  numericModifiers: new Map(),
  booleanModifiers: new Set(),

};

export default JJK_3_022;
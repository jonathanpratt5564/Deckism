import type { Card } from "../card";
import { bpThisTurn, mayMill, ownField, whenSidelined } from "../abilityShortcuts";

export const JJK_2_008: Card = {
  "id": "JJK-2-008",
  "name": "Kento Nanami",
  "type": "Character",
  "color": "Blue",
  "baseBp": 2000,
  "baseAp": 1,
  "baseEnergyRequired": 1,
  "baseEnergyGeneration": 1,
  abilities: [
    whenSidelined([
      mayMill(1, [
        ownField(undefined, 0, 1, "Choose up to one character on your field"),
        bpThisTurn(1000),
      ]),
    ]),
  ],
  "trigger": "active",
  "abilityText": "[When Sidelined] You may place the top card of your deck into your sideline. If you do, choose up to one character on your field. It gains 1000 BP until the end of the turn.",
  "triggerText": "[Active] Choose one character on your field and switch it to active. It gains 3000 BP until the end of the turn.",
  "imageUrl": "https://www.unionarena-tcg.com/na/images/cardlist/card/UEX02BT_JJK-2-008.png?v3",
  "rarity": "R",

  numericModifiers: new Map(),
  booleanModifiers: new Set()
};

export default JJK_2_008;
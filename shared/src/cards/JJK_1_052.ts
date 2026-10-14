import type { Card } from "../card";
import { bpThisTurn, mayMill, oppField, whenAttacking } from "../abilityShortcuts";

export const JJK_1_052: Card = {
  "id": "JJK-1-052",
  "name": "Kento Nanami",
  "type": "Character",
  "color": "Blue",
  "baseBp": 3000,
  "baseAp": 1,
  "baseEnergyRequired": 3,
  "baseEnergyGeneration": 1,
  abilities: [
    whenAttacking([
      mayMill(1, [
        oppField({ bp: { min: 1500 } }, 0, 1, "Choose up to one character with 1500 or more BP on your opponent's field"),
        bpThisTurn(-1000),
      ]),
    ]),
  ],
  "trigger": "draw",
  "abilityText": "[When Attacking] You may place the top card of your deck into your sideline. If you do, choose up to one character with 1500 or more BP on your opponent's field. It loses 1000 BP until the end of the turn.",
  "triggerText": "[Draw] Draw a card.",
  "imageUrl": "https://www.unionarena-tcg.com/na/images/cardlist/card/UE03BT_JJK-1-052.png?v3",
  "rarity": "U",

  numericModifiers: new Map(),
  booleanModifiers: new Set()
};

export default JJK_1_052;
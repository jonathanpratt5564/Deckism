import type { Card } from "../card";
import { build, continuous, fingerCount, onlyIf, opponentTurn, selfBp } from "../abilityShortcuts";

export const JJK_1_101: Card = {
  "id": "JJK-1-101",
  "name": "Yuji Itadori",
  "type": "Character",
  "color": "Blue",
  "baseBp": 3000,
  "baseAp": 1,
  "baseEnergyRequired": 3,
  "baseEnergyGeneration": 2,
  abilities: [
    build(
      continuous([selfBp(1000)]),
      opponentTurn,
      onlyIf(fingerCount(">=", 1)),
    ),
  ],
  "trigger": "active",
  "abilityText": "[During Opponent's Turn] If a <Sukuna's Finger> is in your sideline, this character gains 1000 BP.",
  "triggerText": "[Active] Choose one character on your field and switch it to active. It gains 3000 BP until the end of the turn.",
  "imageUrl": "https://www.unionarena-tcg.com/na/images/cardlist/card/UE03ST_JJK-1-101.png?v3",
  "rarity": "U",

  numericModifiers: new Map(),
  booleanModifiers: new Set()
};

export default JJK_1_101;

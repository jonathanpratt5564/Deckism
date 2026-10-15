import type { Card } from "../card";
import { and, bounce, fingerCount, ifThen, onPlay, oppFront, sideline } from "../abilityShortcuts";

export const JJK_1_039: Card = {
  "id": "JJK-1-039",
  "name": "Yuji Itadori",
  "type": "Character",
  "color": "Blue",
  "baseBp": 3000,
  "baseAp": 2,
  "baseEnergyRequired": 3,
  "baseEnergyGeneration": 2,
  abilities: [
    onPlay([
      oppFront({ bp: { max: 3500 } }, 0, 1, "Choose up to one character with 3500 or less BP on your opponent's front line"),
      ifThen(and(fingerCount(">=", 1), fingerCount("<=", 2)), [bounce]),
      ifThen(fingerCount(">=", 3), [sideline]),
    ]),
  ],
  "trigger": "color",
  "abilityText": "[When Played] Choose up to one character with 3500 or less BP on your opponent's front line. If you have one to two <Sukuna's Finger> cards in your sideline, return the chosen character to their hand. If you have three or more <Sukuna's Finger> cards in your sideline, sideline the chosen character.",
  "triggerText": "[COLOR] Choose one character with 3500 or less BP on your opponent's front line and return it to their hand.",
  "imageUrl": "https://www.unionarena-tcg.com/na/images/cardlist/card/UE03BT_JJK-1-039.png?v3",
  "rarity": "R",

  numericModifiers: new Map(),
  booleanModifiers: new Set()
};

export default JJK_1_039;

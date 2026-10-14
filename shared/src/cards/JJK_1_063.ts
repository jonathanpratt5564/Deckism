import type { Card } from "../card";
import { bounce, ifThen, onPlay, oppFront, sideline, yujiOnField } from "../abilityShortcuts";

export const JJK_1_062: Card = {
  "id": "JJK-1-062",
  "name": "Divergent Fist",
  "type": "Event",
  "color": "Blue",
  "baseAp": 1,
  "baseEnergyRequired": 4,
  abilities: [
    onPlay([
      oppFront({ bp: { max: 5000 } }, 1, 1, "Choose one character with 5000 or less BP on your opponent's front line"),
      ifThen(yujiOnField, [sideline], [bounce]),
    ]),
  ],
  "trigger": "special",
  "abilityText": "Choose one character with 5000 or less BP on your opponent's front line and {return it to their hand}. If <Yuji Itadori> is on your field, {sideline it} instead.",
  "triggerText": "[SPECIAL] Choose one character on your opponent's front line and sideline it.",
  "imageUrl": "https://www.unionarena-tcg.com/na/images/cardlist/card/UE03BT_JJK-1-062.png?v3",
  "rarity": "R",

  numericModifiers: new Map(),
  booleanModifiers: new Set()
};

export default JJK_1_062;
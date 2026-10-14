import type { Card } from "../card";
import { ifThen, nanamiOnField, onPlay, oppFront, topOrBottom } from "../abilityShortcuts";

export const JJK_1_064: Card = {
  "id": "JJK-1-064",
  "name": "Ratio Technique: Collapse",
  "type": "Event",
  "color": "Blue",
  "baseAp": 1,
  "baseEnergyRequired": 4,
  abilities: [
    onPlay([
      oppFront({ bp: { max: 5000 } }, 1, 1, "Choose one character with 5000 or less BP on your opponent's front line"),
      ifThen(nanamiOnField, [topOrBottom()], [topOrBottom("opponent")]),
    ]),
  ],
  "trigger": "special",
  "abilityText": "Choose one character with 5000 or less BP on your opponent's front line. Place it on {your opponent's choice} of the top or bottom of their deck. If <Kento Nanami> is on your field, {your choice} instead.",
  "triggerText": "[SPECIAL] Choose one character on your opponent's front line and sideline it.",
  "imageUrl": "https://www.unionarena-tcg.com/na/images/cardlist/card/UE03BT_JJK-1-064.png?v3",
  "rarity": "U",

  numericModifiers: new Map(),
  booleanModifiers: new Set()
};

export default JJK_1_064;
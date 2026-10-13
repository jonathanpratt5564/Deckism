import { drawThenDiscard, onPlay } from "../abilityShortcuts";
import type { Card } from "../card";

export const JJK_1_043: Card = {
  "id": "JJK-1-043",
  "name": "Nobara Kugisaki",
  "type": "Character",
  "color": "Blue",
  "baseBp": 1500,
  "baseAp": 1,
  "baseEnergyRequired": 0,
  "baseEnergyGeneration": 1,
  abilities: [
    onPlay(
      drawThenDiscard()
    ),
  ],
  "trigger": "draw",
  "abilityText": "[When Played] Draw a card, then place one card from your hand into your sideline.",
  "triggerText": "[Draw] Draw a card.",
  "imageUrl": "https://www.unionarena-tcg.com/na/images/cardlist/card/UE03BT_JJK-1-043.png?v3",
  "rarity": "C",

  numericModifiers: new Map(),
  booleanModifiers: new Set()
};

export default JJK_1_043;

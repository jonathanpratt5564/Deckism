import type { Card } from "../card";
import { bpThisTurn, drawCards, onPlay, ownFront } from "../abilityShortcuts";

export const JJK_1_065: Card = {
  "id": "JJK-1-065",
  "name": "Slaughter Demon",
  "type": "Event",
  "color": "Blue",
  "baseAp": 1,
  "baseEnergyRequired": 2,
  abilities: [
    onPlay([
      ownFront(undefined, 0, 1, "Choose up to one character on your front line"),
      bpThisTurn(2000),
      drawCards(1),
    ]),
  ],
  "trigger": "draw",
  "abilityText": "Choose up to one character on your front line. It gains 2000 BP until the end of the turn. Draw a card.",
  "triggerText": "[Draw] Draw a card.",
  "imageUrl": "https://www.unionarena-tcg.com/na/images/cardlist/card/UE03BT_JJK-1-065.png?v3",
  "rarity": "C",
  "traits": ["Cursed Tool"],

  numericModifiers: new Map(),
  booleanModifiers: new Set()
};

export default JJK_1_065;
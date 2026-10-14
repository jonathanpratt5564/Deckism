import type { Card } from "../card";
import { discardFromHand, drawCards, onPlay } from "../abilityShortcuts";

export const JJK_1_109: Card = {
  "id": "JJK-1-109",
  "name": "Jujutsu High First-Years",
  "type": "Event",
  "color": "Blue",
  "baseAp": 1,
  "baseEnergyRequired": 3,
  abilities: [
    onPlay([drawCards(3), discardFromHand(2)]),
  ],
  "trigger": "draw",
  "abilityText": "Draw three cards, then place two cards from your hand into your sideline.",
  "triggerText": "[Draw] Draw a card.",
  "imageUrl": "https://www.unionarena-tcg.com/na/images/cardlist/card/UE03ST_JJK-1-109.png?v3",
  "rarity": "R",

  numericModifiers: new Map(),
  booleanModifiers: new Set()
};

export default JJK_1_109;
import type { Card } from "../card";
import {
  build, continuous, costReduction, inHand, onlyIf, sukunaOnFront,
  onPlay, oppFront, sideline, drawCards,
} from "../abilityShortcuts";

export const JJK_3_024: Card = {
  "id": "JJK-3-024",
  "name": "Be Proud. You Were Strong",
  "type": "Event",
  "color": "Blue",
  "baseAp": 2,
  "baseEnergyRequired": 8,
  abilities: [
    build(
      continuous([costReduction(2)]),
      inHand,
      onlyIf(sukunaOnFront),
    ),
    onPlay([
      oppFront({ originalBp: { min: 4000 } }, 1, 1),
      sideline,
      drawCards(2),
    ]),
  ],
  "abilityText": "If <Sukuna> is on your front line, reduce this card's required energy by [Blue×2] while in your hand. Choose one character with 4000 or more base BP on your opponent's front line and sideline it. Draw two cards.",
  "triggerText": "-",
  "imageUrl": "https://www.unionarena-tcg.com/na/images/cardlist/card/UEX02BT_JJK-3-024.png?v3",
  "rarity": "U",

  numericModifiers: new Map(),
  booleanModifiers: new Set(),

};

export default JJK_3_024;
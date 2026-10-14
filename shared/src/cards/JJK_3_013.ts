import type { Card } from "../card";
import { and, build, continuous, drawThenDiscard, fingerCount, handCostReduction, onFrontLine, onPlay, onlyIf, sukunaCharacters, yourTurn } from "../abilityShortcuts";

export const JJK_3_013: Card = {
  "id": "JJK-3-013",
  "name": "Yuji Itadori",
  "type": "Character",
  "color": "Blue",
  "baseBp": 4000,
  "baseAp": 1,
  "baseEnergyRequired": 5,
  "baseEnergyGeneration": 1,
  abilities: [
    // 1-3 Fingers: Sukuna characters in hand cost 1 less
    build(
      continuous([handCostReduction(1, sukunaCharacters)]),
      yourTurn,
      onFrontLine,
      onlyIf(and(fingerCount(">=", 1), fingerCount("<", 4))),
    ),
    // 4+ Fingers: cost 2 less instead
    build(
      continuous([handCostReduction(2, sukunaCharacters)]),
      yourTurn,
      onFrontLine,
      onlyIf(fingerCount(">=", 4)),
    ),
    onPlay(drawThenDiscard()),
  ],
  "trigger": "active",
  "abilityText": "[During Your Turn] [If on the Front Line] If you have one or more <Sukuna's Finger> cards in your sideline, reduce the required energy of all <Sukuna> cards in your hand by [Blue×1] . If you have four or more <Sukuna's Finger> cards in your sideline, [Blue×2] instead. [When Played] Draw a card, then place one card from your hand into your sideline.",
  "triggerText": "[Active] Choose one character on your field and switch it to active. It gains 3000 BP until the end of the turn.",
  "imageUrl": "https://www.unionarena-tcg.com/na/images/cardlist/card/UEX02BT_JJK-3-013.png?v3",
  "rarity": "R",

  numericModifiers: new Map(),
  booleanModifiers: new Set()
};

export default JJK_3_013;
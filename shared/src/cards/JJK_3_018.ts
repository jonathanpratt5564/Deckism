import type { Card } from "../card";
import {
  build, continuous, opponentTurn, onlyIf, deck15, selfBp, selfKeyword,
  onPlay, mayMill, onTrigger, oppFront, bounce,
} from "../abilityShortcuts";

export const JJK_3_018: Card = {
  "id": "JJK-3-018",
  "name": "Kento Nanami",
  "type": "Character",
  "color": "Blue",
  "baseBp": 3000,
  "baseAp": 1,
  "baseEnergyRequired": 2,
  "baseEnergyGeneration": 1,
  "trigger": "color",
  abilities: [
    build(
      continuous([selfBp(1000), selfKeyword("nullifyImpact")]),
      opponentTurn,
      onlyIf(deck15),
    ),
    onPlay([mayMill(1, [])]),
  ],
  "abilityText": "[During Opponent's Turn] This character gains 1000 BP and [Nullify Impact] (The character battling this character loses [Impact] for the duration of this battle) if you have 15 or less cards in your deck. [When Played] Place up to one card from the top of your deck into your sideline.",
  "triggerText": "[COLOR] Choose one character with 3500 or less BP on your opponent's front line and return it to their hand.",
  "imageUrl": "https://www.unionarena-tcg.com/na/images/cardlist/card/UEX02BT_JJK-3-018.png?v3",
  "rarity": "U",

  numericModifiers: new Map(),
  booleanModifiers: new Set(),

};

export default JJK_3_018;
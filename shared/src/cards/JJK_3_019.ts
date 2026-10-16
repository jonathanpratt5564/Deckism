import type { Card } from "../card";
import {
  raidAbilities, onPlay, whenAttacking, oppFront, cannotAttackUntilNextTurn,
  mayMill, may, drawCards, ifThen, deck15, allBpThisTurn, allOppFront,
} from "../abilityShortcuts";

export const JJK_3_019: Card = {
  "id": "JJK-3-019",
  "name": "Kento Nanami",
  "type": "Character",
  "color": "Blue",
  "baseBp": 4000,
  "baseAp": 1,
  "baseEnergyRequired": 4,
  "baseEnergyGeneration": 1,
  "raid": true,
  "raidTarget": "Kento Nanami",
  abilities: raidAbilities([
    onPlay([
      oppFront(),
      cannotAttackUntilNextTurn,
    ]),
    whenAttacking([
      mayMill(1, []),
      ifThen(deck15, [
        may("Draw a card?", [drawCards(1)], []),
        allBpThisTurn(allOppFront({ types: ["Character"], bp: { min: 1500 } }), -1000),
      ]),
    ]),
  ]),
  "trigger": "raid",
  "abilityText": "[Raid] <Kento Nanami> Switch to active. May move to the front line. [When Played] Choose up to one character on your opponent's front line. It gains \"This character cannot attack\" until the start of your next turn. [When Attacking] Place up to one card from the top of your deck into your sideline. Then, if you have 15 or less cards in your deck, draw up to one card and reduce the BP of all characters with 1500 or more BP on your opponent's front line by 1000 BP until the end of the turn.",
  "triggerText": "[Raid] Add this card to your hand, or if you have the required energy, perform Raid with it.",
  "imageUrl": "https://www.unionarena-tcg.com/na/images/cardlist/card/UEX02BT_JJK-3-019.png?v3",
  "rarity": "SR",

  numericModifiers: new Map(),
  booleanModifiers: new Set(),

};

export default JJK_3_019;

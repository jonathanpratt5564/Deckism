import type { Card } from "../card";
import { build, continuous, deck15, drawCards, ifThen, may, onPlay, onlyIf, selfKeyword, sidelineHas, sidelineToRemoval } from "../abilityShortcuts";

export const JJK_1_053: Card = {
  "id": "JJK-1-053",
  "name": "Kento Nanami",
  "type": "Character",
  "color": "Blue",
  "baseBp": 4000,
  "baseAp": 2,
  "baseEnergyRequired": 4,
  "baseEnergyGeneration": 1,
  abilities: [
    build(
      continuous([selfKeyword("impact", 1)]),
      onlyIf(deck15),
    ),
    onPlay([
      ifThen(sidelineHas(7), [
        may("Place seven cards from your sideline into your removal area?", [sidelineToRemoval(7)], [drawCards(3)]),
      ]),
    ]),
  ],
  "trigger": "color",
  "abilityText": "This character gains [Impact (1)] (When this character attacks and wins a battle, deal 1 damage to your opponent) if you have 15 or less cards in your deck. [When Played] You may place seven cards from your sideline into your removal area. If you do, draw three cards.",
  "triggerText": "[COLOR] Choose one character with 3500 or less BP on your opponent's front line and return it to their hand.",
  "imageUrl": "https://www.unionarena-tcg.com/na/images/cardlist/card/UE03BT_JJK-1-053.png?v3",
  "rarity": "R",

  numericModifiers: new Map(),
  booleanModifiers: new Set()
};

export default JJK_1_053;
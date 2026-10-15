import type { Card } from "../card";
import { raidAbilities, build, continuous, drawThenDiscard, fingerCount, onPlay, onlyIf, selfBp, selfKeyword, yourTurn } from "../abilityShortcuts";

export const JJK_1_105: Card = {
  "id": "JJK-1-105",
  "name": "Sukuna",
  "type": "Character",
  "color": "Blue",
  "baseBp": 4000,
  "baseAp": 1,
  "baseEnergyRequired": 4,
  "baseEnergyGeneration": 1,
  "raid": true,
  "raidTarget": "Yuji Itadori",
  abilities: raidAbilities([
    build(
      continuous([selfBp(1000)]),
      yourTurn,
      onlyIf(fingerCount(">=", 1)),
    ),
    build(
      continuous([selfKeyword("impact", 1)]),
      yourTurn,
      onlyIf(fingerCount(">=", 2)),
    ),
    onPlay(drawThenDiscard(2)),
  ]),
  "trigger": "raid",
  "abilityText": "[Raid] <Yuji Itadori> Switch to active. May move to the front line. [During Your Turn] If one or more copies of <Sukuna's Finger> are in your sideline, this character gains 1000 BP. If two or more copies are in your sideline, this character gains [Impact (1)] (When this character attacks and wins a battle, deal 1 damage to your opponent.) [When Played] Draw two cards, then place one card from your hand into your sideline.",
  "triggerText": "[Raid] Add this card to your hand, or if you have the required energy, perform Raid with it.",
  "imageUrl": "https://www.unionarena-tcg.com/na/images/cardlist/card/UE03ST_JJK-1-105.png?v3",
  "rarity": "SR",

  numericModifiers: new Map(),
  booleanModifiers: new Set()
};

export default JJK_1_105;
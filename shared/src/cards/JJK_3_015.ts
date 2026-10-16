import type { Card } from "../card";
import {
  raidAbilities, continuous, selfKeyword, keywords, onPlay, mode, drawCards, opponentDiscards,
  allBpThisTurn, allOppFront, oppFront, sideline, byFingerTiers,
} from "../abilityShortcuts";

export const JJK_3_015: Card = {
  "id": "JJK-3-015",
  "name": "Sukuna",
  "type": "Character",
  "color": "Blue",
  "baseBp": 5000,
  "baseAp": 1,
  "baseEnergyRequired": 7,
  "baseEnergyGeneration": 1,
  "raid": true,
  "raidTarget": "Yuji Itadori",
  abilities: raidAbilities([
    continuous([selfKeyword("impact", 1)]),
    onPlay([
      {
        do: "modes",
        count: 1,
        countValue: byFingerTiers(1, [{ min: 3, value: 2 }, { min: 4, value: 3 }]),
        modes: [
          mode("Draw a card. Your opponent places a card from their hand into their sideline.", [
            drawCards(1),
            opponentDiscards(1),
          ]),
          mode("Characters with 2500+ BP on your opponent's front line lose 2000 BP", [
            allBpThisTurn(allOppFront({ types: ["Character"], bp: { min: 2500 } }), -2000),
          ]),
          mode("Sideline up to one character with 3500 or less BP on your opponent's front line", [
            oppFront({ bp: { max: 3500 } }),
            sideline,
          ]),
        ],
      },
    ]),
  ]),
  "trigger": "raid",
  "abilityText": "[Raid] <Yuji Itadori> Switch to active. May move to the front line. [Impact (1)] (When this character attacks and wins a battle, deal 1 damage to your opponent.) [When Played] {Choose one} of the abilities listed below. If you have three <Sukuna's Finger> cards in your sideline, {Choose two} instead. If you have four or more <Sukuna's Finger> cards in your sideline, {Choose all} instead. ・Draw a card. Your opponent places one card from their hand into their sideline. ・All characters with 2500 or more BP on your opponent's front line lose 2000 BP until the end of the turn. ・Choose up to one character with 3500 or less BP on your opponent's front line and sideline it.",
  "triggerText": "[Raid] Add this card to your hand, or if you have the required energy, perform Raid with it.",
  "imageUrl": "https://www.unionarena-tcg.com/na/images/cardlist/card/UEX02BT_JJK-3-015.png?v3",
  "rarity": "SR",

  ...keywords({}),
  
};

export default JJK_3_015;

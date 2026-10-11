import type { Card } from "../card";

export const UEX02BT_JJK_3_015: Card = {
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
  "effects": [{"effectId":"impact","timing":"continuous"},{"effectId":"sukunaAbilitySelect","timing":"onPlay"},{"effectId":"sukunaSelectDrawAndOpponentSideline","timing":"onPlay","ability":1},{"effectId":"sukunaSelectMinus2000AllOpposingFrontLine","timing":"onPlay","ability":2},{"effectId":"sukunaSelectSideline3500BP","timing":"onPlay","ability":3}],
  "trigger": "raid",
  "effectText": "[Raid] <Yuji Itadori> Switch to active. May move to the front line. [Impact (1)] (When this character attacks and wins a battle, deal 1 damage to your opponent.) [When Played] {Choose one} of the abilities listed below. If you have three <Sukuna's Finger> cards in your sideline, {Choose two} instead. If you have four or more <Sukuna's Finger> cards in your sideline, {Choose all} instead. ・Draw a card. Your opponent places one card from their hand into their sideline. ・All characters with 2500 or more BP on your opponent's front line lose 2000 BP until the end of the turn. ・Choose up to one character with 3500 or less BP on your opponent's front line and sideline it.",
  "triggerText": "[Raid] Add this card to your hand, or if you have the required energy, perform Raid with it.",
  "imageUrl": "https://www.unionarena-tcg.com/na/images/cardlist/card/UEX02BT_JJK-3-015.png?v3",
  "rarity": "SR",

  numericModifiers: new Map(),
  booleanModifiers: new Set()
};

export default UEX02BT_JJK_3_015;

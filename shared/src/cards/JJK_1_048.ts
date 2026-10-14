import type { Card } from "../card";
import { bounce, build, byFingers, keywords, onFrontLine, onPlay, opponentPicksOwnFront } from "../abilityShortcuts";

export const JJK_1_048: Card = {
  "id": "JJK-1-048",
  "name": "Sukuna",
  "type": "Character",
  "color": "Blue",
  "baseBp": 4000,
  "baseAp": 2,
  "baseEnergyRequired": 6,
  "baseEnergyGeneration": 1,
  abilities: [
    build(
      onPlay([
        opponentPicksOwnFront(byFingers(1, 2, 3), "Return characters on your front line to your hand"),
        bounce,
      ]),
      onFrontLine,
    ),
  ],
  "trigger": "get",
  "abilityText": "[Impact (1)] (When this character attacks and wins a battle, deal 1 damage to your opponent.) [When Played] [If on the Front Line] Your opponent returns {one} character on their front line to their hand. If two to three copies of <Sukuna's Finger> are in your sideline, {two} instead. If four or more copies of <Sukuna's Finger> are in your sideline, {three} instead.",
  "triggerText": "[Get] Add this card to your hand.",
  "imageUrl": "https://www.unionarena-tcg.com/na/images/cardlist/card/UE03BT_JJK-1-048.png?v3",
  "rarity": "SR",

  ...keywords({ impact: 1 }),
};

export default JJK_1_048;
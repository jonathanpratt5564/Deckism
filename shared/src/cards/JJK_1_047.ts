import type { Card } from "../card";
import { raidAbilities, freeze, lookFinger, onPlay, oppFront } from "../abilityShortcuts";

export const JJK_1_047: Card = {
  "id": "JJK-1-047",
  "name": "Sukuna",
  "type": "Character",
  "color": "Blue",
  "baseBp": 4000,
  "baseAp": 1,
  "baseEnergyRequired": 5,
  "baseEnergyGeneration": 1,
  "raid": true,
  "raidTarget": "Yuji Itadori",
  abilities: raidAbilities([
    onPlay([
      oppFront(undefined, 0, 1, "Choose up to one character on your opponent's front line"),
      ...freeze,
      lookFinger(["Sukuna's Finger", "Malevolent Shrine"]),
    ]),
  ]),
  "trigger": "get",
  "abilityText": "[Raid] <Yuji Itadori> Switch to active. May move to the front line. [When Played] Choose up to one character on your opponent's front line and switch it to resting. It will remain set to resting the next time it would be switched to active. Look at the top five cards of your deck. Reveal up to one <Sukuna's Finger> or <Malevolent Shrine> card among them and add it to your hand. Place the remaining cards on the bottom of your deck in any order.",
  "triggerText": "[Get] Add this card to your hand.",
  "imageUrl": "https://www.unionarena-tcg.com/na/images/cardlist/card/UE03BT_JJK-1-047.png?v3",
  "rarity": "R",

  numericModifiers: new Map(),
  booleanModifiers: new Set()
};

export default JJK_1_047;
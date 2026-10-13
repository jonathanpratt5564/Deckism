import { fromHandToDeckBottom, ifDid, lookFinger, onPlay } from "../abilityShortcuts";
import type { Card } from "../card";

export const JJK_1_038: Card = {
  "id": "JJK-1-038",
  "name": "Yuji Itadori",
  "type": "Character",
  "color": "Blue",
  "baseBp": 3000,
  "baseAp": 1,
  "baseEnergyRequired": 2,
  "baseEnergyGeneration": 1,
  abilities: [
    onPlay([
      lookFinger(["Sukuna's Finger"]),
      ifDid([fromHandToDeckBottom(1)]),
    ]),
  ],
  "abilityText": "[When Played] Look at the top five cards of your deck. Reveal up to one <Sukuna's Finger> card among them and add it to your hand. Place the remaining cards on the bottom of your deck in any order. If you added a card to your hand, place one card from your hand on the bottom of your deck.",
  "triggerText": "-",
  "imageUrl": "https://www.unionarena-tcg.com/na/images/cardlist/card/UE03BT_JJK-1-038.png?v3",
  "rarity": "U",

  numericModifiers: new Map(),
  booleanModifiers: new Set()
};

export default JJK_1_038;

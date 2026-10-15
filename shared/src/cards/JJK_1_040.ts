import { raidAbilities, bounce, onPlay, oppFront } from "../abilityShortcuts";
import type { Card } from "../card";

export const JJK_1_040: Card = {
  "id": "JJK-1-040",
  "name": "Yuji Itadori",
  "type": "Character",
  "color": "Blue",
  "baseBp": 4000,
  "baseAp": 1,
  "baseEnergyRequired": 4,
  "baseEnergyGeneration": 1,
  "raid": true,
  "raidTarget": "Yuji Itadori",
  abilities: raidAbilities([
    onPlay([
      oppFront({ bp: { max: 4000 } }, 0, 1, "Choose up to one character with 4000 or less BP on your opponent's front line"),
      bounce,
    ]),
  ]),
  "trigger": "raid",
  "abilityText": "[Raid] <Yuji Itadori> Switch to active. May move to the front line. [When Played] Choose up to one character with 4000 or less BP on your opponent's front line and return it to their hand.",
  "triggerText": "[Raid] Add this card to your hand, or if you have the required energy, perform Raid with it.",
  "imageUrl": "https://www.unionarena-tcg.com/na/images/cardlist/card/UE03BT_JJK-1-040.png?v3",
  "rarity": "SR",

  numericModifiers: new Map(),
  booleanModifiers: new Set()
};

export default JJK_1_040;

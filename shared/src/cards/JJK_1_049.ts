import type { Card } from "../card";
import { build, continuous, cursedToolOrFourEvents, onlyIf, selfBp } from "../abilityShortcuts";

export const JJK_1_049: Card = {
  "id": "JJK-1-049",
  "name": "Maki Zen'in",
  "type": "Character",
  "color": "Blue",
  "baseBp": 3000,
  "baseAp": 1,
  "baseEnergyRequired": 3,
  "baseEnergyGeneration": 2,
  abilities: [
    build(
      continuous([selfBp(1000)]),
      onlyIf(cursedToolOrFourEvents),
    ),
  ],
  "abilityText": "If you have one or more [Cursed Tool] affinity cards or four or more event cards in your sideline, this character gains 1000 BP.",
  "triggerText": "-",
  "imageUrl": "https://www.unionarena-tcg.com/na/images/cardlist/card/UE03BT_JJK-1-049.png?v3",
  "rarity": "U",

  numericModifiers: new Map(),
  booleanModifiers: new Set()
};

export default JJK_1_049;

import type { Card } from "../card";

export const UEPR_JJK_1_049: Card = {
  "id": "JJK-1-049",
  "name": "Maki Zen'in",
  "type": "Character",
  "color": "Blue",
  "baseBp": 3000,
  "baseAp": 1,
  "baseEnergyRequired": 3,
  "baseEnergyGeneration": 1,
  "effects": [{"effectId":"gain1000BPIfToolOrEvent","timing":"continuous"}],
  "effectText": "If you have one or more [Cursed Tool] affinity cards or four or more event cards in your sideline, this character gains 1000 BP.",
  "triggerText": "-",
  "imageUrl": "https://www.unionarena-tcg.com/na/images/cardlist/card/UEPR_JJK-1-049.png?v3",
  "rarity": "U",

  numericModifiers: new Map(),
  booleanModifiers: new Set()
};

export default UEPR_JJK_1_049;

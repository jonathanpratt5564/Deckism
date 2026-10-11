import type { Card } from "../card";

export const UE03ST_JJK_1_108: Card = {
  "id": "JJK-1-108",
  "name": "Tokyo Jujutsu High School",
  "type": "Field",
  "color": "Blue",
  "baseAp": 1,
  "baseEnergyRequired": 3,
  "baseEnergyGeneration": 1,
  "effects": [{"effectId":"playActive","timing":"onPlay"},{"effectId":"jujutsuHighTeamBpOnMain","timing":"main"},{"effectId":"jujutsuHigh","timing":"continuous"}],
  "trigger": "get",
  "effectText": "Play this site set to active onto your field. [Activate: Main] [Switch to Resting] [Once Per Turn] You can only activate this ability if you have used an event card this turn. All characters on your field gain 1000 BP until the end of the turn.",
  "triggerText": "[Get] Add this card to your hand.",
  "imageUrl": "https://www.unionarena-tcg.com/na/images/cardlist/card/UE03ST_JJK-1-108.png?v3",
  "rarity": "U",

  numericModifiers: new Map(),
  booleanModifiers: new Set()
};

export default UE03ST_JJK_1_108;

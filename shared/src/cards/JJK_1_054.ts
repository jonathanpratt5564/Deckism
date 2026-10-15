import type { Card } from "../card";
import { raidAbilities, build, continuous, deck15, mayMill, onlyIf, oppFront, rest, selfBp, selfKeyword, whenSidelined } from "../abilityShortcuts";

export const JJK_1_054: Card = {
  "id": "JJK-1-054",
  "name": "Kento Nanami",
  "type": "Character",
  "color": "Blue",
  "baseBp": 4000,
  "baseAp": 1,
  "baseEnergyRequired": 4,
  "baseEnergyGeneration": 1,
  "raid": true,
  "raidTarget": "Kento Nanami",
  abilities: raidAbilities([
    build(
      continuous([selfBp(1000), selfKeyword("impact", 1), selfKeyword("damage", 2)]),
      onlyIf(deck15),
    ),
    whenSidelined([
      mayMill(2, [
        oppFront(undefined, 0, 1, "Choose up to one character on your opponent's front line"),
        rest,
      ]),
    ]),
  ]),
  "trigger": "raid",
  "abilityText": "[Raid] <Kento Nanami> Switch to active. May move to the front line. This character gains 1000 BP, [Impact (1)] , and [Damage (2)] if you have 15 or less cards in your deck. [When Sidelined] You may place the top two cards of your deck into your sideline. If you do, choose up to one character on your opponent's front line and switch it to resting.",
  "triggerText": "[Raid] Add this card to your hand, or if you have the required energy, perform Raid with it.",
  "imageUrl": "https://www.unionarena-tcg.com/na/images/cardlist/card/UE03BT_JJK-1-054.png?v3",
  "rarity": "SR",

  numericModifiers: new Map(),
  booleanModifiers: new Set()
};

export default JJK_1_054;
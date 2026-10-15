import type { Card } from "../card";
import {
  bpThisTurn,
  build,
  continuous,
  entersActive,
  keywords,
  oppField,
  perFinger,
  selfBp,
  whenAttacking,
  yourTurn,
} from "../abilityShortcuts";

export const JJK_2_007: Card = {
  id: "JJK-2-007",
  name: "Sukuna",
  type: "Character",
  color: "Blue",
  baseBp: 3500,
  baseAp: 2,
  baseEnergyRequired: 4,
  baseEnergyGeneration: 1,
  abilities: [
    entersActive,
    build(continuous([selfBp(500)]), yourTurn),
    whenAttacking([
      // up to 1 character, plus 1 more for each <Sukuna's Finger> in your sideline
      oppField(
        { bp: { min: 1500 } },
        0,
        perFinger(1, 1),
        "Choose characters with 1500 or more BP on your opponent's field",
      ),
      bpThisTurn(-1000),
    ]),
  ],
  trigger: "active",
  abilityText:
    "Play this character set to active onto your field. [Double Block] [During Your Turn] This character gains 500 BP. [When Attacking] Choose up to {one} character with 1500 or more BP on your opponent's field. It loses 1000 BP until the end of the turn. Add {one} character for each <Sukuna's Finger> card in your sideline.",
  triggerText:
    "[Active] Choose one character on your field and switch it to active. It gains 3000 BP until the end of the turn.",
  imageUrl: "https://www.unionarena-tcg.com/na/images/cardlist/card/UEX02BT_JJK-2-007.png?v3",
  rarity: "U",

  ...keywords({ doubleBlock: true }),
};

export default JJK_2_007;

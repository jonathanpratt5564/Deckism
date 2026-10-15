import type { Card } from "../card";
import { build, continuous, selfBp, yourTurn, onlyIf, or } from "../abilityShortcuts";

export const JJK_3_023: Card = {
  id: "JJK-3-023",
  name: "Megumi Fushiguro",
  type: "Character",
  color: "Blue",
  baseBp: 3500,
  baseAp: 1,
  baseEnergyRequired: 3,
  baseEnergyGeneration: 1,
  abilities: [
    build(
      continuous([selfBp(500)]),
      yourTurn,
      onlyIf(
        or(
          {
            condition: "history",
            key: "handToSideline",
            side: "self",
            caused: "self",
            op: ">=",
            n: 1,
          },
          {
            condition: "history",
            key: "deckToSideline",
            side: "self",
            caused: "self",
            op: ">=",
            n: 1,
          },
        ),
      ),
    ),
  ],
  trigger: "draw",
  abilityText:
    "[During Your Turn] If a card from your hand or your deck has been placed into your sideline by one of your abilities this turn, this character gains 500 BP.",
  triggerText: "[Draw] Draw a card.",
  imageUrl: "https://www.unionarena-tcg.com/na/images/cardlist/card/UEX02BT_JJK-3-023.png?v3",
  rarity: "C",

  numericModifiers: new Map(),
  booleanModifiers: new Set(),
};

export default JJK_3_023;

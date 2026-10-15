import type { Card } from "../card";
import {
  apActivate,
  drawCards,
  haveActiveOnArea,
  lifeIs,
  lifeToSideline,
  onPlay,
  or,
  ownField,
  rest,
} from "../abilityShortcuts";

export const JJK_1_063: Card = {
  id: "JJK-1-063",
  name: "Sukuna's Finger",
  type: "Event",
  color: "Blue",
  baseAp: 1,
  baseEnergyRequired: 1,
  playCondition: or(lifeIs(">=", 1), haveActiveOnArea("Yuji Itadori")),
  abilities: [
    onPlay([
      {
        do: "modes",
        count: 1,
        modes: [
          {
            label: "Place 1 card from your life into your sideline",
            condition: lifeIs(">=", 1),
            steps: [lifeToSideline(1)],
          },
          {
            label: "Switch 1 active Yuji Itadori on your field to resting",
            condition: haveActiveOnArea("Yuji Itadori"),
            steps: [
              ownField(
                { names: ["Yuji Itadori"], state: "active" },
                1,
                1,
                "Choose an active Yuji Itadori",
              ),
              rest,
            ],
          },
        ],
      },
      drawCards(1),
      apActivate(1),
    ]),
  ],
  trigger: "draw",
  abilityText:
    "You cannot use this card unless you place one card from your life into your sideline or switch one active <Yuji Itadori> card on your field to resting. Draw a card. Choose up to one of your AP cards and switch it to active.",
  triggerText: "[Draw] Draw a card.",
  imageUrl: "https://www.unionarena-tcg.com/na/images/cardlist/card/UE03BT_JJK-1-063.png?v3",
  rarity: "C",

  numericModifiers: new Map(),
  booleanModifiers: new Set(),
};

export default JJK_1_063;

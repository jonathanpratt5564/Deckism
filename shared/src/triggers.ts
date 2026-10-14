import type { CardTrigger } from "./card";
import type { Ability } from "./abilityTypes";
import {
    SELF, act, activate, bounce, bpThisTurn, deckToLife, drawCards, ifDid, ifThen, may,
    meetsEnergy, onTrigger, oppFront, ownField, selfOnFrontLine, sideline, bounceSelf,
    lifeIs
} from "./abilityShortcuts";

// I am going to keep this partial because color will eventually be implmented differently by IP
// onTrigger is a helper function for creating triggers 
// 
export const SHARED_TRIGGERS: Partial<Record<CardTrigger, Ability>> = {
    get: onTrigger([bounceSelf]), // Add to owner's hand

    draw: onTrigger([drawCards(1)]), // Draw for owner

    active: onTrigger([
        ownField({ other: true }, 1, 1, "Choose a character"), // a selected character from own field, other means that it can't be the card being handled (edge case ig), min 1, max 1
        activate,                                              // activates selected
        bpThisTurn(3000),                                      // gives 3000 bp to selected for this turn
    ]),

    color: onTrigger([
        oppFront({ types: ["Character"], bp: { max: 3500 } }, 1, 1, "Choose a character with 3500 or less BP on your opponent's front line"), // a selected character from opponent's front line with 3500 or less BP
        bounce,                                                                                                                               // bounce selected (make sure correct owner)
    ]),

    special: onTrigger([
        oppFront({ types: ["Character"] }, 1, 1, "Choose a character on your opponent's front line"), // a selected character from opponent's front line
        sideline,                                                                                     // sideline selected
    ]),

    final: onTrigger([ifThen(lifeIs("==", 0), [deckToLife(1)])]), // takes top card of deck and sends to life

    raid: onTrigger([
        ifThen(meetsEnergy, [
            ownField({ raidTargetOfSource: true, other: true }, 0, 1, "Raid onto a character? (skip to add this card to your hand)"), // if meets energy give option to raid onto a card that is a target
        ]),
        ifDid( // if did, raid and may move to front, else: bounce
            [
                act(SELF, { action: "raidOnto" }),
                ifThen(selfOnFrontLine, [], [
                    may("Move to the front line?", [], [act(SELF, { action: "toFrontLine" })]), // if on front line: nothing, else: may move to front
                ]),
            ],
            [bounceSelf], // else: bounceSelf
        ),
    ]),
};
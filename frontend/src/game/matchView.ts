import { cardsById } from "../../../shared/src/cards/index";


export interface SlotView {
    instanceId: string;
    cardId: string;
    bp: number;
    gen: number;
    active: boolean;       
}


export interface ApCard {
    faceUp: boolean;
    active: boolean;
}

export interface SideView {
    name: string;
    handCount: number;
    hand: SlotView[];      
    deckCount: number;
    lifeCount: number;
    frontLine: SlotView[];
    energyLine: SlotView[];
    energyActive: number;
    energyTotal: number;
    ap: ApCard[];          
}

export interface MatchView {
    engineState?: import("../../../shared/src/gameTypes").GameState;
    turn: number;
    phase: string;          
    yourTurn: boolean;
    matchType: string;
    sidelines: number;
    discards: number;
    log: string[];
    abilitiesUsed: string[]; 
    you: SideView;
    opponent: SideView;
}


export type MatchPrompt = Omit<import("../../../shared/src/effectTypes").EffectResolution, "sourceInstanceId" | "abilityIndex" | "status" | "message"> & { status: "requiresTarget" | "requiresChoice"; message: string };
export type MatchChoice = import("../../../shared/src/effectTypes").EffectChoice;


function slots(prefix: string, cardIds: string[]): SlotView[] {
    return cardIds.map((cardId, i) => ({
        instanceId: `${prefix}-${i}`,
        cardId,
        bp: cardsById[cardId]?.baseBp ?? 0,
        gen: cardsById[cardId]?.baseEnergyGeneration ?? 0,
        active: true,
    }));
}

export function placeholderMatch(): MatchView {
    return {
        turn: 3,
        phase: "mainFirstPlayer",
        yourTurn: true,
        matchType: "Practice match",
        sidelines: 2,
        discards: 3,
        abilitiesUsed: [],
        log: [
            "Turn 1 - You played JJK-1-036 (Kiyotaka Ijichi) to the energy line.",
            "Turn 2 - Opponent played JJK-1-038 (Yuji Itadori) to the front line.",
            "Turn 2 - Opponent attacked with JJK-1-038 (Yuji Itadori). You took 1 damage.",
        ],
        opponent: {
            name: "Opponent",
            handCount: 4,
            hand: [],
            deckCount: 41,
            lifeCount: 5,
            frontLine: slots("op-fl", ["JJK-1-038", "JJK-1-040", "JJK-1-041"]),
            energyLine: slots("op-el", ["JJK-1-036", "JJK-1-037", "JJK-1-036"]),
            energyActive: 3, energyTotal: 3,
            ap: [
                { faceUp: true, active: true },
                { faceUp: true, active: true },
                { faceUp: false, active: false },
            ],
        },
        you: {
            name: "You",
            handCount: 5,
            hand: slots("you-h", ["JJK-1-037", "JJK-1-038", "JJK-1-039", "JJK-1-040", "JJK-1-041"]),
            deckCount: 30,
            lifeCount: 5,
            frontLine: slots("you-fl", ["JJK-1-035", "JJK-1-041", "JJK-1-039"]),
            energyLine: slots("you-el", ["JJK-1-036", "JJK-1-037", "JJK-1-036"]),
            energyActive: 3, energyTotal: 3,
            ap: [
                { faceUp: true, active: true },
                { faceUp: true, active: true },
                { faceUp: true, active: false },
            ],
        },
    };
}
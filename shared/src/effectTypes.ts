// Serializable ability progress. Store IDs and data, never callbacks, across match requests.
import type { Ability, CardAction, Step } from "./abilityTypes";

export type PlayerId = "player1" | "player2";
export interface LifeReveal {
    id: number;
    cardId: string;
}
export interface EffectChoice {
    targetInstanceIds?: string[];
    option?: string;
    options?: string[];
    topInstanceIds?: string[];
    bottomInstanceIds?: string[];
}
export interface EffectResolution {
    sourceInstanceId: string;
    abilityIndex: number;
    timing?: Ability["timing"];
    status: "resolved" | "requiresTarget" | "requiresChoice" | "invalidChoice";
    message?: string;
    targetInstanceIds?: string[];
    minimumTargets?: number;
    maximumTargets?: number;
    optional?: boolean;
    choices?: { id: string; label: string }[];
    selectionRules?: {
        groups?: readonly (readonly string[])[];
        sameBp?: Record<string, number>;
        distinctNames?: boolean;
        equalCharactersAndEvents?: boolean;
        allOrNone?: boolean;
    };
    choiceCards?: { instanceId: string; cardId: string }[];
    publicReveal?: boolean;
    revealedCards?: { instanceId: string; cardId: string }[];
    choiceController?: PlayerId;
    arrange?: boolean;
    bottomOnly?: boolean;
    topOnly?: boolean;
}
export interface AbilityExecution {
    revealedBp?: number;
    recoveredBy?: string;
    removeAfterUse?: boolean;
    playingFrom?: "deck" | "sideline";
    sourceInstanceId: string;
    controllerId: PlayerId;
    abilityIndex: number;
    ability: Ability;
    steps: Step[];
    selected: string[];
    saved: Record<string, string[]>;
    did: boolean;
    costRemaining?: number;
    lookIds?: string[];
    deployLines?: ("frontLine" | "energyLine")[];
    pendingLookPick?: string;
    rememberedBp?:number;
    lookPicked?: boolean;
    millFinished?: boolean;
    cleanupTrigger?: boolean;
    orderGroup?: number;
    orderReady?: boolean;
    costsPaid?: boolean;
    sidelineReplacement?: { targetId: string; replacementId: string };
    leaveFieldReplacement?: { targetId: string; replacementId: string };
    pauseAfterStep?: boolean;
    drewFaceDown?: boolean;
    lastPlayedFromHand?: boolean;
    koenmaUpgraded?: boolean;
}
export interface TimedEffect {
    targetId: string;
    controllerId: PlayerId;
    action: CardAction;
    opponentTurnOnly?: boolean;
    expiresTurn?: number;
    expiresAtStartOf?: PlayerId;
    endOfMain?: boolean;
    endOfPhaseStart?: boolean;
    endOfBattle?: boolean;
}
export interface EffectRuntime {
    lifeReveals?: LifeReveal[];
    allModes?:Partial<Record<PlayerId,{turn:number;next:boolean}>>;
    deployedTurn?:Partial<Record<PlayerId,number>>;
    queue: AbilityExecution[];
    pending?: EffectResolution;
    used: string[];
    purpleEvents?: Partial<Record<PlayerId, number>>;
    playedNames?:{turn:number;side:PlayerId;names:string[]}[];
    marks?:{source:string;target?:string;side:PlayerId;turn:number}[];
    history: {
        instanceId?:string;
        names?:string[];
        battle?: boolean;
        key: "handToSideline" | "sidelineToHand" | "deckToSideline" | "fieldToSideline" | "areaToHand";
        fromZone?: "frontLine" | "energyLine";
        cardColor?: import("./card").CardColor | null;
        cardTraits?: string[];
        phase?: string;
        side: PlayerId;
        caused: PlayerId;
        turn: number;
    }[];
    extraDraws?: { side: PlayerId; turn: number; count: number }[];
    activatedTriggers?: { side: PlayerId; turn: number }[];
    paidApDuringAttackPhase?: { side: PlayerId; turn: number }[];
    nextCardApDiscounts?: { side: PlayerId; turn: number; n: number; baseAp?: number; filter?: import("./abilityTypes").CardFilter }[];
    restrictedMoves?: { playerId: PlayerId; turn: number; direction: "toFront" }[];
    attackRestrictions?: { playerId: PlayerId; turn: number; names: string[] }[];
    handLock?: Partial<Record<PlayerId, number>>;
    nextNonGojoDiscount?: Partial<Record<PlayerId, number>>;
    revealBoost?: Partial<Record<PlayerId, { turn: number; n: number }>>;
    playedFromDeck?: Partial<Record<PlayerId, number>>;
    playedFromSideline?: Partial<Record<PlayerId, number>>;
    attackedNames?: { side: PlayerId; turn: number; names: string[] }[];
    nextEnergy?: { side: PlayerId; turn: number; name?: string; filter?: import("./abilityTypes").CardFilter; n: number }[];
    playedCardMeta?: { side: PlayerId; turn: number; type: import("./card").CardType; trigger?: import("./card").CardTrigger; baseAp: number }[];
    raidedCards?: { side: PlayerId; turn: number; names: string[]; color: import("./card").CardColor | null }[];
    discardedSources?: { side: PlayerId; turn: number; type: import("./card").CardType; names: string[] }[];
    nextBpRangeBoost?: Partial<Record<PlayerId, { turn: number; n: number }>>;
    lastLifeNoTriggerSidelined?: string;
    attackPhaseEndSteps?: { controllerId: PlayerId; turn: number; sourceId: string; steps: Step[] }[];
    paidCharacters?: { turn: number; side: PlayerId; id: string }[];
    forcedPairs?: { turn: number; attacker: string; blocker: string }[];
    nextKenDiscount?: Partial<Record<PlayerId, number>>;
    nextSpecifiedSlotDiscount?: Partial<Record<PlayerId, number>>;
    riskyDiceRedirect?: Partial<Record<PlayerId, number>>;
    suppressOpponentBlockEffectsTurn?: number;
    watchedSidelined?: {
        sourceInstanceId: string;
        controllerId: PlayerId;
        targetIds: string[];
        steps: Step[];
        expiresTurn: number;
    }[];
    watchedPlays?: {
        controllerId: PlayerId;
        filter: import("./abilityTypes").CardFilter;
        steps: Step[];
        turn: number;
    }[];
    usedHandTraits?: { side: PlayerId; turn: number; traits: string[] }[];
    playedEvents: { side: PlayerId; turn: number; name?: string }[];
    timed: TimedEffect[];
    nextId: number;
    ordering?: number;
    advanceAfterEffects?: boolean;
    combat?: {
        attackerId: string;
        controllerId: PlayerId;
        defenderId: PlayerId;
        stage: "effects" | "block" | "battle" | "sidelineReplacement" | "energyLineReplacement" | "damage";
        blockerId?: string;
        damageRemaining: number;
        snipeTargetId?: string;
        replacementTargetId?: string;
        replacementId?: string;
    };
}

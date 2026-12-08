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
    choiceCards?: { instanceId: string; cardId: string }[];
    choiceController?: PlayerId;
    arrange?: boolean;
    bottomOnly?: boolean;
}
export interface AbilityExecution {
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
    lookPicked?: boolean;
    cleanupTrigger?: boolean;
    orderGroup?: number;
    orderReady?: boolean;
    costsPaid?: boolean;
}
export interface TimedEffect {
    targetId: string;
    controllerId: PlayerId;
    action: CardAction;
    expiresTurn?: number;
    expiresAtStartOf?: PlayerId;
    endOfMain?: boolean;
}
export interface EffectRuntime {
    lifeReveals?: LifeReveal[];
    queue: AbilityExecution[];
    pending?: EffectResolution;
    used: string[];
    history: {
        key: "handToSideline" | "deckToSideline";
        side: PlayerId;
        caused: PlayerId;
        turn: number;
    }[];
    playedEvents: { side: PlayerId; turn: number }[];
    timed: TimedEffect[];
    nextId: number;
    ordering?: number;
    advanceAfterEffects?: boolean;
    combat?: {
        attackerId: string;
        controllerId: PlayerId;
        defenderId: PlayerId;
        stage: "effects" | "block" | "damage";
        damageRemaining: number;
        snipeTargetId?: string;
    };
}

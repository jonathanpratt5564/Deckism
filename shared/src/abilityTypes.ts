import type { CardColor, CardType } from "./card";


export type Side = "self" | "opponent"; // - both

// "area" = Front Line + Energy Line.
export type ZoneName = "frontLine" | "area" | "sideline"; // - energy, hand

export type Compare = "<=" | ">=" | "==" | "<"; // - >

/** A number, or a number chosen at resolution time. */
export type Value =
    | number
    | { if: Condition; then: Value; else: Value }
    | { count: CountSpec; times: number; plus?: number };

export interface CountSpec {
    side: Side;
    zones: ZoneName[];
    filter?: CardFilter;
}

export interface Range {
    min?: Value;
    max?: Value;
}

export interface CardFilter {
    types?: CardType[];
    colors?: (CardColor | "Rainbow")[];
    names?: string[]; // any of these names
    traits?: string[]; // any of these traits
    bp?: Range;
    originalBp?: Range;
    energy?: Range; // required energy
    state?: "active" | "rested";
    other?: boolean; // excludes the source card
    notTriggers?: string[]; // none of these life trigger kinds
    onLine?: "frontLine" | "energyLine";
    raidTargetOfSource?: boolean;
}

export type KeywordName = "impact" | "damage" | "snipe" | "nullifyImpact" | "doubleBlock"; // - step, double attack

export type Duration = "turn" | "untilNextTurn"; // - permanent

export type TargetRef =
    | { ref: "self" }
    | { ref: "saved"; key: string }
    | { ref: "selected" } // cards picked by the most recent select step
    | { ref: "all"; side: Side; zones: ZoneName[]; filter?: CardFilter };

export type CardAction =
    | { action: "sideline" } // to Outside Area ("sideline"), fires [whenSidelined]
    | { action: "rest" }
    | { action: "activate"}
    | { action: "toHand" }
    | { action: "toDeckBottom" }
    | { action: "toLife" }
    | { action: "bp"; n: Value; duration: Duration }
    | { action: "keyword"; k: KeywordName; v: number | boolean; duration: Duration; add?: boolean } // add: "[Impact +1]"
    | { action: "energyGen"; n: number; duration?: Duration }
    | { action: "sidelineAtEndOfMain" }
    | { action: "grant"; mods: ContinuousMod[]; duration: Duration } // quoted ability text granted to the card
    | { action: "stayStuck" } // it remains rested the next time it would become active
    | { action: "swapChosenPair" } // the two chosen characters (one on each line) switch positions
    | { action: "raidOnto" }
    | { action: "toFrontLine"};

export type Step =
    | { do: "onPlay" } // resolve entry abilities after the raid movement choice
    | { do: "if"; cond: Condition; then: Step[]; else?: Step[] }
    | { do: "may"; prompt: string; cost?: Step[]; then: Step[] }
    | { do: "modes"; count: number; countValue?: Value; modes: { label: string; steps: Step[]; condition?: Condition }[] }
    | { do: "draw"; n: Value }
    | { do: "fromHand"; min: Value; max: Value; to: "sideline" | "deckBottom" | "removal"; prompt?: string; side?: Side; exact?: boolean }
    | { do: "select"; side: Side; zones: ZoneName[]; filter?: CardFilter; min: Value; max: Value; prompt: string; chooser?: "opponent"; saveAs?: string; groups?: CardFilter[] }
    | { do: "act"; target: TargetRef; action: CardAction }
    | { do: "look"; n: Value; pick?: { filter?: CardFilter; max: Value; min?: number; to: "hand" }; rest: "arrange" | "sideline" }
    | { do: "mill"; n: Value } // top of deck to sideline
    | { do: "deckToLife"; n: Value }
    | { do: "lifeToSideline"; n: Value }
    | { do: "apActivate"; n: Value }
    | { do: "recover"; from: "sideline"; filter?: CardFilter; min: Value; max: Value; to: "hand" | "removal"; prompt: string; exact?: boolean }
    | { do: "topOrBottom"; chooser?: "opponent" } // the selected card goes on top or bottom of its owner's deck
    | { do: "tieredSteps"; value: Value; tiers: { min: number; steps: Step[] }[] }; // activate every tier whose min is reached

export type Condition =
    | { condition: "count"; spec: CountSpec; op: Compare; n: Value }
    | { condition: "life"; side: Side; op: Compare; n: Value }
    | { condition: "deck"; side: Side; op: Compare; n: Value }
    | { condition: "selfIn"; zone: "frontLine" }
    | { condition: "selfState"; state: "active" | "rested" }
    | { condition: "history"; key: HistoryKey; side: Side; caused: Side; op: Compare; n: number } // things that happened this turn
    | { condition: "did" } // the most recent optional step happened / selected something
    | { condition: "playedEventThisTurn" }
    | { condition: "sentToSidelineThisTurn" }
    | { condition: "and"; all: Condition[] }
    | { condition: "or"; any: Condition[] }
    | { condition: "meetsEnergy" };

export type ContinuousMod =
    | { mod: "bp"; target: TargetRef; n: Value }
    | { mod: "keyword"; target: TargetRef; k: KeywordName; v: number | boolean }
    | { mod: "energyGen"; n: Value } // this card generates more energy
    | { mod: "costReduction"; n: Value } // required energy while in hand
    | { mod: "handCostReduction"; n: number; filter?: CardFilter } // matching cards in your hand need less energy
    | { mod: "playsActive" } // "Play this ... set to active."
    | { mod: "cannotAttack" };

export type AbilityTiming = "onPlay" | "whenAttacking" | "whenSidelined" | "main" | "trigger";

export type HistoryKey = "handToSideline" | "deckToSideline";

export type Cost =
    | { cost: "restSelf" }
    | { cost: "sidelineSelf" };

export interface Ability {
    requiresRaid?: boolean;      // only abilities explicitly gated by a successful raid
    timing?: AbilityTiming;     // omit for continuous
    zone?: "hand";              // "while in hand"
    turn?: "self" | "opponent"; // [During Your / Opponent's Turn]
    oncePerTurn?: boolean;      // [Once Per Turn]
    costs?: Cost[];             // BEFORE effect
    condition?: Condition;      // an "If..." that gates  the WHOLE ability
    steps?: Step[];             // trigger / main: what happens, in order
    mods?: ContinuousMod[];     // continuous: what is always true
}

export type SupportLevel = "vanilla" | "full";

export interface CompiledCardText {
    abilities: Ability[];
    keywords: Partial<Record<KeywordName, number | boolean>>;
    raidTarget?: string;
    aliases: string[];
    playCondition?: Condition; // "This card can only be used if ..."
    support: SupportLevel;
    unsupported: string[];
}

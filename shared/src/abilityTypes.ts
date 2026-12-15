import type { CardColor, CardTrigger, CardType } from "./card";


export type Side = "self" | "opponent"; // - both

// "area" = Front Line + Energy Line.
export type ZoneName = "frontLine" | "area" | "sideline" | "removal" | "hand" | "energyLine" | "ap" | "life" | "deck";

export type Compare = "<=" | ">=" | "==" | "<"; // - >

/** A number, or a number chosen at resolution time. */
export type Value =
    | number
    | {rememberedBp:true}
    | {eventsUsed:true; times:number}
    | { sidelineGroupsOfFive: true; plus: number }
    | { availableEnergy: true }
    | { revealedBp: true }
    | { maxBp: CountSpec }
    | { halfSourceBp: true }
    | { sidelinedThisTurn: true; times: number; plus?: number }
    | { savedCardEnergy: string; times: number }
    | { if: Condition; then: Value; else: Value }
    | { sum: Value[] }
    | { count: CountSpec; times: number; plus?: number };

export interface CountSpec {
    distinctEnergy?: boolean;
    distinctNames?: boolean;
    saved?: string;
    sourceStack?: boolean;
    includeFaceDownUnder?: boolean;
    side: Side;
    zones: ZoneName[];
    filter?: CardFilter;
}

export interface Range {
    min?: Value;
    max?: Value;
}

export interface CardFilter {
    excludeNames?: string[];
    sameLine?: boolean;
    generation?: Range;
    matchesDiscard?: boolean;
    attacking?: boolean;
    anyOf?: CardFilter[];
    types?: CardType[];
    colors?: (CardColor | "Rainbow")[];
    names?: string[]; // any of these names
    nameIncludes?: string[];
    nameAll?: string[];
    traits?: string[]; // any of these traits
    formerRaidBase?: boolean;
    frozen?: boolean;
    belowBase?: boolean;
    hasTraits?: boolean;
    noTraits?: boolean;
    excludeTraits?: string[];
    notOnField?: boolean;
    isRaided?: boolean;
    bp?: Range;
    hasFaceDown?:boolean;
    canMoveToFront?:boolean;
    canSwapWithSource?: boolean;
    noFaceDown?: boolean;
    restedByAbility?: boolean;
    raid?: boolean;
    ap?: Range;
    originalBp?: Range;
    energy?: Range; // required energy
    state?: "active" | "rested";
    other?: boolean; // excludes the source card
    notTriggers?: string[]; // none of these life trigger kinds
    triggers?: CardTrigger[];
    onLine?: "frontLine" | "energyLine";
    raidBaseForSaved?: string;
    sameNameAsSaved?: string;
    differentNameFromSaved?: string;
    raidTargetOfSource?: boolean;
    faceUp?: boolean;
    notAttackedThisTurn?: boolean;
    meetsEnergy?: boolean;
    noTrigger?: boolean;
    hasTrigger?: boolean;
    lastLifeSidelined?: boolean;
    matchesDiscardBaseBp?: boolean;
    lessThanHighestOtherBp?: boolean;
    hasMainAbility?: boolean;
    chosenByNichirinThisTurn?: boolean;
    notChosenByNichirinThisTurn?: boolean;
    inSaved?: string;
    sidelinedByOwnAbility?: boolean;
    playedThisTurn?: boolean;
}

export type KeywordName = "cannotBeBlockedBy4500"|"cannotBeBlockedBy3500"|"cannotBeSniped"|"cannotBeChosenByNonRaidCharacter"|"bounceSpecialTriggerOnSideline"|"cannotBlockBelow3500"|"suppressNullifyImpact"|"suppressDrawTriggers"|"cannotBeBlockedByEnergy4"|"removeBattleLoser"|"resistRestAndBounce"|"discardToUncover"|"universalRaidBase"| "cannotBounce" | "targetTaxCharacter" | "cannotBlock" | "discardInsteadOfSideline" | "targetAPAllCards" | "targetTaxEvent" | "targetTaxCharOrEvent" | "abilityProtected" | "mustBlockEach" | "untargetable" | "storeOnWin" | "returnInstead" | "protectRem" | "cannotMove" | "handRevealBoost" | "snipeBelow2500" | "snipeBelow4000" | "impact" | "damage" | "snipe" | "nullifyImpact" | "doubleBlock" | "step" | "doubleAttack" | "mustBlock" | "winReactivates" | "secondImpact" | "targetTax" | "targetAP" | "resistStrong" | "forcedBlocker" | "frontEnergy" | "attackFromEnergy" | "moveLoserToEnergy" | "cannotBeChosenByCharacter" | "cannotBeChosenByEvent" | "cannotBeChosenByTrigger" | "cannotBeBlockedBy2000" | "cannotBeBlockedBy3000" | "cannotBeBlockedBy4000" | "cannotBeBlockedBy5000" | "cannotBlockFirstAttack" | "cannotBlockImpact" | "cannotBeBlockedByRaid" | "cannotBlockBelowBase" | "bpReductionImmune" | "sideliningImmune" | "cannotBeSidelinedByCharacter" | "suppressActiveTriggers";

export type Duration = "turn" | "battle" | "untilNextTurn" | "opponentNextTurn"; // - permanent

export type TargetRef =
    | { ref: "self" }
    | { ref: "saved"; key: string }
    | { ref: "savedKeys"; keys: string[] }
    | { ref: "selected" } // cards picked by the most recent select step
    | { ref: "all"; side: Side; zones: ZoneName[]; filter?: CardFilter };

export type CardAction =
    | {action:"holdThroughAttack"|"holdWhileFront"|"uncoverRaid"|"uncoverRaidToHand"}
    | {action:"loseBaseAbilities" | "stripStack" | "becomeRaidBase"}
    | { action: "sideline" } // to Outside Area ("sideline"), fires [whenSidelined]
    | { action: "rest" }
    | { action: "activate"}
    | { action: "bounceAtBattleEnd" }
    | { action: "toRemoval" | "lockReady" | "copyMains" }
    | { action: "toHand" }
    | { action: "toDeckBottom" | "toDeckTop" }
    | { action: "toLife" }
    | { action: "bp"; n: Value; duration: Duration }
    | { action: "keyword"; k: KeywordName; v: number | boolean; duration: Duration; add?: boolean } // add: "[Impact +1]"
    | { action: "energyGen"; n: number; duration?: Duration }
    | { action: "sidelineAtEndOfMain" | "sidelineAtEndOfPhase" }
    | { action: "grant"; mods: ContinuousMod[]; duration: Duration } // quoted ability text granted to the card
    | { action: "grantAbility"; ability: Ability }
    | { action: "suppressTurnAbilities" }
    | { action: "stayStuck" } // it remains rested the next time it would become active
    | { action: "swapChosenPair" } // the two chosen characters (one on each line) switch positions
    | { action: "raidOnto"; suppressEntry?:boolean }
    | { action: "attachSource"; allowMultiple?: boolean }
    | { action: "attachFaceDownToTarget" | "waiveAP" | "swapLine" | "copyPaidMain" }
    | { action: "playRested"; active?: boolean; suppressEntry?: boolean; line: "frontLine" | "energyLine" }
    | { action: "playActiveToFront" }
    | { action: "toFrontLine" }
    | { action: "faceUp" | "allowRaid" };

export type Step =
    | {do:"rememberBp"|"markNextTurn"|"judgeOpponentTop"|"checkSquadTop"|"resolveMark"}
    | {do:"declareEnergy";n:1|2;onMatch?:Step[]}
    | {do:"splitLook";n:number}
    | {do:"replaceRaidExit";id:string;side:"player1"|"player2";zone:"sideline"|"hand"|"removal"|"deck"|"life";position:"top"|"bottom"}
    | {do:"enableAllModes"; next:boolean}
    | {do:"atOpponentAttackEnd"; effect:"return"|"uncover"}
    | {do:"optionalMill"; max:number}
    | {do:"selectEitherCharacter"|"repeatEntry"|"opponentDeploy"|"uncoverTop"}
    | {do:"discardReplacement"; id:string;side:"player1"|"player2"}
    | {do:"orderRemainder"; ids:string[]}
    | { do: "supportModes"; modes: { label: string; steps: Step[] }[] }
    | { do: "playRecovered"; line: "field" | "energyLine" }
    | { do: "useElixir" | "storeTopUnderSelected" | "storeFromHand" }
    | { do: "deployFromZones"; clearFullLine?:boolean; zones: ("hand" | "sideline")[]; filter: CardFilter; max: number; active: boolean }
    | { do: "deployChosen"; clearFullLine?:boolean; id: string; active: boolean }
    | { do:"replacePower"; id:string; side: "player1"|"player2" }
    | { do:"reviveAndAttach" | "purpleEvents" }
    | { do: "spendFieldUnder"; allowShort?:boolean; host?: CardFilter; selfOnly?: boolean; n: number; optional?: boolean }
    | { do: "levelRaid"; energy: number }
    | { do: "auctionSettle" | "revealUnder" | "auctionUnder" | "cashUnder" | "spendUnder" | "pairBlocker" | "recoverDiscard" | "replaySelected" }
    | { do: "millForIai"; blocking: boolean }
    | { do: "useFreeEvent"; id: string }
    | { do: "revealToBottom"; min: number }
    | { do: "revealSelf" | "boostHandReveal" }
    | { do: "discountNextEnergy"; name?: string; filter?: CardFilter; n: number }
    | { do: "revealAndPlay"; names: string[] }
    | { do: "onPlay" } // resolve entry abilities after the raid movement choice
    | { do: "if"; cond: Condition; then: Step[]; else?: Step[] }
    | { do: "may"; prompt: string; cost?: Step[]; then: Step[] }
    | { do: "modes"; allowAll?:boolean; count: number; countValue?: Value; chooser?: "opponent"; modes: { label: string; steps: Step[]; onceKey?:string; condition?: Condition }[] }
    | { do: "draw"; n: Value; side?: Side; extraDraw?: boolean; matchOpponentHand?: boolean }
    | { do: "revealHand"; side?: Side }
    | { do: "fromHand"; min: Value; max: Value; to: "sideline" | "deckTop" | "deckBottom" | "removal"; prompt?: string; side?: Side; exact?: boolean; filter?: CardFilter; saveAs?: string }
    | { do: "select"; sameBp?:boolean; side: Side; zones: ZoneName[]; filter?: CardFilter; min: Value; max: Value; prompt: string; chooser?: "opponent"; saveAs?: string; distinctNames?: boolean; allOrNone?: boolean; groups?: CardFilter[] }
    | { do: "act"; target: TargetRef; action: CardAction }
    | { do: "look"; publicReveal?:boolean; n: Value; millFirst?: boolean; saveAs?: string; pick?: { filter?: CardFilter; max: Value; min?: number; distinctNames?: boolean; underSaved?: string; to: "hand" | "sideline" | "topOrSideline" | "under" | "keepTop" }; rest: "arrange" | "either" | "sideline" | "keep" | "top" }
    | { do: "activateTrigger"; target: TargetRef; trigger?: CardTrigger; excludeTriggers?: CardTrigger[] }
    | { do: "turnUpTop" }
    | { do: "turnUpLife"; side?: Side; chooser?: Side; includeFaceUp?: boolean; min: number; max: number }
    | { do: "removeRaidBaseFromSource" }
    | { do: "returnRaidBaseToHand"; bottom?: boolean }
    | { do: "copyRaidBaseAbilities" }
    | { do: "playFromDeck"; choosePlacement?:boolean; n: number; filter: CardFilter; min: number; max: number; line: "frontLine" | "energyLine" | "field"; active?: boolean; rest: "bottom" | "top" }
    | { do: "playFromSideline"; clearFullLine?:boolean; raidOnly?: boolean; chooseLine?: boolean; optionalRaid?: boolean; filter: CardFilter; min: number; max: number; line: "frontLine" | "energyLine" | "field"; active?: boolean; allowRaid?: boolean }
    | { do: "playFromHand"; clearFullLine?:boolean; suppressEntry?:boolean; chooseLine?: boolean; filter: CardFilter; min: number; max: number; line: "frontLine" | "energyLine" | "field"; active?: boolean; allowRaid?: boolean; excludeSourceAsRaidTarget?: boolean; saveAs?: string; returnToHandAtAttackPhaseEnd?: boolean }
    | { do: "damage"; n: Value; side?: Side }
    | { do: "discountNextCardAp"; n: number; baseAp?: number; filter?: CardFilter }
    | { do: "restrictOpponentMoveToFront" }
    | { do: "restrictAttacksExcept"; names: string[] }
    | { do: "attachTopFaceDown" }
    | { do: "attachSavedFaceDown"; cardKey: string; targetKey: string }
    | { do: "attachSelectedFaceDown"; key: string }
    | { do: "switchLines" }
    | { do: "releaseStack"; min: number; max: number; prompt: string; rest?: "sideline" | "keep" }
    | { do: "playRaidBase"; bottom?:boolean; line: "field"; active: boolean; cannotAttack?: boolean; sidelineIfActiveAtAttackPhaseEnd?: boolean }
    | { do: "activateSelectedOnPlay" }
    | { do: "removeRaidBase" }
    | { do: "discountSpecifiedSlot" | "redirectRiskyDice" | "suppressOpponentBlockEffects" }
    | { do: "watchSidelined"; targetKey: string; steps: Step[] }
    | { do: "watchPlay"; filter: CardFilter; steps: Step[] }
    | { do: "raidBaseToLife" }
    | { do: "moveSaved"; key: string; to: "hand" | "sideline" | "removal" | "deckTop" | "deckBottom"; onlyFromZone?: "hand" | "sideline" | "removal" | "deck" }
    | { do: "topOrBottomSaved"; key: string; chooser?: "opponent"; turnUpIfTop?: boolean }
    | { do: "mill"; n: Value } // top of deck to sideline
    | { do: "deckToLife"; n: Value }
    | { do: "lifeToHand"; n: Value }
    | { do: "lifeToSideline"; n: Value }
    | { do: "chooseSwap"; front: CardFilter; energy: CardFilter; frontPrompt: string; energyPrompt: string }
    | { do: "phaseMove"; mode?: "swap" | "remove" }
    | { do: "moveOrSwap"; chooser?: Side; swapIfFull?: boolean }
    | { do: "moveOtherLine"; instanceId?: string }
    | { do: "moveLine"; line: "frontLine" | "energyLine"; side: Side; drawIfNoCharacterRemoved?: boolean }
    | { do: "deployTogether" }
    | { do: "effectRaid"; cardKey: string }
    | { do: "grantAbility"; ability: Ability; target?: TargetRef }
    | { do: "discountNonGojo" }
    | { do: "pairedRemoval"; targetKey: string }
    | { do: "clearSlot"; line: "frontLine" | "energyLine"; side?: Side; enteringId?: string }
    | { do: "playClearedHandCard"; line: "frontLine" | "energyLine" }
    | { do: "targetPayment"; n: number }
    | { do: "copyMain"; ability: Ability }
    | { do: "lockHand" | "discountNextKen" }
    | { do: "payAP" }
    | { do: "apActivate"; n: Value; choose?: boolean; min?: number }
    | { do: "recover"; from: "sideline" | "removal"; side?: Side; allOrNone?: boolean; filter?: CardFilter; min: Value; max: Value; to: "hand" | "removal" | "sideline" | "deck" | "deckBottom"; prompt: string; exact?: boolean; saveAs?: string }
    | { do: "topOrBottom"; chooser?: "opponent" } // the selected card goes on top or bottom of its owner's deck
    | { do: "tieredSteps"; value: Value; tiers: { min: number; steps: Step[] }[] } // activate every tier whose min is reached
    | { do: "winGame" }
    | { do: "attachOneEachEnergy"; filter: CardFilter }
    | { do: "restEnergyTotal"; tiers: { energy: number; steps: Step[] }[] }
    | { do: "attachSavedFaceUpRaid"; cardKey: string; targetKey: string }
    | { do: "guessCardInHand"; cardName: string; draw: number; punishDiscard: number }
    | { do: "playSaved"; key: string; line?: "frontLine" | "energyLine" | "field"; active?: boolean; allowRaid?: boolean }
    | { do: "scheduleAttackPhaseEnd"; steps: Step[] }
    | { do: "useEventFromSideline"; filter: CardFilter; ignoreEnergy?: boolean; removeAfterUse?: boolean }
    | { do: "lookMultiTypes"; n: Value; types: ("Character" | "Event" | "Field")[] }
    | { do: "boostNextBpRange"; n: number };

export type Condition =
    | {condition:"playedByCharacter"|"discardedThisTurn"}
    | {condition:"sidelinedCount";n:number;otherOwn?:boolean}
    | {condition:"playedName";name:string}
    | {condition:"raidBaseEnergy";min:number}
    | {condition:"selectedAtLeast";n:number}
    | {condition:"abilityDeployed"|"attackerRaided"}
    | {condition:"movedByAbility" | "sidelinedByOwnAbility"}
    | {condition:"eventsUsed";n:number}
    | {condition:"sidelinedName";name:string}
    | { condition: "fieldUnderAtLeast"; n: number }
    | { condition: "outsideFieldAndSideline" }
    | { condition: "paidCharacterAP"; other?: boolean }
    | { condition: "redEnergyFour" }
    | { condition: "revealedBp"; min: number }
    | { condition: "restedByOwnAbility" | "restedByAbility" | "playedFromDeckThisTurn" | "noFaceDownWhenSidelined" }
    | { condition: "count"; spec: CountSpec; op: Compare; n: Value }
    | { condition: "life"; side: Side; op: Compare; n: Value }
    | { condition: "deck"; side: Side; op: Compare; n: Value }
    | { condition: "canMoveSelfToFront" }
    | { condition: "selfIn"; zone: "frontLine" | "energyLine" }
    | { condition: "selfState"; state: "active" | "rested" }
    | { condition: "history"; key: HistoryKey; side: Side; caused: Side; op: Compare; n: number } // things that happened this turn
    | { condition: "did" } // the most recent optional step happened / selected something
    | { condition: "energyAtLeast" | "totalLifeAtMost" | "rememberedBpAtLeast" | "faceDownCountAtExit"; n: number }
    | { condition: "savedCount"; keys: string[]; min: number }
    | { condition: "selectedMatches"; filter: CardFilter }
    | { condition: "ownSidelined" | "effectSidelined" | "selectedCanRaid" }
    | { condition: "canPayAP" }
    | { condition: "hasFaceDown" | "playedThisTurn" | "firstAttack" | "battleSidelined" | "usedPaidMain" | "eventUnused" }
    | { condition: "sourceAttackCount"; op: Compare; n: number }
    | { condition: "activeTurn" }
    | { condition: "paidApDuringAttackPhase" }
    | { condition: "performedExtraDraw"; side?: Side }
    | { condition: "faceUpCards"; sides: ("self" | "opponent")[]; zones: ("deck" | "life")[]; op: Compare; n: number }
    | { condition: "triggerActivatedThisTurn"; side?: Side }
    | { condition: "drewFaceDown" }
    | { condition: "attackingBaseBp"; op: Compare; n: number }
    | { condition: "not"; cond: Condition }
    | { condition: "playedTraitFromHand"; trait: string }
    | { condition: "attackingCharacterHasImpact" }
    | { condition: "playedFromHand" | "playedFromSidelineThisTurn" | "allyPlayedFromSidelineThisTurn" | "sourceRaided" }
    | { condition: "attackedName"; name: string }
    | { condition: "opposingCharacterSidelined" }
    | { condition: "opposingFrontCharacterSidelined" }
    | { condition: "sourceBp"; op: Compare; n: number }
    | { condition: "playedEventNamed"; names: string[] }
    | { condition: "playedFromAbility" | "lastPlayedFromHand" | "sidelinedFromDeckThisTurn" | "sidelinedFromHandByRedKenshin" }
    | { condition: "playedEventThisTurn" }
    | { condition: "sentToSidelineThisTurn" }
    | { condition: "returnedToHandThisAttackPhase"; color: CardColor; trait: string }
    | { condition: "and"; all: Condition[] }
    | { condition: "or"; any: Condition[] }
    | { condition: "meetsEnergy" }
    | { condition: "energyGenAtLeast"; n: number }
    | { condition: "playedCharacterWithTrigger"; trigger: CardTrigger }
    | { condition: "playedCardBaseApAtLeast"; n: number }
    | { condition: "noSameCardNumberOnField" }
    | { condition: "oppFrontBelowBaseCount"; n: number }
    | { condition: "bpAboveBase" }
    | { condition: "equalEnergyGen" }
    | { condition: "chosenByNichirinThisTurn" | "inAttackPhase" | "sidelinedAllyOnPlayThisTurn" }
    | { condition: "discardedBy"; types?: CardType[]; names?: string[] }
    | { condition: "raidedThisTurn"; names?: string[]; color?: CardColor };

export type ContinuousMod =
    | { mod: "bp"; target: TargetRef; n: Value }
    | { mod: "keyword"; target: TargetRef; k: KeywordName; v: number | boolean }
    | { mod: "energyGen"; n: Value } // this card generates more energy
    | { mod: "costReduction"; n: Value } // required energy while in hand
    | { mod: "handCostReduction"; n: number; filter?: CardFilter } // matching cards in your hand need less energy
    | { mod: "apReduction"; n: number }
    | { mod: "playsActive" } // "Play this ... set to active."
    | { mod: "handLimit"; n: number }
    | { mod: "cannotAttack" }
    | { mod: "alsoEnergy"; n: number };

export type AbilityTiming = "allyPlayed" | "whenChosenByNichirin" | "oppFrontSidelined" | "allyRestedByOwnAbility" | "oppActivateMain" | "whenRaided" | "lifeNoTriggerSidelined" | "whenLeavesField" | "ownDiscard" | "ichigoDiscard" | "turnStart" | "whenMoved" | "allyMoved" | "recoveredToHand" | "allySidelined" | "milledByOwner" | "allyDiscard" | "redChihiroDiscard" | "enemyAttacking" | "onPlay" | "whenAttacking" | "whenSidelined" | "main" | "attackPhase" | "trigger" | "whenBlocking" | "whenBlocked" | "endAttack" | "whenAttacksAndWins" | "allyWins" | "allyLosesBattle" | "whenAttacksAndLoses" | "whenUnblocked" | "whenBpIncreased" | "endPhaseStart" | "attackPhaseStart" | "opponentAttackEnd" | "attackPhaseEnd" | "allyAttacking" | "allyAttackEnd" | "allyMain" | "whenRestedByAbility" | "returnedToHand";

export type HistoryKey = "handToSideline" | "sidelineToHand" | "deckToSideline" | "fieldToSideline";

export type Cost =
    | { cost: "discard" }
    | { cost: "payAP" }
    | { cost: "restSelf" }
    | { cost: "sidelineSelf"; saveStackAs?:string };

export interface Ability {
    eventSourceName?: string;
    eventSourceFilter?: CardFilter;
    namedOnce?: boolean;
    requiresRaid?: boolean;      // only abilities explicitly gated by a successful raid
    timing?: AbilityTiming;     // omit for continuous
    playLine?: "frontLine" | "energyLine";
    zone?: "hand" | "sideline";              // "while in hand"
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

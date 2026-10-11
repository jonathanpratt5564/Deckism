// Authors: Michael Bowerman and Jonathan Pratt

export type CardType = "Character" | "Event" | "Field" | "AP"; // all cards are of these 4 types

export type CardColor =  // don't need all these but for the sake of wholeness
  | "Red"
  | "Blue"
  | "Green"
  | "Yellow"
  | "Purple";

export type CardTrigger =
  | "draw"
  | "active"
  | "get"
  | "color"
  | "raid"
  | "special"
  | "final";

export type CardEffectId =
  | "impact"
  | "nullifyImpact"
  | "doubleBlock"
  | "playActive"
  | "impactOnFifteenOrFewerCards"
  | "damageTwoOnFifteenOrFewerCards"
  | "gain1000BPOnOpponentTurnWithFifteenOrFewerCards"
  | "nullifyImpactOnOpponentTurnWithFifteenOrFewerCards"
  | "impactIfTwoSukunaFingersOnYourTurn"
  | "drawTwoAndSidelineOnPlay"
  | "sidelineTopDeckOnAttackAndLowDeckBonus"
  | "playSetToActive"
  | "standingEnergyGeneration"
  | "doubleEnergy"
  | "energyGenerationIfActive"
  | "fingerEnergyGeneration"
  | "mainRestSelfGainEnergy"
  | "sidelineSelfAtEndOfMain"
  | "drawOnPlay"
  | "drawOnSideline"
  | "drawOnSidelineIfNanami"
  | "drawOnAttack"
  | "drawAndSidelineOnPlay"
  | "drawAndSidelineOnAttack"
  | "minus1000BPOnPlay"
  | "bounceOnPlay"
  | "bounce4000BPOnPlay"
  | "bounce3500BPOrSidelineOnPlay"
  | "bounce3000BPOnPlay"
  | "gain500BPOnTurn"
  | "swapOnAttack"
  | "returnOneEnergyCardToHand"
  | "freezeOnPlay"
  | "sukunaBounceCards"
  | "bottomDeckFieldOnPlay"
  | "drawOnPlayIfNanami"
  | "sidelineTopDeckAndMinus1000BPOnAttack"
  | "sidelineTopDeckOnPlay"
  | "discardSevenSidelinedCardsOnPlay"
  | "sidelineTopTwoOnSidelineRestOpponent"
  | "sidelineTwoTopDeckOnSideline"
  | "sidelineTopDeckOnSidelinePlus1000BP"
  | "forceCannotAttackOnPlay"
  | "optionalSidelineTopDeckOnAttack"
  | "gain1000BPOnFifteenCards"
  | "purpleYellowEnergyReduction"
  | "gain1000BPIfToolOrEvent"
  | "gain1500BPIfToolOrEvent"
  | "gain1000BPIfSukunaFingerOnOpponentTurn"
  | "gain1000BPIfSukunaFingerOnYourTurn"
  | "gain500BPOnYourTurn"
  | "fingerStackingMinus1000BP"
  | "recoverNonFinalOrSpecialEventOnPlay"
  | "sukunaAbilitySelect"
  | "sukunaSelectDrawAndOpponentSideline"
  | "sukunaSelectMinus2000AllOpposingFrontLine"
  | "sukunaSelectSideline3500BP"
  | "sukunaEnergyCostReduction"
  | "sukunaFingerApRefresh"
  | "sukunaMultiMinus1000BPOnAttack"
  | "mainFrontLineMinus500BP"
  | "jujutsuHighTeamBpOnMain"
  | "shrineGrantSukunaAbilities"
  | "youWereStrongEnergyReduction"
  | "scryFiveSukunaFinger"
  | "scryFiveSukunaFingerOrShrine"
  | "scryTwo"
  | "naobitoScryTwo"
  | "mainSidelineForEnergy"
  | "mainRemove500BP"
  | "mainRestFor1000BP"
  | "mainSidelineToRecoverNanami"
  | "gain500BPIfAnySidelined"
  | "sukunaFinger"
  | "tool"
  | "domainExpansion"
  | "slaughterDemon"
  | "playfulCloud"
  | "collapse"
  | "firstYears"
  | "youWereStrong"
  | "divergentFist"
  | "shrine"
  | "jujutsuHigh";

export enum Modifier {
  Impact = "impact",
  Damage = "damage",
  Snipe = "snipe",
  NullifyImpact = "nullifyImpact",
  DoubleBlock = "doubleBlock",
  Step = "step",
  DoubleAttack = "doubleAttack"
}

export type NumericModifier =
  | Modifier.Impact
  | Modifier.Damage;

export type BooleanModifier =
  | Modifier.Snipe
  | Modifier.NullifyImpact
  | Modifier.DoubleBlock
  | Modifier.Step
  | Modifier.DoubleAttack;


export type ModifierDuration =
  | "permanent"
  | "yourTurn"
  | "opponentTurn"
  | "thisTurn"
  | "whileActive";

export interface StatModifier {
  stat: "bp" | "ap" | "cost" | "gen";
  value: number;
  duration: ModifierDuration;
}

export interface Card {
  id: string; // card ID
  name: string; // name for display

  // card classification
  type: CardType;
  color: CardColor | null; // AP is null
  trigger?: CardTrigger;

  // card description and metadata
  effectText?: string;
  triggerText?: string;
  imageUrl?: string;
  rarity?: string;
  traits?: string[];

  // basic stats
  baseBp?: number;
  baseAp?: number;
  baseEnergyRequired?: number;
  baseEnergyGeneration?: number;

  // raid 
  raid?: boolean; // is this card a raid card
  raidTarget?: string; // normalized character name; Sukuna raids Yuji Itadori

  // modifiers
  numericModifiers: Map<NumericModifier, number>;
  booleanModifiers: Set<BooleanModifier>; 
  
  effects?: CardEffect[];
}


export interface CardInstance {
  instanceId: string; // instance ID, as in which version of the many that could exist is THIS one
  card: Card; // the base card definition for this instance
  
  // card state
  active: boolean;
  faceUp: boolean;
  frozen: boolean;
  // freezeCounter?: number;
  // feezer?: string; // the ID of the card that froze this one

  // raid
  raided?: boolean; // has this card been raided

  // basic stats
  bp: number;
  apCost: number;
  energyRequired: number;
  energyGeneration: number;

  statModifiers: StatModifier[];

  // card stack
  cardStack?: Card[]; // the stack of cards this card is part of, if any

  // tracking info
  location: CardInstance[]; // e.g., "hand", "frontLine", "energyLine", "sideline"
}



// TODO: I would like to try to narrow these down a little in the future,
// it's like having a draw1(), draw2(), draw3() function, but for card effects, 
// so we can have a more organized way to handle them

export interface CardEffects { 
  impact?: boolean;
  nullifyImpact?: boolean;
  doubleBlock?: boolean;
  playActive?: boolean;
  impactOnFifteenOrFewerCards?: boolean; // 15 or fewer cards remaining in your deck
  damageTwoOnFifteenOrFewerCards?: boolean;
  gain1000BPOnOpponentTurnWithFifteenOrFewerCards?: boolean;
  nullifyImpactOnOpponentTurnWithFifteenOrFewerCards?: boolean;
  impactIfTwoSukunaFingersOnYourTurn?: boolean; // 2+ fingers in your sideline
  drawTwoAndSidelineOnPlay?: boolean; // draw 2, then sideline 1 from hand
  sidelineTopDeckOnAttackAndLowDeckBonus?: boolean; // mandatory mill then at <=15 cards, optional draw and opposing front-line BP reduction


  playSetToActive?: boolean;
  standingEnergyGeneration?: boolean;
  doubleEnergy?: boolean;
  energyGenerationIfActive?: boolean;
  fingerEnergyGeneration?: boolean; // if one finger +1 energy gen
  mainRestSelfGainEnergy?: boolean;
  sidelineSelfAtEndOfMain?: boolean;
  drawOnPlay?: boolean;
  drawOnSideline?: boolean;
  drawOnSidelineIfNanami?: boolean;
  drawOnAttack?: boolean;
  drawAndSidelineOnAttack?: boolean;
  drawAndSidelineOnPlay?: boolean;
  minus1000BPOnPlay?: boolean;
  bounceOnPlay?: boolean; // that one gojo
  bounce4000BPOnPlay?: boolean;
  bounce3500BPOrSidelineOnPlay?: boolean;
  bounce3000BPOnPlay?: boolean;
  gain500BPOnTurn?: boolean;
  swapOnAttack?: boolean;
  returnOneEnergyCardToHand?: boolean;
  freezeOnPlay?: boolean;
  sukunaBounceCards?: boolean; // 1, 2 if you have 2+ fingers, 3 if you have 4
  bottomDeckFieldOnPlay?: boolean;


  drawOnPlayIfNanami?: boolean; // nanami stuff
  sidelineTopDeckAndMinus1000BPOnAttack?: boolean; // nanami stuff
  sidelineTopDeckOnPlay?: boolean; // nanami stuff
  discardSevenSidelinedCardsOnPlay?: boolean; // nanami stuff
  sidelineTopTwoOnSidelineRestOpponent?: boolean;
  sidelineTwoTopDeckOnSideline?: boolean; // nanami stuff
  sidelineTopDeckOnSidelinePlus1000BP?: boolean; // nanami stuff
  forceCannotAttackOnPlay?: boolean; // nanami stuff
  optionalSidelineTopDeckOnAttack?: boolean; // nanami stuff has more effects read unique to his vol 2 card
  
  gain1000BPOnFifteenCards?: boolean; // nanami stuff

  // unique cases
   purpleYellowEnergyReduction?: boolean; //unique case for shoko
   gain1000BPIfToolOrEvent?: boolean; // maki, 1 tool or 4 events in sl
   gain1500BPIfToolOrEvent?: boolean; // maki, 1 tool or 4 events in sl
   gain1000BPIfSukunaFingerOnOpponentTurn?: boolean;
   gain1000BPIfSukunaFingerOnYourTurn?: boolean;
   gain500BPOnYourTurn?: boolean;
   fingerStackingMinus1000BP?: boolean; // additional +1 for each finger
   recoverNonFinalOrSpecialEventOnPlay?: boolean;

   
   sukunaAbilitySelect?: boolean; // will prompt user to select from his 3 abilities based on finger count, the vol 2 7 costkuna
   sukunaSelectDrawAndOpponentSideline?: boolean;
   sukunaSelectMinus2000AllOpposingFrontLine?: boolean;
   sukunaSelectSideline3500BP?: boolean;
   sukunaEnergyCostReduction?: boolean; // 1 finger reduce 1, 4 finger reduce 2
   sukunaFingerApRefresh?: boolean;
   sukunaMultiMinus1000BPOnAttack?: boolean;
   mainFrontLineMinus500BP?: boolean;
   jujutsuHighTeamBpOnMain?: boolean;
   shrineGrantSukunaAbilities?: boolean;
   youWereStrongEnergyReduction?: boolean;

  // scry abilities
   scryFiveSukunaFinger?: boolean; // yuji
   scryFiveSukunaFingerOrShrine?: boolean; // yuji? and sukuna
   scryTwo?: boolean; //maki, sl the one you don't take
   naobitoScryTwo?: boolean; // weird naobito case

   

   // below will be activate: mains
   mainSidelineForEnergy?: boolean;
   mainRemove500BP?: boolean;
   mainRestFor1000BP?: boolean;
   mainSidelineToRecoverNanami?: boolean; // recover 1 nanami
   gain500BPIfAnySidelined?: boolean; // one megumi card

   sukunaFinger?: boolean; // needs tracked for sukuna, yuji, shrine
   tool?: boolean; // needs tracked for maki


   // below will be event markers, since they're unique just having name as field works and can run accordingly
   domainExpansion?: boolean;
   slaughterDemon?: boolean; // tool
   playfulCloud?: boolean; // tool
   collapse?: boolean;
   firstYears?: boolean;
   youWereStrong?: boolean;
   divergentFist?: boolean;

   shrine?: boolean; // unique field
   jujutsuHigh?: boolean; // unique field
}

export type CardEffectTiming =
  | "continuous"  // base
  | "onPlay"  // plays
  | "allyPlayed"  // plays
  | "opponentPlays"  // plays
  | "onBounce"  // bounces
  | "whenBounced"  // bounces
  | "allyBounced"  // bounces
  | "wouldBounce"  // bounces
  | "whenSidelined"  // sidelines
  | "allyRetired"  // sidelines
  | "allyWouldRetire"  // sidelines
  | "milledSelf"  // sidelines
  | "allyLeaves"  // sidelines
  | "enemyRetired"  // sidelines
  | "onRemoved"   // discards
  | "selfDiscarded"  // discards
  | "cardDiscarded"  // discards
  | "startOfTurn"   // turn phases
  | "startOfMain"// turn phases
  | "main"// turn phases
  | "endOfMain"// turn phases
  | "startOfAttackPhase"// turn phases
  | "endOfAttackPhase"// turn phases
  | "endOfTurn"// turn phases
  | "startOfOpponentTurn"  // opponent turn phases
  | "opponentMain"// opponent turn phases
  | "startOfOpponentAttackPhase"// opponent turn phases
  | "endOfOpponentAttackPhase"// opponent turn phases
  | "endOfOpponentTurn"// opponent turn phases
  | "selfMoved"     // movement
  | "allyMoved"// movement
  | "allyAttacks"   // attacks
  | "whenAttacking"// attacks
  | "enemyAttacks"// attacks
  | "endOfAttack"// attacks
  | "allyAttackEnds"// attacks
  | "whenBlocking"// attacks
  | "allyBlocks"// attacks
  | "afterBattle"// attacks
  | "whenBlocked"// attacks
  | "whenUnblocked"// attacks
  | "allyUnblocked"// attacks
  | "winsBattle"// attacks
  | "allyWinsBattle"// attacks
  | "leftAny"       // other effects
  | "leftByOwnEffect"// other effects
  | "drewByEffect"// other effects
  | "restedByEffect"// other effects
  | "allyRestedByEffect"// other effects
  | "activatedByEffect"// other effects
  | "becameActive"// other effects
  | "leftByEffect"// other effects
  | "bpReduced"     // bp changes
  | "bpIncreased"// bp changes
  | "lifeToOutside" // life changes
  | "trigger"// life changes
  | "chosenInOutside"// life changes
  | "addedFromUnder"// under effects
  | "underToHand"// under effects
  | "revealedSelf"  // revealed effects
  | "revealedInHand"// revealed effects
  | "recoveredSelf" // recovered effects
  | "raidedOn"      // raided effects
  | "chosen"        // chosen effects
  | "delayed";      // delayed effects

export interface CardEffect {
  requiresRaid?: boolean;
  effectId: CardEffectId; // needs to be mapped to effect IDs
  timing: CardEffectTiming;
  optional?: boolean;
  ability?: number; // should index into some collection of abilities for effectId script
  abilities?: number[]; //[Main] abilities offered together
  lifeTrigger?: boolean; // unsure if needed
  snipe?: boolean; //unsure if this is needed 
  granted?: string; // presumably some timed id (calling TimedBuff for now) of a granted triggered ability
}

export interface TimedBuff {
  id?: string; // granted abilities are referenced by id from effect entries
  ability?: string; // should one day map to Ability not string, a granted triggered ability
  bp?: number;
  //keyword?: ModifiableCardEffect; placeholder, i think needed one day
  value?: number | boolean;
  //mods?: ContinuousMod[]; revisit if need to deal with this idk if its in jjk
  expiresAtTurn: number; // removed once the game reaches this turn
  spent?: boolean; // a one-shot granted ability (delayed effect) that already fired
  sel?: string[]; // cards the delayed ability refers to as "the chosen character"
  fromContinuous?: boolean; // granted by a continuous effect; recomputed on every refresh
  whileSource?: string; // lasts only while this card stays on its owner's area
}

//this is very basic, i cant think of every rule ever but we will need this at somepoint maybe? idk for blue jjk scope
export interface CardRuleFlags {
  unblockableBpMax?: number;
  unblockableBpMin?: number;
  unblockable?: boolean;
  mustAttack?: boolean;
  untargetable?: ("any" | "trigger" | "event" | "character")[];
  cannotBlock?: boolean;
  cannotAttack?: boolean;
  frontLineEnergy?: boolean;
  energyGen?: number;
  noBpReduction?: boolean;
}

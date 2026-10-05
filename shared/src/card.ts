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

export interface Card {
  id: string; // card ID
  name: string; // name for display
  character: string; // just the name to track for cards, like if a nanami, sukuna, gojo, yuji, is present, etc.

  //might need a field for like which 1/4 cards it is but that might be a separate interface for CardInstance

  type: CardType;
  color: CardColor;
  trigger?: CardTrigger;

  effectText?: string;
  triggerText?: string;
  imageUrl?: string;
  rarity?: string;
  traits?: string[];


  bp?: number;
  apCost: number;
  energyRequired: number;
  energyGeneration: number;

  raid?: boolean;
  raidTarget?: string; // normalized character name; Sukuna raids Yuji Itadori

  impact?: number; // 0 is none, 1 is impact, 2 is impact + 1, etc
  snipe?: boolean;
  nullifyImpact?: boolean;
  doubleBlock?: boolean;
  
  effects?: CardEffects;
  

}


// TODO: I would like to try to narrow these down a little in the future,
// it's like having a draw1(), draw2(), draw3() function, but for card effects, 
// so we can have a more organized way to handle them

export interface CardEffects { 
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
  fingerEnergyGeneration?: boolean; // if one finger +1 energy gen
  drawOnPlay?: boolean;
  drawOnSideline?: boolean;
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
   sukunaEnergyCostReduction?: boolean; // 1 finger reduce 1, 4 finger reduce 2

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
  | "onPlay"
  | "whenAttacking"
  | "whenReturnedToHand"
  | "whenSidelined"
  | "main"
  | "continuous"
  | "whenBlocking"
  | "trigger"
  | "startOfAttackPhase"
  | "endOfTurn"
  | "endOfMain"
  | "startOfTurn"
  | "whenBlocked"
  | "afterBattle"
  | "whenUnblocked"
  | "winsBattle"
  | "allyWinsBattle"
  | "endOfAttack"
  | "allyRetired"
  | "allyLeaves"
  | "enemyRetired"
  | "lifeToOutside"
  | "allyPlayed"
  | "opponentPlays"
  | "enemyAttacks"
  | "bpReduced"
  | "leftByOwnEffect"
  | "drewByEffect"
  | "allyRestedByEffect"
  | "revealedSelf"
  | "allyBlocks"
  | "becameActive"
  | "recoveredSelf"
  | "allyBounced"
  | "chosenInOutside"
  | "allyAttacks"
  | "leftByEffect"
  | "leftAny"
  | "revealedInHand"
  | "addedFromUnder"
  | "opponentMain"
  | "allyMoved"
  | "restedByAnyEffect"
  | "underToHand"
  | "activatedByEffect"
  | "allyUnblocked"
  | "startOfOpponentTurn"
  | "endOfOpponentTurn"
  | "endOfAttackPhase"
  | "endOfOpponentAttackPhase"
  | "startOfOpponentAttackPhase"
  | "onBounce"
  | "onRemoved"
  | "startOfMain"
  | "allyAttackEnds"
  | "cardDiscarded"
  | "allyWouldRetire"
  | "bpIncreased"
  | "selfDiscarded"
  | "raidedOn"
  | "milledSelf"
  | "chosen"
  | "selfMoved"
  | "wouldBounce"
  | "delayed";

export interface CardEffect {
  requiresRaid?: boolean;
  effectId: string; // needs to be mapped to effect IDs
  timing: CardEffectTiming;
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

// Authors: Michael Bowerman and Jonathan Pratt

import type { Ability } from "./abilityTypes";

export type CardType = "Character" | "Event" | "Field" | "AP"; // all cards are of these 4 types

export type CardColor = // don't need all these but for the sake of wholeness
  "Red" | "Blue" | "Green" | "Yellow" | "Purple";

export type CardTrigger =
  | "draw"
  | "active"
  | "get"
  | "color"
  | "raid"
  | "special"
  | "final";

export enum Modifier {
  Impact = "impact",
  Damage = "damage",
  Snipe = "snipe",
  NullifyImpact = "nullifyImpact",
  DoubleBlock = "doubleBlock",
  Step = "step",
  DoubleAttack = "doubleAttack",
}

export type NumericModifier = Modifier.Impact | Modifier.Damage;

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

  // card description and metadata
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

  // abilities and effects
  abilities?: Ability[];
  playCondition?: import("./abilityTypes").Condition; // legality checked before paying AP
  trigger?: CardTrigger;
  abilityText?: string;
  triggerText?: string;

  // false for cards imported from the English card list (uaEnglishCards.ts) whose
  // abilities aren't programmed yet: they can be browsed and put in decks, but
  // not played. Hand-written cards leave this out.
  implemented?: boolean;
}

export interface CardInstance {
  effectiveKeywords?: Partial<
    Record<import("./abilityTypes").KeywordName, number | boolean>
  >;
  cannotAttack?: boolean;
  blocksThisTurn?: number;
  playsActive?: boolean;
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
  stackedInstances?: CardInstance[]; // preserve the identities of cards underneath a raid
  cardStack?: Card[]; // the stack of cards this card is part of, if any

  // tracking info
  location: CardInstance[]; // e.g., "hand", "frontLine", "energyLine", "sideline"
}

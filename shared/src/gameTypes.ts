// this folder gonna be for shared goodies like our game states!! and cards!!

export interface CardInstance { // The instance of a card from card.ts that is in a player's deck, hand, field, etc.
    instanceId: string;   // Instance ID
    cardId: string;       // Card ID
    active: boolean;      // Is the card active
    faceUp: boolean;      // Is the card face up
    stuckResting: boolean; // Can the card be activated
};

export interface PlayerState {      // The state of a player in the game
    deck: CardInstance[];           // 50 cards brought in to the game, shuffled and drawn from
    hand: CardInstance[];           // 7 cards drawn from the deck at the start of the game
    life: CardInstance[];           // 7 cards drawn from the deck after the player get's their hand
    frontLine: CardInstance[];      // 0-4 cards that attack or block
    sideline: CardInstance[];       // cards removed from play but not permanently
    energyLine: CardInstance[];     // 0-4 cards that generate energy for the player
    removal: CardInstance[];        // cards removed fromk play permanently
    event: CardInstance[],          // place for event card to exist
    ap: CardInstance[];             // action points, used to play cards

};

export interface GameState { // The state of the game, the conditions of the entire field and who is currently making their moves
    player1: PlayerState;
    player2: PlayerState;

    turn: number;

    activePlayer: 
        | "player1" 
        | "player2"; // TODO: will need to implement a coin flip or something in the future

    firstPlayer:
        | "player1"
        | "player2";

    secondPlayer:
        | "player1"
        | "player2";

    gamePhase:
        | "decideFirstPlayer"
        | "setup"
        | "mulliganFirstPlayer"
        | "mulliganSecondPlayer"
        | "drawLifeFirstPlayer"
        | "drawLifeSecondPlayer"
        | "drawFirstPlayer"
        | "drawSecondPlayer"
        | "moveFirstPlayer"
        | "moveSecondPlayer"
        | "mainFirstPlayer"
        | "mainSecondPlayer"
        | "attackFirstPlayer"
        | "attackSecondPlayer"
        | "endFirstPlayer"
        | "endSecondPlayer"
        | "gameOver";

};
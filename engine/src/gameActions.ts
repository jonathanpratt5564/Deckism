import type { GameState, PlayerState } from "../../shared/src/gameTypes.js";

import type { CardInstance, ModifierDuration } from "../../shared/src/card.js";

import type { EffectChoice, EffectResolution, PlayerId } from "./effectResolver";
import {
    isEventCard, hasName, queueTriggeredAbilities, resolveCardEffects,
    refreshContinuousEffects,
    expireTimedEffects,
    resolveAbilityQueue,
    applyCardAction,
    moveWithEffects,
    notifyCardPlayed,
    runtime,
    canRaidTarget,
    matchesCardFilter,
} from "./effectResolver.js";

export interface EffectHandlingContext {
    game: GameState;
    controllerId: PlayerId;
    choice?: EffectChoice;
    deferOnPlayQueue?: boolean;
}

// Shuffle

export function shuffle(deck: CardInstance[]): void {
    // Self explanatory, randomly swap each card with another card in the deck
    for (let i = deck.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [deck[i], deck[j]] = [deck[j], deck[i]];
    }
}

// Draw

export function draw(player: PlayerState, amount: number): void {
    // Self explanatory, draw a certain amount of cards from the player's deck to their hand
    for (let i = 0; i < amount; i++) {
        const card = player.deck[player.deck.length - 1];

        if (!card) {
            // TODO: Game Over
            break;
        }

        move(card, card.location, player.hand, "top");
        state(card, "faceUp");
    }
}

// Mulligan

export function mulligan(player: PlayerState, mulligan: boolean): void {
    // If the player chooses to mulligan, return their hand to the deck, draw 7 new cards, and shuffle the deck
    if (mulligan) {
        [...player.hand].forEach((card) => move(card, card.location, player.deck, "bottom"));
        draw(player, 7); // Draw 7 new cards from top of deck
        shuffle(player.deck); // Shuffle the deck
    }
}

// Draw Life

export function drawLife(player: PlayerState, amount: number): void {
    // draw a certain amount of cards from the player's deck to their life pile
    for (let i = 0; i < amount; i++) {
        const card = player.deck[player.deck.length - 1]; // Take card from top of deck

        if (!card) {
            // TODO: Game Over
            break;
        }

        move(card, card.location, player.life, "top"); // Place card in life pile
    }
}

// Move

export function move(
    card: CardInstance,
    from: CardInstance[],
    to: CardInstance[],
    position: "top" | "bottom",
): void {
    // Find where in "from" the card is
    const cardIndex = from.findIndex((c) => c.instanceId === card.instanceId);

    if (cardIndex === -1) throw new Error("Card not found in source location");

    // Remove card from "from"
    const [movedCard] = from.splice(cardIndex, 1);
    // Move card to either top or bottom of "to"
    position === "top" ? to.push(movedCard) : to.unshift(movedCard);
    // update location
    card.location = to;

    return;
}

function consumeNextCardApDiscount(card: CardInstance, from: CardInstance[], context: EffectHandlingContext) {
    if (from !== context.game[context.controllerId].hand) return;
    const effects = runtime(context.game);
    if (effects.nextEnergy) effects.nextEnergy = effects.nextEnergy.filter(d =>
        d.turn === context.game.turn && (d.side !== context.controllerId || (d.filter ? !matchesCardFilter(card, d.filter, { game: context.game, source: card, controllerId: context.controllerId }) : !(d.name && hasName(card, d.name)))));
    const discounts = runtime(context.game).nextCardApDiscounts ?? [];
    const index = discounts.findIndex(
        item =>
            item.side === context.controllerId &&
            item.turn === context.game.turn &&
            (item.baseAp === undefined || item.baseAp === card.card.baseAp) &&
            (!item.filter ||
                matchesCardFilter(card, item.filter, {
                    game: context.game,
                    source: card,
                    controllerId: context.controllerId,
                })),
    );
    if (index >= 0) discounts.splice(index, 1);
}

// Play

export function handleCardEffects(
    source: CardInstance,
    timing: import("../../shared/src/abilityTypes").AbilityTiming,
    context: EffectHandlingContext,
): EffectResolution[] {
    return resolveCardEffects(context.game, context.controllerId, source, timing, context.choice);
}

export function play(
    card: CardInstance,
    from: CardInstance[],
    to: CardInstance[],
    active: boolean,
    effectContext?: EffectHandlingContext,
): EffectResolution[] {
    // This will handle the main phase of the game, where the active player can perform actions like attacking or using cards

    // Find where in "from" the card is
    const cardIndex = from.findIndex((c) => c.instanceId === card.instanceId);

    if (cardIndex === -1) throw new Error("Card not found in source location");

    // Remove card from "from"
    const [playedCard] = from.splice(cardIndex, 1);
    // Play card to top of "to"
    to.push(playedCard);
    // update location
    card.location = to;

    active ? state(card, "active") : state(card, "resting");

    if (effectContext) {
        consumeNextCardApDiscount(card, from, effectContext);
        delete card.battleSidelinedTurn;
        card.playedTurn = effectContext.game.turn;
        card.playedFromHand = from === effectContext.game[effectContext.controllerId].hand;
        if (from === effectContext.game[effectContext.controllerId].sideline) {
            card.playedFromSidelineTurn = effectContext.game.turn;
            (runtime(effectContext.game).playedFromSideline ??= {})[effectContext.controllerId] = effectContext.game.turn;
        } else
            delete card.playedFromSidelineTurn;
        delete card.playedFromAbilityTurn;
        delete card.playedFromAbilitySourceType;
        if (card.playedFromHand && card.card.traits?.length)
            (runtime(effectContext.game).usedHandTraits ??= []).push({
                side: effectContext.controllerId,
                turn: effectContext.game.turn,
                traits: [...card.card.traits],
            });
        refreshContinuousEffects(effectContext.game);
        if (card.playsActive) state(card, "active");
        if (isEventCard(card,effectContext.game,effectContext.controllerId))
            runtime(effectContext.game).playedEvents.push({
                name: card.card.name,
                side: effectContext.controllerId,
                turn: effectContext.game.turn,
            });
        notifyCardPlayed(card, effectContext.controllerId, effectContext.game);
    }
    if (!effectContext) return [];
    if (effectContext.deferOnPlayQueue) {
        queueTriggeredAbilities(effectContext.game, effectContext.controllerId, card, "onPlay");
        return [];
    }
    return handleCardEffects(card, "onPlay", effectContext);
}

// Raid

export function raid(
    game: GameState,
    controllerId: PlayerId,
    card: CardInstance,
    target: CardInstance,
): EffectResolution[] {
    const context = { game, controllerId, source: card };
    if (
        !card.card.raid ||
        !canRaidTarget(game, controllerId, card, target)
    )
        throw new Error("Invalid raid target.");
    consumeNextCardApDiscount(card, card.location, { game, controllerId });
    if (card.location===game[controllerId].hand && isEventCard(card,game,controllerId))
        runtime(game).playedEvents.push({name:card.card.name,side:controllerId,turn:game.turn});
    applyCardAction(
        [card],
        { action: "raidOnto" },
        {
            ...context,
            execution: {
                sourceInstanceId: card.instanceId,
                controllerId,
                abilityIndex: -1,
                ability: {},
                steps: [],
                selected: [target.instanceId],
                saved: {},
                did: true,
            },
        },
    );
    return resolveAbilityQueue(game);
}

// Scry uses the same resumable look step as card abilities.
export function scry(
    game: GameState,
    controllerId: PlayerId,
    source: CardInstance,
    count: number,
): EffectResolution[] {
    runtime(game).queue.push({
        sourceInstanceId: source.instanceId,
        controllerId,
        abilityIndex: -1,
        ability: {},
        steps: [{ do: "look", n: count, rest: "arrange" }],
        selected: [],
        saved: {},
        did: false,
    });
    return resolveAbilityQueue(game);
}

// ModifyAp, Bp, EnergyCost, EnergyGen

export function modify(
    card: CardInstance,
    stat: "ap" | "bp" | "cost" | "gen",
    amount: number,
    duration: ModifierDuration,
    game?: GameState,
): void {
    card.statModifiers.push({ stat, value: amount, duration });
    if (game) refreshContinuousEffects(game);
    else if (stat === "bp") card.bp += amount;
    else if (stat === "ap") card.apCost += amount;
    else if (stat === "cost") card.energyRequired += amount;
    else card.energyGeneration += amount;
}

// Attack

export function attack(
    card: CardInstance,
    effectContext?: EffectHandlingContext,
): EffectResolution[] {
    if (!card.active || card.cannotAttack) throw new Error("This character cannot attack.");
    state(card, "resting");
    card.attacksThisTurn = (card.attacksThisTurn ?? 0) + 1;
    if (effectContext) {
        (effectContext.game.effects ??= { queue: [], used: [], history: [], playedEvents: [], timed: [], nextId: 1 }).attackedNames ??= [];
        effectContext.game.effects.attackedNames.push({
            side: effectContext.controllerId,
            turn: effectContext.game.turn,
            names: [card.card.name, ...(card.card.aliases ?? [])],
        });
    }
    if (card.attacksThisTurn === 1 && card.effectiveKeywords?.doubleAttack) state(card, "active");
    if (effectContext) refreshContinuousEffects(effectContext.game);
    if (effectContext) {
        const enemy = effectContext.controllerId === "player1" ? "player2" : "player1";
        for (const defender of effectContext.game[enemy].frontLine)
            queueTriggeredAbilities(effectContext.game, enemy, defender, "enemyAttacking", card);
    }
    if (effectContext) for (const ally of [...effectContext.game[effectContext.controllerId].frontLine, ...effectContext.game[effectContext.controllerId].energyLine]) queueTriggeredAbilities(effectContext.game, effectContext.controllerId, ally, "allyAttacking", card);
    return effectContext ? handleCardEffects(card, "whenAttacking", effectContext) : [];
}

// Block

export function block(
    player: PlayerState,
    blocker: CardInstance,
    attacker: CardInstance,
    effectContext?: EffectHandlingContext,
): void {
    // TODO: blocking twice or maybe "next time set to resting, stay active" or something

    if (blocker.bp <= attacker.bp) {
        if (effectContext)
            moveWithEffects(blocker, player.sideline, "top", {
                ...effectContext,
                source: attacker,
            });
        else move(blocker, blocker.location, player.sideline, "top");
    } else {
        blocker.blocksThisTurn = (blocker.blocksThisTurn ?? 0) + 1;
        if (!blocker.effectiveKeywords?.doubleBlock || blocker.blocksThisTurn >= 2)
            state(blocker, "resting");
    }
    if (effectContext) resolveAbilityQueue(effectContext.game);
}

// State: active, frozen, faceUp

export function state(
    card: CardInstance,
    newState: "active" | "resting" | "frozen" | "unfrozen" | "faceUp" | "faceDown",
): void {
    switch (newState) {
        case "active":
            if (card.heldThroughAttack || card.heldByFront?.length) {
                card.frozen = false;
                return;
            }
            if (card.frozen) {
                card.frozen = false;
                return;
            }
            card.active = true;
            return;
        case "resting":
            card.active = false;
            return;
        case "frozen":
            card.frozen = true;
            return;
        case "unfrozen":
            card.frozen = false;
            return;
        case "faceUp":
            card.faceUp = true;
            return;
        case "faceDown":
            card.faceUp = false;
            return;
    }
}

// End Turn

function readyPlayerCards(player: PlayerState): void {
    for (const card of player.energyLine) {
        if (!card.active && !card.readyLockedBy) {
            state(card, "active");
        } else if (card.readyLockedBy) {
            card.frozen = false;
        }
    }
    for (const card of player.frontLine) {
        if (!card.active && !card.readyLockedBy) {
            state(card, "active");
        } else if (card.readyLockedBy) {
            card.frozen = false;
        }
    }
    for (const card of player.ap) {
        if (card.faceUp && !card.active) {
            state(card, "active");
        }
    }
}

export function endTurn(
    player: PlayerState,
    gameOrCards?: GameState | (CardInstance | string)[],
    cardsToDiscard?: (CardInstance | string)[],
): void {
    let game: GameState | undefined;
    let cards: (CardInstance | string)[] | undefined = cardsToDiscard;

    if (Array.isArray(gameOrCards)) {
        cards = gameOrCards;
    } else {
        game = gameOrCards;
    }

    if (game) expireTimedEffects(game, "end");
    readyPlayerCards(player);

    const handLimit = player.maxHandSize ?? 8;
    if (player.hand.length > handLimit) {
        if (cards) {
            for (const item of cards) {
                if (player.hand.length <= handLimit) break;
                const id = typeof item === "string" ? item : item.instanceId;
                const card = player.hand.find((c) => c.instanceId === id);
                if (card) {
                    move(card, player.hand, player.removal, "top");
                }
            }
        }
        while (player.hand.length > handLimit) {
            const card = player.hand[player.hand.length - 1];
            move(card, player.hand, player.removal, "top");
        }
    }
}

// Start Turn

export function startTurn(
    game: GameState,
    //Added
    player: PlayerState,
    options: { drawCard?: boolean } = {},
): void {
    expireTimedEffects(game, "start");

    // reset per-turn info

    // check if it's the first turn of the game, if so, don't draw or flip AP
    if (game.round === 1 && game.turn === 1) return;

    readyPlayerCards(player);

    // draw
    if (options.drawCard !== false) draw(player, 1);

    // flipAp
    if (game.round === 2 || game.round === 3) {
        flipAp(game, game.activePlayer);
    }


}

// Flip AP
export function flipAp(game: GameState, player: string): void {
    const firstPlayer = game.firstPlayer === "player1" ? game.player1 : game.player2;
    const secondPlayer = game.secondPlayer === "player1" ? game.player1 : game.player2;

    if (player === game.firstPlayer && game.round === 2) {
        state(firstPlayer.ap[1], "faceUp");
        state(firstPlayer.ap[1], "active");
    } else if (player === game.firstPlayer && game.round === 3) {
        state(firstPlayer.ap[2], "faceUp");
        state(firstPlayer.ap[2], "active");
    } else if (player === game.secondPlayer && game.round === 3) {
        state(secondPlayer.ap[2], "faceUp");
        state(secondPlayer.ap[2], "active");
    }

    return;
}

// ap

export function ap(player: PlayerState, change: number): void {
    if (change === 0) {
        return;
    }
    if (change > 0) {
        for (let i = 0; i < change; i++) {
            for (let j = 0; j < 3; j++) {
                if (player.ap[j].faceUp && !player.ap[j].active) {
                    state(player.ap[j], "active");
                    break;
                }
            }
        }
    }
    if (change < 0) {
        for (let i = 0; i < Math.abs(change); i++) {
            for (let j = 0; j < 3; j++) {
                if (player.ap[j].faceUp && player.ap[j].active) {
                    state(player.ap[j], "resting");
                    break;
                }
            }
        }
    }
}

// Game Over

export function gameOver(game: GameState, winner: PlayerId): void {
    game.gamePhase = "gameOver";
    game.winner = winner;
}

/* 

const deck: CardInstance[] = cardDefinitions.map(card => ({
    ...card,
    instanceId: generateInstanceId(),
    location: [], // Placeholder; assign the actual deck below
}));

for (const card of deck) {
    card.location = deck;
}








Just gonna start listing out what all 57 cards and their abilities would do here:



1. 

    [Main], rest this card, once per turn, increase the energy generated by this character by 
    an additional [blue] for the rest of the turn. At the end of main, retire

    1. we need some way to know it's main and activate this ability
    2. state(card, "resting")
    3. modify(card, "gen", 1, "thisTurn")
    4. when nextphase is called on main we need to run move(card, card.location, player.sideline, "top")

2.

    Get trigger

    1. move(card, card.location, player.hand, "top")

3.

    Draw trigger

    1. move(card, card.location, player.hand, "top")

4. 

    [On Play] draw 1 card, place 1 card from your hand to the sideline

    1. we need some way to know it's been played and activate this ability
    2. draw(player, 1)
    3. let player choose
    4. move(card, card.location, player.sideline, "top")

    Draw trigger

    1. move(card, card.location, player.hand, "top")

5.

    Get trigger

    1. move(card, card.location, player.hand, "top")


6.

    On retire, draw 1 card

    1. we need some way to know if it's been retired
    2. draw(player, 1)


7.

    [When attacking] draw 1 card, place 1 card from your hand to the sideline

    1. we need some way to know it's attacking and activate this ability
    2. draw(player, 1)
    3. let player choose
    4. move(card, card.location, player.sideline, "top")



8.

    none

9.

    [Negate Impact]

10.

    [Main], rest this card, retire this card, Add up to 1 <Nanami Kento> from your Outside Area to your hand.

    1. we need some way to know it's main and activate this ability
    2. state(card, "resting")
    3. move(card, card.location, player.sideline, "top")
    4. we need some way to know it "Nanami Kento" is in the sideline, give a list and give option to do it or NOT
    5. move(card, card.location, player.hand, "top")


11.

    [On Play] Return 1 other character on your area with required energy of 1 or less to your hand. 
    If you cannot, return this card to your hand.

    1. we need some way to know it's been played and activate this ability
    2. let player choose a character with required energy of 1 or less (if you cannot, return this card to your hand)
    3. move(card, card.location, player.hand, "top")


12.

    [Negate Impact]

13.

    [On Play] Choose up to 1 character on your opponent's area with BP 1500 or higher, 
    it gets -1000 BP during this turn.

    1. let player choose character on opponent's area with BP >= 1500
    2. modify(card, "bp", -1000, "thisTurn")


14.

    This card cannot be used unless you place 1 card from your Life to the Outside Area or rest 1 of your active
     <Itadori Yuuji> on your area. Draw 1 card. Choose up to 1 of your AP Cards and set it to active.


    1. only let this card be play as an event
    2. when played give player options (need to CHECK that these conditions are possible)
    3. if life option
    4. move(player.life[player.life.length - 1], player.life, player.event, "top")
    5. if yuji option, let player choose a yuji
    6. state(card, "resting")
    7. after resolved
    8. draw(player, 1)
    9. ap(player, 1)

    Draw trigger

    1. move(card, card.location, player.hand, "top")

15.

    [On Retire] You may place 1 card from the top of your deck to the Outside Area.
    If you did, choose up to 1 character on your area and it gets +1000 BP during this turn.

    1. need a way to check if this dude been retired
    2. let player choose if they want to retire character at top of the deck and if so
    3. move(card, card.location, player.outsideArea, "top")
    4. let player choose a character on their area
    5. modify(card, "bp", 1000, "thisTurn")

    Active trigger

    1. let player choose a character 
    2. state(card, "active")
    3. modify(card, "bp", 3000, "thisTurn")

16. 

    Draw trigger

    1. move(card, card.location, player.hand, "top")

17.

    [On Play] If there is a <Nanami Kento> on your area, draw up to 1 card.

    1. We need a way to check on play
    2. we check energy and front for <Nanami Kento>
    3. if we find him we can CHOOSE to draw or not
    4. if we choose to
    5. draw(player, 1)


18.

    [On Play] Look at the top 5 cards of your deck. Reveal up to 1 <Sukuna's Finger> and add it to your hand. 
    Place the remainder on the bottom of your deck in any order. If you add a card to your hand in this way, 
    place 1 card from your hand at the bottom of your deck.

    1. we need a way to check on play
    2. scry top 5
    3. if there's a <Sukuna's Finger>, CHOOSE to reveal it and add it to hand
    4. if chose to
    5. move(card, card.location, player.hand, "top")
    6. if there wasn't one or chose NOT to add one (for some reason) 
    7. let the player choose the order of the remaining cards and bottom deck them
    8. for each card left in the scry, move(card, card.location, player.deck, "bottom")
    9. if player added a sukuna's finger to hand let player choose a card in hand
    10. move(card, card.location, player.deck, "bottom")


19.

    If this character is active, increase the energy it generates by 1 [blue] .

    1. Need a way to check active
    2. if active
    3. modify(card, "gen", 1, "whileActive")


20.

    [Opponent's Turn] If you have 1 or more <Trait: Cursed Tool> Cards or 4 or more Event Cards in your 
    Outside Area, this character gains +1500 BP. 
    [On Play] Look at the top 2 cards of your deck. Add 1 card among them to your hand, 
    place the rest to the Outside Area.

    1. need a way to track opponent's turn
    2. need a way to check for cursed tools or events
    3. if condition is met
    4. modify(card, "bp", 1500, "opponentTurn")
    
    1. need a way to check on play
    2. scry top 2
    3. add 1 card to hand
    4. move(card, card.location, player.hand, "top")
    5. move other card to sideline
    6. move(card, card.location, player.sideline, "top")



21.

    [Main] [Rest this card] Choose 1 other character on your area, it gains +1000 BP during this turn

    1. need a way to check main and if
    2. state(card, "resting")
    3. let player choose a character on area
    4. modify(card, "bp", 1000, "thisTurn")


22.

    Choose one of your Front Line characters and it gets +2000 BP during this turn. Draw a card.
    Affinity: cursed tool

    1. let player choose a front line character
    2. modify(card, "bp", 2000, "thisTurn")
    3. draw(player, 1)

    Draw trigger

    1. move(card, card.location, player.hand, "top")

23.

    Choose 1 character on your opponent's Front Line with BP 2500 or less and retire it.
    Affinity: cursed tool

    1. let player choose opponent front line character with <= 2500 bp
    2. move(card, card.location, player.opponent.sideline, "top")



24.

    [Opponent's Turn]  If you have 15 or less cards in your deck, this character gains +1000 BP and [Impact Negate]. 
    [On Play] Place up to 1 card at the top of your deck to the Outside Area.

    1. track opponent turn
    2. track cards in deck
    3. modify(card, "bp", 1000, "opponentTurn")
    4. if !card.card.booleanModifiers.has("NullifyImpact")
    5. card.card.booleanModifiers.add("NullifyImpact")
    6. on play CHOOSE to move 1 card at top of deck ot sideline
    7. move(card, card.location, player.sideline, "top")

    Color Trigger

    1. let player choose 1 of opponent's front line with <= 3500 bp and bounce it
    2. move(card, card.location, player.opponent.hand, "top")

25.

    If there is a Yellow or Purple Card on your opponent's area, 
    reduce this card's energy requirement in your hand by 1.

    1. track color of opponent's area
    2. if a card exists
    3. modify(card, "cost", -1, "") TODO: this duration thing


    



26.

    [On Play] Choose up to 1 character on your opponent's Front Line with BP 3500 or less. 
    If there are 1~2 <Sukuna's Fingers> on your Outside Area, return the chosen character to the hand. 
    If there are 3 or more <Sukuna's Fingers> on your Outside Area, Retire the chosen character instead.


    1. check sukuna finger first
    2. let player choose a charcter on opponent fornt line with 3500 bp or less
    3. if 1-2 sukuna fingers
    4. move(card, card.location, player.opponent.hand, "top")
    5. if 3+ sukuna fingers
    6. move(card, card.location, player.opponent.sideline, "top")

    Color Trigger

    1. let player choose 1 of opponent's front line with <= 3500 bp and bounce it
    2. move(card, card.location, player.opponent.hand, "top")


27.

    [Main] [When in Frontline] [1 Per Turn] Choose up to 1 character on your opponent's area with 
    BP 1000 or higher, it gets -500 BP during this turn.


    1. check if it's main
    2. check if it's in frontline
    3. let player choose a character on opponent's area with BP 1000 or higher
    4. modify(card, "bp", -500, "thisTurn")

28.

    If you have 1 or more <Trait: Cursed Tool> Cards or 4 or more Event Cards in your Outside Area, 
    this character gains +1000 BP.

    1. check outside area for <Trait: Cursed Tool> Cards
    2. check outside area for Event Cards
    3. if conditions are met, modify(card, "bp", 1000, "")



29.

    [When Attacking] You may place 1 card from the top of your deck to the Outside Area. 
    If you do so, choose up to 1 character from your opponent's area with 1500 or more BP, 
    it gets -1000 BP for this turn.

    1. check if attacking
    2. CHOOSE to place a card from deck to sideline
    3. move(card, card.location, player.sideline, "top")
    4. let player choose a character from opponent's area with 1500 or more BP
    5. modify(card, "bp", -1000, "thisTurn")


    Draw trigger

    1. move(card, card.location, player.hand, "top")



30.

    Choose up to 2 of your AP cards and set them to active.

    1. ap(player, 2)

    Trigger · FINAL

    1. check if no life
    2. move(card, card.location, player.life, "top")


31. 

    [Opponent's Turn] If there is a <Sukuna's Finger> on your Outside Area, this character gains +1000 BP.


    1. check if opponent's turn
    2. check if sukuna finger in outside arena
    3. modify(card, "bp", 1000, "")

    Active trigger

    1. let player choose a character 
    2. state(card, "active")
    3. modify(card, "bp", 3000, "thisTurn")

32.

    Active trigger

    1. let player choose a character 
    2. state(card, "active")
    3. modify(card, "bp", 3000, "thisTurn")

33.

    Play this Field in an Active state. 
    [Main] [Rest this card] [1 Per Turn] You can only use this effect during turns in which you use an Event Card.
    All characters on your area gains +1000 BP during this turn.

    1. check if main
    2. check if used an event card 
    3. rest this card
    4. state(card, "resting")
    5. for every character on front and energy modify(card, "bp", 1000, "thisTurn")


34.

    Draw 3 cards, place 2 from your hand to the Outside Area.

    1. draw(player, 3)
    2. let player choose 2 cards
    3. move(card, card.location, player.sideline, "top")
    4. move(card, card.location, player.sideline, "top")

    Draw trigger

    1. move(card, card.location, player.hand, "top")


35.

    If there is a <Sukuna's Finger> on your Outside Area, this character generates +1 energy.

    1. check if there's a finger in sideline
    2. modify(card, "gen", 1, "")

    Color Trigger

    1. let player choose 1 of opponent's front line with <= 3500 bp and bounce it
    2. move(card, card.location, player.opponent.hand, "top")

36.

    [On Play] Add up to 1 Event Card without <Special> or <Final> from your Outside Area to the hand.

    1. check if played
    2. let player choose an event card from sideline that ISN'T special or final
    3. move(card, card.location, player.hand, "top")


37.

    [Your Turn] If you placed a card from your hand or deck to the Outside Area during this turn, 
    this character gets +500 BP.

    1. check if your turn
    2. if sidelined a card from hand or deck
    3. modify(card, "bp", 500, "thisTurn")

    Draw trigger

    1. move(card, card.location, player.hand, "top")



38.

    [On Play] Choose up to 1 character on your opponent's Front Line with BP 3500 or less. 
    If there are 1~2 <Sukuna's Fingers> on your Outside Area, return the chosen character to your hand. 
    If there are 3 or more <Sukuna's Fingers> on your Outside Area, Retire the chosen character instead.

    1. check if have 1+ sukuna finger
    2. let player choose character on opponent's front line with <= 3500 bp
    3. if 1-2 fingers
    4. move(card, card.location, player.opponent.hand, "top")
    5. if 3+ fingers
    6. move(card, card.location, player.opponent.sideline, "top")

    Color Trigger

    1. let player choose 1 of opponent's front line with <= 3500 bp and bounce it
    2. move(card, card.location, player.opponent.hand, "top")

39.

    [Raid] <Itadori Yuuji> 
    [On Play] Choose up to 1 of your opponent's Front Line characters with BP 4000 or
    less and return it to the hand.

    1. if raided give abilities
    2. check on play
    3. choose a character on opponent's front with <= 4000 bp
    4. move(card, card.location, player.opponent.hand, "top")

    Raid trigger

    1. if have required character
    2. if have required energy
    3. allow raid
    4. raid(card, card)
    5. otherwise
    6. move(card, card.location, player.opponent.sideline, "top")

40.

    [When Attacking] Draw 1 card

    1. check if attacking
    2. draw(player, 1)

41.

    If you have 15 or less cards in your deck, this character gains [Impact (1) ]. 
    [On Play] You may place 7 Cards from your Outside Area to the Remove Area. If you did, Draw 3 cards.

    1. check if have 15 or less cards in deck
    2. card.card.numericModifiers.add(Impact, 1)
    3. check if played
    4. CHOOSE to send 7 cards from sideline to discard
    5. draw(player, 3)

    Color Trigger

    1. let player choose 1 of opponent's front line with <= 3500 bp and bounce it
    2. move(card, card.location, player.opponent.hand, "top")


42.

    2 [Raid] <Nanami Kento> 
    If you have 15 or less cards in your deck, this character gains
     : +1000 BP, [Damage (2) ] and  [Impact (1) ] . 
    [On Retire] You may place 2 cards from the top of your deck to the Outside Area. 
    If you did, choose up to 1 of your opponent's Front Line characters, rest it.

    1. raid to get abilities
    2. check if have 15 or less cards in deck
    3. modify(card, "bp", 1000, "")
    4. card.card.numericModifiers.add(Damage, 2)
    5. card.card.numericModifiers.add(Impact, 1)
    6. when sidelined
    7. CHOOSE to move 2 cards from top of deck to the outside area
    8. move(card, card.location, player.sideline, "top")
    9. move(card, card.location, player.sideline, "top")
    10. let player CHOOSE up to 1 opponent front line
    11. state(card, "resting")


    Raid trigger

    1. if have required character
    2. if have required energy
    3. allow raid
    4. raid(card, card)
    5. otherwise
    6. move(card, card.location, player.opponent.sideline, "top")


43.

    [On Play] Choose up to 1 Field card from your opponent's area, place it on the bottom of your opponent's deck.

    1. check if played
    2. choose a FIELD on opponent's area
    3. move(card, card.location, player.opponent.deck, "bottom")

44.
    3 Play this Field in an Active state. 
    [Main] [Rest this card] Choose 1 <Sukuna> on your area. 
    It gains all the following effects during this turn dependent 
    on the number of <Sukuna's Fingers> on your Outside area :  
    •2 or more: [Damage (2) ]  
    •3 or more: [Sniper] ,  
    •4 or more: [Impact +1]

    1. check if main
    2. check for sukuna
    3. if 2 sukuna fingers
    4. card.card.numericModifiers.add(Damage, 2)
    5. if 3 sukuna fingers
    6. card.card.booleanModifiers.add(Sniper)
    7. if 4 sukuna fingers
    8. card.card.numericModifiers.add(Impact, 1)



    Get trigger

    1. move(card, card.location, player.hand, "top")


45.

    Choose 1 of your opponent's Front Line character with a BP of 5000 or less and return it to its owner's hand.
    If there is an <Itadori Yuuji> on your area, retire it instead.

    1. let player choose character on opponent's front line with <= 5000 bp
    2. if there is an <Itadori Yuuji> on your area
    3. move(card, card.location, player.opponent.sideline, "top")
    4. otherwise
    5. move(card, card.location, player.opponent.hand, "top")

    Special trigger

    1. let player choose a character on opponent's front line
    2. move(card, card.location, player.opponent.sideline, "top")

46.

    Choose 1 of your opponent's Front Line characters with a BP of 5000 or less, 
    place it at the top or bottom of your opponent's deck, your opponent chooses. 
    If you have <Nanami Kento> on your area you choose instead.

    1. let player choose a character on opponent's front line with <= 5000 bp
    2. check if you have nanami kento on your area
    3. let player choose top of bottom
    4. move(card, card.location, player.opponent.deck, "top"/"bottom")
    5. otherwise let opponent choose
    6. move(card, card.location, player.opponent.deck, "top"/"bottom")

    Special trigger

    1. let player choose a character on opponent's front line
    2. move(card, card.location, player.opponent.sideline, "top")

47.

    [Raid] <Itadori Yuji> 
    [Your Turn] If there is 1 or more <Sukuna's Finger> in your Outside Area, 
    this character gets +1000 BP. If there are 2 or more, this character gets [Impact (1) ]. 
    [On Play] Draw 2 cards and place 1 card from your hand to the Outside Area.

    1. if raid give abiliities
    2. check if your turn
    3. if sukuna fingeri n sideline
    4. modify(card, "bp", 1000, "thisTurn")
    5. if there are 2+ sukuna finger
    6. card.card.numericModifiers.add(Impact, 1)
    7. check if played
    8. draw(player, 2)
    9. let player choose a card from hand to move to sideline
    10. move(card, card.location, player.sideline, "top")

    Raid trigger

    1. if have required character
    2. if have required energy
    3. allow raid
    4. raid(card, card)
    5. otherwise
    6. move(card, card.location, player.opponent.sideline, "top")

48.

    [On Play] Choose up to 1 character on your opponent's area with BP 3000 or less and return it to the hand.

    1. let player choose 1 character on opponent area with <= 3000 bp and bounce it
    2. move(card, card.location, player.opponent.hand, "top")

49.

    Play this character and set it to active. 
    [Double Block] 
    [Your Turn] This character gets +500 BP. 
    [When Attacking] Choose up to [1] character on your opponent's Front Line with BP 1500 or higher and it 
    gets -1000 BP during this turn. Get additional [+1] for each <Sukuna's Finger> on your Outside Area.

    1. state(card, "active")
    2. card.card.booleanModifiers.add(DoubleBlock)
    3. check if your turn
    4. modify(card, "bp", 500, "thisTurn")
    5. check if attacking
    6. let player choose [1] character on opponent front with 1500+ bp
    7. modify(card, "bp", -1000, "thisTurn")
    8. for each sukuna finger in sideline, repeat that ability
    9. modify(card, "bp", -1000, "thisTurn")

    Active trigger

    1. let player choose a character 
    2. state(card, "active")
    3. modify(card, "bp", 3000, "thisTurn")

50.

    [On Play] Look at the top 2 card of your deck. 
    Place any number of cards among them to the top of your deck in any order and place 
    the rest at the bottom of your deck in any order.

    1. check if played
    2. scry top 2 cards of deck
    3. if player picked neither card, move both to bottom of deck in CHOSEN order
    4. if player picked 1 card, move that card to top of deck and the other to bottom of deck
    5. if player picked both cards, move them to top of deck in CHOSEN order

51.

    [Raid] <Nanami Kento>
    [On Play] Choose up to 1 on your opponent's Front Line and give it 
    This character cannot attack until the start of your next turn.
    [When Attacking]  Place the top card of your deck to the Outside Area. 
    Then, if you have 15 or less cards in your deck, draw up to 1 card and all
     characters on your opponent's Front Line with BP 1500 or higher gets -1000 BP during this turn.

     1. if raid give abilities
     2. check if played
     3. let player choose a character on opponent front line and freeze it from ATTACKING but not blocking
     4. check if attacking
     5. move(player.deck[player.deck.length - 1], player.deck[player.deck.length - 1].location, player.sideline, "top")
     6. check if you have 15 or less cards in deck
     7. CHOOSE to draw 1 card
     8. draw(player, 1)
     9. for all characters on opponent fornt line with 1500+ bp
     10. modify(card, "bp", -1000, "thisTurn")

    Raid trigger

    1. if have required character
    2. if have required energy
    3. allow raid
    4. raid(card, card)
    5. otherwise
    6. move(card, card.location, player.opponent.sideline, "top")   

52.

    [Raid] <Itadori Yuji> 
    [On Play] Choose 1 of your opponent's Frontline Characters and rest it. 
    Next time it would set to active it doesn't. Look at the top 5 cards of your deck. 
    Reveal 1 <Sukuna's Finger>or<Malevolent Shrine> and add it to your hand. 
    Place the remaining at the bottom of your deck.

    1. give abilties if raid
    2. check if played
    3. let player choose opponent front line character
    4. state(card, "resting")
    5. state(card, "frozen")
    6. scry top 5
    7. reveal a sukuna finger or shrine
    8. move(card, card.location, player.hand, "top")
    9. put the rest at bottom of deck in CHOSEN order
    10. move(card, card.location, player.deck, "bottom")

    Get trigger

    1. move(card, card.location, player.hand, "top")

53.

    [When Attacking] Choose both 1 other character from your Front Line and 1 other character from your
    Energy Line, you may switch their position.

    1. check if attacking
    2. let player choose a different character on front and a different character on energy
    3. can CHOOSE to switch their positions
    4. move(card, card.location, player.frontLine, "top")
    5. move(card, card.location, player.energyLine, "top")

    Active trigger

    1. let player choose a character 
    2. state(card, "active")
    3. modify(card, "bp", 3000, "thisTurn")    

54.

    [Impact (1) ] 
    [On Play] [When in Frontline] Your opponent returns 1 of their Front Line characters to hand.

    1. card.card.numericModifiers.add(Impact, 1)
    2. check if played
    3. check if in front
    4. let opponent choose 1 of their front 
    5. move(card, card.location, player.opponent.hand, "top")

55.

    [Your Turn][When in Frontline] If there are 1 or more <Sukuna's Finger> on your Outside Area, 
    reduce the energy requirement of <Sukuna> cards in your hand by 1. 
    If there are 4 or more <Sukuna's Finger> on your Outside Area, it's by 2 instead.
    [On Play] Draw 1 card, place 1 card from your hand to the Outside Area.

    1. check if your turn
    2. check if in front
    3. check if there's a sukuna finger in sideline
    4. reduce energy requirement of sukuna cards in hand
    5. modify(card, "cost", -1, "")
    6. if there's 4+ sukuna fingers
    7. modify(card, "cost", -2, "")
    8. check if played
    9. draw(player, 1)
    10. let player choose a card in hand
    11. move(card, card.location, player.sideline, "top")

    Active trigger

    1. let player choose a character 
    2. state(card, "active")
    3. modify(card, "bp", 3000, "thisTurn")    

56.

    [Impact (1) ] 
    [On Play] [When in Frontline] Your opponent returns 1 of their Front Line character to its owner's hand.
    If you have 2-3 <Sukuna's Finger> in your Outside Area, return 2 instead.
    If you have 4 <Sukuna's Finger> in your Outside Area, return 3 instead.

    1. card.card.numericModifiers.add(Impact, 1)
    2. check if played
    3. check if in front
    4. let opponent choose 1 of their front
    5. move(card, card.location, player.opponent.hand, "top")
    6. check if you have 2-3 sukuna fingers
    7. if so, let opponent choose 2
    8. check if you have 4 sukuna fingers
    9. if so, let opponent choose 3

    Get trigger

    1. move(card, card.location, player.hand, "top")

57.

    [Raid] <Yuji Itadori> 
    [Impact (1) ] 
    [On Play] Choose 1 of the following effects. If there are 3 <Sukuna's Finger> on your Outside Area, 
    it's 2 instead. If there are 4 <Sukuna's Finger> on your Outside Area, it's all instead.
    • Draw 1 card and your opponent places 1 card from their hand to the Outside Area.
    • All characters on your opponent's Front Line with BP 2500 or more get -2000 BP during this turn.
    • Choose up to 1 character on your opponent's Front Line with BP 3500 or less and retire it.

    1. if raid give abilities
    2. card.card.numericModifiers.add(Impact, 1)
    3. check if played
    4. let player CHOOSE an effect
    5. if 3 sukuna fingers, CHOOSE a second of the remaining 2
    6. if 4 sukuna fingers, do all of them
    7. draw(player, 1)
    8. opponent chooses a card from their hand
    9. move(card, card.location, player.opponent.sideline, "top")
    10. all character on opponent front with 2500 bp or more
    11. modify(card, "bp", -2000, "thisTurn")
    12. let player choose 1 character on opponent front with <= 3500 bp
    13. move(card, card.location, player.opponent.sideline, "top")

    Raid trigger

    1. if have required character
    2. if have required energy
    3. allow raid
    4. raid(card, card)
    5. otherwise
    6. move(card, card.location, player.opponent.sideline, "top")   

58.

    If there is  <Sukuna> on your Front Line, reduce the required energy of this card in your hand by 2.
    Choose 1 character on your opponent's Front Line with original BP of 4000 or higher and retire it. Draw 2 cards.

    1. check if sukuna on front
    2. modify(card, "cost", -2, "")
    3. let play choose 1 character on opponent frone with ORIGINAL bp of 4000+ bp
    4. move(card, card.location, player.opponent.sideline, "top")
    5. draw(player, 2)

*/

// Interpret the shared ability data. Choices pause a serializable queue, so completed steps never replay.
import type {
    Ability,
    AbilityTiming,
    CardAction,
    CardFilter,
    Condition,
    CountSpec,
    ContinuousMod,
    Duration,
    Side,
    Step,
    TargetRef,
    Value,
    ZoneName,
} from "../../shared/src/abilityTypes";
import type { CardInstance } from "../../shared/src/card";
import type { GameState, PlayerState } from "../../shared/src/gameTypes";
import type {
    AbilityExecution,
    EffectChoice,
    EffectResolution,
    PlayerId,
} from "../../shared/src/effectTypes";
import { SHARED_TRIGGERS } from "../../shared/src/triggers";
import { move, play, state, gameOver } from "./gameActions";
import { canPlaceOnFrontLine, canChangeLine, canSwapLines, canMoveInPhase } from "./boardRules";
export type { EffectChoice, EffectResolution, PlayerId } from "../../shared/src/effectTypes";

export interface EffectContext {
    game: GameState;
    controllerId: PlayerId;
    source: CardInstance;
    execution?: AbilityExecution;
}
function resolveCombatEnergyReplacement(game: GameState, choice: EffectChoice): void {
    const combat = runtime(game).combat!;
    const defender = findInstance(game, combat.replacementTargetId ?? "");
    const defenderOwner = owner(game, defender);
    const player = game[defenderOwner];
    const ids = choice.targetInstanceIds ?? [];
    if (ids.length !== 1 || !player.energyLine.some(card => card.instanceId === ids[0]))
        throw new Error("Choose one card from the energy line to remove.");
    moveWithEffects(findInstance(game, ids[0]), player.removal, "top", {
        game,
        source: findInstance(game, combat.attackerId),
        controllerId: combat.controllerId,
    });
    moveWithEffects(defender, player.energyLine, "top", {
        game,
        source: findInstance(game, combat.attackerId),
        controllerId: combat.controllerId,
    });
    delete combat.replacementTargetId;
    combat.stage = "damage";
}
const seats: PlayerId[] = ["player1", "player2"];
const zones = [
    "deck",
    "hand",
    "life",
    "frontLine",
    "energyLine",
    "sideline",
    "removal",
    "event",
    "ap",
] as const;
export function runtime(game: GameState) {
    return (game.effects ??= {
        queue: [],
        used: [],
        history: [],
        playedEvents: [],
        timed: [],
        nextId: 1,
    });
}
export function recordExtraDraw(game: GameState, side: PlayerId, count = 1): void {
    if (count <= 0) return;
    const draws = runtime(game).extraDraws ??= [];
    const current = draws.find(item => item.side === side && item.turn === game.turn);
    if (current) current.count += count;
    else draws.push({ side, turn: game.turn, count });
}
export function getPlayerId(game: GameState, player: PlayerState): PlayerId {
    const id = seats.find((id) => game[id] === player);
    if (!id) throw new Error("Player is not part of this game.");
    return id;
}
export function allInstances(game: GameState): CardInstance[] {
    return seats.flatMap((id) => zones.flatMap((zone) => game[id][zone]));
}
export function findInstance(game: GameState, id: string): CardInstance {
    const cards = allInstances(game);
    const card = cards.find(card => card.instanceId === id) ?? cards.flatMap(card => card.stackedInstances ?? []).find(card => card.instanceId === id);
    if (!card) throw new Error("Ability source or target no longer exists.");
    return card;
}
function owner(game: GameState, card: CardInstance): PlayerId {
    const id = seats.find((id) => zones.some((zone) => game[id][zone].includes(card)));
    if (!id) throw new Error("Card does not belong to this game.");
    return id;
}
function sideId(side: Side, context: EffectContext): PlayerId {
    return side === "self"
        ? context.controllerId
        : context.controllerId === "player1"
          ? "player2"
          : "player1";
}
export function totalEnergy(player: PlayerState, activeOnly = false): number {
    return [...player.energyLine, ...player.frontLine.filter(card => card.effectiveKeywords?.frontEnergy)].filter(card => !activeOnly || card.active).reduce((sum, card) => sum + card.energyGeneration, 0);
}
export function hasName(card: CardInstance, name: string): boolean {
    return [card.card.name, ...(card.card.aliases ?? [])].some(candidate => nameMatches(candidate, name));
}
export function nameMatches(name: string, expected: string): boolean {
    return name.toLowerCase() === expected.toLowerCase();
}
export function hasCharacter(player: PlayerState, name: string): boolean {
    return [...player.frontLine, ...player.energyLine].some(
        (card) => card.card.type === "Character" && hasName(card, name),
    );
}
export function getZoneCards(
    side: Side,
    names: ZoneName[],
    context: EffectContext,
): CardInstance[] {
    const player = context.game[sideId(side, context)];
    return [
        ...new Set(
            names.flatMap((zone) =>
                zone === "area" ? [...player.frontLine, ...player.energyLine] : player[zone],
            ),
        ),
    ];
}
function compare(a: number, op: "<=" | ">=" | "==" | "<", b: number): boolean {
    return op === "<=" ? a <= b : op === ">=" ? a >= b : op === "==" ? a === b : a < b;
}
function eventCount({game,controllerId}:EffectContext) {
    return runtime(game).playedEvents.filter(e=>e.side===controllerId && e.turn===game.turn).length;
}

// Evaluate the extra type where the card is now. Event history is captured only on use.
export function isEventCard(card:CardInstance, game:GameState, side:PlayerId):boolean {
    if (card.card.type==="Event" || card.card.alsoEvent) return true;
    if (card.card.color!=="Purple" || card.card.type!=="Character" || hasName(card,"Makima")) return false;
    return runtime(game).purpleEvents?.[side]===game.turn ||
        game[side].frontLine.some(c=>c.card.id==="CSM-1-022" || c.card.id==="CSM-1-024");
}

export function evaluateValue(value: Value, context: EffectContext): number {
    if (typeof value === "number") return value;
    if ("eventsUsed" in value) return eventCount(context)*value.times;
    if ("sidelineGroupsOfFive" in value)
        return Math.floor(context.game[context.controllerId].sideline.length / 5) * 500 + value.plus;
    if ("availableEnergy" in value) return totalEnergy(context.game[context.controllerId]);
    if ("savedCardEnergy" in value) {
        const savedId = context.execution?.saved[value.savedCardEnergy]?.[0];
        return savedId ? findInstance(context.game, savedId).energyRequired * value.times : 0;
    }
    if ("rememberedBp" in value) return context.execution?.rememberedBp??0;
    if ("revealedBp" in value) return context.execution?.revealedBp ?? -1;
    if ("maxBp" in value) {
        const cards = cardsForCount(value.maxBp, context);
        return cards.length ? Math.max(...cards.map((card) => card.bp)) : 0;
    }
    if ("halfSourceBp" in value) return Math.floor(context.source.bp / 2);
    if ("sidelinedThisTurn" in value)
        return runtime(context.game).history.filter(h => h.turn === context.game.turn && h.key === "fieldToSideline").length * value.times + (value.plus ?? 0);
    if ("if" in value)
        return evaluateValue(
            evaluateCondition(value.if, context) ? value.then : value.else,
            context,
        );
    if ("sum" in value)
        return value.sum.reduce<number>((total, item) => total + evaluateValue(item, context), 0);
    return countMatching(value.count, context) * value.times + (value.plus ?? 0);
}
function countMatching(spec: CountSpec, context: EffectContext): number {
    const cards = cardsForCount(spec, context);
    if (spec.distinctEnergy) return new Set(cards.map(card => card.card.baseEnergyRequired ?? 0)).size;
    if (spec.distinctNames) return new Set(cards.map(card => card.card.name)).size;
    // All Kijin checks use a minimum or an upper play limit, so counting Soei twice
    // preserves every legal choice, including choosing the cheaper card.
    if(spec.side==="self" && spec.filter?.traits?.includes("Kijin"))
        return cards.length+cards.filter(c=>c.card.id==="TSK-2-008" && !c.baseAbilitiesLostUntil).length;
    return cards.length;
}
function cardsForCount(spec: CountSpec, context: EffectContext): CardInstance[] {
    const field = getZoneCards(spec.side, spec.zones, context);
    const saved = spec.saved
        ? (context.execution?.saved[spec.saved] ?? []).map((id) => findInstance(context.game, id))
        : [];
    const stacked = spec.includeFaceDownUnder
        ? field.flatMap((card) => (card.stackedInstances ?? []).filter((under) => !under.faceUp))
        : [];
    const sourceStack = spec.sourceStack
        ? (context.source.stackedInstances ?? []).filter((card) => !card.faceUp)
        : [];
    const matches = [...new Set([...field, ...saved])]
        .filter((card) => matchesCardFilter(card, spec.filter, context));
    return [...new Set([...matches, ...stacked, ...sourceStack])];
}
export function matchesCardFilter(
    card: CardInstance,
    filter: CardFilter = {},
    context: EffectContext,
): boolean {
    const range = (n: number, bounds?: { min?: Value; max?: Value }) =>
        !bounds ||
        ((bounds.min === undefined || n >= evaluateValue(bounds.min, context)) &&
            (bounds.max === undefined || n <= evaluateValue(bounds.max, context)));
    return (
        (!filter.excludeNames?.some(name => hasName(card, name))) &&
        (!filter.sameLine || context.source.location.includes(card)) &&
        range(card.energyGeneration, filter.generation) &&
        (!filter.attacking || runtime(context.game).combat?.attackerId === card.instanceId) &&
        (!filter.matchesDiscard || (context.execution?.saved.discard ?? []).some(id => {
            const discarded = findInstance(context.game, id);
            return discarded.energyRequired === card.energyRequired || discarded.card.baseBp === card.card.baseBp;
        })) &&
        (!filter.anyOf || filter.anyOf.some(option => matchesCardFilter(card, option, context))) &&
        (filter.raid === undefined || !!card.card.raid === filter.raid) &&
        (!filter.restedByAbility || card.restedByAbilityTurn === context.game.turn) &&
        (!filter.canMoveToFront || canChangeLine(context.game[context.controllerId], card, context.source)) &&
        (!filter.canSwapWithSource || canSwapLines(context.game[context.controllerId], card, context.source, context.source)) &&
        (!filter.hasFaceDown || !!card.stackedInstances?.some(c=>!c.faceUp)) &&
        (!filter.noFaceDown || !card.stackedInstances?.some(c => !c.faceUp)) &&
        (!filter.formerRaidBase || !!context.source.sidelinedRaidBases?.includes(card.instanceId)) &&
        (filter.frozen === undefined || card.frozen === filter.frozen) &&
        (!filter.belowBase || card.bp < (card.card.baseBp ?? 0)) &&
        (!filter.hasTraits || !!card.card.traits?.length) &&
        (!filter.types || filter.types.includes(card.card.type) || (filter.types.includes("Event") && isEventCard(card, context.game,
            seats.find(id=>zones.some(zone=>context.game[id][zone].includes(card))) ?? context.controllerId))) &&
        (!filter.colors || filter.colors.some((color) => color === card.card.color)) &&
        (!filter.names || filter.names.some((name) => hasName(card, name))) &&
        (!filter.nameIncludes || filter.nameIncludes.some((name) =>
            [card.card.name, ...(card.card.aliases ?? [])].some(candidate =>
                candidate.toLowerCase().includes(name.toLowerCase()),
            ),
        )) &&
        (!filter.nameAll || [card.card.name, ...(card.card.aliases ?? [])].some((candidate) =>
            filter.nameAll!.every((part) => candidate.toLowerCase().includes(part.toLowerCase())),
        )) &&
        (!filter.traits || filter.traits.some((trait) => card.card.traits?.includes(trait))) &&
        (!filter.noTraits || !card.card.traits?.length) &&
        (!filter.excludeTraits || !filter.excludeTraits.some((trait) => card.card.traits?.includes(trait))) &&
        (!filter.notOnField ||
            ![...context.game[context.controllerId].frontLine, ...context.game[context.controllerId].energyLine]
                .some(fieldCard => fieldCard.card.name === card.card.name)) &&
        (filter.isRaided === undefined || !!card.raided === filter.isRaided) &&
        range(card.card.baseAp ?? 0, filter.ap) &&
        range(
            card.bp,
            (() => {
                if (!filter.bp) return filter.bp;
                const boost =
                    (context.game[context.controllerId].frontLine.some(
                        source => source.card.id === "AOT-2-069",
                    ) ? 1000 : 0) +
                    (runtime(context.game).nextBpRangeBoost?.[context.controllerId]?.turn === context.game.turn
                        ? runtime(context.game).nextBpRangeBoost![context.controllerId]!.n
                        : 0);
                return boost > 0
                    ? {
                        ...filter.bp,
                        max: filter.bp.max === undefined
                            ? undefined
                            : evaluateValue(filter.bp.max, context) + boost,
                    }
                    : filter.bp;
            })(),
        ) &&
        range(card.card.baseBp ?? 0, filter.originalBp) &&
        (
            range(
                seats.some((id) => context.game[id].deck.includes(card))
                    ? card.card.deckEnergyRequired ?? card.energyRequired
                    : card.energyRequired,
                filter.energy,
            ) || (card.alsoEnergy?.some((n) => range(n, filter.energy)) ?? false)
        ) &&
        (!filter.state || card.active === (filter.state === "active")) &&
        (!filter.other || card !== context.source) &&
        (!filter.notTriggers || !filter.notTriggers.includes(card.card.trigger ?? "")) &&
        (!filter.triggers || (card.card.trigger !== undefined && filter.triggers.includes(card.card.trigger))) &&
        (!filter.onLine || context.game[owner(context.game, card)][filter.onLine].includes(card)) &&
        (!filter.raidBaseForSaved || (context.execution?.saved[filter.raidBaseForSaved] ?? []).some(id => hasName(card, findInstance(context.game,id).card.raidTarget ?? ""))) &&
        (!filter.sameNameAsSaved || (context.execution?.saved[filter.sameNameAsSaved] ?? []).some(id => findInstance(context.game, id).card.name === card.card.name)) &&
        (!filter.differentNameFromSaved || !(context.execution?.saved[filter.differentNameFromSaved] ?? []).some(id => findInstance(context.game, id).card.name === card.card.name)) &&
        (!filter.raidTargetOfSource ||
            (card.card.type === "Character" && raidTargetMatches(context.source, card, context)) ) &&
        (filter.faceUp === undefined || card.faceUp === filter.faceUp) &&
        (!filter.notAttackedThisTurn || (card.attacksThisTurn ?? 0) === 0) &&
        (!filter.meetsEnergy || card.energyRequired <= totalEnergy(context.game[context.controllerId])) &&
        (!filter.noTrigger || !card.card.trigger) &&
        (!filter.hasTrigger || !!card.card.trigger) &&
        (!filter.lastLifeSidelined || card.instanceId === runtime(context.game).lastLifeNoTriggerSidelined) &&
        (!filter.matchesDiscardBaseBp || (context.execution?.saved.discard ?? []).some(id => card.card.baseBp === findInstance(context.game, id).bp)) &&
        (!filter.lessThanHighestOtherBp || card.bp < Math.max(-1, ...getZoneCards("self", ["area"], context).filter(c => c.card.type === "Character" && c !== context.source).map(c => c.bp))) &&
        (!filter.hasMainAbility || !!card.card.abilities?.some(ability => ability.timing === "main")) &&
        (!filter.chosenByNichirinThisTurn || card.chosenByNichirinTurn === context.game.turn) &&
        (!filter.notChosenByNichirinThisTurn || card.chosenByNichirinTurn !== context.game.turn) &&
        (!filter.inSaved || (context.execution?.saved[filter.inSaved] ?? []).includes(card.instanceId)) &&
        (!filter.sidelinedByOwnAbility || !!card.sidelinedByOwnAbility) &&
        (!filter.playedThisTurn || card.playedTurn === context.game.turn)
    );
}
function satisfiesPlayCondition(card: CardInstance, context: EffectContext): boolean {
    return !card.card.playCondition ||
        evaluateCondition(card.card.playCondition, { ...context, source: card });
}
function raidTargetMatches(source: CardInstance, target: CardInstance, context: EffectContext): boolean {
    return (!source.card.raidCondition || evaluateCondition(source.card.raidCondition, { ...context, source })) &&
        owner(context.game, source) === owner(context.game, target) &&
        (hasName(target, source.card.raidTarget ?? "") || target.effectiveKeywords?.universalRaidBase===true ||
            (source.card.raidTargetFilter !== undefined &&
                matchesCardFilter(target, source.card.raidTargetFilter, context)) ||
            target.raidPermissionTurn === context.game.turn ||
            (target.card.raidTriggerPermission === true &&
                context.execution?.ability.timing === "trigger"));
}
export function canRaidTarget(game: GameState, controllerId: PlayerId, source: CardInstance, target: CardInstance): boolean {
    const player = game[controllerId];
    return source.card.raid === true &&
        target.card.type === "Character" &&
        [...player.frontLine, ...player.energyLine].includes(target) &&
        raidTargetMatches(source, target, { game, controllerId, source });
}
export function evaluateCondition(cond: Condition, context: EffectContext): boolean {
    const game = context.game;
    switch (cond.condition) {
        case "eventsUsed": return eventCount(context)>=cond.n;
        case "sidelinedName": return runtime(game).history.some(h=>h.side===context.controllerId &&
            h.turn===game.turn && h.key==="fieldToSideline" && h.names?.includes(cond.name));
        case "sidelinedByOwnAbility": return !!context.source.sidelinedByOwnAbility;
        case "movedByAbility": return context.source.movedByAbilityTurn===game.turn;
        case "not": return !evaluateCondition(cond.cond, context);
        case "and":
            return cond.all.every((c) => evaluateCondition(c, context));
        case "or":
            return cond.any.some((c) => evaluateCondition(c, context));
        case "count":
            return compare(
                countMatching(cond.spec, context),
                cond.op,
                evaluateValue(cond.n, context),
            );
        case "life":
        case "deck":
            return compare(
                game[sideId(cond.side, context)][cond.condition].length,
                cond.op,
                evaluateValue(cond.n, context),
            );
        case "selfIn":
            return game[context.controllerId][cond.zone].includes(context.source);
        case "selfState":
            return context.source.active === (cond.state === "active");
        case "did":
            return context.execution?.did ?? false;
        case "history":
            return compare(
                runtime(game).history.filter(
                    (h) =>
                        h.turn === game.turn &&
                        h.key === cond.key &&
                        h.side === sideId(cond.side, context) &&
                        h.caused === sideId(cond.caused, context),
                ).length,
                cond.op,
                cond.n,
            );
        case "canPayAP": return game[context.controllerId].ap.some(card => card.faceUp && card.active);
        case "revealedBp": return (context.execution?.revealedBp ?? -1) >= cond.min;
        case "restedByOwnAbility": return context.source.restedByOwnAbilityTurn === game.turn;
        case "restedByAbility": return context.source.restedByAbilityTurn === game.turn;
        case "noFaceDownWhenSidelined": return !context.source.hadFaceDownAtExit;
        case "playedFromDeckThisTurn": return game.effects?.playedFromDeck?.[context.controllerId] === game.turn;
        case "fieldUnderAtLeast": return fieldUnder(context).length >= cond.n &&
            !!context.source.stackedInstances?.some(card => card.faceUp);
        case "outsideFieldAndSideline": return !getZoneCards("self", ["area", "sideline"], context).includes(context.source);
        case "hasFaceDown": return !!context.source.stackedInstances?.some(card => !card.faceUp);
        case "playedThisTurn": return context.source.playedTurn === game.turn;
        case "firstAttack": return runtime(game).combat?.attackerId === context.source.instanceId && context.source.attacksThisTurn === 1;
        case "sourceAttackCount": return compare(context.source.attacksThisTurn ?? 0, cond.op, cond.n);
        case "battleSidelined": return context.source.battleSidelinedTurn === game.turn;
        case "canMoveSelfToFront": {
            const side = game[context.controllerId];
            return side.energyLine.includes(context.source) && canChangeLine(side, context.source, context.source) &&
                canPlaceOnFrontLine(side, context.source);
        }
        case "paidCharacterAP": return !!game.effects?.paidCharacters?.some(p =>
            p.turn === game.turn && p.side === context.controllerId && (!cond.other || p.id !== context.source.instanceId));
        case "redEnergyFour": return game[context.controllerId].energyLine.reduce((n,c) =>
            n + (c.card.color === "Red" ? c.energyGeneration : 0), 0) >= 4;
        case "usedPaidMain": return context.source.paidMainTurn === game.turn;
        case "eventUnused": return !runtime(game).playedEvents.some(event => event.turn === game.turn && event.side === context.controllerId && event.name === context.source.card.name);
        case "energyAtLeast": return totalEnergy(game[context.controllerId]) >= cond.n;
        case "totalLifeAtMost": return game.player1.life.length + game.player2.life.length <= cond.n;
        case "rememberedBpAtLeast": return (context.execution?.rememberedBp ?? -1) >= cond.n;
        case "faceDownCountAtExit": return (context.source.faceDownCountAtExit ?? 0) >= cond.n;
        case "savedCount": return cond.keys.reduce((n, key) => n + (context.execution?.saved[key]?.length ?? 0), 0) >= cond.min;
        case "selectedMatches": return (context.execution?.selected ?? []).some(id => matchesCardFilter(findInstance(game, id), cond.filter, context));
        case "ownSidelined": return runtime(game).history.some(h => h.turn === game.turn && h.side === context.controllerId && h.key === "fieldToSideline");
        case "effectSidelined": return runtime(game).history.some(h => h.turn === game.turn && h.key === "fieldToSideline" && !h.battle);
        case "selectedCanRaid": return (context.execution?.selected ?? []).some(id => {
            const source = findInstance(game, id);
            return source.card.raid && getZoneCards("self", ["area"], context).some(target => raidTargetMatches(source, target, context));
        });
        case "activeTurn": return game.activePlayer === context.controllerId;
        case "paidApDuringAttackPhase":
            return (runtime(game).paidApDuringAttackPhase ?? []).some(
                payment => payment.side === context.controllerId && payment.turn === game.turn,
            );
        case "performedExtraDraw":
            return (runtime(game).extraDraws ?? []).some(
                draw =>
                    draw.turn === game.turn &&
                    draw.side === sideId(cond.side ?? "self", context) &&
                    draw.count > 0,
            );
        case "faceUpCards": {
            const count = cond.sides.reduce((total, side) => {
                const player = game[sideId(side, context)];
                return total + cond.zones.reduce(
                    (zoneCount, zone) => zoneCount + player[zone].filter(card => card.faceUp).length,
                    0,
                );
            }, 0);
            return compare(count, cond.op, cond.n);
        }
        case "triggerActivatedThisTurn":
            return (runtime(game).activatedTriggers ?? []).some(
                item => item.turn === game.turn &&
                    (cond.side === undefined || item.side === sideId(cond.side, context)),
            );
        case "drewFaceDown": return context.execution?.drewFaceDown === true;
        case "discardedThisTurn": return runtime(game).history.some(h=>h.turn===game.turn &&
            h.side===context.controllerId && h.key==="handToSideline");
        case "playedByCharacter": return context.source.playedFromAbilityTurn===game.turn &&
            context.source.playedFromAbilitySourceType==="Character" && context.source.playedByTriggerTurn!==game.turn;
        case "playedName": return !!game.effects?.playedNames?.some(p=>p.side===context.controllerId &&
            p.turn===game.turn && p.names.includes(cond.name));
        case "raidBaseEnergy": {
            const base=[...(context.source.stackedInstances??[])].reverse().find(c=>c.faceUp);
            return !!context.source.raided && (base?.card.baseEnergyRequired??-1)>=cond.min;
        }
        case "sidelinedCount": return runtime(game).history.filter(h=>h.turn===game.turn &&
            h.key==="fieldToSideline" && (!cond.otherOwn || (h.side===context.controllerId &&
            h.instanceId!==context.source.instanceId))).length>=cond.n;
        case "selectedAtLeast": return (context.execution?.selected.length??0)>=cond.n;
        case "abilityDeployed": return game.effects?.deployedTurn?.[context.controllerId]===game.turn;
        case "attackerRaided": {
            const id=game.effects?.combat?.attackerId;
            return !!id && !!findInstance(game,id).raided;
        }
        case "attackingBaseBp": {
            const attackerId = runtime(game).combat?.attackerId;
            if (!attackerId) return false;
            return compare(findInstance(game, attackerId).card.baseBp ?? 0, cond.op, cond.n);
        }
        case "playedTraitFromHand":
            return (runtime(game).usedHandTraits ?? []).some(
                (played) =>
                    played.side === context.controllerId &&
                    played.turn === game.turn &&
                    played.traits.includes(cond.trait),
            );
        case "playedFromHand": return context.source.playedFromHand === true;
        case "playedFromSidelineThisTurn": return context.source.playedFromSidelineTurn === game.turn;
        case "allyPlayedFromSidelineThisTurn":
            return runtime(game).playedFromSideline?.[context.controllerId] === game.turn;
        case "attackedName":
            return (runtime(game).attackedNames ?? []).some(
                (item) => item.side === context.controllerId && item.turn === game.turn && item.names.includes(cond.name),
            );
        case "sourceRaided": return context.source.raided === true;
        case "playedFromAbility":
            return context.source.playedFromAbilityTurn === game.turn &&
                (context.source.playedFromAbilitySourceType === "Character" ||
                    context.source.playedFromAbilitySourceType === "Event");
        case "lastPlayedFromHand": return context.execution?.lastPlayedFromHand === true;
        case "sidelinedFromDeckThisTurn": return context.source.sidelinedFromDeckTurn === game.turn;
        case "sidelinedFromHandByRedKenshin":
            return context.source.sidelinedFromHandByRedKenshinTurn === game.turn;
        case "sourceBp": return compare(context.source.bp, cond.op, cond.n);
        case "playedEventNamed":
            return runtime(game).playedEvents.some(
                event => event.side === context.controllerId &&
                    event.turn === game.turn &&
                    !!event.name &&
                    cond.names.includes(event.name),
            );
        case "attackingCharacterHasImpact": {
            const attackerId = runtime(game).combat?.attackerId;
            return !!attackerId && !!findInstance(game, attackerId).effectiveKeywords?.impact;
        }
        case "opposingCharacterSidelined": return runtime(game).history.some(h => h.turn === game.turn && h.side !== context.controllerId && h.key === "fieldToSideline");
        case "opposingFrontCharacterSidelined": return runtime(game).history.some(
            h => h.turn === game.turn &&
                h.side !== context.controllerId &&
                h.key === "fieldToSideline" &&
                h.fromZone === "frontLine",
        );
        case "playedEventThisTurn":
            return runtime(game).playedEvents.some(
                (h) => h.turn === game.turn && h.side === context.controllerId,
            );
        case "sentToSidelineThisTurn":
            return runtime(game).history.some(
                (h) => h.turn === game.turn && h.side === context.controllerId && h.key !== "fieldToSideline",
            );
        case "returnedToHandThisAttackPhase":
            return runtime(game).history.some(
                history => history.key === "areaToHand" &&
                    history.side === context.controllerId &&
                    history.turn === game.turn &&
                    history.phase?.startsWith("attack") &&
                    history.cardColor === cond.color &&
                    history.cardTraits?.includes(cond.trait),
            );
        case "meetsEnergy":
            return (
                totalEnergy(game[context.controllerId]) >= playPrice(game, context.controllerId, context.source, true).energy
            );
        case "energyGenAtLeast": return totalEnergy(game[context.controllerId]) >= cond.n;
        case "playedCharacterWithTrigger":
            return (runtime(game).playedCardMeta ?? []).some(
                (item) => item.turn === game.turn && item.side === context.controllerId && item.type === "Character" && item.trigger === cond.trigger,
            );
        case "playedCardBaseApAtLeast":
            return (runtime(game).playedCardMeta ?? []).some(
                (item) => item.turn === game.turn && item.side === context.controllerId && item.baseAp >= cond.n,
            );
        case "noSameCardNumberOnField":
            return ![...game[context.controllerId].frontLine, ...game[context.controllerId].energyLine]
                .some((c) => c !== context.source && c.card.id === context.source.card.id);
        case "oppFrontBelowBaseCount":
            return getZoneCards("opponent", ["frontLine"], context).filter(
                (c) => c.card.type === "Character" && c.bp < (c.card.baseBp ?? 0),
            ).length >= cond.n;
        case "bpAboveBase":
            return getZoneCards("self", ["area"], context).some(
                (c) => c.card.type === "Character" && c.bp > (c.card.baseBp ?? 0),
            );
        case "equalEnergyGen":
            return totalEnergy(game.player1) === totalEnergy(game.player2);
        case "chosenByNichirinThisTurn":
            return context.source.chosenByNichirinTurn === game.turn;
        case "inAttackPhase":
            return game.gamePhase.startsWith("attack");
        case "sidelinedAllyOnPlayThisTurn":
            return context.source.sidelinedAllyOnPlayTurn === game.turn;
        case "discardedBy":
            return (runtime(game).discardedSources ?? []).some(
                item =>
                    item.turn === game.turn &&
                    item.side === context.controllerId &&
                    ((cond.types?.includes(item.type) ?? false) ||
                        (cond.names?.some(name => item.names.includes(name)) ?? false)),
            );
        case "raidedThisTurn":
            return (runtime(game).raidedCards ?? []).some(
                item =>
                    item.turn === game.turn &&
                    item.side === context.controllerId &&
                    (!cond.color || item.color === cond.color) &&
                    (!cond.names || cond.names.some(name => item.names.includes(name))),
            );
    }
}
export function resolveTargetRef(target: TargetRef, context: EffectContext): CardInstance[] {
    return target.ref === "self"
        ? [context.source]
        : target.ref === "saved"
          ? (context.execution?.saved[target.key] ?? []).map((id) => findInstance(context.game, id))
          : target.ref === "savedKeys"
            ? target.keys.flatMap((key) => context.execution?.saved[key] ?? []).map((id) => findInstance(context.game, id))
          : target.ref === "selected"
            ? (context.execution?.selected ?? []).map((id) => findInstance(context.game, id))
            : getZoneCards(target.side, target.zones, context).filter((card) =>
                  matchesCardFilter(card, target.filter, context),
              );
}
function eligible(ability: Ability, context: EffectContext): boolean {
    const player = context.game[context.controllerId];
    const inArea = [...player.frontLine, ...player.energyLine].includes(context.source);
    return (
        !(context.source.suppressedTurnAbilitiesTurn === context.game.turn && ability.turn === "self") &&
        (!ability.requiresRaid || context.source.raided === true) &&
        (!ability.turn ||
            (context.game.activePlayer === context.controllerId) === (ability.turn === "self")) &&
        (ability.zone
            ? player[ability.zone].includes(context.source)
            : ability.timing === "trigger" ||
              ability.condition?.condition === "outsideFieldAndSideline" || ability.timing === "ownDiscard" || ability.timing === "milledByOwner" || ability.timing === "redChihiroDiscard" || ability.timing === "whenSidelined" || ability.timing === "returnedToHand" ||
              inArea ||
              ((ability.timing === "attackPhaseEnd" || ability.timing === "attackPhaseStart") && player.event.includes(context.source)) ||
              (ability.timing === "onPlay" && player.event.includes(context.source))) &&
        (!ability.condition || evaluateCondition(ability.condition, context))
    );
}
export function playPrice(
    game: GameState,
    id: PlayerId,
    source: CardInstance,
    raid: boolean,
    raidTarget?: CardInstance,
) {
    const context = { game, source, controllerId: id };
    const discount = raid && source.card.raidDiscount;
    let energy = source.energyRequired, ap = source.apCost;
    if (discount && (!discount.condition || evaluateCondition(discount.condition, context))) {
        if (discount.energy) energy -= evaluateValue(discount.energy, context);
        ap -= discount.ap ?? 0;
    }
    const targetDiscount = raid ? raidTarget?.card.raidTargetDiscount : undefined;
    const targetDiscountMatches =
        !!targetDiscount &&
        (
            targetDiscount.sourceNames?.some(name => hasName(source, name)) ||
            targetDiscount.sourceTraits?.some(trait => source.card.traits?.includes(trait))
        ) &&
        (!targetDiscount.fromHand || source.location === game[id].hand) &&
        (!targetDiscount.targetLine || game[id][targetDiscount.targetLine].includes(raidTarget!));
    if (targetDiscountMatches && targetDiscount) {
        energy -= targetDiscount.energy ?? 0;
        ap -= targetDiscount.ap ?? 0;
    }
    if (source.card.faceDownTargetDiscount && game[sideId("opponent", context)].frontLine.some(c => c.card.type === "Character" && c.bp <= 5000 && c.stackedInstances?.some(base => !base.faceUp)))
        energy -= source.card.faceDownTargetDiscount;
    if (source.card.traits?.includes("Specified Slot") && game.effects?.nextSpecifiedSlotDiscount?.[id] === game.turn)
        ap--;
    if (source.card.name === "Ken Kaneki" && (source.card.baseEnergyRequired ?? 0) >= 5 && game.effects?.nextKenDiscount?.[id] === game.turn) ap--;
    if (!hasName(source, "Satoru Gojo") && game.effects?.nextNonGojoDiscount?.[id] === game.turn) ap--;
    if (game[id].hand.includes(source))
        for (const d of game.effects?.nextEnergy ?? [])
            if (d.side === id && d.turn === game.turn && (d.filter ? matchesCardFilter(source, d.filter, { game, controllerId: id, source }) : (d.name ? hasName(source, d.name) : false))) energy -= d.n;
    const nextDiscount = game.effects?.nextCardApDiscounts?.find(
        item =>
            item.side === id &&
            item.turn === game.turn &&
            (item.baseAp === undefined || item.baseAp === source.card.baseAp) &&
            (!item.filter || matchesCardFilter(source, item.filter, context)),
    );
    if (nextDiscount && game[id].hand.includes(source)) ap -= nextDiscount.n;
    return { energy: Math.max(0, energy), ap: Math.max(0, ap) };
}
export function availableAbilities(source: CardInstance, turn: number): Ability[] {
    const printed = source.baseAbilitiesLostUntil
        ? (source.card.abilities??[]).filter(a=>a.timing==="trigger")
        : source.card.abilities ?? [];
    const delayed: Ability[] = source.attackEndEffect ? [{
        timing:"opponentAttackEnd",steps:source.attackEndEffect.effect==="return"
            ? [{do:"act",target:{ref:"self"},action:{action:"toHand"}}]
            : [{do:"uncoverTop"}]
    }] : [];
    const copied = source.copiedMain?.turn === turn ? [source.copiedMain.ability] : [];
    const granted = source.grantedAbilities?.turn === turn ? source.grantedAbilities.abilities : [];
    const raidBaseAbilities = source.card.copyRaidBaseAbilities && source.raided
        ? (source.stackedInstances?.[source.stackedInstances.length - 1]?.card.abilities ?? [])
            .filter(ability => ability.timing === "onPlay" || ability.timing === "whenAttacking")
        : [];
    return [...printed, ...copied, ...granted, ...delayed, ...raidBaseAbilities];
}
const ARMED_TIMING_LABELS: Partial<Record<AbilityTiming, string>> = {
    whenAttacking: "When Attacking ready",
    whenBlocked: "When Blocked ready",
    whenUnblocked: "When Unblocked ready",
    whenAttacksAndWins: "When winning battle ready",
    whenAttacksAndLoses: "When losing battle ready",
    whenBlocking: "When Blocking ready",
    whenSidelined: "When Sidelined ready",
    attackPhaseStart: "Attack Phase start ready",
    attackPhaseEnd: "Attack Phase end ready",
    endPhaseStart: "End Phase start ready",
    turnStart: "Turn start ready",
    enemyAttacking: "When opponent attacks ready",
    opponentAttackEnd: "After opponent attack ready",
    allyAttacking: "When ally attacks ready",
    allyAttackEnd: "After ally attacks ready",
    allyWins: "When ally wins battle ready",
    allyLosesBattle: "When ally loses battle ready",
};
const ATTACK_TRIGGER_TIMINGS = new Set<AbilityTiming>([
    "whenAttacking",
    "whenBlocked",
    "whenUnblocked",
    "whenAttacksAndWins",
    "whenAttacksAndLoses",
]);
export function getArmedEffects(
    game: GameState,
    controllerId: PlayerId,
    card: CardInstance,
): string[] {
    const player = game[controllerId];
    const inFront = player.frontLine.includes(card);
    const inEnergy = player.energyLine.includes(card);
    if (!inFront && !inEnergy) return [];
    const effects: string[] = [];
    const pushUnique = (label: string) => {
        if (label && !effects.includes(label)) effects.push(label);
    };
    const printed = card.baseAbilitiesLostUntil
        ? (card.card.abilities ?? []).filter(a => a.timing === "trigger")
        : card.card.abilities ?? [];
    const copiedCount = card.copiedMain?.turn === game.turn ? 1 : 0;
    const grantedCount = card.grantedAbilities?.turn === game.turn ? card.grantedAbilities.abilities.length : 0;
    const delayedCount = card.attackEndEffect ? 1 : 0;
    const grantedStart = printed.length + copiedCount;
    const delayedStart = grantedStart + grantedCount;
    const delayedEnd = delayedStart + delayedCount;
    const context = { game, controllerId, source: card };
    const pending = game.effects?.pending;
    if (pending && pending.abilityIndex >= 0 && pending.sourceInstanceId === card.instanceId) {
        pushUnique("Effect resolving");
    }
    const queue = game.effects?.queue ?? [];
    if (queue.some(item => item.sourceInstanceId === card.instanceId && item.abilityIndex >= 0)) {
        pushUnique("Effect queued");
    }
    const abilities = availableAbilities(card, game.turn);
    const canAttackNow =
        game.activePlayer === controllerId &&
        card.active &&
        !card.cannotAttack &&
        (inFront || Boolean(card.effectiveKeywords?.attackFromEnergy));
    abilities.forEach((ability, index) => {
        if (!ability.timing) return;
        const isGranted = index >= grantedStart && index < delayedStart;
        const isDelayed = index >= delayedStart && index < delayedEnd;
        if (isDelayed) {
            pushUnique(
                card.attackEndEffect?.effect === "return"
                    ? "Returns to hand after opponent's attack"
                    : "Uncovers top card after opponent's attack",
            );
            return;
        }
        if (ability.timing === "main" || ability.timing === "attackPhase" || ability.timing === "trigger" || ability.timing === "onPlay") {
            return;
        }
        const labelBase = ARMED_TIMING_LABELS[ability.timing];
        if (!labelBase) return;
        if (!canActivateAbility(card, index, context)) return;
        if (isGranted) {
            if (ATTACK_TRIGGER_TIMINGS.has(ability.timing) && !canAttackNow) return;
            if (ability.timing === "whenBlocking" && (!card.active || !inFront)) return;
            const suffix = ability.oncePerTurn ? " (Once Per Turn)" : "";
            pushUnique(`Granted: ${labelBase}${suffix}`);
            return;
        }
        if (
            !ability.condition &&
            ability.timing !== "attackPhaseStart" &&
            ability.timing !== "attackPhaseEnd" &&
            ability.timing !== "endPhaseStart" &&
            ability.timing !== "turnStart" &&
            ability.timing !== "enemyAttacking"
        ) {
            return;
        }
        if (ATTACK_TRIGGER_TIMINGS.has(ability.timing) && !canAttackNow) return;
        if (ability.timing === "whenBlocking" && (!card.active || !inFront)) return;
        if (
            (ability.timing === "attackPhaseStart" ||
                ability.timing === "attackPhaseEnd" ||
                ability.timing === "endPhaseStart" ||
                ability.timing === "turnStart") &&
            game.activePlayer !== controllerId &&
            ability.turn !== "opponent"
        ) return;
        if (ability.timing === "enemyAttacking" && game.activePlayer === controllerId) return;
        pushUnique(labelBase);
    });
    if (card.bounceAtBattleEnd) pushUnique("Returns to hand at end of battle");
    if (card.readyLockedBy?.length) pushUnique("Cannot become active while lock remains");
    if (card.heldThroughAttack) pushUnique("Frozen: stays resting until end of owner's next attack phase");
    if (card.heldByFront?.length) pushUnique("Frozen: stays resting while locking character remains on front line");
    if (card.frozen) pushUnique("Frozen: skips next ready");
    return effects;
}
function usageKey(source: CardInstance, ability: Ability, index: number, id: PlayerId) {
    return ability.namedOnce ? id + ":" + source.card.name + ":" + ability.timing : source.instanceId + ":" + index;
}
export function canActivateAbility(
    source: CardInstance,
    index: number,
    context: EffectContext,
): boolean {
    const ability = availableAbilities(source, context.game.turn)[index];
    // A main action must be able to complete its opening payment before it is offered.
    const first = ability?.steps?.[0];
    if (ability?.timing === "main" && (first?.do === "fromHand" || first?.do === "recover") &&
        first.exact && !canPaySteps([first], context)) return false;
    return (
        !!ability &&
        !ability.steps?.some(s=>s.do==="modes" && s.modes.every(m=>m.onceKey &&
            runtime(context.game).used.includes(context.controllerId+":mode:"+m.onceKey))) &&
        eligible(ability, context) &&
        (!(ability.oncePerTurn || ability.namedOnce) ||
            !runtime(context.game).used.includes(usageKey(source, ability, index, context.controllerId))) &&
        (ability.costs ?? []).filter(c => c.cost === "discard").length <= context.game[context.controllerId].hand.length &&
        (ability.costs ?? []).every((cost) =>
            cost.cost === "discard" ? context.game[context.controllerId].hand.length > 0 :
            cost.cost === "payAP" ? (source.waivedAPTurn === context.game.turn || (source.card.discardInsteadOfAP && context.game[context.controllerId].hand.length > 0) || context.game[context.controllerId].ap.some((card) => card.faceUp && card.active)) :
            cost.cost === "restSelf"
                ? source.active
                : [
                      ...context.game[context.controllerId].frontLine,
                      ...context.game[context.controllerId].energyLine,
                  ].includes(source),
        )
    );
}
function recordAttackPhaseApPayment(game: GameState, side: PlayerId): void {
    if (!game.gamePhase.startsWith("attack")) return;
    const payments = runtime(game).paidApDuringAttackPhase ??= [];
    if (!payments.some(payment => payment.side === side && payment.turn === game.turn))
        payments.push({ side, turn: game.turn });
}
function recordCharacterPayment(context: EffectContext) {
    if (context.source.card.type !== "Character") return;
    const effects = runtime(context.game);
    effects.paidCharacters = (effects.paidCharacters ?? []).filter(p => p.turn === context.game.turn);
    effects.paidCharacters.push({ turn: context.game.turn, side: context.controllerId, id: context.source.instanceId });
}
export function payAbilityCosts(ability: Ability, context: EffectContext): void {
    for (const cost of ability.costs ?? []) {
        if (cost.cost === "discard") continue;
        if (cost.cost === "payAP") {
            recordAttackPhaseApPayment(context.game, context.controllerId);
            context.source.paidMainTurn = context.game.turn;
            if (context.source.waivedAPTurn !== context.game.turn && !context.source.card.discardInsteadOfAP) {
                recordCharacterPayment(context);
                state(context.game[context.controllerId].ap.find(card => card.active && card.faceUp)!, "resting");
            }
        }
        else if (cost.cost === "restSelf") { context.source.restedByAbilityTurn = context.game.turn; state(context.source, "resting"); }
        else
            moveWithEffects(
                context.source,
                context.game[context.controllerId].sideline,
                "top",
                context,
            );
    }
}
export function recordEffectHistory(
    card: CardInstance,
    to: CardInstance[],
    context: EffectContext,
): void {
    const id = owner(context.game, card),
        player = context.game[id];
    if (to === player.sideline && (card.location === player.hand || card.location === player.deck)) {
        if (card.location === player.deck) card.sidelinedFromDeckTurn = context.game.turn;
        if (
            card.location === player.hand &&
            context.source.card.color === "Red" &&
            hasName(context.source, "Kenshin Himura")
        )
            card.sidelinedFromHandByRedKenshinTurn = context.game.turn;
        runtime(context.game).history.push({
            key: card.location === player.hand ? "handToSideline" : "deckToSideline",
            side: id,
            caused: context.controllerId,
            turn: context.game.turn,
        });
    }
}
function powerSubstitutes(game: GameState, side: PlayerId, target: CardInstance) {
    if (target.card.id!=="CSM-1-061" || target.bp<500 ||
        runtime(game).used.includes("power:"+target.instanceId)) return [];
    return game[side].frontLine.filter(c=>c!==target && c.card.type==="Character" && c.bp>=4000);
}

export function moveWithEffects(
    card: CardInstance,
    to: CardInstance[],
    position: "top" | "bottom",
    context: EffectContext,
): void {
    const id = owner(context.game, card),
        player = context.game[id];
    if (to === player.sideline && card.effectiveKeywords?.sideliningImmune) return;
    if (
        to === player.sideline &&
        card.effectiveKeywords?.cannotBeSidelinedByCharacter &&
        context.source.card.type === "Character" &&
        owner(context.game, context.source) !== id &&
        !runtime(context.game).combat
    )
        return;
    if (to === player.sideline && card.card.id === "HTR-2-035" && !card.playedFromHand)
        to = player.removal;
    const backWasUsedFromHand = card.card.id === "HTR-2-035" && card.playedFromHand;
    const wasArea = [...player.frontLine, ...player.energyLine].includes(card);
    if(wasArea && card.effectiveKeywords?.discardToUncover && card.raided && player.hand.length &&
        context.controllerId!==id && context.execution?.steps[0]?.do!=="replaceRaidExit" &&
        (context.execution || card.battleSidelinedTurn===context.game.turn)){
        const zone=(["sideline","hand","deck","removal","life"] as const).find(z=>player[z]===to);
        if(zone){
            const step:Step={do:"replaceRaidExit",id:card.instanceId,zone,position,side:id};
            if(context.execution?.steps.length)context.execution.steps.splice(1,0,step);
            else runtime(context.game).queue.push({controllerId:context.controllerId,sourceInstanceId:context.source.instanceId,
                abilityIndex:-1,ability:{},steps:[step],selected:[],saved:{},did:false});
            return;
        }
    }
    if(wasArea && to===player.sideline && card.bp>0 && card.effectiveKeywords?.discardInsteadOfSideline &&
        player.hand.length && context.execution?.steps.length && context.execution.steps[0].do!=="discardReplacement"){
        context.execution.steps.splice(1,0,{do:"discardReplacement",side:id,id:card.instanceId});
        return;
    }
    if (wasArea && to===player.sideline && context.execution?.steps[0]?.do!=="replacePower" &&
        powerSubstitutes(context.game,id,card).length) {
        const step:Step={do:"replacePower",id:card.instanceId,side:id};
        if (context.execution?.steps.length) context.execution.steps.splice(1,0,step);
        else runtime(context.game).queue.push({controllerId:context.controllerId,sourceInstanceId:context.source.instanceId,
            abilityIndex:-1,ability:{},steps:[step],selected:[],saved:{},did:false});
        return;
    }
    const ownDiscard = card.location === player.hand && to === player.sideline && context.controllerId === id && !!context.execution;
    const ichigoDiscard = card.location===player.hand && to===player.sideline &&
        context.controllerId===id && context.source.card.color==="Blue" && hasName(context.source,"Ichigo Kurosaki") &&
        (player.frontLine.includes(context.source)||player.energyLine.includes(context.source));
    const recovered = card.location === player.sideline && to === player.hand && context.controllerId === id && !!context.execution;
    const fromOwnDeck = card.location === player.deck && context.controllerId === id;
    if (to === player.sideline || to === player.hand) {
        delete card.sidelinedRaidBases;
        if (wasArea && card.raided && card.stackedInstances?.length)
            card.sidelinedRaidBases = card.stackedInstances.filter(c => c.faceUp).map(c => c.instanceId);
    }
    if (wasArea && to === player.sideline && context.controllerId !== id && card.effectiveKeywords?.bounceSpecialTriggerOnSideline && context.execution?.ability.timing === "trigger" && context.source.card.trigger === "special" && context.game[context.controllerId].event.includes(context.source))
        moveWithEffects(context.source, context.game[context.controllerId].hand, "top", context);
    if (wasArea && to !== player.frontLine && to !== player.energyLine) {
        clearDeparture(context.game,card);
        delete card.attackEndEffect;
        delete card.movedByAbilityTurn;
        if (wasArea && to === player.sideline && id === context.controllerId && context.execution?.ability.timing === "onPlay" && card !== context.source)
            context.source.sidelinedAllyOnPlayTurn = context.game.turn;
        card.sidelinedByOwnAbility = id===context.controllerId && !!context.execution && card.battleSidelinedTurn!==context.game.turn;
        card.hadFaceDownAtExit = !!card.stackedInstances?.some(base => !base.faceUp);
        card.faceDownCountAtExit = card.stackedInstances?.filter(base => !base.faceUp).length ?? 0;
        if (card.effectiveKeywords?.returnInstead && to !== player.hand && (context.execution || card.battleSidelinedTurn === context.game.turn))
            to = player.hand;
    }
    if (wasArea && to === player.hand)
        runtime(context.game).history.push({
            key: "areaToHand",
            fromZone: card.location === player.frontLine ? "frontLine" : "energyLine",
            cardColor: card.card.color,
            cardTraits: [...(card.card.traits ?? [])],
            phase: context.game.gamePhase,
            side: id,
            caused: context.controllerId,
            turn: context.game.turn,
        });
    const fromAreaLine = (card.location === player.frontLine || card.location === player.energyLine)
        ? card.location
        : undefined;
    if (to === player.deck && position === "top") {
        const oldTop = player.deck[player.deck.length - 1];
        if (oldTop && oldTop !== card) oldTop.faceUp = false;
    }
    if (wasArea && to === player.sideline && card.card.type === "Character")
        runtime(context.game).history.push({
            key: "fieldToSideline",instanceId:card.instanceId,
            names:[card.card.name,...(card.card.aliases??[])],
            fromZone: card.location === player.frontLine ? "frontLine" : "energyLine",
            battle: context.source === card ? false : !!runtime(context.game).combat && card.battleSidelinedTurn === context.game.turn,
            side: id,
            caused: context.controllerId,
            turn: context.game.turn,
        });
    recordEffectHistory(card, to, context);
    move(card, card.location, to, position);
    if (to !== player.event) delete card.requiresFaceDownTarget;
    card.faceUp = to !== player.deck && to !== player.life;
    if (wasArea && ![player.frontLine, player.energyLine].includes(to)) {
        delete card.raidPermissionTurn;
        card.statModifiers = [];
        delete card.copiedMain;
        // Leave-field triggers still need their granted abilities when queued.
        delete card.readyLockedBy;
        for (const other of allInstances(context.game)) if (other.readyLockedBy?.includes(card.instanceId)) {
            other.readyLockedBy = other.readyLockedBy.filter(id => id !== card.instanceId);
            if (!other.readyLockedBy.length) delete other.readyLockedBy;
        }
        delete card.waivedAPTurn;
        delete card.paidMainTurn;
        delete card.restedByAbilityTurn;
        delete card.restedByOwnAbilityTurn;
        card.attacksThisTurn = 0;
        card.frozen = false;
        runtime(context.game).timed = runtime(context.game).timed.filter(
            (effect) => effect.targetId !== card.instanceId,
        );
        if (card.stackedInstances?.length) {
            for (const stacked of card.stackedInstances) {
                const dest = card.card.id === "KMY-3-021" && !card.baseAbilitiesLostUntil && to === player.hand && stacked.faceUp
                    ? player.hand
                    : player.sideline;
                stacked.cardStack = undefined;
                stacked.stackedInstances = undefined;
                stacked.statModifiers = [];
                stacked.raided = false;
                stacked.location = dest;
                stacked.faceUp = true;
                stacked.active = false;
                stacked.frozen = false;
                dest.push(stacked);
            }
            card.stackedInstances = undefined;
        }
        card.cardStack = undefined;
    }
    if (ownDiscard) queueTriggeredAbilities(context.game, id, card, "ownDiscard", context.source);
    if(ichigoDiscard) queueTriggeredAbilities(context.game,id,card,"ichigoDiscard",context.source);
    if (recovered) {
        runtime(context.game).history.push({ key: "sidelineToHand", turn: context.game.turn, side: id, caused: id });
        queueTriggeredAbilities(context.game, id, card, "recoveredToHand", context.source);
    }
    if (wasArea && to === player.hand) queueTriggeredAbilities(context.game, id, card, "returnedToHand");
    if (to === player.sideline && fromOwnDeck && context.execution)
        queueTriggeredAbilities(context.game, id, card, "milledByOwner");
    if (to === player.sideline && (wasArea || !/^(KGR|SLG|SAO|CSM|TSK|BLC|IYS|KJ8|RLY|EVA|FMA|BCV|OPM|YYH|NIK|CGH|KMY)-/.test(card.card.id)))
        queueTriggeredAbilities(context.game, id, card, "whenSidelined", context.source);
    if (wasArea && to === player.sideline) {
        for (const ally of [...player.frontLine, ...player.energyLine])
            queueTriggeredAbilities(context.game, id, ally, "allySidelined", card);
        if (fromAreaLine === player.frontLine && context.game.activePlayer !== id) {
            const active = context.game[context.game.activePlayer];
            for (const unit of [...active.frontLine, ...active.energyLine])
                queueTriggeredAbilities(context.game, context.game.activePlayer, unit, "oppFrontSidelined", card);
        }
    }
    if (wasArea && ![player.frontLine, player.energyLine].includes(to))
        queueTriggeredAbilities(context.game, id, card, "whenLeavesField");
    if (fromAreaLine && (to === player.frontLine || to === player.energyLine) && to !== fromAreaLine)
        notifyLineMove(card, context);
    if (wasArea && to !== player.frontLine && to !== player.energyLine) {
        // Leave-field triggers see the abilities the card had immediately before leaving.
        delete card.grantedAbilities;
        delete card.baseAbilitiesLostUntil;
    }
    if (to === player.sideline && card.card.type === "Character") {
        const effects = runtime(context.game);
        const watchers = effects.watchedSidelined ?? [];
        for (const watcher of watchers.filter((watcher) =>
            watcher.expiresTurn >= context.game.turn && watcher.targetIds.includes(card.instanceId),
        )) {
            effects.queue.push({
                sourceInstanceId: watcher.sourceInstanceId,
                controllerId: watcher.controllerId,
                abilityIndex: -1,
                ability: {},
                steps: [...watcher.steps],
                selected: [],
                saved: {},
                did: false,
            });
        }
        effects.watchedSidelined = watchers.filter((watcher) =>
            watcher.expiresTurn >= context.game.turn && !watcher.targetIds.includes(card.instanceId),
        );
    }
    if (backWasUsedFromHand && to === player.sideline) delete card.playedFromHand;
    if (wasArea && ![player.frontLine, player.energyLine].includes(to)) card.raided = false;
}
export function queueTriggeredAbilities(
    game: GameState,
    controllerId: PlayerId,
    source: CardInstance,
    timing: Ability["timing"], eventSource?: CardInstance, orderGroup = runtime(game).nextId++,
): void {
    if (
        timing === "whenBlocking" &&
        game.effects?.suppressOpponentBlockEffectsTurn === game.turn &&
        controllerId !== game.activePlayer
    )
        return;
    availableAbilities(source, game.turn).forEach((ability, index) => {
        if (ability.eventSourceName && (!eventSource || !hasName(eventSource, ability.eventSourceName))) return;
        const context = { game, controllerId, source };
        if (ability.eventSourceFilter && (!eventSource || !matchesCardFilter(eventSource, ability.eventSourceFilter, context))) return;
        if (ability.timing === timing && canActivateAbility(source, index, context)) {
            if (ability.oncePerTurn || ability.namedOnce) runtime(game).used.push(usageKey(source, ability, index, controllerId));
            runtime(game).queue.push({
                sourceInstanceId: source.instanceId,
                controllerId,
                abilityIndex: index,
                ability,
                steps: [...(ability.steps ?? [])],
                selected: [],
                saved: eventSource ? { eventSource: [eventSource.instanceId] } : {},
                did: false,
                orderGroup,
                ...(timing==="ichigoDiscard" && eventSource && {saved:{ichigo:[eventSource.instanceId]}}),
                ...(timing === "recoveredToHand" && { recoveredBy: eventSource?.card.name }),
            });
        }
    });
}
export function activateAbility(
    game: GameState,
    controllerId: PlayerId,
    source: CardInstance,
    index: number,
): EffectResolution[] {
    const context = { game, controllerId, source };
    const ability = availableAbilities(source, game.turn)[index];
    const validPhase =
        (ability?.timing === "main" && game.gamePhase.startsWith("main")) ||
        (ability?.timing === "attackPhase" && game.gamePhase.startsWith("attack"));
    if (
        runtime(game).queue.length ||
        !validPhase ||
        game.activePlayer !== controllerId ||
        !canActivateAbility(source, index, context)
    )
        throw new Error("This ability cannot be activated now.");
    const execution: AbilityExecution = {
        sourceInstanceId: source.instanceId,
        controllerId,
        abilityIndex: index,
        ability,
        steps: [...(ability.steps ?? [])],
        selected: [],
        saved: {},
        did: false,
        costsPaid: true,
    };
    runtime(game).queue.push(execution);
    const discards = (ability.costs ?? []).filter(c => c.cost === "discard").length;
    if (discards) execution.steps.unshift({ do: "fromHand", min: discards, max: discards, to: "sideline", exact: true });
    for (const cost of ability.costs ?? []) {
        const discard: Step = { do: "fromHand", min: 1, max: 1, to: "sideline", exact: true };
        if (cost.cost === "payAP" && source.card.discardInsteadOfAP && source.waivedAPTurn !== game.turn) {
            const payment = [];
            if (game[controllerId].ap.some(card => card.faceUp && card.active)) payment.push({ label: "Pay 1 AP", steps: [{ do: "payAP" } as Step] });
            if (game[controllerId].hand.length) payment.push({ label: "Discard one card", steps: [discard] });
            execution.steps.unshift({ do: "modes", count: 1, modes: payment });
        }
    }
    // Preserve the identities before a sideline cost dismantles the stack.
    for (const cost of ability.costs ?? [])
        if (cost.cost === "sidelineSelf" && cost.saveStackAs)
            execution.saved[cost.saveStackAs] = (source.stackedInstances ?? []).map(c => c.instanceId);
    payAbilityCosts(ability, context);
    refreshContinuousEffects(game);
    runtime(game).used.push(usageKey(source, ability, index, controllerId));
    for (const ally of [...game[controllerId].frontLine, ...game[controllerId].energyLine]) queueTriggeredAbilities(game, controllerId, ally, "allyMain", source);
    const otherSide: PlayerId = controllerId === "player1" ? "player2" : "player1";
    for (const oppChar of [...game[otherSide].frontLine, ...game[otherSide].energyLine]) queueTriggeredAbilities(game, otherSide, oppChar, "oppActivateMain", source);
    return resolveAbilityQueue(game);
}
export function addTimedEffect(
    card: CardInstance,
    action: CardAction,
    duration: Duration | undefined,
    context: EffectContext,
): void {
    runtime(context.game).timed.push({
        targetId: card.instanceId,
        controllerId: context.controllerId,
        action,
        ...(duration === "battle" ? { endOfBattle: true } : {}),
        opponentTurnOnly: duration === "opponentNextTurn",
        ...(duration === "untilNextTurn" || duration === "opponentNextTurn"
            ? { expiresAtStartOf: context.controllerId }
            : { expiresTurn: context.game.turn }),
    });
}
export function expireTimedEffects(game: GameState, boundary: "start" | "end"): void {
    const effects = runtime(game);
    effects.timed = effects.timed.filter((effect) =>
        boundary === "end"
            ? effect.expiresTurn !== game.turn
            : effect.expiresAtStartOf !== game.activePlayer,
    );
    if (boundary === "end") {
        effects.extraDraws = (effects.extraDraws ?? []).filter(item => item.turn !== game.turn);
        effects.activatedTriggers = (effects.activatedTriggers ?? []).filter(item => item.turn !== game.turn);
        effects.nextCardApDiscounts = (effects.nextCardApDiscounts ?? []).filter(item => item.turn !== game.turn);
        for (const card of allInstances(game))
            card.statModifiers = card.statModifiers.filter(
                (mod) => mod.duration === "permanent" || mod.duration === "whileActive",
            );
    } else {
        effects.used = [];
        effects.history = [];
        for(const mark of effects.marks??[]){
            if(mark.side===game.activePlayer || mark.turn>=game.turn)continue;
            const field=[...game[mark.side].frontLine,...game[mark.side].energyLine];
            const source=field.find(c=>c.instanceId===mark.source);
            const target=[...game[game.activePlayer].frontLine,...game[game.activePlayer].energyLine]
                .find(c=>c.instanceId===mark.target);
            if(!source&&!target)continue;
            effects.queue.push({sourceInstanceId:source?.instanceId??target!.instanceId,controllerId:mark.side,
                abilityIndex:-1,ability:{},steps:[{do:"resolveMark"}],selected:target?[target.instanceId]:[],
                saved:{retreat:source?[source.instanceId]:[]},did:false});
        }
        effects.marks=effects.marks?.filter(mark=>mark.turn>=game.turn);
        effects.playedNames = [];
        effects.playedEvents = [];
        effects.playedCardMeta = (effects.playedCardMeta ?? []).filter((m) => m.turn === game.turn);
        effects.raidedCards = (effects.raidedCards ?? []).filter((m) => m.turn === game.turn);
        effects.discardedSources = (effects.discardedSources ?? []).filter((m) => m.turn === game.turn);
        delete effects.lastLifeNoTriggerSidelined;
        delete effects.nextBpRangeBoost;
        effects.usedHandTraits = (effects.usedHandTraits ?? []).filter((played) => played.turn !== game.turn);
        effects.watchedPlays = (effects.watchedPlays ?? []).filter((watch) => watch.turn === game.turn);
        for (const card of allInstances(game)) {
            if (card.baseAbilitiesLostUntil===game.activePlayer) delete card.baseAbilitiesLostUntil;
            if (card.attackEndEffect?.until===game.activePlayer) delete card.attackEndEffect;
            card.blocksThisTurn = 0; card.attacksThisTurn = 0;
        }
    }
    refreshContinuousEffects(game);
}
function expireBattleEffects(game: GameState): void {
    runtime(game).timed = runtime(game).timed.filter(effect => !effect.endOfBattle);
    for (const card of allInstances(game)) {
        if (!card.bounceAtBattleEnd) continue;
        delete card.bounceAtBattleEnd;
        if (card.location === game[owner(game, card)].frontLine || card.location === game[owner(game, card)].energyLine)
            moveWithEffects(card, game[owner(game, card)].hand, "top", { game, source: card, controllerId: owner(game, card) });
    }
    refreshContinuousEffects(game);
}
function releaseFrontHolds(game:GameState,source:CardInstance){
    for(const card of allInstances(game))if(card.heldByFront?.includes(source.instanceId)){
        card.heldByFront=card.heldByFront.filter(id=>id!==source.instanceId);
        if(!card.heldByFront.length)delete card.heldByFront;
    }
}
function clearDeparture(game:GameState,card:CardInstance){
    releaseFrontHolds(game,card);
    delete card.heldByFront;
    delete card.heldThroughAttack;
    delete card.playedByTriggerTurn;
    for(const mark of game.effects?.marks??[]){
        if(mark.target===card.instanceId)delete mark.target;
        if(mark.source===card.instanceId)mark.source="";
    }
}
function swapPartners(step: Extract<Step, { do: "chooseSwap" }>, context: EffectContext) {
    const player = context.game[context.controllerId];
    const energy = player.energyLine.filter(c => matchesCardFilter(c, step.energy, context));
    return player.frontLine.filter(c => matchesCardFilter(c, step.front, context))
        .map(front => ({ front, partners: energy.filter(back => canSwapLines(player, front, back, context.source)) }))
        .filter(pair => pair.partners.length);
}

function exchangeLines(a: CardInstance, b: CardInstance, context: EffectContext, phase = false): boolean {
    const id = owner(context.game, a);
    const player = context.game[id];
    if (!canSwapLines(player, a, b, phase ? undefined : context.source, id !== context.controllerId)) return false;
    const first = a.location, second = b.location;
    first[first.indexOf(a)] = b;
    second[second.indexOf(b)] = a;
    a.location = second;
    b.location = first;
    if (phase) a.movedTurn = b.movedTurn = context.game.turn;
    notifyLineMove(a, context);
    notifyLineMove(b, context);
    return true;
}

export function notifyLineMove(card: CardInstance, context: EffectContext): void {
    if(context.game[owner(context.game,card)].energyLine.includes(card))releaseFrontHolds(context.game,card);
    if (card.card.type !== "Character" || context.game.gamePhase.startsWith("move")) return;
    const id = owner(context.game, card);
    const player = context.game[id];
    card.movedByAbilityTurn=context.game.turn;
    queueTriggeredAbilities(context.game, id, card, "whenMoved", card);
    for (const ally of [...player.frontLine, ...player.energyLine])
        queueTriggeredAbilities(context.game, id, ally, "allyMoved", card);
}
export function notifyCardPlayed(card: CardInstance, controllerId: PlayerId, game: GameState): void {
    (runtime(game).playedNames??=[]).push({side:controllerId,turn:game.turn,names:[card.card.name,...(card.card.aliases??[])]});
    (runtime(game).playedCardMeta??=[]).push({side:controllerId,turn:game.turn,type:card.card.type,trigger:card.card.trigger,baseAp:card.card.baseAp??0});
    if (card.raided)
        (runtime(game).raidedCards ??= []).push({ side: controllerId, turn: game.turn, names: [card.card.name, ...(card.card.aliases ?? [])], color: card.card.color });
    if(card.card.type==="Character" && card.playedFromAbilityTurn===game.turn)
        (runtime(game).deployedTurn??={})[controllerId]=game.turn;
    for (const ally of [...game[controllerId].frontLine, ...game[controllerId].energyLine])
        if (ally !== card) queueTriggeredAbilities(game, controllerId, ally, "allyPlayed", card);
    const effects = runtime(game);
    const watchers = effects.watchedPlays ?? [];
    if (!watchers.length) return;
    const remaining: typeof watchers = [];
    for (const watcher of watchers) {
        if (
            watcher.controllerId === controllerId &&
            watcher.turn === game.turn &&
            matchesCardFilter(card, watcher.filter, { game, source: card, controllerId })
        ) {
            effects.queue.push({
                sourceInstanceId: card.instanceId,
                controllerId,
                abilityIndex: -1,
                ability: {},
                steps: [...watcher.steps],
                selected: [],
                saved: {},
                did: false,
            });
        } else {
            remaining.push(watcher);
        }
    }
    effects.watchedPlays = remaining;
}
export function applyCardAction(
    targets: CardInstance[],
    action: CardAction,
    context: EffectContext,
): void {
    if (action.action === "swapChosenPair") {
        if (targets.length === 2) exchangeLines(targets[0], targets[1], context);
        return;
    }
    for (const card of targets) {
        const player = context.game[owner(context.game, card)];
        switch (action.action) {
            case "uncoverRaid":
                if(card.raided && card.stackedInstances?.some(base=>base.faceUp)) uncoverRaidBase({...context,controllerId:owner(context.game,card),source:card});
                break;
            case "uncoverRaidToHand":
                if(card.raided && card.stackedInstances?.some(base=>base.faceUp)) uncoverRaidBase({...context,controllerId:owner(context.game,card),source:card}, true);
                break;
            case "holdWhileFront":
                if (card.active && card.effectiveKeywords?.resistRestAndBounce && owner(context.game, card) !== context.controllerId) break;
                if(context.game[context.controllerId].frontLine.includes(context.source))
                    (card.heldByFront??=[]).push(context.source.instanceId);
                break;
            case "holdThroughAttack":
                if (card.effectiveKeywords?.resistRestAndBounce && owner(context.game, card) !== context.controllerId) break;
                card.heldThroughAttack=true;
                // Apply the same rest protections and triggers as a normal rest effect.
                applyCardAction([card],{action:"rest"},context);
                break;
            case "rest": {
                if(card.effectiveKeywords?.resistRestAndBounce && owner(context.game,card)!==context.controllerId)break;
                const wasFront = owner(context.game, card) === context.controllerId && player.frontLine.includes(card);
                const wasActive = card.active;
                if (wasActive && owner(context.game, card) === context.controllerId) card.restedByOwnAbilityTurn = context.game.turn;
                if (wasActive) card.restedByAbilityTurn = context.game.turn;
                state(card, "resting");
                if (card.restedByAbilityTurn === context.game.turn)
                    queueTriggeredAbilities(context.game, owner(context.game, card), card, "whenRestedByAbility");
                if (wasActive && wasFront && owner(context.game, card) === context.controllerId)
                    for (const ally of [...player.frontLine, ...player.energyLine])
                        queueTriggeredAbilities(context.game, owner(context.game, card), ally, "allyRestedByOwnAbility", card);
                break;
            }
            case "activate":
                state(card, "active");
                break;
            case "bounceAtBattleEnd":
                card.bounceAtBattleEnd = true;
                break;
            case "stayStuck":
                if (card.active && card.effectiveKeywords?.resistRestAndBounce && owner(context.game, card) !== context.controllerId) break;
                state(card, "frozen");
                break;
            case "suppressTurnAbilities":
                card.suppressedTurnAbilitiesTurn = context.game.turn;
                break;
            case "grantAbility":
                if (card.grantedAbilities?.turn !== context.game.turn)
                    card.grantedAbilities = { turn: context.game.turn, abilities: [] };
                card.grantedAbilities.abilities.push(action.ability);
                break;
            case "sideline":
                moveWithEffects(card, player.sideline, "top", context);
                break;
            case "toRemoval": moveWithEffects(card, player.removal, "top", context); break;
            case "lockReady":
                if (card.active && card.effectiveKeywords?.resistRestAndBounce && owner(context.game, card) !== context.controllerId) break;
                (card.readyLockedBy ??= []).push(context.source.instanceId);
                break;
            case "copyMains": {
                const mains = (card.card.abilities ?? []).filter(a => a.timing === "main");
                if (context.source.grantedAbilities?.turn !== context.game.turn) context.source.grantedAbilities = { turn: context.game.turn, abilities: [] };
                context.source.grantedAbilities.abilities.push(...mains);
                break;
            }
            case "loseBaseAbilities":
                card.baseAbilitiesLostUntil=context.controllerId;
                break;
            case "stripStack":
                for(const base of card.stackedInstances??[]){
                    base.location=player.sideline;
                    base.faceUp=true;
                    base.active=false;
                    base.raided=false;
                    delete base.cardStack;
                    delete base.stackedInstances;
                    player.sideline.push(base);
                }
                delete card.cardStack;
                delete card.stackedInstances;
                card.raided=false;
                break;
            case "becomeRaidBase": {
                const source=context.source;
                if (source===card || card.raided || !source.location.includes(source)) break;
                putUnder(card,source);
                source.faceUp=true;
                card.raided=true;
                break;
            }
            case "toHand":
                if(card.effectiveKeywords?.cannotBounce || (card.effectiveKeywords?.resistRestAndBounce && owner(context.game,card)!==context.controllerId)){
                    if(context.execution)context.execution.did=false;
                    break;
                }
                moveWithEffects(card, player.hand, "top", context);
                card.faceUp = true;
                break;
            case "toDeckBottom":
                moveWithEffects(card, player.deck, "bottom", context);
                break;
            case "toDeckTop":
                moveWithEffects(card, player.deck, "top", context);
                break;
            case "toLife":
                moveWithEffects(card, player.life, "top", context);
                break;
            case "faceUp":
                card.faceUp = true;
                break;
            case "allowRaid":
                card.raidPermissionTurn = context.game.turn;
                break;
            case "copyPaidMain": {
                const abilities = availableAbilities(card, context.game.turn).filter(a => a.timing === "main" && a.costs?.some(c => c.cost === "payAP"));
                if (abilities.length === 1) context.source.copiedMain = { turn: context.game.turn, ability: abilities[0] };
                else if (abilities.length) context.execution?.steps.splice(1, 0, { do: "modes", count: 1, modes: abilities.map((ability, i) => ({ label: "Copy main ability " + (i + 1), steps: [{ do: "copyMain", ability }] })) });
                break;
            }
            case "waiveAP": card.waivedAPTurn = context.game.turn; break;
            case "swapLine": {
                if (card !== context.source) {
                    exchangeLines(context.source, card, context);
                } else if (canChangeLine(player, card, context.source)) {
                    context.execution?.steps.splice(1, 0, { do: "moveOtherLine", instanceId: card.instanceId });
                }
                break;
            }
            case "attachSource": {
                const source = context.source;
                if ((!player.sideline.includes(source) && !player.event.includes(source)) || (!action.allowMultiple && card.stackedInstances?.some(c => !c.faceUp))) break;
                putUnder(card,source);
                break;
            }
            case "attachFaceDownToTarget": {
                const host = context.source;
                if (!player.sideline.includes(card) || host === card) break;
                player.sideline.splice(player.sideline.indexOf(card), 1);
                card.faceUp = false;
                card.active = false;
                card.location = [];
                (host.stackedInstances ??= []).push(card);
                (host.cardStack ??= []).push(card.card);
                break;
            }
            case "playRested":
                if (action.line === "frontLine"
                    ? canPlaceOnFrontLine(player, card) && !card.card.cannotPlayToFrontLine
                    : player.energyLine.length < 4 && !card.card.cannotPlayToEnergyLine) {
                    moveWithEffects(card, player[action.line], "top", context);
                    card.active = !!action.active;
                    delete card.battleSidelinedTurn;
                    card.playedTurn = context.game.turn;
                    card.playedFromAbilityTurn = context.game.turn;
                    card.playedFromAbilitySourceType = context.source.card.type;
                    if(owner(context.game,card)!==context.controllerId){
                        delete card.playedFromAbilityTurn;
                        delete card.playedFromAbilitySourceType;
                    }
                    notifyCardPlayed(card, owner(context.game, card), context.game);
                    if (!action.suppressEntry) queueTriggeredAbilities(context.game, owner(context.game, card), card, "onPlay");
                }
                break;
            case "playActiveToFront":
                if (canPlaceOnFrontLine(player, card) && !card.card.cannotPlayToFrontLine) {
                    delete card.battleSidelinedTurn;
                card.playedTurn = context.game.turn;
                    moveWithEffects(card, player.frontLine, "top", context);
                    card.active = true;
                    notifyCardPlayed(card, context.controllerId, context.game);
                    queueTriggeredAbilities(context.game, context.controllerId, card, "onPlay");
                }
                break;
            case "toFrontLine":
                if (player.energyLine.includes(card) && canChangeLine(player, card, context.source, player !== context.game[context.controllerId])) {
                    if (canPlaceOnFrontLine(player, card)) moveWithEffects(card, player.frontLine, "top", context);
                    else context.execution?.steps.splice(1, 0, { do: "moveOtherLine", instanceId: card.instanceId });
                }
                break;
            case "raidOnto": {
                if(context.execution?.ability.timing==="trigger"){
                    card.playedByTriggerTurn=context.game.turn;
                    card.playedFromAbilityTurn=context.game.turn;
                    card.playedFromAbilitySourceType="Character";
                }
                delete card.battleSidelinedTurn;
                card.playedTurn = context.game.turn;
                const base = context.execution?.selected[0];
                if (!base) break;
                const target = findInstance(context.game, base);
                if (!matchesCardFilter(target, { raidTargetOfSource: true, other: true }, context))
                    throw new Error("Invalid raid target.");
                const line = target.location;
                clearDeparture(context.game,target);
                card.cardStack = [...(target.cardStack ?? []), target.card];
                card.stackedInstances = [...(target.stackedInstances ?? []), target];
                line.splice(line.indexOf(target), 1);
                move(card, card.location, line, "top");
                card.raided = true;
                card.active = true;
                notifyCardPlayed(card, context.controllerId, context.game);
                queueTriggeredAbilities(context.game, owner(context.game, card), target, "whenRaided", card);
                // Raid movement resolves before entry abilities, including front-line conditions.
                const steps: Step[] = [];
                if (line === player.energyLine && canPlaceOnFrontLine(player, card))
                    steps.push({
                        do: "may",
                        prompt: "Move to the front line?",
                        then: [{ do: "act", target: { ref: "self" }, action: { action: "toFrontLine" } }],
                    });
                if(!action.suppressEntry) steps.push({ do: "onPlay" });
                runtime(context.game).queue.push({
                    sourceInstanceId: card.instanceId,
                    controllerId: context.controllerId,
                    abilityIndex: -1,
                    ability: {},
                    steps,
                    selected: [],
                    saved: {},
                    did: false,
                });
                break;
            }
            case "sidelineAtEndOfMain":
                runtime(context.game).timed.push({
                    targetId: card.instanceId,
                    controllerId: context.controllerId,
                    action: { action: "sideline" },
                    endOfMain: true,
                });
                break;
            case "sidelineAtEndOfPhase":
                runtime(context.game).timed.push({
                    targetId: card.instanceId,
                    controllerId: context.controllerId,
                    action: { action: "sideline" },
                    endOfPhaseStart: true,
                    expiresTurn: context.game.turn,
                });
                break;
            case "bp":
                if (evaluateValue(action.n, context) < 0 &&
                    (card.card.bpReductionImmune || card.effectiveKeywords?.bpReductionImmune))
                    break;
                if (evaluateValue(action.n, context) > 0)
                    queueTriggeredAbilities(context.game, owner(context.game, card), card, "whenBpIncreased");
                addTimedEffect(
                    card,
                    { ...action, n: evaluateValue(action.n, context) },
                    action.duration,
                    context,
                );
                refreshContinuousEffects(context.game);
                break;
            case "keyword":
            case "energyGen":
            case "grant":
                addTimedEffect(card, action, action.duration, context);
                refreshContinuousEffects(context.game);
                break;
        }
    }
}
function grantAttackPhaseReturn(card: CardInstance, context: EffectContext): void {
    if (card.grantedAbilities?.turn !== context.game.turn)
        card.grantedAbilities = { turn: context.game.turn, abilities: [] };
    const ability: Ability = {
        timing: "attackPhaseEnd",
        turn: "self",
        steps: [{
            do: "act",
            target: { ref: "self" },
            action: { action: "toHand" },
        }],
    };
    card.grantedAbilities.abilities.push(ability);
}
export function applyContinuousMod(mod: ContinuousMod, context: EffectContext): void {
    const source = context.source;
    switch (mod.mod) {
        case "bp":
            for (const card of resolveTargetRef(mod.target, context)) {
                const amount = evaluateValue(mod.n, context);
                if (!(card.card.bpReductionImmune || card.effectiveKeywords?.bpReductionImmune) || amount >= 0) card.bp += amount;
            }
            break;
        case "keyword":
            for (const card of resolveTargetRef(mod.target, context))
                (card.effectiveKeywords ??= {})[mod.k] = mod.v;
            break;
        case "energyGen":
            source.energyGeneration += evaluateValue(mod.n, context);
            break;
        case "apReduction": source.apCost = Math.max(0, source.apCost - mod.n); break;
        case "costReduction":
            source.energyRequired = Math.max(
                0,
                source.energyRequired - evaluateValue(mod.n, context),
            );
            break;
        case "handCostReduction":
            for (const card of context.game[context.controllerId].hand.filter((card) =>
                matchesCardFilter(card, mod.filter, context),
            ))
                card.energyRequired = Math.max(0, card.energyRequired - mod.n);
            break;
        case "playsActive":
            source.playsActive = true;
            break;
        case "handLimit":
            context.game[context.controllerId].maxHandSize = mod.n;
            break;
        case "cannotAttack":
            source.cannotAttack = true;
            break;
        case "alsoEnergy":
            (source.alsoEnergy ??= []).push(mod.n);
            break;
    }
}
export function refreshContinuousEffects(game: GameState): void {
    const cards = allInstances(game);
    for (const seat of seats) game[seat].maxHandSize = 8;
    for (const card of cards) {
        card.bp = card.card.baseBp ?? 0;
        card.apCost = card.card.baseAp ?? 0;
        card.energyRequired = card.card.baseEnergyRequired ?? 0;
        card.alsoEnergy = undefined;
        card.energyGeneration = card.card.baseEnergyGeneration ?? 0;
        card.effectiveKeywords = card.baseAbilitiesLostUntil ? {} : Object.fromEntries([
            ...card.card.numericModifiers.entries(),
            ...[...card.card.booleanModifiers].map((k) => [k, true]),
        ]);
        card.cannotAttack = false;
        card.playsActive = false;
        for (const mod of card.statModifiers) {
            const id = owner(game, card);
            if (
                (mod.duration === "yourTurn" && id !== game.activePlayer) ||
                (mod.duration === "opponentTurn" && id === game.activePlayer) ||
                (mod.duration === "whileActive" && !card.active)
            )
                continue;
            if (mod.stat === "bp" && !((card.card.bpReductionImmune || card.effectiveKeywords?.bpReductionImmune) && mod.value < 0))
                card.bp += mod.value;
            if (mod.stat === "ap") card.apCost += mod.value;
            if (mod.stat === "cost") card.energyRequired += mod.value;
            if (mod.stat === "gen") card.energyGeneration += mod.value;
        }
    }
    for (const effect of runtime(game).timed) {
        const card = cards.find((card) => card.instanceId === effect.targetId);
        if (!card || (effect.opponentTurnOnly && effect.controllerId === game.activePlayer)) continue;
        const action = effect.action,
            context = { game, source: card, controllerId: effect.controllerId };
        if (action.action === "bp" && !((card.card.bpReductionImmune || card.effectiveKeywords?.bpReductionImmune) && evaluateValue(action.n, context) < 0))
            card.bp += evaluateValue(action.n, context);
        if (action.action === "energyGen") card.energyGeneration += action.n;
        if (action.action === "keyword" && !action.add)
            (card.effectiveKeywords ??= {})[action.k] = action.v;
        if (action.action === "grant")
            for (const mod of action.mods) applyContinuousMod(mod, context);
    }
    for (const card of cards) {
        const context = { game, source: card, controllerId: owner(game, card) };
        for (const ability of availableAbilities(card, game.turn))
            if (!ability.timing && eligible(ability, context))
                for (const mod of ability.mods ?? [])
                    if (mod.mod === "alsoEnergy") applyContinuousMod(mod, context);
    }
    for (const card of cards) {
        const context = { game, source: card, controllerId: owner(game, card) };
        for (const ability of availableAbilities(card, game.turn))
            if (!ability.timing && eligible(ability, context))
                for (const mod of ability.mods ?? [])
                    if (mod.mod !== "alsoEnergy") applyContinuousMod(mod, context);
    }
    for (const effect of runtime(game).timed) {
        const action = effect.action;
        if (action.action !== "keyword" || !action.add) continue;
        const card = cards.find((card) => card.instanceId === effect.targetId);
        if (card)
            (card.effectiveKeywords ??= {})[action.k] =
                Number(card.effectiveKeywords?.[action.k] ?? (action.k === "damage" ? 1 : 0)) + Number(action.v);
    }
}
function result(
    execution: AbilityExecution,
    data: Partial<EffectResolution> = {},
): EffectResolution {
    return {
        sourceInstanceId: execution.sourceInstanceId,
        abilityIndex: execution.abilityIndex,
        timing: execution.ability.timing,
        status: "resolved",
        ...data,
    };
}
function selectCards(
    cards: CardInstance[],
    min: number,
    max: number,
    prompt: string,
    chooser: PlayerId,
    context: EffectContext,
    choice?: EffectChoice,
    exact = false,
): CardInstance[] | EffectResolution {
    const execution = context.execution!;
    if (exact && cards.length < min) throw new Error("The full cost cannot be paid.");
    min = Math.min(min, cards.length);
    max = Math.min(max, cards.length);
    if (choice === undefined && max > 0)
        return result(execution, {
            status: "requiresTarget",
            message: prompt,
            targetInstanceIds: cards.map((c) => c.instanceId),
            choiceCards: cards.map((c) => ({ instanceId: c.instanceId, cardId: c.card.id })),
            minimumTargets: min,
            maximumTargets: max,
            optional: min === 0,
            choiceController: chooser,
        });
    const ids = choice?.option === "skip" && min === 0 ? [] : (choice?.targetInstanceIds ?? []);
    if (
        ids.length < min ||
        ids.length > max ||
        new Set(ids).size !== ids.length ||
        ids.some((id) => !cards.some((card) => card.instanceId === id))
    )
        throw new Error(`Choose between ${min} and ${max} legal targets.`);
    return ids.map((id) => cards.find((card) => card.instanceId === id)!);
}
function canPaySteps(steps: Step[], context: EffectContext): boolean {
    return steps.every((step) =>
        step.do === "payAP"
            ? context.game[context.controllerId].ap.some(card => card.faceUp && card.active)
            : step.do === "mill"
            ? context.game[context.controllerId].deck.length >= evaluateValue(step.n, context)
            : step.do === "recover"
              ? context.game[sideId(step.side ?? "self", context)][step.from].filter((card) =>
                    matchesCardFilter(card, step.filter, context),
                ).length >= evaluateValue(step.min, context)
              : step.do === "fromHand"
                ? context.game[sideId(step.side ?? "self", context)].hand.filter(card =>
                    matchesCardFilter(card, step.filter, context),
                ).length >= evaluateValue(step.min, context)
                : step.do === "spendFieldUnder"
                  ? fieldUnder(context).filter(({ host }) => (!step.selfOnly || host === context.source) && (!step.host || matchesCardFilter(host, step.host, context))).length >= step.n
                  : true,
    );
}
function matchesGroups(
    cards: CardInstance[],
    groups: CardFilter[],
    context: EffectContext,
): boolean {
    if (!groups.length) return true;
    return cards.some(
        (card, index) =>
            matchesCardFilter(card, groups[0], context) &&
            matchesGroups(
                cards.filter((_card, i) => i !== index),
                groups.slice(1),
                context,
            ),
    );
}
function hasTargetTax(card: CardInstance, context: EffectContext): boolean {
    if (card.effectiveKeywords?.targetTax) return true;
    const isTrigger = context.execution?.ability.timing === "trigger";
    const isEvent = isEventCard(context.source,context.game,context.controllerId);
    const isCharacter = context.source.card.type === "Character";
    if (!isTrigger && isCharacter && card.effectiveKeywords?.targetTaxCharacter) return true;
    if (!isTrigger && isEvent && card.effectiveKeywords?.targetTaxEvent) return true;
    if (!isTrigger && (isEvent || isCharacter) && card.effectiveKeywords?.targetTaxCharOrEvent) return true;
    return false;
}
function needsTargetAP(card: CardInstance, context: EffectContext): boolean {
    return !!card.effectiveKeywords?.targetAPAllCards ||
        (!!card.effectiveKeywords?.targetAP && ["Event", "Character"].includes(context.source.card.type));
}
function canChooseEnemy(card: CardInstance, context: EffectContext): boolean {
    if (card.effectiveKeywords?.untargetable || card.effectiveKeywords?.abilityProtected) return false;
    if (card.effectiveKeywords?.resistStrong && context.source.card.type === "Character" && context.source.bp >= 4000) return false;
    if (context.source.card.type === "Character" && card.effectiveKeywords?.cannotBeChosenByCharacter) return false;
    if (context.source.card.type === "Character" && !context.source.raided && card.effectiveKeywords?.cannotBeChosenByNonRaidCharacter) return false;
    if (card.effectiveKeywords?.cannotBeChosenByEvent && isEventCard(context.source,context.game,context.controllerId)) return false;
    if (context.execution?.ability.timing === "trigger" && card.effectiveKeywords?.cannotBeChosenByTrigger) return false;
    return !needsTargetAP(card, context) || context.game[context.controllerId].ap.some(ap => ap.active && ap.faceUp);
}
function fieldUnder(context: EffectContext) {
    return getZoneCards("self", ["area"], context).flatMap(host =>
        (host.stackedInstances ?? []).filter(card => !card.faceUp).map(card => ({ host, card })));
}

// Solo Leveling FAQ Q691-Q701: uncovering the base is neither a play nor
// a sideline trigger. Keep its position, remaining attachments and ready state.
function uncoverRaidBase(context: EffectContext, topToHand = false): CardInstance {
    const { game, controllerId, source } = context;
    const line = source.location;
    const player = game[controllerId];
    const stack = [...(source.stackedInstances ?? [])];
    const base = [...stack].reverse().find(c => c.faceUp);
    if (!base || !source.raided || !line.includes(source) ||
        (line !== player.frontLine && line !== player.energyLine))
        throw new Error("Choose a Raided character with a face-up base.");
    const remaining = stack.filter(c => c !== base);
    clearDeparture(game,source);
    line[line.indexOf(source)] = base;
    base.location = line;
    base.active = source.active;
    base.faceUp = true;
    base.frozen = false;
    base.raided = remaining.some(c => c.faceUp);
    base.stackedInstances = remaining.length ? remaining : undefined;
    base.cardStack = base.stackedInstances?.map(c => c.card);
    const dest = topToHand ? player.hand : player.sideline;
    source.location = dest;
    dest.push(source);
    source.faceUp = true;
    source.raided = false;
    source.active = false;
    delete source.stackedInstances;
    delete source.cardStack;
    for (const card of [source, base]) {
        card.statModifiers = [];
        delete card.grantedAbilities;
        delete card.copiedMain;
        delete card.readyLockedBy;
        card.frozen = false;
    }
    delete source.attackEndEffect;
    delete source.baseAbilitiesLostUntil;
    const effects = runtime(game);
    effects.timed = effects.timed.filter(e => e.targetId !== source.instanceId && e.targetId !== base.instanceId);
    return base;
}

function putUnder(host: CardInstance, card: CardInstance) {
    const index = card.location.indexOf(card);
    if (index < 0) throw new Error("Card is no longer available.");
    card.location.splice(index,1);
    card.location = [];
    card.faceUp = false;
    card.active = false;
    (host.stackedInstances ??= []).push(card);
    (host.cardStack ??= []).push(card.card);
}

// Only detach an actual hidden instance. Raid bases and duplicate printings stay intact.
function takeUnder(host: CardInstance, card: CardInstance, destination: CardInstance[]) {
    const stack = host.stackedInstances;
    const index = stack?.indexOf(card) ?? -1;
    if (!stack || index < 0 || card.faceUp) throw new Error("Choose a face-down card underneath.");
    stack.splice(index,1);
    host.cardStack = stack.map(c => c.card);
    if (!stack.length) {
        delete host.stackedInstances;
        delete host.cardStack;
    }
    card.location = destination;
    card.faceUp = true;
    card.active = false;
    card.raided = false;
    card.statModifiers = [];
    delete card.cardStack;
    delete card.stackedInstances;
    destination.push(card);
}

export function executeStep(
    step: Step,
    context: EffectContext,
    choice?: EffectChoice,
): EffectResolution | void {
    const execution = context.execution!,
        player = context.game[context.controllerId];
    const value = (v: Value) => Math.max(0, Math.floor(evaluateValue(v, context)));
    const prepend = (steps: Step[]) => execution.steps.splice(1, 0, ...steps);
    switch (step.do) {
        case "onPlay":
            queueTriggeredAbilities(context.game, context.controllerId, context.source, "onPlay");
            break;
        case "turnUpTop": {
            const top = player.deck[player.deck.length - 1];
            if (top) {
                top.faceUp = true;
                execution.did = true;
            } else execution.did = false;
            break;
        }
        case "turnUpLife": {
            const affected = context.game[sideId(step.side ?? "self", context)];
            const candidates = step.includeFaceUp
                ? affected.life
                : affected.life.filter(card => !card.faceUp);
            const selected = selectCards(
                candidates,
                step.min,
                step.max,
                "Choose face-down life cards to turn face up",
                step.chooser === "opponent" ? sideId("opponent", context) : context.controllerId,
                context,
                choice,
            );
            if (!Array.isArray(selected)) return selected;
            selected.forEach(card => { card.faceUp = true; });
            execution.selected = selected.map(card => card.instanceId);
            execution.did = selected.length > 0;
            break;
        }
        case "activateTrigger": {
            const target = resolveTargetRef(step.target, context)[0];
            if (!target || !target.card.trigger || step.excludeTriggers?.includes(target.card.trigger) ||
                (step.trigger && target.card.trigger !== step.trigger))
                break;
            const ability = target.card.abilities?.find(item => item.timing === "trigger") ??
                SHARED_TRIGGERS[target.card.trigger];
            if (!ability) break;
            const activated = runtime(context.game).activatedTriggers ??= [];
            if (!activated.some(item => item.side === context.controllerId && item.turn === context.game.turn))
                activated.push({ side: context.controllerId, turn: context.game.turn });
            runtime(context.game).queue.unshift({
                sourceInstanceId: target.instanceId,
                controllerId: owner(context.game, target),
                abilityIndex: -1,
                ability,
                steps: [...(ability.steps ?? [])],
                selected: [],
                saved: {},
                did: false,
            });
            execution.pauseAfterStep = true;
            break;
        }
        case "playFromDeck": {
            const key = "smdPlayFromDeck";
            execution.lastPlayedFromHand = false;
            execution.saved[key] ??= player.deck.slice(-step.n).reverse().map(card => card.instanceId);
            const cards = execution.saved[key]
                .map(id => findInstance(context.game, id))
                .filter(card =>
                    player.deck.includes(card) &&
                    satisfiesPlayCondition(card, context) &&
                    matchesCardFilter(card, step.filter, context) &&
                    (step.choosePlacement ? true : step.line === "field"
                        ? card.card.type === "Field"
                            ? player.energyLine.length < 4 && !card.card.cannotPlayToEnergyLine
                            : (canPlaceOnFrontLine(player, card) && !card.card.cannotPlayToFrontLine) ||
                              (player.energyLine.length < 4 && !card.card.cannotPlayToEnergyLine)
                        : step.line === "frontLine"
                            ? canPlaceOnFrontLine(player, card) && !card.card.cannotPlayToFrontLine
                            : player.energyLine.length < 4 && !card.card.cannotPlayToEnergyLine),
                );
            const selected = selectCards(
                cards,
                step.min,
                Math.min(step.max, cards.length),
                "Choose a card to play from the top of your deck",
                context.controllerId,
                context,
                choice,
            );
            if (!Array.isArray(selected)) return {
                ...selected,
                choiceCards: execution.saved[key].map(id => findInstance(context.game, id))
                    .map(card => ({ instanceId: card.instanceId, cardId: card.card.id })),
            };
            const selectedIds = new Set(selected.map(card => card.instanceId));
            if(step.choosePlacement){
                const ids=execution.saved[key].filter(id=>!selectedIds.has(id));
                delete execution.saved[key];
                if(ids.length) prepend([{do:"orderRemainder",ids}]);
                if(selected.length){
                    execution.saved.playFromHand=[selected[0].instanceId];
                    execution.playingFrom="deck";
                    prepend([{do:"playFromHand",filter:step.filter,min:1,max:1,line:"field",allowRaid:true,chooseLine:true,clearFullLine:true}]);
                }
                break;
            }
            execution.did = false;
            for (const card of selected) {
                if (!satisfiesPlayCondition(card, context)) continue;
                const line = step.line === "field"
                    ? (card.card.type === "Field" || !canPlaceOnFrontLine(player, card) || card.card.cannotPlayToFrontLine ? "energyLine" : "frontLine")
                    : step.line;
                if (line === "frontLine"
                    ? !canPlaceOnFrontLine(player, card) || card.card.cannotPlayToFrontLine
                    : player.energyLine.length >= 4 || card.card.cannotPlayToEnergyLine) continue;
                moveWithEffects(card, player[line], "top", context);
                card.active = step.active ?? false;
                card.playedTurn = context.game.turn;
                card.playedFromAbilityTurn = context.game.turn;
                card.playedFromAbilitySourceType = context.source.card.type;
                card.playedFromHand = false;
                notifyCardPlayed(card, context.controllerId, context.game);
                queueTriggeredAbilities(context.game, context.controllerId, card, "onPlay");
                execution.did = true;
            }
            const remainder = execution.saved[key]
                .filter(id => !selectedIds.has(id))
                .map(id => findInstance(context.game, id))
                .filter(card => player.deck.includes(card));
            for (const card of remainder)
                moveWithEffects(card, player.deck, step.rest, context);
            delete execution.saved[key];
            break;
        }
        case "playFromSideline": {
            execution.lastPlayedFromHand = false;
            const key = "playFromSideline";
            let selectedIds = execution.saved[key];
            if (!selectedIds) {
                const candidates = player.sideline.filter(card =>
                    satisfiesPlayCondition(card, context) &&
                    matchesCardFilter(card, step.filter, context) &&
                    (step.raidOnly ? [...player.frontLine, ...player.energyLine].some(target =>
                        canRaidTarget(context.game, context.controllerId, card, target)) :
                    (step.clearFullLine || (step.optionalRaid && [...player.frontLine, ...player.energyLine].some(target =>
                        canRaidTarget(context.game, context.controllerId, card, target))) || (step.line === "field"
                        ? card.card.type === "Field"
                            ? player.energyLine.length < 4
                            : (canPlaceOnFrontLine(player, card) && !card.card.cannotPlayToFrontLine) ||
                              (player.energyLine.length < 4 && !card.card.cannotPlayToEnergyLine)
                        : step.line === "frontLine"
                            ? canPlaceOnFrontLine(player, card) && !card.card.cannotPlayToFrontLine
                            : player.energyLine.length < 4 && !card.card.cannotPlayToEnergyLine))),
                );
                const selected = selectCards(
                    candidates,
                    step.min,
                    Math.min(step.max, candidates.length),
                    "Choose a card to play from your sideline",
                    context.controllerId,
                    context,
                    choice,
                );
                if (!Array.isArray(selected)) return selected;
                selectedIds = selected.map(card => card.instanceId);
                execution.saved[key] = selectedIds;
                choice = undefined;
            }
            const selected = selectedIds.map(id => findInstance(context.game, id));
            if (step.chooseLine && selected.length === 1) {
                execution.saved.playFromHand = [selected[0].instanceId];
                execution.playingFrom = "sideline";
                delete execution.saved[key];
                prepend([{ do: "playFromHand", filter: step.filter, min: 1, max: 1, line: step.line, active: step.active, allowRaid: step.optionalRaid, chooseLine: true, clearFullLine:step.clearFullLine }]);
                break;
            }
            if (step.allowRaid && selected.length === 1 && selected[0].card.raid) {
                const raider = selected[0];
                if (!satisfiesPlayCondition(raider, context)) {
                    execution.did = false;
                    delete execution.saved[key];
                    break;
                }
                const raidContext = { ...context, source: raider };
                const targets = getZoneCards("self", ["area"], raidContext).filter(target =>
                    (step.raidOnly || totalEnergy(player) >= playPrice(context.game, context.controllerId, raider, true, target).energy) &&
                    matchesCardFilter(target, { raidTargetOfSource: true, other: true }, raidContext),
                );
                if (targets.length) {
                    const target = selectCards(
                        targets,
                        0,
                        1,
                        `Choose a character to Raid ${raider.card.name} onto`,
                        context.controllerId,
                        raidContext,
                        choice,
                    );
                    if (!Array.isArray(target)) return target;
                    if (target.length) {
                        execution.selected = target.map(card => card.instanceId);
                        raider.playedFromAbilityTurn = context.game.turn;
                        raider.playedFromAbilitySourceType = context.source.card.type;
                        applyCardAction([raider], { action: "raidOnto" }, raidContext);
                        execution.did = true;
                        delete execution.saved[key];
                        break;
                    }
                    execution.did = false;
                    delete execution.saved[key];
                    break;
                }
                execution.did = false;
                delete execution.saved[key];
                break;
            }
            execution.did = false;
            for (const card of selected) {
                if (!satisfiesPlayCondition(card, context)) continue;
                const line = step.line === "field"
                    ? (card.card.type === "Field" || !canPlaceOnFrontLine(player, card) || card.card.cannotPlayToFrontLine ? "energyLine" : "frontLine")
                    : step.line;
                if (line === "frontLine"
                    ? !canPlaceOnFrontLine(player, card) || card.card.cannotPlayToFrontLine
                    : player.energyLine.length >= 4 || card.card.cannotPlayToEnergyLine) continue;
                moveWithEffects(card, player[line], "top", context);
                card.active = step.active ?? false;
                card.playedTurn = context.game.turn;
                card.playedFromSidelineTurn = context.game.turn;
                card.playedFromAbilityTurn = context.game.turn;
                card.playedFromAbilitySourceType = context.source.card.type;
                (runtime(context.game).playedFromSideline ??= {})[context.controllerId] = context.game.turn;
                notifyCardPlayed(card, context.controllerId, context.game);
                queueTriggeredAbilities(context.game, context.controllerId, card, "onPlay");
                execution.did = true;
            }
            delete execution.saved[key];
            break;
        }
        case "playFromHand": {
            execution.lastPlayedFromHand = false;
            const key = "playFromHand";
            let selectedIds = execution.saved[key];
            if (!selectedIds) {
                const candidates = player.hand.filter(card => {
                    if (!satisfiesPlayCondition(card, context)) return false;
                    if (!matchesCardFilter(card, step.filter, context)) return false;
                    const canPlayNormally = step.line === "field"
                        ? card.card.type === "Field"
                            ? player.energyLine.length < 4 && !card.card.cannotPlayToEnergyLine
                            : (canPlaceOnFrontLine(player, card) && !card.card.cannotPlayToFrontLine) ||
                              (player.energyLine.length < 4 && !card.card.cannotPlayToEnergyLine)
                        : step.line === "frontLine"
                            ? canPlaceOnFrontLine(player, card) && !card.card.cannotPlayToFrontLine
                            : player.energyLine.length < 4 && !card.card.cannotPlayToEnergyLine;
                    const canRaid = step.allowRaid && card.card.raid && getZoneCards("self", ["area"], { ...context, source: card })
                        .some(target => matchesCardFilter(target, { raidTargetOfSource: true, other: true }, { ...context, source: card }));
                    return step.clearFullLine || canPlayNormally || canRaid;
                });
                const selected = selectCards(
                    candidates,
                    step.min,
                    Math.min(step.max, candidates.length),
                    "Choose a card to play from your hand",
                    context.controllerId,
                    context,
                    choice,
                );
                if (!Array.isArray(selected)) return selected;
                selectedIds = selected.map(card => card.instanceId);
                execution.saved[key] = selectedIds;
                choice = undefined;
            }
            const selected = selectedIds.map(id => findInstance(context.game, id));
            const card = selected[0];
            if (!card || !satisfiesPlayCondition(card, context)) {
                delete execution.playingFrom;
                execution.did = false;
                delete execution.saved[key];
                break;
            }
            const raidContext = { ...context, source: card };
            const raidTargets = step.allowRaid && selected.length === 1 && card.card.raid
                ? getZoneCards("self", ["area"], raidContext).filter(target =>
                    (!step.excludeSourceAsRaidTarget || target !== context.source) &&
                    matchesCardFilter(target, { raidTargetOfSource: true, other: true }, raidContext),
                )
                : [];
            const raidChoiceKey = key + "Choice";
            let chosenLine: "frontLine" | "energyLine" | undefined;
            if (step.chooseLine && selected.length === 1 && step.line === "field" && !execution.saved[raidChoiceKey]) {
                const choices = [];
                if (card.card.type !== "Field" && (step.clearFullLine || canPlaceOnFrontLine(player, card)) && !card.card.cannotPlayToFrontLine && !card.card.raidOnly)
                    choices.push({ id: "frontLine", label: "Front line" });
                if ((step.clearFullLine || player.energyLine.length < 4) && !card.card.cannotPlayToEnergyLine && !card.card.raidOnly)
                    choices.push({ id: "energyLine", label: "Energy line" });
                if (raidTargets.length) choices.push({ id: "raid", label: "Perform Raid" });
                if (!choices.length) {
                    delete execution.playingFrom;
                    delete execution.saved[key];
                    execution.did = false;
                    break;
                }
                if (!choice && choices.length > 1) return result(execution, {
                    status: "requiresChoice", message: "Where should " + card.card.name + " be played?",
                    choices, choiceController: context.controllerId,
                });
                const option = choice?.option ?? choices[0]?.id;
                if (!choices.some(c => c.id === option)) throw new Error("Choose an available placement.");
                if (option === "frontLine" || option === "energyLine") chosenLine = option;
                else execution.saved[raidChoiceKey] = ["raid"];
                choice = undefined;
            }
            if(step.clearFullLine && chosenLine && (chosenLine==="frontLine" ? !canPlaceOnFrontLine(player,card) : player.energyLine.length>=4)){
                prepend([{do:"clearSlot",line:chosenLine},{...step,chooseLine:false,line:chosenLine,allowRaid:false,clearFullLine:false}]);
                break;
            }
            if (!chosenLine && raidTargets.length && execution.saved[raidChoiceKey] === undefined) {
                if (!choice) return result(execution, {
                    status: "requiresChoice",
                    message: `Play ${card.card.name} normally or perform Raid with it?`,
                    choices: [
                        { id: "normal", label: "Play normally" },
                        { id: "raid", label: "Perform Raid" },
                    ],
                    choiceController: context.controllerId,
                });
                if (choice.option !== "normal" && choice.option !== "raid")
                    throw new Error("Choose whether to perform Raid.");
                execution.saved[raidChoiceKey] = [choice.option];
                choice = undefined;
            }
            if (execution.saved[raidChoiceKey]?.[0] === "raid") {
                const targets = selectCards(
                    raidTargets,
                    1,
                    1,
                    "Choose a character to Raid onto",
                    context.controllerId,
                    raidContext,
                    choice,
                );
                if (!Array.isArray(targets)) return targets;
                execution.selected = targets.map(target => target.instanceId);
                card.playedFromHand = !execution.playingFrom;
                card.playedFromAbilityTurn = context.game.turn;
                card.playedFromAbilitySourceType = context.source.card.type;
                execution.lastPlayedFromHand = !execution.playingFrom;
                applyCardAction([card], { action: "raidOnto", suppressEntry:step.suppressEntry }, raidContext);
                if (step.returnToHandAtAttackPhaseEnd)
                    grantAttackPhaseReturn(card, context);
                execution.did = true;
            } else {
                execution.did = false;
                for (const card of selected) {
                    if (!satisfiesPlayCondition(card, context)) continue;
                    if (card.card.raidOnly) continue;
                    const line = chosenLine ?? (step.line === "field"
                        ? (card.card.type === "Field" || !canPlaceOnFrontLine(player, card) || card.card.cannotPlayToFrontLine ? "energyLine" : "frontLine")
                        : step.line);
                    if (line === "frontLine"
                        ? !canPlaceOnFrontLine(player, card) || card.card.cannotPlayToFrontLine
                        : player.energyLine.length >= 4 || card.card.cannotPlayToEnergyLine) continue;
                    {
                        moveWithEffects(card, player[line], "top", context);
                        card.active = step.active ?? false;
                        card.playedTurn = context.game.turn;
                        card.playedFromHand = !execution.playingFrom;
                        card.playedFromAbilityTurn = context.game.turn;
                        card.playedFromAbilitySourceType = context.source.card.type;
                        if(execution.ability.timing==="trigger")card.playedByTriggerTurn=context.game.turn;
                        execution.lastPlayedFromHand = !execution.playingFrom;
                        notifyCardPlayed(card, context.controllerId, context.game);
                        if(!step.suppressEntry) queueTriggeredAbilities(context.game, context.controllerId, card, "onPlay");
                        if (step.returnToHandAtAttackPhaseEnd)
                            grantAttackPhaseReturn(card, context);
                        execution.did = true;
                    }
                }
            }
            delete execution.saved[key];
            if (step.saveAs && execution.did) execution.saved[step.saveAs] = selected.map(c => c.instanceId);
            if (execution.playingFrom === "sideline" && execution.did) {
                card.playedFromSidelineTurn = context.game.turn;
                (runtime(context.game).playedFromSideline ??= {})[context.controllerId] = context.game.turn;
            }
            if (execution.playingFrom === "deck" && execution.did)
                (runtime(context.game).playedFromDeck ??= {})[context.controllerId] = context.game.turn;
            delete execution.playingFrom;
            delete execution.saved[raidChoiceKey];
            break;
        }
        case "removeRaidBaseFromSource": {
            const stack=context.source.stackedInstances??[];
            const base=[...stack].reverse().find(c=>c.faceUp) ?? (context.source.raided ? stack[stack.length - 1] : undefined);
            if (base) {
                const index=stack.indexOf(base);
                stack.splice(index,1);
                context.source.cardStack?.splice(index,1);
                context.source.raided=stack.some(c=>c.faceUp);
                base.cardStack = undefined;
                base.stackedInstances = undefined;
                base.statModifiers = [];
                base.raided = false;
                base.location = player.sideline;
                base.faceUp = true;
                base.active = false;
                player.sideline.push(base);
                if (!context.source.stackedInstances?.length) {
                    context.source.stackedInstances = undefined;
                    context.source.cardStack = undefined;
                    context.source.raided = false;
                }
            }
            break;
        }
        case "returnRaidBaseToHand": {
            const ownerPlayer = context.game[owner(context.game, context.source)];
            let base = step.bottom
                ? context.source.stackedInstances?.shift()
                : context.source.stackedInstances?.pop();
            if (base) {
                if (step.bottom) context.source.cardStack?.shift();
                else context.source.cardStack?.pop();
            } else if (context.source.sidelinedRaidBases?.length) {
                const baseId = step.bottom
                    ? context.source.sidelinedRaidBases.shift()
                    : context.source.sidelinedRaidBases.pop();
                base = ownerPlayer.sideline.find((c) => c.instanceId === baseId);
            }
            if (!base) break;
            base.cardStack = undefined;
            base.stackedInstances = undefined;
            base.statModifiers = [];
            base.raided = false;
            base.faceUp = true;
            base.active = false;
            moveWithEffects(base, ownerPlayer.hand, "top", context);
            if (!context.source.stackedInstances?.length) {
                context.source.stackedInstances = undefined;
                context.source.cardStack = undefined;
                context.source.raided = false;
            }
            break;
        }
        case "copyRaidBaseAbilities":
            break;
        case "damage": {
            const opponent = sideId(step.side ?? "opponent", context);
            for (let count = value(step.n); count > 0 && context.game[opponent].life.length; count--)
                resolveLifeTrigger(
                    context.game,
                    opponent,
                    context.game[opponent].life[context.game[opponent].life.length - 1],
                    false,
                );
            if (!context.game[opponent].life.length)
                gameOver(context.game, context.controllerId);
            break;
        }
        case "discountNextCardAp":
            (runtime(context.game).nextCardApDiscounts ??= []).push({
                side: context.controllerId,
                turn: context.game.turn,
                n: step.n,
                baseAp: step.baseAp,
                filter: step.filter,
            });
            break;
        case "restrictOpponentMoveToFront":
            (runtime(context.game).restrictedMoves ??= []).push({
                playerId: sideId("opponent", context),
                turn: context.game.turn + 1,
                direction: "toFront",
            });
            break;
        case "restrictAttacksExcept":
            (runtime(context.game).attackRestrictions ??= []).push({
                playerId: context.controllerId,
                turn: context.game.turn,
                names: [...step.names],
            });
            break;
        case "if":
            prepend(evaluateCondition(step.cond, context) ? step.then : (step.else ?? []));
            break;
        case "may": {
            const first = step.then[0];
            if (first?.do === "act" && first.action.action === "swapChosenPair") {
                const targets = resolveTargetRef(first.target, context);
                const id = targets.length === 2 ? owner(context.game, targets[0]) : undefined;
                if (!id || !canSwapLines(context.game[id], targets[0], targets[1], context.source, id !== context.controllerId)) {
                    execution.did = false;
                    break;
                }
            }
            const exactFirst = (first?.do === "fromHand" || first?.do === "recover") && first.exact;
            if ((exactFirst && !canPaySteps([first], context)) ||
                (first?.do === "chooseSwap" && !swapPartners(first, context).length) ||
                !canPaySteps(step.cost ?? [], context)) {
                execution.did = false;
                break;
            }
            if (!choice)
                return result(execution, {
                    status: "requiresChoice",
                    message: step.prompt,
                    choices: [
                        { id: "yes", label: "Yes" },
                        { id: "no", label: "No" },
                    ],
                    choiceController: context.controllerId,
                });
            if (!["yes", "no"].includes(choice.option ?? "")) throw new Error("Choose yes or no.");
            execution.did = choice.option === "yes";
            if (execution.did) {
                execution.costRemaining = step.cost?.length ?? 0;
                prepend([...(step.cost ?? []), ...step.then]);
            }
            break;
        }
        case "modes": {
            const modifiers=runtime(context.game).allModes;
            const rule=modifiers?.[context.controllerId];
            const all=step.allowAll && rule?.turn===context.game.turn &&
                (!rule.next || execution.ability.timing==="onPlay");
            const available = step.modes
                .map((mode, index) => ({ mode, index }))
                .filter(
                    ({ mode }) => (!mode.condition || evaluateCondition(mode.condition, context)) &&
                        (!mode.onceKey || !runtime(context.game).used.includes(context.controllerId+":mode:"+mode.onceKey)),
                );
            const koenma =
                context.game.activePlayer === context.controllerId &&
                context.source.card.type === "Character" &&
                !step.chooser &&
                step.count === 1 &&
                available.length >= 2 &&
                !execution.saved.koenmaAsked
                    ? [...player.frontLine, ...player.energyLine].find(
                        (c) => c.card.id === "YYH-1-050" && c.active && !c.baseAbilitiesLostUntil && !!c.stackedInstances?.some((u) => !u.faceUp),
                    )
                    : undefined;
            if (koenma) {
                if (!choice)
                    return result(execution, {
                        status: "requiresChoice",
                        message: "Use Koenma to rest it and spend 1 face-down card to choose 2?",
                        choices: [
                            { id: "koenma", label: "Koenma: Choose two instead" },
                            { id: "normal", label: "Choose one normally" },
                        ],
                        choiceController: context.controllerId,
                    });
                execution.saved.koenmaAsked = ["1"];
                if (choice.option === "koenma") {
                    state(koenma, "resting");
                    const under = koenma.stackedInstances!.find((u) => !u.faceUp)!;
                    takeUnder(koenma, under, player.sideline);
                    execution.koenmaUpgraded = true;
                }
                choice = undefined;
            }
            const count = Math.min(
                available.length,
                execution.koenmaUpgraded ? 2 : (step.countValue === undefined ? step.count : value(step.countValue)),
            );
            if (!count) {
                execution.did = false;
                break;
            }
            if (!choice)
                return result(execution, {
                    status: "requiresChoice",
                    message: `Choose ${count} different abilities in resolution order.`,
                    choices: [...available.map(({mode,index})=>({id:String(index),label:mode.label})),
                        ...(all?[{id:"all",label:"Resolve all in printed order"}]:[])],
                    minimumTargets: count,
                    maximumTargets: count,
                    choiceController:
                        step.chooser === "opponent"
                            ? sideId("opponent", context)
                            : context.controllerId,
                });
            if(all && rule?.next && modifiers) delete modifiers[context.controllerId];
            if(all && (choice.option==="all" || choice.options?.[0]==="all")){
                prepend(available.flatMap(({mode})=>mode.steps));
                break;
            }
            const ids = choice.options ?? (choice.option === undefined ? [] : [choice.option]);
            if (
                ids.length !== count ||
                new Set(ids).size !== count ||
                ids.some(
                    (id) =>
                        !/^\d+$/.test(id) || !available.some(({ index }) => index === Number(id)),
                )
            )
                throw new Error("Choose the required number of different abilities.");
            for (const id of ids) {
                const key=step.modes[Number(id)].onceKey;
                if (key) runtime(context.game).used.push(context.controllerId+":mode:"+key);
            }
            prepend(ids.flatMap((id) => step.modes[Number(id)].steps));
            break;
        }
        case "discountNextEnergy":
            (runtime(context.game).nextEnergy ??= []).push({
                side: context.controllerId, name: step.name, filter: step.filter, turn: context.game.turn, n: step.n,
            });
            break;
        case "boostHandReveal": {
            const boosts = runtime(context.game).revealBoost ??= {};
            const prior = boosts[context.controllerId];
            boosts[context.controllerId] = { turn: context.game.turn, n: 1000 + (prior?.turn === context.game.turn ? prior.n : 0) };
            break;
        }
        case "revealSelf":
        case "revealToBottom": {
            let card = context.source;
            if (step.do === "revealToBottom") {
                if (!execution.saved.reveal) {
                    const picked = selectCards(player.hand, step.min, 1, "Reveal a card and put it on the bottom of your deck", context.controllerId, context, choice);
                    if (!Array.isArray(picked)) return picked;
                    if (!picked.length) { delete execution.revealedBp; break; }
                    execution.saved.reveal = [picked[0].instanceId];
                    choice = undefined;
                }
                card = findInstance(context.game, execution.saved.reveal[0]);
            }
            if (!player.hand.includes(card)) throw new Error("Reveal a card from your hand.");
            const base = card.card.type === "Character" ? card.card.baseBp : card.card.revealAsCharacterBp;
            const boost = runtime(context.game).revealBoost?.[context.controllerId];
            const extra = player.frontLine.filter(c => c.effectiveKeywords?.handRevealBoost).length * 1000 +
                (boost?.turn === context.game.turn ? boost.n : 0);
            const choices = [{ id: "continue", label: "Continue" }];
            if (base !== undefined)
                for (let n = 1000; n <= extra; n += 1000)
                    choices.push({ id: String(n), label: "Treat as " + (base + n) + " BP" });
            if (!choice) return result(execution, {
                status: "requiresChoice", message: "Reveal " + card.card.name, choices,
                revealedCards: [{ instanceId: card.instanceId, cardId: card.card.id }],
                choiceController: context.controllerId,
            });
            if (!choices.some(c => c.id === choice?.option)) throw new Error("Choose a valid revealed BP.");
            execution.revealedBp = base === undefined ? -1 : base + (Number(choice.option) || 0);
            if (step.do === "revealToBottom") moveWithEffects(card, player.deck, "bottom", context);
            delete execution.saved.reveal;
            break;
        }
        case "revealAndPlay": {
            const top = player.deck[player.deck.length - 1];
            if (!top) break;
            const choices = [{ id: "hand", label: "Add to hand" }];
            const canRaid = top.card.raid && [...player.frontLine, ...player.energyLine].some(target =>
                matchesCardFilter(target, { raidTargetOfSource: true }, { ...context, source: top }));
            if (step.names.some(name => hasName(top, name)) && totalEnergy(player) >= top.energyRequired &&
                (canRaid || canPlaceOnFrontLine(player, top) || player.energyLine.length < 4))
                choices.push({ id: "play", label: canRaid ? "Play or Raid" : "Play resting" });
            if (!choice) return result(execution, {
                status: "requiresChoice", message: "Reveal " + top.card.name, choices,
                revealedCards: [{ instanceId: top.instanceId, cardId: top.card.id }],
                choiceController: context.controllerId,
            });
            if (!choices.some(c => c.id === choice?.option)) throw new Error("Choose how to use the revealed card.");
            if (choice.option === "hand") moveWithEffects(top, player.hand, "top", context);
            else {
                // Reuse the field placement and Raid choices with a preselected deck card.
                execution.saved.playFromHand = [top.instanceId];
                execution.playingFrom = "deck";
                prepend([{ do: "playFromHand", filter: {}, min: 1, max: 1, line: "field", allowRaid: true, chooseLine: true }]);
            }
            break;
        }
        case "revealHand": {
            const hand = context.game[sideId(step.side ?? "opponent", context)].hand;
            if (!hand.length) break;
            if (!choice) return result(execution, {
                status: "requiresChoice",
                message: step.side === "self"
                    ? "Reveal all the cards in your hand."
                    : "Your opponent reveals all the cards in their hand.",
                choices: [{ id: "continue", label: "Continue" }],
                revealedCards: hand.map(card => ({
                    instanceId: card.instanceId,
                    cardId: card.card.id,
                })),
                choiceController: context.controllerId,
            });
            if (choice.option !== "continue")
                throw new Error("Continue after revealing the hand.");
            break;
        }
        case "draw":
        case "mill":
        case "deckToLife":
        case "lifeToHand":
        case "lifeToSideline": {
            const affected = step.do === "draw" ? context.game[sideId(step.side ?? "self", context)] : player;
            const from = step.do === "lifeToSideline" || step.do === "lifeToHand" ? affected.life : affected.deck;
            const to =
                (step.do === "draw" || step.do === "lifeToHand")
                    ? affected.hand
                    : step.do === "deckToLife"
                      ? affected.life
                      : affected.sideline;
            let moved = 0;
            if (step.do === "draw") execution.drewFaceDown = false;
            const drawLimit = step.do === "draw" && step.matchOpponentHand
                ? Math.max(0, context.game[sideId("opponent", context)].hand.length - affected.hand.length)
                : value(step.n);
            for (let n = drawLimit; n > 0 && from.length; n--) {
                const card = from[from.length - 1];
                if (step.do === "draw" && !card.faceUp) execution.drewFaceDown = true;
                moveWithEffects(card, to, "top", context);
                if (to === player.hand) card.faceUp = true;
                moved++;
            }
            if (step.do === "draw" && step.extraDraw)
                recordExtraDraw(context.game, sideId(step.side ?? "self", context), moved);
            execution.did = moved > 0;
            break;
        }
        case "pairedRemoval": {
            const candidates = player.sideline.filter(card => card.card.type === "Character" || card.card.type === "Event");
            const events = candidates.filter(card => card.card.type === "Event").length;
            const maximum = 2 * Math.min(events, candidates.length - events);
            const selected = selectCards(candidates, 0, maximum, "Remove equal numbers of characters and events", context.controllerId, context, choice);
            if (!Array.isArray(selected)) return { ...selected, selectionRules: { equalCharactersAndEvents: true } };
            if (selected.filter(card => card.card.type === "Event").length * 2 !== selected.length)
                throw new Error("Choose equal numbers of characters and events.");
            for (const card of selected) moveWithEffects(card, player.removal, "top", context);
            if (selected.length) applyCardAction(resolveTargetRef({ ref: "saved", key: step.targetKey }, context),
                { action: "bp", n: -500 * selected.length, duration: "turn" }, context);
            break;
        }
        case "discountNonGojo": (runtime(context.game).nextNonGojoDiscount ??= {})[context.controllerId] = context.game.turn; break;
        case "discountSpecifiedSlot":
            (runtime(context.game).nextSpecifiedSlotDiscount ??= {})[context.controllerId] = context.game.turn;
            break;
        case "redirectRiskyDice":
            (runtime(context.game).riskyDiceRedirect ??= {})[context.controllerId] = context.game.turn;
            break;
        case "suppressOpponentBlockEffects":
            runtime(context.game).suppressOpponentBlockEffectsTurn = context.game.turn;
            break;
        case "grantAbility": {
            for (const target of resolveTargetRef(step.target ?? { ref: "self" }, context)) {
                if (target.grantedAbilities?.turn !== context.game.turn)
                    target.grantedAbilities = { turn: context.game.turn, abilities: [] };
                target.grantedAbilities.abilities.push(step.ability);
            }
            break;
        }
        case "deployTogether": {
            const incoming = execution.selected.map(id => findInstance(context.game, id));
            const lines = execution.deployLines ??= [];
            while (lines.length < incoming.length) {
                if (!choice) return result(execution, {
                    status: "requiresChoice", message: "Choose a line for " + incoming[lines.length].card.name,
                    choices: [{ id: "frontLine", label: "Front line" }, { id: "energyLine", label: "Energy line" }],
                    choiceController: context.controllerId,
                });
                if (choice.option !== "frontLine" && choice.option !== "energyLine") throw new Error("Choose a line.");
                lines.push(choice.option);
                choice = undefined;
            }
            for (const line of ["frontLine","energyLine"] as const) {
                const excess = player[line].length + lines.filter(destination => destination === line).length - 4;
                if (excess <= 0) continue;
                const clear = selectCards(player[line], excess, excess, "Choose cards to remove before playing the new cards", context.controllerId, context, choice);
                if (!Array.isArray(clear)) return clear;
                for (const card of clear) moveWithEffects(card, player.removal, "top", context);
                choice = undefined;
            }
            incoming.forEach((card, i) => {
                moveWithEffects(card, player[lines[i]], "top", context);
                card.active = false;
                card.playedTurn = context.game.turn;
                delete card.battleSidelinedTurn;
            });
            refreshContinuousEffects(context.game);
            const group = runtime(context.game).nextId++;
            for (const card of incoming) queueTriggeredAbilities(context.game, context.controllerId, card, "onPlay", undefined, group);
            delete execution.deployLines;
            break;
        }
        case "effectRaid": {
            const raider = findInstance(context.game, execution.saved[step.cardKey][0]);
            applyCardAction([raider], { action: "raidOnto" }, { ...context, source: raider });
            break;
        }
        case "chooseSwap": {
            const pairs = swapPartners(step, context);
            if (!pairs.length) { execution.did = false; break; }
            if (!execution.saved.swapFront) {
                const first = selectCards(pairs.map(p => p.front), 1, 1, step.frontPrompt, context.controllerId, context, choice);
                if (!Array.isArray(first)) return first;
                execution.saved.swapFront = [first[0].instanceId];
                choice = undefined;
            }
            const pair = pairs.find(p => p.front.instanceId === execution.saved.swapFront[0]);
            if (!pair) throw new Error("That swap is no longer available.");
            const second = selectCards(pair.partners, 1, 1, step.energyPrompt, context.controllerId, context, choice);
            if (!Array.isArray(second)) return second;
            delete execution.saved.swapFront;
            execution.did = exchangeLines(pair.front, second[0], context);
            break;
        }
        case "phaseMove": {
            const unit = context.source;
            const id = context.controllerId;
            if (!canMoveInPhase(context.game, id, unit)) throw new Error("This character cannot move.");
            const to = unit.location === player.frontLine ? player.energyLine : player.frontLine;
            const open = to === player.frontLine ? canPlaceOnFrontLine(player, unit) : to.length < 4;
            if (!open) {
                const partners = to.filter(c => canMoveInPhase(context.game, id, c) && canSwapLines(player, unit, c));
                if (!step.mode) {
                    const choices = [
                        ...(partners.length ? [{ id: "swap", label: "Swap using Step" }] : []),
                        { id: "remove", label: "Make room by moving a card to removal" },
                        { id: "cancel", label: "Cancel move" },
                    ];
                    if (!choice) return result(execution, {
                        status: "requiresChoice", message: "The destination line is full.",
                        choices, choiceController: id,
                    });
                    if (!choices.some(c => c.id === choice?.option)) throw new Error("Choose an available move.");
                    if (choice.option === "swap" || choice.option === "remove")
                        prepend([{ do: "phaseMove", mode: choice.option }]);
                    break;
                }
                const swap = step.mode === "swap";
                const picked = selectCards(swap ? partners : to, 1, 1,
                    swap ? "Choose a character to swap with" : "Choose a card to send to removal",
                    id, context, choice, true);
                if (!Array.isArray(picked)) return picked;
                if (swap) {
                    if (!exchangeLines(unit, picked[0], context, true)) throw new Error("Illegal swap.");
                    break;
                }
                moveWithEffects(picked[0], player.removal, "top", context);
                if (to === player.frontLine && !canPlaceOnFrontLine(player, unit)) {
                    prepend([{ do: "phaseMove", mode: "remove" }]);
                    break;
                }
            }
            move(unit, unit.location, to, "top");
            unit.movedTurn = context.game.turn;
            notifyLineMove(unit, context);
            break;
        }
        case "moveOtherLine":
        case "moveLine": {
            const movingId = step.do === "moveOtherLine" && step.instanceId || execution.selected[0];
            if (!movingId) break;
            const movingCard = findInstance(context.game, movingId);
            const id = owner(context.game, movingCard), side = context.game[id];
            const line = movingCard.location === side.frontLine ? "energyLine" : "frontLine";
            if (step.do === "moveLine" && (sideId(step.side, context) !== id || step.line !== line)) break;
            if (!canChangeLine(side, movingCard, context.source, id !== context.controllerId)) break;
            const full = line === "frontLine" ? !canPlaceOnFrontLine(side, movingCard) : side.energyLine.length >= 4;
            let removedCharacter = false;
            if (full) {
                const cards = selectCards(side[line], 1, 1, "Clear a slot", id, context, choice);
                if (!Array.isArray(cards)) return cards;
                removedCharacter = cards[0].card.type === "Character";
                moveWithEffects(cards[0], side.removal, "top", context);
            }
            if (line === "frontLine" && !canPlaceOnFrontLine(side, movingCard)) {
                prepend([step]);
                break;
            }
            moveWithEffects(movingCard, side[line], "top", context);
            if (step.do === "moveLine" && step.drawIfNoCharacterRemoved && !removedCharacter) prepend([{ do: "draw", n: 1 }]);
            break;
        }
        case "switchLines": {
            // An exchange makes space for both cards before any one-way moves require removal.
            if (!execution.saved.switched) {
                const done = execution.saved.switched = [] as string[];
                const chosen = execution.selected.map(id => findInstance(context.game, id));
                const back = chosen.filter(c => player.energyLine.includes(c));
                for (const front of chosen.filter(c => player.frontLine.includes(c))) {
                    const partner = back.find(c => !done.includes(c.instanceId) && canSwapLines(player, front, c, context.source));
                    if (partner && exchangeLines(front, partner, context)) done.push(front.instanceId, partner.instanceId);
                }
            }
            for (const id of execution.selected) {
                if (execution.saved.switched.includes(id)) continue;
                const card = findInstance(context.game, id);
                const movingOwner = owner(context.game, card);
                const side = context.game[movingOwner];
                if (!canChangeLine(side, card, context.source, movingOwner !== context.controllerId)) continue;
                const destination = card.location === side.frontLine ? side.energyLine : side.frontLine;
                while (destination === side.frontLine ? !canPlaceOnFrontLine(side, card) : destination.length >= 4) {
                    const clear = selectCards(
                        destination,
                        1,
                        1,
                        "Choose a card to move to removal to clear a slot",
                        movingOwner,
                        context,
                        choice,
                    );
                    if (!Array.isArray(clear)) return clear;
                    moveWithEffects(clear[0], side.removal, "top", context);
                    choice = undefined;
                }
                moveWithEffects(card, destination, "top", context);
                execution.saved.switched.push(id);
            }
            delete execution.saved.switched;
            break;
        }
        case "clearSlot": {
            const id = sideId(step.side ?? "self", context), slotOwner = context.game[id];
            const cards = slotOwner[step.line];
            const entering = step.enteringId ? findInstance(context.game, step.enteringId) : undefined;
            if (step.line === "frontLine" ? canPlaceOnFrontLine(slotOwner, entering) : cards.length < 4) break;
            const chosen = selectCards(cards, 1, 1, "Choose a card to move to removal to clear a slot", id, context, choice);
            if (!Array.isArray(chosen)) return chosen;
            moveWithEffects(chosen[0], slotOwner.removal, "top", context);
            break;
        }
        case "playClearedHandCard": {
            const card = context.source;
            if (!player.hand.includes(card)) break;
            if (step.line === "frontLine" ? !canPlaceOnFrontLine(player, card) : player.energyLine.length >= 4) break;
            play(card, player.hand, player[step.line], false, {
                game: context.game,
                controllerId: context.controllerId,
                deferOnPlayQueue: true,
            });
            break;
        }
        case "targetPayment": {
            const paid = selectCards(player.hand, step.n, step.n, "Discard to pay the additional targeting cost", context.controllerId, context, choice, true);
            if (!Array.isArray(paid)) return paid;
            for (const card of paid) moveWithEffects(card, player.sideline, "top", context);
            break;
        }
        case "copyMain": context.source.copiedMain = { turn: context.game.turn, ability: step.ability }; break;
        case "lockHand": (runtime(context.game).handLock ??= {})[context.controllerId] = context.game.turn; break;
        case "discountNextKen": (runtime(context.game).nextKenDiscount ??= {})[context.controllerId] = context.game.turn; break;
        case "payAP": {
            const ap = player.ap.find(card => card.active && card.faceUp);
            execution.did = !!ap;
            if (ap) {
                recordAttackPhaseApPayment(context.game, context.controllerId);
                recordCharacterPayment(context);
                state(ap, "resting");
            }
            break;
        }
        case "apActivate": {
            if (step.choose) {
                const available = player.ap.filter(card => card.faceUp && !card.active);
                const selected = selectCards(
                    available,
                    Math.min(step.min ?? 0, available.length),
                    Math.min(value(step.n), available.length),
                    "Choose AP cards to switch to active",
                    context.controllerId,
                    context,
                    choice,
                );
                if (!Array.isArray(selected)) return selected;
                for (const card of selected) card.active = true;
                execution.selected = selected.map(card => card.instanceId);
                execution.did = selected.length > 0;
                break;
            }
            let n = value(step.n);
            let activated = 0;
            for (const card of player.ap)
                if (n > 0 && card.faceUp && !card.active) {
                    card.active = true;
                    n--;
                    activated++;
                }
            execution.did = activated > 0;
            break;
        }
        case "select":
        case "fromHand":
        case "recover": {
            const riskyDiceRedirect =
                step.do === "select" &&
                context.source.card.id === "HTR-1-027" &&
                runtime(context.game).riskyDiceRedirect?.[context.controllerId] === context.game.turn &&
                step.side === "self" &&
                step.zones.includes("area");
            const side = riskyDiceRedirect ? "opponent" : step.side ?? "self",
                id = sideId(side, context),
                affected = context.game[id];
            const cards =
                step.do === "select"
                    ? getZoneCards(side, riskyDiceRedirect ? ["frontLine"] : step.zones, context).filter((card) =>
                          matchesCardFilter(card, step.filter, context) && (step.chooser === "opponent" || side !== "opponent" || canChooseEnemy(card, context)) && (side !== "opponent" || step.chooser === "opponent" || !hasTargetTax(card, context) || player.hand.length > 0) && (!context.source.requiresFaceDownTarget || !!card.stackedInstances?.some(base => !base.faceUp)),
                      )
                    : step.do === "fromHand"
                      ? affected.hand.filter(card => matchesCardFilter(card, step.filter, context))
                      : affected[step.from].filter((card) =>
                            matchesCardFilter(card, step.filter, context),
                        );
            if (
                step.do === "select" &&
                step.groups &&
                !matchesGroups(cards, step.groups, context)
            ) {
                execution.selected = [];
                execution.did = false;
                break;
            }
            if (step.do === "select" && step.groups) {
                for (let index = cards.length - 1; index >= 0; index--) {
                    if (
                        !step.groups.some((filter) =>
                            matchesCardFilter(cards[index], filter, context),
                        )
                    )
                        cards.splice(index, 1);
                }
            }
            const chooser =
                step.do === "select"
                    ? step.chooser === "opponent"
                        ? sideId("opponent", context)
                        : context.controllerId
                    : step.do === "fromHand" || step.do === "recover"
                      ? id
                      : context.controllerId;
            if(step.do==="select" && step.sameBp){
                const pairs=cards.filter(c=>cards.some(other=>other!==c && other.bp===c.bp));
                cards.splice(0,cards.length,...pairs);
            }
            if ((step.do === "select" || step.do === "recover") && step.allOrNone) {
                const available = step.do === "select" && step.distinctNames
                    ? new Set(cards.map(card => card.card.name)).size : cards.length;
                if (available < value(step.max)) cards.length = 0;
            }
            const selected = selectCards(
                cards,
                value(step.min),
                value(step.max),
                step.prompt ?? "Choose cards",
                chooser,
                context,
                choice,
                step.do !== "select" && (step.exact || !!execution.costRemaining),
            );
            if (!Array.isArray(selected)) {
                const rules: NonNullable<EffectResolution["selectionRules"]> = {};
                if (step.do === "select" && step.groups)
                    rules.groups = step.groups.map(filter => cards
                        .filter(card => matchesCardFilter(card, filter, context))
                        .map(card => card.instanceId));
                if (step.do === "select" && step.sameBp)
                    rules.sameBp = Object.fromEntries(cards.map(card => [card.instanceId, card.bp]));
                if (step.do === "select" && step.distinctNames) rules.distinctNames = true;
                if ((step.do === "select" || step.do === "recover") && step.allOrNone) rules.allOrNone = true;
                return Object.keys(rules).length ? { ...selected, selectionRules: rules } : selected;
            }
            if (step.do === "select" && step.filter?.bp && runtime(context.game).nextBpRangeBoost?.[context.controllerId]?.turn === context.game.turn)
                delete runtime(context.game).nextBpRangeBoost![context.controllerId];
            if(step.do==="select" && step.sameBp && new Set(selected.map(c=>c.bp)).size>1)
                throw new Error("Choose characters with the same BP.");
            if (step.do === "select" && step.distinctNames && new Set(selected.map(card => card.card.name)).size !== selected.length) throw new Error("Choose cards with different names.");
            if ((step.do === "select" || step.do === "recover") && step.allOrNone && selected.length > 0 && selected.length !== value(step.max)) throw new Error("Choose the full count or decline.");
            if (
                step.do === "select" &&
                step.groups &&
                (selected.length !== step.groups.length ||
                    !matchesGroups(selected, step.groups, context))
            )
                throw new Error("Choose one card from each required group.");
            execution.selected = selected.map((card) => card.instanceId);
            execution.did = selected.length > 0;
            if (step.do === "select" && side === "opponent" && step.chooser !== "opponent") {
                const tax = selected.filter(card => hasTargetTax(card, context)).length;
                const ap = player.ap.filter(card => card.active && card.faceUp);
                const apTax = selected.filter(card => needsTargetAP(card, context)).length;
                if (apTax > ap.length) throw new Error("Insufficient AP for the additional targeting cost.");
                if (tax > player.hand.length) throw new Error("Cannot pay the additional targeting cost.");
                for (const card of ap.slice(0,apTax)) state(card,"resting");
                if (tax) prepend([{ do: "targetPayment", n: tax }]);
            }
            if (step.do === "fromHand" && step.to === "sideline") execution.saved.discard = [...execution.selected];
            if (step.do === "fromHand" && step.saveAs)
                execution.saved[step.saveAs] = [...execution.selected];
            if ((step.do === "select" || step.do === "recover") && step.saveAs)
                execution.saved[step.saveAs] = [...execution.selected];
            if (step.do === "select" && side === "self" && context.source.card.traits?.includes("Nichirin Sword")) {
                for (const picked of selected) {
                    picked.chosenByNichirinTurn = context.game.turn;
                    queueTriggeredAbilities(context.game, context.controllerId, picked, "whenChosenByNichirin", context.source);
                }
            }
            if (riskyDiceRedirect) delete runtime(context.game).riskyDiceRedirect?.[context.controllerId];
            if (step.do === "fromHand")
                for (const card of selected)
                    moveWithEffects(
                        card,
                        step.to === "sideline"
                            ? affected.sideline
                            : step.to === "removal"
                              ? affected.removal
                              : affected.deck,
                        step.to === "deckBottom" ? "bottom" : "top",
                        context,
                    );
            if (step.do === "fromHand" && step.to === "sideline" && affected === player) {
                (runtime(context.game).discardedSources ??= []).push({
                    side: context.controllerId,
                    turn: context.game.turn,
                    type: context.source.card.type,
                    names: [context.source.card.name, ...(context.source.card.aliases ?? [])],
                });
                const isChihiro = hasName(context.source, "Chihiro Rokuhira");
                if (isChihiro && context.source.card.color === "Red")
                    for (const card of selected) queueTriggeredAbilities(context.game, context.controllerId, card, "redChihiroDiscard");
                const ids = (isChihiro
                    ? selected.filter(c => hasName(c, "Chihiro Rokuhira") || hasName(c, "Char Kyonagi"))
                    : selected).map(c => c.instanceId);
                if (ids.length) {
                    const queue = runtime(context.game).queue;
                    const start = queue.length;
                    for (const ally of [...player.frontLine, ...player.energyLine])
                        queueTriggeredAbilities(context.game, context.controllerId, ally, "allyDiscard", context.source);
                    for (const exec of queue.slice(start)) exec.saved.discarded = ids;
                }
            }
            if (step.do === "recover")
                for (const card of selected)
                    moveWithEffects(
                        card,
                        step.to === "deckBottom" ? affected.deck : affected[step.to],
                        step.to === "deckBottom" ? "bottom" : "top",
                        context,
                    );
            break;
        }
        case "act": {
            const targets = resolveTargetRef(step.target, context);
            const replacement = execution.sidelineReplacement;
            const leaveReplacement = execution.leaveFieldReplacement;
            if (replacement) {
                if (!choice || (choice.option !== "yes" && choice.option !== "no"))
                    throw new Error("Choose whether to replace the sideline effect.");
                delete execution.sidelineReplacement;
                if (choice.option === "yes") {
                    const target = findInstance(context.game, replacement.targetId);
                    const whiteGoreinu = findInstance(context.game, replacement.replacementId);
                    const ownerId = owner(context.game, target);
                    if (whiteGoreinu.effectiveKeywords?.protectRem && hasName(target, "Rem") &&
                        context.game[ownerId].frontLine.includes(whiteGoreinu) && targets.includes(target)) {
                        moveWithEffects(whiteGoreinu, context.game[ownerId].sideline, "top", context);
                        break;
                    }
                    if (
                        !context.game[ownerId].frontLine.includes(target) ||
                        target.bp < 500 ||
                        !context.game[ownerId].energyLine.includes(whiteGoreinu)
                    )
                        throw new Error("White Goreinu's replacement effect is no longer available.");
                    moveWithEffects(whiteGoreinu, context.game[ownerId].sideline, "top", context);
                    moveWithEffects(target, context.game[ownerId].energyLine, "top", context);
                    execution.did = true;
                    break;
                }
            } else if (leaveReplacement) {
                if (!choice || (choice.option !== "yes" && choice.option !== "no"))
                    throw new Error("Choose whether to use the leave-field replacement.");
                delete execution.leaveFieldReplacement;
                if (choice.option === "yes") {
                    const target = findInstance(context.game, leaveReplacement.targetId);
                    const replacementCard = findInstance(context.game, leaveReplacement.replacementId);
                    const ownerId = owner(context.game, target);
                    const ownerPlayer = context.game[ownerId];
                    if (replacementCard === target) {
                        if (!ownerPlayer.frontLine.includes(target) || ownerPlayer.energyLine.length >= 4 || !targets.includes(target))
                            throw new Error("The replacement effect is no longer available.");
                        applyCardAction(targets.filter(card => card !== target), step.action, context);
                        move(target, ownerPlayer.frontLine, ownerPlayer.energyLine, "top");
                        notifyLineMove(target, { ...context, controllerId: ownerId, source: target });
                        execution.did = true;
                        break;
                    }
                    if (
                        !ownerPlayer.frontLine.includes(replacementCard) ||
                        !replacementCard.active ||
                        !targets.includes(target)
                    )
                        throw new Error("The leave-field replacement is no longer available.");
                    applyCardAction(targets.filter(card => card !== target), step.action, context);
                    moveWithEffects(replacementCard, ownerPlayer.sideline, "top", context);
                    execution.did = true;
                    break;
                }
            } else if (step.action.action === "sideline" && targets.length === 1) {
                const target = targets[0];
                const ownerId = owner(context.game, target);
                const player = context.game[ownerId];
                const ram = player.frontLine.find(c => c.effectiveKeywords?.protectRem && c !== target);
                if (ram && hasName(target, "Rem") && ownerId !== context.controllerId &&
                    (player.frontLine.includes(target) || player.energyLine.includes(target))) {
                    execution.sidelineReplacement = { targetId: target.instanceId, replacementId: ram.instanceId };
                    return result(execution, {
                        status: "requiresChoice", message: "Sideline Ram instead of Rem?",
                        choices: [{ id: "yes", label: "Sideline Ram" }, { id: "no", label: "Sideline Rem" }],
                        choiceController: ownerId,
                    });
                }
                const whiteGoreinu = player.energyLine.find(card => card.card.id === "HTR-2-026");
                if (
                    target.card.name === "Goreinu" &&
                    target.bp >= 500 &&
                    player.frontLine.includes(target) &&
                    whiteGoreinu
                ) {
                    execution.sidelineReplacement = {
                        targetId: target.instanceId,
                        replacementId: whiteGoreinu.instanceId,
                    };
                    return result(execution, {
                        status: "requiresChoice",
                        message: "Use White Goreinu's replacement effect?",
                        choices: [
                            { id: "yes", label: "Yes, sideline White Goreinu instead" },
                            { id: "no", label: "No, sideline Goreinu" },
                        ],
                        choiceController: ownerId,
                    });
                }
            }
            if (
                !leaveReplacement &&
                (["sideline", "toHand", "toRemoval", "toDeckBottom", "toDeckTop", "toLife"].includes(step.action.action) ||
                    (step.action.action === "bp" && evaluateValue(step.action.n, context) < 0))
            ) {
                const akaza = targets.find(card =>
                    card.card.id === "KMY-P-002" &&
                    !card.baseAbilitiesLostUntil &&
                    owner(context.game, card) !== context.controllerId &&
                    context.game[owner(context.game, card)].frontLine.includes(card) &&
                    context.game[owner(context.game, card)].energyLine.length < 4,
                );
                if (akaza) {
                    const targetOwner = owner(context.game, akaza);
                    execution.leaveFieldReplacement = { targetId: akaza.instanceId, replacementId: akaza.instanceId };
                    return result(execution, {
                        status: "requiresChoice",
                        message: "Move Akaza to your energy line instead?",
                        choices: [
                            { id: "yes", label: "Yes, move Akaza to your energy line" },
                            { id: "no", label: "No, resolve the opponent's ability" },
                        ],
                        choiceController: targetOwner,
                    });
                }
            }
            if (
                !leaveReplacement &&
                ["sideline", "toHand", "toRemoval", "toDeckBottom", "toLife"].includes(step.action.action) &&
                context.controllerId !== context.game.activePlayer
            ) {
                const target = targets.find(card =>
                    card.card.name === "Aoshi Shinomori" &&
                    context.game[owner(context.game, card)].frontLine.includes(card),
                );
                if (target) {
                    const targetOwner = owner(context.game, target);
                    const replacementCard = context.game[targetOwner].frontLine.find(card =>
                        card.active &&
                        card.card.leaveFieldReplacement?.names.some(name => hasName(target, name)),
                    );
                    if (replacementCard && context.game.activePlayer === targetOwner) {
                        execution.leaveFieldReplacement = {
                            targetId: target.instanceId,
                            replacementId: replacementCard.instanceId,
                        };
                        return result(execution, {
                            status: "requiresChoice",
                            message: "Sideline the active Shikijo instead of moving Aoshi?",
                            choices: [
                                { id: "yes", label: "Yes, sideline Shikijo instead" },
                                { id: "no", label: "No, resolve the opponent's ability" },
                            ],
                            choiceController: targetOwner,
                        });
                    }
                }
            }
            applyCardAction(targets, step.action, context);
            break;
        }
        case "tieredSteps":
            prepend(
                step.tiers
                    .filter((tier) => value(step.value) >= tier.min)
                    .flatMap((tier) => tier.steps),
            );
            break;
        case "topOrBottom": {
            const chooser =
                step.chooser === "opponent" ? sideId("opponent", context) : context.controllerId;
            if (!choice)
                return result(execution, {
                    status: "requiresChoice",
                    message: "Place the selected card on top or bottom of its owner's deck?",
                    choices: [
                        { id: "top", label: "Top" },
                        { id: "bottom", label: "Bottom" },
                    ],
                    choiceController: chooser,
                });
            if (choice.option !== "top" && choice.option !== "bottom")
                throw new Error("Choose top or bottom.");
            for (const id of execution.selected) {
                const card = findInstance(context.game, id);
                moveWithEffects(
                    card,
                    context.game[owner(context.game, card)].deck,
                    choice.option,
                    context,
                );
            }
            break;
        }
        case "look": {
            const lookCount = value(step.n);
            execution.lookIds ??=
                lookCount === 0
                    ? []
                    : player.deck
                          .slice(-lookCount)
                          .reverse()
                          .map((card) => card.instanceId);
            if (step.saveAs) execution.saved[step.saveAs] = [...execution.lookIds];
            const cards = execution.lookIds.map((id) => findInstance(context.game, id));
            if (!cards.length && !execution.pendingLookPick) {
                execution.did = false;
                execution.lookIds = undefined;
                execution.lookPicked = undefined;
            execution.millFinished = undefined;
                break;
            }
            if (step.millFirst && !execution.millFinished) {
                const selected = selectCards(cards, 0, 1, "Choose up to one looked-at card to sideline", context.controllerId, context, choice);
                if (!Array.isArray(selected)) return { ...selected, choiceCards: cards.map(card => ({ instanceId: card.instanceId, cardId: card.card.id })) };
                if (selected.length) {
                    moveWithEffects(selected[0], player.sideline, "top", context);
                    execution.lookIds = execution.lookIds.filter(id => id !== selected[0].instanceId);
                    cards.splice(cards.indexOf(selected[0]), 1);
                }
                execution.millFinished = true;
                choice = undefined;
            }
            if (step.pick && !execution.lookPicked) {
                const candidates = cards.filter((card) =>
                    matchesCardFilter(card, step.pick?.filter, context),
                );
                const maximum = Math.min(candidates.length, value(step.pick.max));
                const minimum = Math.min(candidates.length, step.pick.min ?? 0);
                const names = step.pick.filter?.names?.join(" or ") ?? "matching card(s)";
                const destination = step.pick.to === "under" ? "place face down underneath" :
                    step.pick.to === "keepTop" ? "keep on top" : step.pick.to === "topOrSideline" ? "put on top of your deck or into your sideline" : "place in your " + step.pick.to;
                const remainder = step.rest === "sideline" ? "in your sideline" : step.rest === "arrange" ? "on the bottom of your deck" : step.rest==="either"?"on top or bottom":"on top of your deck";
                const message =
                    maximum === 0
                        ? `Look at the top ${cards.length} cards. No cards match this ability. Continue to place the remaining cards ${remainder}.`
                        : `Look at the top ${cards.length} cards. Choose ${minimum === 0 ? "up to " : ""}${maximum} ${names} to ${destination}.`;
                if (!choice)
                    return result(execution, {
                        status: "requiresTarget",
                        message,
                        targetInstanceIds: candidates.map((card) => card.instanceId),
                        ...(step.pick.distinctNames ? { selectionRules: { distinctNames: true } } : {}),
                        ...(step.publicReveal?{publicReveal:true,revealedCards:cards.map(c=>({instanceId:c.instanceId,cardId:c.card.id}))}:{}),
                        choiceCards: cards.map((card) => ({
                            instanceId: card.instanceId,
                            cardId: card.card.id,
                        })),
                        minimumTargets: minimum,
                        maximumTargets: maximum,
                        optional: minimum === 0,
                        choiceController: context.controllerId,
                    });
                const selected = selectCards(
                    candidates,
                    minimum,
                    maximum,
                    message,
                    context.controllerId,
                    context,
                    choice,
                );
                if (!Array.isArray(selected)) return selected;
                execution.selected = selected.map((card) => card.instanceId);
                execution.did = selected.length > 0;
                if (step.pick.distinctNames && new Set(selected.map(card => card.card.name)).size !== selected.length) throw new Error("Choose cards with different names.");
                for (const card of selected) {
                    if (step.pick.to === "topOrSideline") execution.pendingLookPick = card.instanceId;
                    else if (step.pick.to === "under") {
                        const host = step.pick.underSaved && execution.saved[step.pick.underSaved]?.[0]
                            ? findInstance(context.game, execution.saved[step.pick.underSaved][0])
                            : context.source;
                        putUnder(host, card);
                    }
                    else if (step.pick.to === "keepTop") moveWithEffects(card, player.deck, "top", context);
                    else moveWithEffects(card, player[step.pick.to], "top", context);
                }
                execution.lookIds = execution.lookIds.filter(
                    (id) => !execution.selected.includes(id),
                );
                execution.lookPicked = true;
                if (!execution.pendingLookPick && (step.rest === "arrange" || step.rest === "top" || step.rest === "either") && execution.lookIds.length)
                    return result(execution, {
                        status: "requiresChoice",
                        message:
                            `Place the remaining cards on the ${step.rest === "top" ? "top" : "bottom"} of your deck in your chosen order.`,
                        choiceController: context.controllerId,
                        arrange: true,
                        bottomOnly: !!step.pick && step.rest === "arrange",
                        topOnly: step.rest === "top",
                        choiceCards: execution.lookIds.map((id) => ({
                            instanceId: id,
                            cardId: findInstance(context.game, id).card.id,
                        })),
                        targetInstanceIds: execution.lookIds,
                        choices: [],
                    });
            }
            if (execution.pendingLookPick) {
                if (!choice?.option) return result(execution, {
                    status: "requiresChoice", message: "Put the revealed card on top or in your sideline?",
                    choices: [{ id: "top", label: "Top of deck" }, { id: "sideline", label: "Sideline" }], choiceController: context.controllerId,
                });
                if (!["top","sideline"].includes(choice.option)) throw new Error("Choose top or sideline.");
                moveWithEffects(findInstance(context.game, execution.pendingLookPick), choice.option === "top" ? player.deck : player.sideline, "top", context);
                delete execution.pendingLookPick;
                choice = undefined;
            }
            const rest = execution.lookIds.map((id) => findInstance(context.game, id));
            if (step.rest === "sideline")
                for (const card of rest) moveWithEffects(card, player.sideline, "top", context);
            else if ((step.rest === "arrange" || step.rest === "top" || step.rest === "either") && rest.length) {
                if (
                    !choice ||
                    (choice.topInstanceIds === undefined && choice.bottomInstanceIds === undefined)
                )
                    return result(execution, {
                        status: "requiresChoice",
                        message: step.pick
                            ? `Place the remaining cards on the ${step.rest === "top" ? "top" : "bottom"} of your deck in your chosen order.`
                            : "Choose which cards stay on top and which go to the bottom, in your chosen order.",
                        choiceController: context.controllerId,
                        arrange: true,
                        bottomOnly: !!step.pick && step.rest === "arrange",
                        topOnly: step.rest === "top",
                        choiceCards: rest.map((card) => ({
                            instanceId: card.instanceId,
                            cardId: card.card.id,
                        })),
                        targetInstanceIds: rest.map((card) => card.instanceId),
                        choices: [],
                    });
                const top = choice.topInstanceIds ?? [],
                    bottom = choice.bottomInstanceIds ?? [],
                    ids = [...top, ...bottom];
                if (step.rest === "top" && bottom.length) throw new Error("Place the remaining cards on top.");
                if (step.pick && step.rest === "arrange" && top.length)
                    throw new Error("Place the remaining cards on the bottom of your deck.");
                if (
                    ids.length !== rest.length ||
                    new Set(ids).size !== ids.length ||
                    ids.some((id) => !execution.lookIds!.includes(id))
                )
                    throw new Error("Arrange every looked-at card exactly once.");
                for (const id of [...top].reverse())
                    moveWithEffects(findInstance(context.game, id), player.deck, "top", context);
                for (const id of bottom)
                    moveWithEffects(findInstance(context.game, id), player.deck, "bottom", context);
            }
            execution.lookIds = undefined;
            execution.lookPicked = undefined;
            execution.millFinished = undefined;
            break;
        }
        case "supportModes": {
            const name = context.source.card.name;
            const prefix = context.controllerId + ":" + name + ":support:";
            const used = runtime(context.game).used;
            const choices = step.modes.map((mode,i) => ({ id: String(i), label: mode.label }))
                .filter(c => !used.includes(prefix + c.id));
            if (!choices.length || !context.source.active) break;
            if (!choice) return result(execution, {
                status:"requiresChoice", message:"Rest " + name + " to support the attacker?",
                choices:[...choices,{id:"skip",label:"Skip"}], choiceController:context.controllerId,
            });
            if (choice.option === "skip") break;
            if (!choices.some(c => c.id === choice?.option)) throw new Error("Choose an unused ability.");
            used.push(prefix + choice.option);
            applyCardAction([context.source], {action:"rest"}, context);
            prepend(step.modes[Number(choice.option)].steps);
            break;
        }
        case "storeFromHand": {
            const selected = selectCards(player.hand,1,1,"Place a card from your hand face down underneath",
                context.controllerId,context,choice);
            if (!Array.isArray(selected)) return selected;
            if (selected.length) putUnder(context.source,selected[0]);
            break;
        }
        case "storeTopUnderSelected": {
            const target = getZoneCards("self",["area"],context).find(c => c.instanceId === execution.selected[0]);
            const top = player.deck[player.deck.length-1];
            if (target && top) putUnder(target,top);
            break;
        }
        case "replacePower": {
            const target=findInstance(context.game,step.id);
            const side=context.game[step.side];
            if (!side.frontLine.includes(target) && !side.energyLine.includes(target)) break;
            const selected=selectCards(powerSubstitutes(context.game,step.side,target),0,1,
                "Sideline another character instead of Power?",step.side,context,choice);
            if (!Array.isArray(selected)) return selected;
            if (selected.length) {
                runtime(context.game).used.push("power:"+target.instanceId);
                delete target.battleSidelinedTurn;
                moveWithEffects(selected[0],side.sideline,"top",{...context,source:target,controllerId:step.side});
            } else moveWithEffects(target,side.sideline,"top",context);
            break;
        }
        case "rememberBp":
            execution.rememberedBp=execution.selected.length?findInstance(context.game,execution.selected[0]).bp:0;
            break;
        case "markNextTurn":
            (runtime(context.game).marks??=[]).push({source:context.source.instanceId,target:execution.selected[0],
                side:context.controllerId,turn:context.game.turn});
            break;
        case "resolveMark": {
            const steps:Step[]=[];
            execution.saved.marked=execution.selected;
            execution.selected=execution.saved.retreat;
            if(execution.saved.marked.length)steps.push({do:"act",target:{ref:"saved",key:"marked"},action:{action:"sideline"}});
            if(execution.saved.retreat.length){
                steps.push({do:"act",target:{ref:"self"},action:{action:"rest"}});
                if(player.frontLine.includes(context.source))
                    steps.push({do:"moveLine",side:"self",line:"energyLine"});
            }
            prepend(steps);
            break;
        }
        case "judgeOpponentTop":
        case "checkSquadTop": {
            const opponent=step.do==="judgeOpponentTop";
            const side=opponent?context.game[sideId("opponent",context)]:player;
            const top=side.deck[side.deck.length-1];
            if(!top)break;
            const choices=[{id:"top",label:"Keep on top"},{id:"sideline",label:"Sideline"}];
            if(!opponent && top.card.traits?.includes("Squad Zero"))choices.push({id:"hand",label:"Add to hand"});
            if(!choice){
                const cards=[{instanceId:top.instanceId,cardId:top.card.id}];
                return result(execution,{status:"requiresChoice",choices,message:"Choose where to put "+top.card.name,
                    choiceController:context.controllerId,...(opponent?{publicReveal:true,revealedCards:cards}:{choiceCards:cards})});
            }
            if(!choices.some(o=>o.id===choice?.option))throw new Error("Choose an available destination.");
            if(choice.option!=="top")moveWithEffects(top,choice.option==="hand"?player.hand:side.sideline,"top",context);
            break;
        }
        case "declareEnergy": {
            const choices=Array.from({length:13},(_,n)=>({id:String(n),label:String(n)}));
            if(!choice)return result(execution,{status:"requiresChoice",message:"Declare required energy before revealing.",
                choices,choiceController:context.controllerId});
            if(!choices.some(o=>o.id===choice?.option))throw new Error("Choose a required energy.");
            const n=Number(choice.option);
            if (step.onMatch) {
                const top = player.deck[player.deck.length - 1];
                if (!top) { execution.did = false; break; }
                const matched = top.energyRequired === n;
                moveWithEffects(top, player.hand, "top", context);
                top.faceUp = true;
                execution.did = matched;
                if (matched) prepend(step.onMatch);
                break;
            }
            const filter:CardFilter={energy:{min:n,max:n},...(step.n===2?{types:["Character"]}:{})};
            prepend([{do:"look",n:step.n,pick:{to:"hand",max:1,filter},rest:step.n===2?"sideline":"keep",publicReveal:true},
                ...(step.n===1?[{do:"if" as const,cond:{condition:"did" as const},then:[{do:"fromHand" as const,min:1,max:1,to:"removal" as const}]}]:[])]);
            break;
        }
        case "splitLook": {
            const ids=execution.saved.split??=player.deck.slice(-step.n).reverse().map(c=>c.instanceId);
            if(!ids.length)break;
            const first=!execution.saved.toHand;
            const cards=ids.map(id=>findInstance(context.game,id));
            const chosen=selectCards(cards,1,1,first?"Add one card to hand":"Place one card in the sideline",context.controllerId,context,choice);
            if(!Array.isArray(chosen))return chosen;
            moveWithEffects(chosen[0],first?player.hand:player.sideline,"top",context);
            ids.splice(ids.indexOf(chosen[0].instanceId),1);
            if(first){
                execution.saved.toHand=[chosen[0].instanceId];
                if(ids.length)prepend([step]);
            }else if(ids.length)prepend([{do:"orderRemainder",ids}]);
            break;
        }
        case "orderRemainder": {
            const ids=step.ids.filter(id=>player.deck.some(c=>c.instanceId===id));
            if(!ids.length)break;
            if(!choice)return result(execution,{status:"requiresChoice",message:"Order the remaining cards on the bottom of your deck.",
                arrange:true,bottomOnly:true,choiceController:context.controllerId,targetInstanceIds:ids,
                choices:[],choiceCards:ids.map(id=>({instanceId:id,cardId:findInstance(context.game,id).card.id}))});
            const bottom=choice.bottomInstanceIds??[];
            if(bottom.length!==ids.length || new Set(bottom).size!==ids.length || !bottom.every(id=>ids.includes(id)))
                throw new Error("Place all remaining cards on the bottom.");
            for(const id of bottom)moveWithEffects(findInstance(context.game,id),player.deck,"bottom",context);
            break;
        }
        case "opponentDeploy": {
            const id=sideId("opponent",context), opponent=context.game[id];
            const options=opponent.hand.filter(c=>matchesCardFilter(c,{types:["Character"],energy:{max:2},ap:{min:1,max:1}},context)
                && !c.card.cannotPlayToFrontLine && satisfiesPlayCondition(c,{...context,controllerId:id,source:c}));
            const selected=selectCards(options,0,1,"Play a character without entry abilities?",id,context,choice);
            if(!Array.isArray(selected))return selected;
            if(selected.length){
                execution.selected=[selected[0].instanceId];
                prepend([{do:"clearSlot",line:"frontLine",side:"opponent"},
                    {do:"act",target:{ref:"selected"},action:{action:"playRested",line:"frontLine",active:true,suppressEntry:true}}]);
            }
            break;
        }
        case "selectEitherCharacter": {
            const own=getZoneCards("self",["area"],context);
            const enemies=getZoneCards("opponent",["area"],context).filter(c=>canChooseEnemy(c,context) &&
                (!hasTargetTax(c,context)||player.hand.length>0));
            const selected=selectCards([...own,...enemies].filter(c=>c.card.type==="Character"),1,1,
                "Choose a character on either field",context.controllerId,context,choice);
            if(!Array.isArray(selected))return selected;
            execution.selected=selected.map(c=>c.instanceId);
            const target=selected[0];
            if(target && enemies.includes(target)){
                if(hasTargetTax(target,context))prepend([{do:"targetPayment",n:1}]);
                if(needsTargetAP(target,context))prepend([{do:"payAP"}]);
            }
            break;
        }
        case "replaceRaidExit": {
            const side=context.game[step.side],target=findInstance(context.game,step.id);
            if(!side.frontLine.includes(target)&&!side.energyLine.includes(target))break;
            const selected=selectCards(side.hand,0,1,"Discard to remove just the top Raid card?",step.side,context,choice);
            if(!Array.isArray(selected))return selected;
            if(selected.length){
                const replacement={...context,source:target,controllerId:step.side};
                moveWithEffects(selected[0],side.sideline,"top",replacement);
                uncoverRaidBase(replacement);
            }else moveWithEffects(target,side[step.zone],step.position,context);
            break;
        }
        case "discardReplacement": {
            const target=findInstance(context.game,step.id);
            const side=context.game[step.side];
            const selected=selectCards(side.hand,0,1,"Discard instead of sidelining this character?",step.side,context,choice);
            if(!Array.isArray(selected))return selected;
            if(selected.length)moveWithEffects(selected[0],side.sideline,"top",{...context,source:target,controllerId:step.side});
            else moveWithEffects(target,side.sideline,"top",context);
            break;
        }
        case "enableAllModes": {
            const rules=runtime(context.game).allModes??={};
            const prior=rules[context.controllerId];
            if(!step.next || prior?.turn!==context.game.turn || prior.next)
                rules[context.controllerId]={turn:context.game.turn,next:step.next};
            break;
        }
        case "atOpponentAttackEnd":
            context.source.attackEndEffect={until:context.controllerId,effect:step.effect};
            break;
        case "uncoverTop":
            if(context.source.raided && context.source.stackedInstances?.some(base=>base.faceUp)) uncoverRaidBase(context);
            break;
        case "repeatEntry":
            for(const ability of availableAbilities(context.source,context.game.turn))
                if(ability.timing==="onPlay" && eligible(ability,context)) prepend(ability.steps??[]);
            break;
        case "optionalMill": {
            const max=Math.min(step.max,player.deck.length);
            if(!max)break;
            const choices=Array.from({length:max+1},(_,i)=>({id:String(i),label:String(i)}));
            if(!choice)return result(execution,{status:"requiresChoice",choices,
                choiceController:context.controllerId,message:"How many cards should go to the sideline?"});
            if(!choices.some(c=>c.id===choice?.option))throw new Error("Choose an available number.");
            prepend([{do:"mill",n:Number(choice.option)}]);
            break;
        }
        case "purpleEvents":
            (runtime(context.game).purpleEvents ??= {})[context.controllerId]=context.game.turn;
            break;
        case "reviveAndAttach": {
            const candidates=player.sideline.filter(c=>matchesCardFilter(c,
                {names:["Denji"],colors:["Red"],types:["Character"],energy:{max:1}},context));
            const selected=selectCards(candidates,0,1,"Play Denji active and attach this card?",context.controllerId,context,choice);
            if (!Array.isArray(selected)) return selected;
            if (selected.length) {
                execution.selected=[selected[0].instanceId];
                prepend([{do:"clearSlot",line:"energyLine"},
                    {do:"act",target:{ref:"selected"},action:{action:"playRested",active:true,line:"energyLine"}},
                    {do:"act",target:{ref:"selected"},action:{action:"attachSource"}}]);
            }
            break;
        }
        case "spendFieldUnder": {
            const pairs = fieldUnder(context).filter(({host})=>
                (!step.selfOnly || host===context.source) && (!step.host || matchesCardFilter(host,step.host,context)));
            if (pairs.length < step.n) {
                if (!step.optional && !step.allowShort) throw new Error("Not enough face-down cards on your field.");
                execution.did = false;
                break;
            }
            const selected = selectCards(pairs.map(p => p.card),step.optional ? 0 : step.n,step.n,
                "Choose face-down cards under your field cards to sideline",context.controllerId,context,choice);
            if (!Array.isArray(selected)) return selected;
            execution.selected=selected.map(c=>c.instanceId);
            for (const card of selected) takeUnder(pairs.find(p => p.card === card)!.host,card,player.sideline);
            execution.did = selected.length === step.n;
            break;
        }
        case "levelRaid": {
            if (!execution.saved.uncovered) {
                const base = uncoverRaidBase(context);
                execution.saved.uncovered = [base.instanceId];
                refreshContinuousEffects(context.game);
            }
            const target = findInstance(context.game,execution.saved.uncovered[0]);
            const candidates = player.hand.filter(c => c.card.color === "Green" && hasName(c,"Sung Jinwoo") &&
                c.energyRequired === step.energy && canRaidTarget(context.game,context.controllerId,c,target));
            const picked = selectCards(candidates,0,1,"Raid the uncovered base with a green " + step.energy +
                "-energy Sung Jinwoo",context.controllerId,context,choice);
            if (!Array.isArray(picked)) return picked;
            const next = picked[0];
            if (next) {
                execution.selected = [target.instanceId];
                next.playedFromAbilityTurn = context.game.turn;
                next.playedFromAbilitySourceType = context.source.card.type;
                next.playedFromHand = true;
                applyCardAction([next],{action:"raidOnto"},{...context,source:next});
            }
            break;
        }
        case "playRecovered": {
            const card = context.source;
            if (!player.hand.includes(card)) break;
            if (step.line === "field" && totalEnergy(player) < card.energyRequired) break;
            if (step.line === "energyLine" && player.energyLine.length >= 4) break;
            if (step.line === "field" && !canPlaceOnFrontLine(player,card) && player.energyLine.length >= 4) break;
            const active = step.line === "field" && execution.recoveredBy === "Sung Jinwoo";
            if (!choice) return result(execution,{
                status:"requiresChoice",message:"Play " + card.card.name + (active ? " active?" : " resting?"),
                choices:[{id:"yes",label:"Play"},{id:"no",label:"Keep in hand"}],choiceController:context.controllerId,
            });
            if (choice.option === "no") break;
            if (choice.option !== "yes") throw new Error("Choose whether to play the recovered card.");
            execution.saved.playFromHand = [card.instanceId];
            prepend([{do:"playFromHand",filter:{},line:step.line,min:1,max:1,chooseLine:true,active}]);
            break;
        }
        case "deployFromZones": {
            const candidates = getZoneCards("self",step.zones,context).filter(c =>
                matchesCardFilter(c,step.filter,context) && (step.clearFullLine || canPlaceOnFrontLine(player,c) || player.energyLine.length < 4));
            const selected = selectCards(candidates,0,step.max,"Choose characters to play",context.controllerId,context,choice);
            if (!Array.isArray(selected)) return selected;
            prepend(selected.map(c => ({do:"deployChosen",id:c.instanceId,active:step.active,clearFullLine:step.clearFullLine})));
            break;
        }
        case "deployChosen": {
            const card = [...player.hand,...player.sideline].find(c => c.instanceId === step.id);
            if (!card || (!step.clearFullLine && !canPlaceOnFrontLine(player,card) && player.energyLine.length >= 4)) break;
            execution.saved.playFromHand = [step.id];
            if (player.sideline.includes(card)) execution.playingFrom = "sideline";
            prepend([{do:"playFromHand",filter:{},line:"field",min:1,max:1,chooseLine:true,active:step.active,clearFullLine:step.clearFullLine}]);
            break;
        }
        case "useElixir": {
            const available = player.ap.filter(ap => ap.active && ap.faceUp);
            const eligible = player.sideline.filter(c => hasName(c,"Elixir of Life") && c.card.type === "Event" &&
                c.energyRequired <= totalEnergy(player) && c.apCost <= available.length);
            const picked = selectCards(eligible,0,1,"Pay AP to use Elixir of Life from your sideline",
                context.controllerId,context,choice);
            if (!Array.isArray(picked)) return picked;
            const event = picked[0];
            if (!event) break;
            for (const ap of available.slice(0,event.apCost)) state(ap,"resting");
            moveWithEffects(event,player.event,"top",context);
            const effects = runtime(context.game);
            effects.playedEvents.push({side:context.controllerId,turn:context.game.turn,name:event.card.name});
            const start = effects.queue.length;
            queueTriggeredAbilities(context.game,context.controllerId,event,"onPlay");
            for (const exec of effects.queue.slice(start)) exec.removeAfterUse = true;
            break;
        }
        case "pairBlocker": {
            const blocker = execution.saved.blocker?.[0], attacker = execution.selected[0];
            if (blocker && attacker)
                (runtime(context.game).forcedPairs ??= []).push({ turn:context.game.turn, attacker, blocker });
            break;
        }
        case "moveOrSwap": {
            if (!execution.selected.length) break;
            const unit = findInstance(context.game, execution.selected[0]);
            const id = owner(context.game, unit), side = context.game[id];
            const chooser = sideId(step.chooser ?? "self", context);
            if (!canChangeLine(side, unit, context.source, id !== context.controllerId)) break;
            const to = unit.location === side.frontLine ? side.energyLine : side.frontLine;
            const open = to === side.frontLine ? canPlaceOnFrontLine(side, unit) : to.length < 4;
            const targets = step.swapIfFull && open ? [] : to.filter(c =>
                canSwapLines(side, unit, c, context.source, id !== context.controllerId) &&
                (chooser === id || canChooseEnemy(c, context)));
            const picks = selectCards(targets, 0, 1, "Choose a character to swap with, or skip to move", chooser, context, choice);
            if (!Array.isArray(picks)) return picks;
            if (picks[0]) exchangeLines(unit, picks[0], context);
            else prepend([{ do: "moveOtherLine" }]);
            break;
        }
        case "recoverDiscard": {
            const options = player.sideline.filter(c => execution.saved.discarded?.includes(c.instanceId));
            const picked = selectCards(options,0,1,"Recover one discarded card",context.controllerId,context,choice);
            if (!Array.isArray(picked)) return picked;
            if (picked.length) moveWithEffects(picked[0],player.hand,"top",context);
            break;
        }
        case "replaySelected": {
            const card = player.sideline.find(c => c.instanceId === execution.selected[0]);
            if (!card) break;
            execution.saved.playFromHand = [card.instanceId];
            execution.playingFrom = "sideline";
            prepend([{do:"playFromHand",filter:{},line:"field",min:1,max:1,chooseLine:true,active:true}]);
            break;
        }
        case "millForIai": {
            const card = player.deck[player.deck.length-1];
            if (!card) break;
            moveWithEffects(card,player.sideline,"top",context);
            const iai = card.card.traits?.includes("Iai White Purity Style");
            if (hasName(card,"Iori Samura") || (iai && (step.blocking || card.card.type === "Character")))
                applyCardAction([context.source], step.blocking
                    ? {action:"bp",n:1000,duration:"battle"}
                    : {action:"keyword",k:"cannotBeBlockedBy4000",v:true,duration:"battle"},context);
            if (!step.blocking && iai && card.card.type === "Event")
                prepend([{do:"may",prompt:"Discard two to use the revealed event?",cost:[{do:"fromHand",to:"sideline",min:2,max:2,exact:true}],then:[{do:"useFreeEvent",id:card.instanceId}]}]);
            break;
        }
        case "useFreeEvent": {
            const card = [...player.hand,...player.sideline].find(c => c.instanceId === step.id);
            if (!card || card.card.type !== "Event") break;
            moveWithEffects(card,player.event,"top",context);
            runtime(context.game).playedEvents.push({side:context.controllerId,turn:context.game.turn,name:card.card.name});
            queueTriggeredAbilities(context.game,context.controllerId,card,"onPlay");
            break;
        }
        case "revealUnder": {
            const hosts = [...player.frontLine,...player.energyLine].filter(c => c === context.source || hasName(c,"Rakuzaichi"));
            const cards = hosts.flatMap(h => (h.stackedInstances ?? []).filter(c => !c.faceUp));
            if (!execution.saved.revealUnder) {
                const pick = selectCards(cards,0,1,"Reveal one card under Kyora or Rakuzaichi",context.controllerId,context,choice);
                if (!Array.isArray(pick)) return pick;
                if (!pick.length) break;
                execution.saved.revealUnder = [pick[0].instanceId];
                choice = undefined;
            }
            const card = cards.find(c => c.instanceId === execution.saved.revealUnder[0]);
            if (!card) throw new Error("Card is no longer underneath.");
            const host = hosts.find(c => c.stackedInstances?.includes(card))!;
            const choices = [{id:"hand",label:"Take into hand and ready Kyora"}];
            if (card.card.traits?.includes("Tou")) {
                if (canPlaceOnFrontLine(player,card) && !card.card.cannotPlayToFrontLine) choices.push({id:"frontLine",label:"Play active on front line"});
                if (player.energyLine.length < 4 && !card.card.cannotPlayToEnergyLine) choices.push({id:"energyLine",label:"Play active on energy line"});
            }
            if (!choice) return result(execution,{status:"requiresChoice",message:"Reveal " + card.card.name, publicReveal:true,
                revealedCards:[{instanceId:card.instanceId,cardId:card.card.id}],choices,choiceController:context.controllerId});
            const line = choice.option;
            if (!choices.some(c => c.id === line)) throw new Error("Choose a legal destination.");
            if (line === "frontLine" || line === "energyLine") {
                takeUnder(host,card,player[line]);
                card.active = true;
                card.playedTurn = context.game.turn;
                card.playedFromAbilityTurn = context.game.turn;
                card.playedFromAbilitySourceType = "Character";
                notifyCardPlayed(card, context.controllerId, context.game);
                queueTriggeredAbilities(context.game,context.controllerId,card,"onPlay");
            } else {
                takeUnder(host,card,player.hand);
                state(context.source,"active");
                if (card.card.id === "KGR-1-041") prepend([{do:"may",prompt:"Use Magatsumi Centipede for free?",then:[{do:"useFreeEvent",id:card.instanceId}]}]);
            }
            delete execution.saved.revealUnder;
            break;
        }
        case "auctionUnder": {
            const cards = (context.source.stackedInstances ?? []).filter(c => !c.faceUp);
            if (!cards.length) break;
            const opponent = sideId("opponent",context);
            const choices = [{id:"no",label:"Let the owner take them"}];
            if (context.game[opponent].hand.length >= 2) choices.push({id:"yes",label:"Discard two to sideline them"});
            if (!choice) return result(execution,{status:"requiresChoice",message:"Rakuzaichi reveals its cards", publicReveal:true,
                revealedCards:cards.map(c => ({instanceId:c.instanceId,cardId:c.card.id})),choices,choiceController:opponent});
            if (!choices.some(c => c.id === choice?.option)) throw new Error("Choose an available response.");
            if (choice.option === "yes") {
                prepend([{do:"fromHand",min:2,max:2,side:"opponent",to:"sideline",exact:true},{do:"auctionSettle"}]);
            } else for (const card of cards) takeUnder(context.source,card,player.hand);
            break;
        }
        case "auctionSettle":
        case "cashUnder":
        case "spendUnder": {
            const stack = (context.source.stackedInstances ?? []).filter(c => !c.faceUp);
            const cards = step.do === "spendUnder" ? selectCards(stack,0,1,"Sideline one face-down card?",context.controllerId,context,choice) : stack;
            if (!Array.isArray(cards)) return cards;
            for (const card of cards) takeUnder(context.source,card,player.sideline);
            execution.did = cards.length > 0;
            if (step.do === "cashUnder" && cards.length) {
                applyCardAction([context.source],{action:"bp",n:1000*cards.length,duration:"turn"},context);
                if (cards.length >= 2) applyCardAction([context.source],{action:"keyword",k:"damage",v:2,duration:"turn"},context);
            }
            break;
        }
        case "attachTopFaceDown": {
            const attached = player.deck[player.deck.length - 1];
            if (!attached) break;
            putUnder(context.source, attached);
            execution.did = true;
            break;
        }
        case "playRaidBase": {
            const stack=context.source.stackedInstances??[];
            const baseIndex=step.bottom?stack.findIndex(c=>c.faceUp):stack.length-1;
            const base=stack[baseIndex];
            if (!base) break;
            const allowedLines: readonly ("frontLine" | "energyLine")[] = base.card.type === "Field"
                ? (["energyLine"] as const)
                : (["frontLine", "energyLine"] as const);
            let line = execution.saved.raidBaseLine?.[0] as
                | "frontLine"
                | "energyLine"
                | undefined;
            if (!line) {
                const open = allowedLines.filter(candidate => player[candidate].length < 4);
                if (open.length === 1) line = open[0];
                else if (open.length > 1 && !step.bottom) line = "frontLine";
                else if (allowedLines.length === 1) line = allowedLines[0];
                else if (!choice) return result(execution, {
                    status: "requiresChoice",
                    message: "Choose a line for the Raid base.",
                    choices: allowedLines.map(candidate => ({
                        id: candidate,
                        label: candidate === "frontLine" ? "Front line" : "Energy line",
                    })),
                    choiceController: context.controllerId,
                });
                else {
                    if (choice.option !== "frontLine" && choice.option !== "energyLine")
                        throw new Error("Choose a line to clear.");
                    line = choice.option;
                }
                execution.saved.raidBaseLine = [line];
                choice = undefined;
            }
            if (!allowedLines.includes(line))
                throw new Error("The Raid base cannot be played onto that line.");
            if (player[line].length >= 4) {
                const cleared = selectCards(
                    player[line],
                    1,
                    1,
                    "Choose a card to remove to make room for the Raid base",
                    context.controllerId,
                    context,
                    choice,
                );
                if (!Array.isArray(cleared)) return cleared;
                moveWithEffects(cleared[0], player.removal, "top", context);
            }
            stack.splice(baseIndex,1);
            context.source.cardStack?.splice(baseIndex,1);
            context.source.raided=stack.some(c=>c.faceUp);
            base.cardStack = undefined;
            base.stackedInstances = undefined;
            base.statModifiers = [];
            base.raided = false;
            base.faceUp = true;
            base.active = step.active;
            base.location = player.sideline;
            player.sideline.push(base);
            moveWithEffects(base, player[line], "top", context);
            base.playedTurn = context.game.turn;
            base.playedFromAbilityTurn = context.game.turn;
            base.playedFromAbilitySourceType = context.source.card.type;
            base.grantedAbilities = {
                turn: context.game.turn,
                abilities: [
                    ...(step.cannotAttack ? [{ mods: [{ mod: "cannotAttack" as const }] }] : []),
                    ...(step.sidelineIfActiveAtAttackPhaseEnd
                        ? [{
                              timing: "attackPhaseEnd" as const,
                              condition: { condition: "selfState" as const, state: "active" as const },
                              steps: [{ do: "act" as const, target: { ref: "self" as const }, action: { action: "sideline" as const } }],
                          }]
                        : []),
                ],
            };
            notifyCardPlayed(base, context.controllerId, context.game);
            queueTriggeredAbilities(context.game, context.controllerId, base, "onPlay");
            if (!context.source.stackedInstances?.length) {
                context.source.stackedInstances = undefined;
                context.source.cardStack = undefined;
                context.source.raided = false;
            }
            delete execution.saved.raidBaseLine;
            break;
        }
        case "attachSavedFaceDown": {
            const attachedId = execution.saved[step.cardKey]?.[0];
            const hostId = execution.saved[step.targetKey]?.[0];
            if (!attachedId || !hostId) break;
            const attached = findInstance(context.game, attachedId);
            const host = findInstance(context.game, hostId);
            const hostOwner = context.game[owner(context.game, host)];
            if (!attached.location.length || (!hostOwner.sideline.includes(attached) && !hostOwner.hand.includes(attached) && !hostOwner.event.includes(attached))) break;
            attached.location.splice(attached.location.indexOf(attached), 1);
            attached.faceUp = false;
            attached.active = false;
            attached.location = [];
            (host.stackedInstances ??= []).push(attached);
            (host.cardStack ??= []).push(attached.card);
            break;
        }
        case "attachSelectedFaceDown": {
            const attachedIds = execution.saved[step.key] ?? [];
            for (const id of attachedIds) {
                const attached = findInstance(context.game, id);
                const from = attached.location;
                const index = from.indexOf(attached);
                if (index < 0) continue;
                from.splice(index, 1);
                attached.faceUp = false;
                attached.active = false;
                attached.location = [];
                (context.source.stackedInstances ??= []).push(attached);
                (context.source.cardStack ??= []).push(attached.card);
            }
            delete execution.saved[step.key];
            break;
        }
        case "releaseStack": {
            const stack = (context.source.stackedInstances ?? []).filter((card) => !card.faceUp);
            const selected = selectCards(
                stack,
                step.min,
                Math.min(step.max, stack.length),
                step.prompt,
                context.controllerId,
                context,
                choice,
            );
            if (!Array.isArray(selected))
                return {
                    ...selected,
                    choiceCards: stack.map((card) => ({ instanceId: card.instanceId, cardId: card.card.id })),
                };
            const picked = new Set(selected);
            const destinations = [
                ...selected.map((card) => [card, player.hand] as const),
                ...(step.rest === "sideline"
                    ? stack.filter((card) => !picked.has(card)).map((card) => [card, player.sideline] as const)
                    : []),
            ];
            for (const [card, destination] of destinations) takeUnder(context.source, card, destination);
            execution.selected = selected.map((card) => card.instanceId);
            execution.did = selected.length > 0;
            break;
        }
        case "activateSelectedOnPlay":
            for (const id of execution.selected) {
                const target = findInstance(context.game, id);
                queueTriggeredAbilities(context.game, owner(context.game, target), target, "onPlay");
            }
            break;
        case "removeRaidBase": {
            const candidates = seats.flatMap((id) =>
                [...context.game[id].frontLine, ...context.game[id].energyLine]
                    .filter((card) => card.raided && !!card.stackedInstances?.length),
            );
            if (!candidates.length) break;
            const selected = selectCards(
                candidates,
                1,
                1,
                "Choose a Raided card",
                context.controllerId,
                context,
                choice,
            );
            if (!Array.isArray(selected)) return selected;
            const host = selected[0];
            const base = host.stackedInstances?.pop();
            if (base) {
                host.cardStack?.pop();
                const hostOwner = context.game[owner(context.game, host)];
                base.cardStack = undefined;
                base.stackedInstances = undefined;
                base.statModifiers = [];
                base.raided = false;
                base.location = hostOwner.sideline;
                base.faceUp = true;
                base.active = false;
                hostOwner.sideline.push(base);
                if (!host.stackedInstances?.length) {
                    host.stackedInstances = undefined;
                    host.cardStack = undefined;
                    host.raided = false;
                }
            }
            break;
        }
        case "watchSidelined": {
            const targetIds = execution.saved[step.targetKey] ?? execution.selected;
            if (targetIds.length)
                (runtime(context.game).watchedSidelined ??= []).push({
                    sourceInstanceId: context.source.instanceId,
                    controllerId: context.controllerId,
                    targetIds: [...targetIds],
                    steps: [...step.steps],
                    expiresTurn: context.game.turn,
                });
            break;
        }
        case "watchPlay": {
            (runtime(context.game).watchedPlays ??= []).push({
                controllerId: context.controllerId,
                filter: step.filter,
                steps: [...step.steps],
                turn: context.game.turn,
            });
            break;
        }
        case "raidBaseToLife": {
            const bases = (context.source.stackedInstances ?? []).filter(c => c.faceUp);
            if (!bases.length) break;
            const picked = selectCards(
                bases,
                0,
                1,
                "Choose a base card to place face up into your life area",
                context.controllerId,
                context,
                choice,
            );
            if (!Array.isArray(picked)) return picked;
            const base = picked[0];
            if (!base) break;
            const idx = context.source.stackedInstances!.indexOf(base);
            if (idx >= 0) {
                context.source.stackedInstances!.splice(idx, 1);
                context.source.cardStack?.splice(idx, 1);
            }
            const ownerPlayer = context.game[owner(context.game, context.source)];
            base.cardStack = undefined;
            base.stackedInstances = undefined;
            base.statModifiers = [];
            base.raided = false;
            base.active = false;
            base.faceUp = true;
            base.location = ownerPlayer.life;
            ownerPlayer.life.push(base);
            if (!context.source.stackedInstances?.length) {
                context.source.stackedInstances = undefined;
                context.source.cardStack = undefined;
                context.source.raided = false;
            }
            execution.did = true;
            break;
        }
        case "moveSaved": {
            for (const id of execution.saved[step.key] ?? []) {
                const card = findInstance(context.game, id);
                const ownerPlayer = context.game[owner(context.game, card)];
                if (step.onlyFromZone && card.location !== ownerPlayer[step.onlyFromZone]) continue;
                const destination = {
                    hand: ownerPlayer.hand,
                    sideline: ownerPlayer.sideline,
                    removal: ownerPlayer.removal,
                    deckTop: ownerPlayer.deck,
                    deckBottom: ownerPlayer.deck,
                }[step.to];
                moveWithEffects(card, destination, step.to === "deckBottom" ? "bottom" : "top", context);
            }
            execution.did = (execution.saved[step.key]?.length ?? 0) > 0;
            break;
        }
        case "boostNextBpRange": {
            const store = (runtime(context.game).nextBpRangeBoost ??= {});
            const prev = store[context.controllerId];
            store[context.controllerId] = {
                turn: context.game.turn,
                n: (prev?.turn === context.game.turn ? prev.n : 0) + step.n,
            };
            break;
        }
        case "topOrBottomSaved": {
            const chooser = step.chooser === "opponent" ? sideId("opponent", context) : context.controllerId;
            if (!choice)
                return result(execution, {
                    status: "requiresChoice",
                    message: "Place the revealed card on top or bottom of your deck?",
                    choices: [{ id: "top", label: "Top" }, { id: "bottom", label: "Bottom" }],
                    choiceController: chooser,
                });
            if (choice.option !== "top" && choice.option !== "bottom")
                throw new Error("Choose top or bottom.");
            for (const id of execution.saved[step.key] ?? []) {
                const card = findInstance(context.game, id);
                moveWithEffects(card, player.deck, choice.option, context);
                if (step.turnUpIfTop && choice.option === "top") card.faceUp = true;
            }
            break;
        }
        case "winGame":
            gameOver(context.game, context.controllerId);
            break;
        case "attachOneEachEnergy": {
            const matches = player.sideline.filter((card) => matchesCardFilter(card, step.filter, context));
            const pickedMap = new Map<number, CardInstance>();
            for (const c of matches) {
                const e = c.card.baseEnergyRequired ?? c.energyRequired ?? 0;
                if (!pickedMap.has(e)) pickedMap.set(e, c);
            }
            for (const c of pickedMap.values()) putUnder(context.source, c);
            execution.did = pickedMap.size > 0;
            break;
        }
        case "restEnergyTotal": {
            const activeEnergy = player.energyLine.filter((c) => c.active);
            const selected = selectCards(
                activeEnergy,
                0,
                activeEnergy.length,
                "Choose any number of active cards on your energy line to switch to resting",
                context.controllerId,
                context,
                choice,
            );
            if (!Array.isArray(selected)) return selected;
            for (const c of selected) state(c, "resting");
            const totalReq = selected.reduce((sum, c) => sum + (c.card.baseEnergyRequired ?? c.energyRequired ?? 0), 0);
            prepend(step.tiers.filter((t) => totalReq >= t.energy).flatMap((t) => t.steps));
            execution.did = selected.length > 0;
            break;
        }
        case "attachSavedFaceUpRaid": {
            const attachedId = execution.saved[step.cardKey]?.[0];
            const hostId = execution.saved[step.targetKey]?.[0];
            if (!attachedId || !hostId) { execution.did = false; break; }
            const attached = findInstance(context.game, attachedId);
            const host = findInstance(context.game, hostId);
            if (!player.sideline.includes(attached)) { execution.did = false; break; }
            player.sideline.splice(player.sideline.indexOf(attached), 1);
            attached.faceUp = true;
            attached.active = false;
            attached.location = [];
            (host.stackedInstances ??= []).push(attached);
            (host.cardStack ??= []).push(attached.card);
            host.raided = true;
            execution.did = true;
            break;
        }
        case "guessCardInHand": {
            const oppId = sideId("opponent", context);
            if (!choice)
                return result(execution, {
                    status: "requiresChoice",
                    message: `Opponent chooses whether <${step.cardName}> is in your hand`,
                    choices: [
                        { id: "inHand", label: `<${step.cardName}> is in your hand` },
                        { id: "notInHand", label: `<${step.cardName}> is not in your hand` },
                    ],
                    choiceController: oppId,
                });
            if (choice.option !== "inHand" && choice.option !== "notInHand")
                throw new Error("Choose whether the card is in hand.");
            const hadCard = player.hand.some((c) => hasName(c, step.cardName));
            const oppCorrect = (choice.option === "inHand") === hadCard;
            const steps: Step[] = [{ do: "draw", n: step.draw }, { do: "revealHand", side: "self" }];
            if (oppCorrect && step.punishDiscard > 0)
                steps.push({ do: "fromHand", min: step.punishDiscard, max: step.punishDiscard, to: "removal", exact: true, prompt: `Place ${step.punishDiscard} cards from your hand into removal` });
            prepend(steps);
            execution.did = oppCorrect;
            break;
        }
        case "playSaved": {
            const id = execution.saved[step.key]?.[0];
            if (!id) { execution.did = false; break; }
            const card = findInstance(context.game, id);
            if (!card.location.length) { execution.did = false; break; }
            if (player.deck.includes(card)) execution.playingFrom = "deck";
            else if (player.sideline.includes(card)) execution.playingFrom = "sideline";
            execution.saved.playFromHand = [card.instanceId];
            prepend([{ do: "playFromHand", filter: {}, line: step.line ?? "field", min: 1, max: 1, chooseLine: true, active: step.active, allowRaid: step.allowRaid, clearFullLine: true }]);
            break;
        }
        case "scheduleAttackPhaseEnd":
            (runtime(context.game).attackPhaseEndSteps ??= []).push({
                controllerId: context.controllerId,
                turn: context.game.turn,
                sourceId: context.source.instanceId,
                steps: [...step.steps],
            });
            break;
        case "useEventFromSideline": {
            const activeAps = player.ap.filter((c) => c.active && c.faceUp);
            const cands = player.sideline.filter((c) => matchesCardFilter(c, step.filter, context) && playPrice(context.game, context.controllerId, c, !!step.ignoreEnergy).ap <= activeAps.length);
            const picked = selectCards(cands, 0, 1, "Choose an Event in your sideline to use", context.controllerId, context, choice);
            if (!Array.isArray(picked)) return picked;
            const evt = picked[0];
            if (!evt) { execution.did = false; break; }
            const cost = playPrice(context.game, context.controllerId, evt, !!step.ignoreEnergy);
            for (let i = 0; i < cost.ap; i++) state(activeAps[i], "resting");
            moveWithEffects(evt, player.event, "top", context);
            runtime(context.game).playedEvents.push({ side: context.controllerId, turn: context.game.turn, name: evt.card.name });
            const custom = evt.card.abilities?.filter((a) => a.timing === "onPlay") ?? [];
            for (const a of custom)
                runtime(context.game).queue.push({
                    sourceInstanceId: evt.instanceId,
                    controllerId: context.controllerId,
                    abilityIndex: evt.card.abilities!.indexOf(a),
                    ability: a,
                    steps: [...(a.steps ?? [])],
                    selected: [],
                    saved: {},
                    did: false,
                    removeAfterUse: !!step.removeAfterUse,
                });
            execution.did = true;
            break;
        }
        case "lookMultiTypes": {
            const count = Math.min(value(step.n), player.deck.length);
            const top = count ? player.deck.slice(player.deck.length - count).reverse() : [];
            const picked: CardInstance[] = [];
            for (const t of step.types) {
                const match = top.find((c) => c.card.type === t && !picked.includes(c));
                if (match) picked.push(match);
            }
            for (const c of picked) moveWithEffects(c, player.hand, "top", context);
            for (const c of top.filter((x) => !picked.includes(x))) moveWithEffects(c, player.deck, "bottom", context);
            execution.did = picked.length > 0;
            break;
        }
    }
}
export function executeSteps(context: EffectContext, choice?: EffectChoice): EffectResolution {
    const execution = context.execution!;
    while (execution.steps.length) {
        const costRemaining = execution.costRemaining;
        const prompt = executeStep(execution.steps[0], context, choice);
        choice = undefined;
        if (prompt) return prompt;
        execution.steps.shift();
        if (costRemaining) execution.costRemaining = costRemaining - 1;
        refreshContinuousEffects(context.game);
        // BP reductions can sideline a character and create more triggered abilities.
        for (const id of seats)
            for (const card of [...context.game[id].frontLine, ...context.game[id].energyLine]) {
                if (card.card.type === "Character" && (card.card.baseBp ?? 0) > 0 && card.bp <= 0)
                    moveWithEffects(card, context.game[id].sideline, "top", context);
            }
        if (execution.pauseAfterStep) {
            delete execution.pauseAfterStep;
            return result(execution);
        }
    }
    return result(execution);
}
export function resolveAbilityQueue(game: GameState, choice?: EffectChoice): EffectResolution[] {
    const effects = runtime(game),
        results: EffectResolution[] = [];
    const previousPrompt = effects.pending;
    delete effects.pending;
    while (effects.queue.length || effects.combat) {
        if (!effects.queue.length) {
            advanceCombat(game);
            if (effects.pending) return [...results, effects.pending];
            continue;
        }
        let execution = effects.queue[0];
        const siblings = effects.queue.filter(
            (item) => item.orderGroup !== undefined && item.orderGroup === execution.orderGroup,
        );
        if (siblings.length > 1 && !execution.orderReady) {
            const multipleSources = siblings.some(item => item.sourceInstanceId !== execution.sourceInstanceId);
            const optionId = (item: AbilityExecution) => multipleSources ? item.sourceInstanceId + ":" + item.abilityIndex : String(item.abilityIndex);
            if (effects.ordering !== undefined && choice) {
                const chosen = siblings.find(
                    (item) => optionId(item) === choice?.option,
                );
                if (!chosen) throw new Error("Choose one available ability.");
                effects.queue.splice(effects.queue.indexOf(chosen), 1);
                effects.queue.unshift(chosen);
                execution = chosen;
                execution.orderReady = true;
                choice = undefined;
                delete effects.ordering;
            } else {
                effects.ordering = execution.orderGroup;
                const prompt = result(execution, {
                    status: "requiresChoice",
                    message: "Choose the next ability to resolve.",
                    choices: siblings.map((item) => ({
                        id: optionId(item),
                        label: `${findInstance(game,item.sourceInstanceId).card.name}, ability ${item.abilityIndex + 1}`,
                    })),
                    choiceController: execution.controllerId,
                });
                effects.pending = prompt;
                return [...results, prompt];
            }
        }
        const source = findInstance(game, execution.sourceInstanceId);
        if (!execution.costsPaid) {
            execution.costsPaid = true;
            payAbilityCosts(execution.ability, {
                game,
                source,
                controllerId: execution.controllerId,
            });
        }
        let resolution: EffectResolution;
        try {
            resolution = executeSteps(
                { game, source, controllerId: execution.controllerId, execution },
                choice,
            );
        } catch (error) {
            if (!choice) throw error;
            if (previousPrompt) effects.pending = previousPrompt;
            return [
                ...results,
                result(execution, {
                    status: "invalidChoice",
                    message: error instanceof Error ? error.message : "Invalid ability choice.",
                }),
            ];
        }
        choice = undefined;
        results.push(resolution);
        if (resolution.status !== "resolved") {
            effects.pending = resolution;
            return results;
        }
        effects.queue.splice(effects.queue.indexOf(execution), 1);
        if (
            execution.cleanupTrigger &&
            !effects.queue.some(
                (item) => item.sourceInstanceId === source.instanceId && item.cleanupTrigger,
            ) &&
            game[execution.controllerId].event.includes(source)
        )
            moveWithEffects(source, game[execution.controllerId].sideline, "top", {
                game,
                source,
                controllerId: execution.controllerId,
            });
        if (
            source.card.type === "Event" &&
            execution.ability.timing === "onPlay" &&
            !effects.queue.some((item) => item.sourceInstanceId === source.instanceId) &&
            game[execution.controllerId].event.includes(source)
        )
            moveWithEffects(source, execution.removeAfterUse ? game[execution.controllerId].removal : game[execution.controllerId].sideline, "top", {
                game,
                source,
                controllerId: execution.controllerId,
            });
    }
    refreshContinuousEffects(game);
    return results;
}
export function resumeAbilityResolution(
    game: GameState,
    playerId: PlayerId,
    choice: EffectChoice,
): EffectResolution[] {
    const effects = runtime(game);
    if (!effects.pending || effects.pending.choiceController !== playerId)
        throw new Error("This game is not waiting for your choice.");
    if (effects.pending.abilityIndex === -2 &&
        (effects.combat?.stage === "block" ||
            effects.combat?.stage === "sidelineReplacement" ||
            effects.combat?.stage === "energyLineReplacement")) {
        if (effects.combat.stage === "sidelineReplacement")
            resolveCombatSidelineReplacement(game, choice);
        else if (effects.combat.stage === "energyLineReplacement")
            resolveCombatEnergyReplacement(game, choice);
        else resolveCombatChoice(game, choice);
        delete effects.pending;
        return resolveAbilityQueue(game);
    }
    const resolutions = resolveAbilityQueue(game, choice);
    const invalid = resolutions.find((resolution) => resolution.status === "invalidChoice");
    if (invalid) throw new Error(invalid.message);
    return resolutions;
}
export function resolveCardEffects(
    game: GameState,
    controllerId: PlayerId,
    source: CardInstance,
    timing: Ability["timing"],
    choice?: EffectChoice,
): EffectResolution[] {
    if (runtime(game).pending)
        return choice
            ? resumeAbilityResolution(game, controllerId, choice)
            : [runtime(game).pending!];
    queueTriggeredAbilities(game, controllerId, source, timing);
    const results = resolveAbilityQueue(game);
    if (choice && runtime(game).pending) return resolveAbilityQueue(game, choice);
    return results;
}
export function resolveLifeTrigger(
    game: GameState,
    controllerId: PlayerId,
    source: CardInstance,
    drain = true,
): EffectResolution[] {
    const player = game[controllerId];
    moveWithEffects(source, player.event, "top", { game, source, controllerId });
    source.faceUp = true;
    const attacker = runtime(game).combat?.attackerId
        ? findInstance(game, runtime(game).combat!.attackerId)
        : undefined;
    const suppressActive = source.card.trigger === "active" && !!attacker?.effectiveKeywords?.suppressActiveTriggers;
    const suppressDraw = source.card.trigger === "draw" && !!attacker?.effectiveKeywords?.suppressDrawTriggers;
    const custom = source.card.abilities?.filter((ability) => ability.timing === "trigger") ?? [];
    const baseAbilities = (suppressActive || suppressDraw)
        ? []
        : custom.length
          ? custom
          : source.card.trigger && SHARED_TRIGGERS[source.card.trigger]
            ? [SHARED_TRIGGERS[source.card.trigger]!]
            : [];
    const nanoActive =
        !(suppressActive || suppressDraw) &&
        source.card.trigger === "color" &&
        source.card.color === "Green" &&
        game.activePlayer !== controllerId &&
        player.frontLine.some(c => c.card.id === "RLY-1-052" && !c.baseAbilitiesLostUntil);
    const misatoActive =
        !(suppressActive || suppressDraw) &&
        source.card.trigger === "get" &&
        source.card.type === "Character" &&
        game.activePlayer !== controllerId &&
        (source.energyRequired ?? 0) <= totalEnergy(player) &&
        player.hand.length > 0 &&
        (canPlaceOnFrontLine(player, source) || player.energyLine.length < 4) &&
        player.frontLine.concat(player.energyLine).some(c => c.card.id === "EVA-1-008" && !c.baseAbilitiesLostUntil) &&
        !runtime(game).used.includes(`EVA-1-008:${controllerId}`);
    const mariActive =
        !(suppressActive || suppressDraw) &&
        (source.card.trigger === "draw" || source.card.trigger === "active") &&
        game.activePlayer !== controllerId &&
        player.frontLine.some(c => c.card.id === "EVA-1-018" && !c.baseAbilitiesLostUntil);
    const abilities = nanoActive && baseAbilities.length
        ? baseAbilities.map(ability => ({
            ...ability,
            steps: [{
                do: "modes" as const,
                count: 1,
                modes: [
                    {
                        label: "Nano Eiai: Draw 1 and play a character set to active",
                        steps: [
                            { do: "draw" as const, n: 1 },
                            {
                                do: "playFromHand" as const,
                                filter: { types: ["Character" as const], ap: { min: 1, max: 1 }, meetsEnergy: true },
                                min: 0,
                                max: 1,
                                line: "field" as const,
                                active: true,
                                chooseLine: true,
                                allowRaid: true,
                            },
                        ],
                    },
                    {
                        label: "Use Green Color Trigger",
                        steps: ability.steps ?? [],
                    },
                ],
            }],
        }))
        : misatoActive && baseAbilities.length
          ? baseAbilities.map(ability => ({
              ...ability,
              steps: [{
                  do: "modes" as const,
                  count: 1,
                  modes: [
                      {
                          label: "Misato Katsuragi: Play character resting and discard 1",
                          onceKey: `EVA-1-008:${controllerId}`,
                          steps: [
                              { do: "act" as const, target: { ref: "self" as const }, action: { action: "playRested" as const, line: canPlaceOnFrontLine(player, source) ? "frontLine" as const : "energyLine" as const, active: false } },
                              { do: "fromHand" as const, min: 1, max: 1, to: "sideline" as const, exact: true },
                          ],
                      },
                      {
                          label: "Use Get Trigger",
                          steps: ability.steps ?? [],
                      },
                  ],
              }],
          }))
          : mariActive && baseAbilities.length
            ? baseAbilities.map(ability => ({
                ...ability,
                steps: [{
                    do: "modes" as const,
                    count: 1,
                    modes: [
                        {
                            label: "Mari Makinami: Change to [Get Trigger]",
                            steps: SHARED_TRIGGERS.get?.steps ?? [],
                        },
                        {
                            label: `Use ${source.card.trigger === "draw" ? "Draw" : "Active"} Trigger`,
                            steps: ability.steps ?? [],
                        },
                    ],
                }],
            }))
            : baseAbilities;
    if (abilities.some(ability => eligible(ability, { game, source, controllerId }))) {
        const activated = runtime(game).activatedTriggers ??= [];
        if (!activated.some(item => item.side === controllerId && item.turn === game.turn))
            activated.push({ side: controllerId, turn: game.turn });
    }
          
    if (!abilities.length)
        moveWithEffects(source, player.sideline, "top", { game, source, controllerId });

    const orderGroup = runtime(game).nextId++;
    (runtime(game).lifeReveals ??= []).push({ id: orderGroup, cardId: source.card.id });

    abilities.forEach((ability, index) => {
        if (!eligible(ability, { game, source, controllerId })) return;
        runtime(game).queue.push({
            sourceInstanceId: source.instanceId,
            controllerId,
            abilityIndex: index,
            ability,
            steps: [...(ability.steps ?? [])],
            selected: [],
            saved: {},
            did: false,
            cleanupTrigger: true,
            orderGroup,
        });
    });
    if (
        !runtime(game).queue.some((item) => item.sourceInstanceId === source.instanceId) &&
        player.event.includes(source)
    )
        moveWithEffects(source, player.sideline, "top", { game, source, controllerId });
    if (!source.card.trigger && game.activePlayer !== controllerId && player.sideline.includes(source)) {
        runtime(game).lastLifeNoTriggerSidelined = source.instanceId;
        for (const ally of [...player.frontLine, ...player.energyLine])
            queueTriggeredAbilities(game, controllerId, ally, "lifeNoTriggerSidelined", source);
    }
    return drain ? resolveAbilityQueue(game) : [];
}
export function resolveEndOfMain(game: GameState): EffectResolution[] {
    const effects = runtime(game),
        due = effects.timed.filter(
            (effect) => effect.endOfMain && effect.controllerId === game.activePlayer,
        );
    effects.timed = effects.timed.filter((effect) => !due.includes(effect));
    for (const effect of due) {
        const source = findInstance(game, effect.targetId);
        applyCardAction([source], effect.action, {
            game,
            source,
            controllerId: effect.controllerId,
        });
    }
    return resolveAbilityQueue(game);
}

export function resolveEndOfPhaseStart(game: GameState): EffectResolution[] {
    const effects = runtime(game),
        due = effects.timed.filter(
            (effect) =>
                effect.endOfPhaseStart &&
                effect.controllerId === game.activePlayer &&
                (effect.expiresTurn ?? game.turn) <= game.turn,
        );
    effects.timed = effects.timed.filter((effect) => !due.includes(effect));
    for (const effect of due) {
        const source = findInstance(game, effect.targetId);
        applyCardAction([source], effect.action, {
            game,
            source,
            controllerId: effect.controllerId,
        });
    }
    return resolveAbilityQueue(game);
}

export function queuePhaseMove(game: GameState, controllerId: PlayerId, source: CardInstance): void {
    runtime(game).queue.push({
        sourceInstanceId: source.instanceId, controllerId, abilityIndex: -1, ability: {},
        steps: [{ do: "phaseMove" }], selected: [], saved: {}, did: false,
    });
    resolveAbilityQueue(game);
}

export function queueEndTurnDiscard(game: GameState, playerId: PlayerId): boolean {
    const player = game[playerId];
    const limit = player.maxHandSize ?? 8;
    if (player.hand.length <= limit) return false;
    const excess = player.hand.length - limit;
    const source = player.hand[0];
    runtime(game).queue.push({
        sourceInstanceId: source.instanceId,
        controllerId: playerId,
        abilityIndex: -1,
        ability: {},
        steps: [
            {
                do: "fromHand",
                min: excess,
                max: excess,
                to: "removal",
                exact: true,
                prompt: `Choose ${excess} card${excess === 1 ? "" : "s"} from your hand to place in your removal area`,
            },
        ],
        selected: [],
        saved: {},
        did: false,
    });
    resolveAbilityQueue(game);
    return true;
}

// Combat pauses for the defender just like a card ability. Life triggers resolve one at a time.
// Target selection precedes attack(), which increments the attack count.
export function canDeclareSnipe(game: GameState, attacker: CardInstance): boolean {
    if (attacker.effectiveKeywords?.snipe || attacker.effectiveKeywords?.attackFromEnergy) return true;
    return availableAbilities(attacker, game.turn).some(ability =>
        ability.timing === "whenAttacking" &&
        ability.condition?.condition === "sourceAttackCount" &&
        compare((attacker.attacksThisTurn ?? 0) + 1, ability.condition.op, ability.condition.n) &&
        ability.steps?.some(step => step.do === "act" && step.target.ref === "self" &&
            step.action.action === "keyword" && step.action.k === "snipe" && step.action.v === true)
    );
}

export function beginCombat(
    game: GameState,
    controllerId: PlayerId,
    attacker: CardInstance,
    snipeTargetId?: string,
): void {
    const defenderId = controllerId === "player1" ? "player2" : "player1";
    if (
        snipeTargetId &&
        (!canDeclareSnipe(game, attacker) ||
            !game[defenderId].frontLine.some(
                (card) => card.instanceId === snipeTargetId && card.card.type === "Character" && !card.effectiveKeywords?.untargetable && !card.effectiveKeywords?.cannotBeSniped &&
                    (!attacker.effectiveKeywords?.snipeBelow4000 || card.bp < 4000) &&
                    (!attacker.effectiveKeywords?.snipeBelow2500 || card.bp < 2500),
            ))
    )
        throw new Error("Choose a front line character for Snipe.");
    runtime(game).combat = {
        attackerId: attacker.instanceId,
        controllerId,
        defenderId,
        stage: "effects",
        damageRemaining: 0,
        snipeTargetId,
    };
}
function advanceCombat(game: GameState): void {
    const effects = runtime(game),
        combat = effects.combat;
    if (!combat) return;
    const attacker = [
        ...game[combat.controllerId].frontLine,
        ...game[combat.controllerId].energyLine,
    ].find(
        (card) => card.instanceId === combat.attackerId,
    );
    if (!attacker || game.gamePhase === "gameOver") {
        delete effects.combat;
        return;
    }
    if (combat.stage === "effects" || combat.stage === "block") {
        if (combat.snipeTargetId && attacker.effectiveKeywords?.snipe) {
            const target = game[combat.defenderId].frontLine.find(
                (card) => card.instanceId === combat.snipeTargetId,
            );
            if (target) {
                combat.damageRemaining = resolveBattle(
                    game,
                    attacker,
                    target,
                    combat.controllerId,
                    false,
                );
                combat.snipeTargetId = undefined;
                if (!effects.pending) combat.stage = "damage";
            } else delete effects.combat;
            return;
        }
        const activeBlockers = game[combat.defenderId].frontLine.filter(card =>
            canBlock(card, attacker),
        );
        const forced = activeBlockers.filter(card => mustBlockAttacker(game, card, attacker));
        const blockers = forced.length ? forced : activeBlockers;
        if (!blockers.length) {
            resolveCombatChoice(game, { targetInstanceIds: [] });
            return;
        }
        combat.stage = "block";
        effects.pending = {
            sourceInstanceId: attacker.instanceId,
            abilityIndex: -2,
            status: "requiresTarget",
            message: "Choose a character to block, or take the attack.",
            targetInstanceIds: blockers.map((card) => card.instanceId),
            choiceCards: blockers.map((card) => ({
                instanceId: card.instanceId,
                cardId: card.card.id,
            })),
            minimumTargets: forced.length || (attacker.effectiveKeywords?.mustBlockEach || attacker.effectiveKeywords?.mustBlock && attacker.attacksThisTurn === 1) ? 1 : 0,
            maximumTargets: 1,
            optional: !(forced.length || (attacker.effectiveKeywords?.mustBlockEach || attacker.effectiveKeywords?.mustBlock && attacker.attacksThisTurn === 1)),
            choiceController: combat.defenderId,
        };
        return;
    }
    if (combat.snipeTargetId) combat.snipeTargetId = undefined;
    if (combat.stage === "battle") {
        const blocker = game[combat.defenderId].frontLine.find(card => card.instanceId === combat.blockerId);
        refreshContinuousEffects(game);
        combat.damageRemaining = blocker ? resolveBattle(game, attacker, blocker, combat.controllerId, true) : 0;
        expireBattleEffects(game);
        if (!effects.pending) combat.stage = "damage";
        return;
    }
    if (combat.stage === "sidelineReplacement" || combat.stage === "energyLineReplacement") return;
    if (combat.stage === "damage") {
        if (combat.damageRemaining <= 0) {
            const player = game[combat.defenderId];
            if (!player.life.length) {
                gameOver(game, combat.controllerId);
            }
            delete effects.combat;
            queueTriggeredAbilities(game, combat.controllerId, attacker, "endAttack");
            for (const ally of [
                ...game[combat.controllerId].frontLine,
                ...game[combat.controllerId].energyLine,
            ])
                queueTriggeredAbilities(game, combat.controllerId, ally, "allyAttackEnd", attacker);
            return;
        }
        const player = game[combat.defenderId];
        if (!player.life.length) {
            gameOver(game, combat.controllerId);
            delete effects.combat;
            return;
        }
        combat.damageRemaining--;
        resolveLifeTrigger(game, combat.defenderId, player.life[player.life.length - 1], false);
    }
}
function mustBlockAttacker(game: GameState, blocker: CardInstance, attacker: CardInstance) {
    return blocker.effectiveKeywords?.forcedBlocker || game.effects?.forcedPairs?.some(pair =>
        pair.turn === game.turn && pair.blocker === blocker.instanceId && pair.attacker === attacker.instanceId);
}
export function canBlock(blocker: CardInstance, attacker: CardInstance): boolean {
    return (
        blocker.card.type === "Character" && !blocker.effectiveKeywords?.cannotBlock &&
        blocker.active &&
        !(attacker.effectiveKeywords?.cannotBlockImpact && blocker.effectiveKeywords?.impact) &&
        !(attacker.effectiveKeywords?.cannotBeBlockedBy2000 && blocker.bp <= 2000) &&
        !(attacker.effectiveKeywords?.cannotBeBlockedBy3000 && blocker.bp <= 3000) &&
        !(attacker.effectiveKeywords?.cannotBeBlockedBy3500 && blocker.bp >= 3500) &&
        !(attacker.effectiveKeywords?.cannotBeBlockedBy4500 && blocker.bp >= 4500) &&
        !(attacker.effectiveKeywords?.cannotBeBlockedBy5000 && blocker.bp >= 5000) &&
        !(blocker.effectiveKeywords?.cannotBlockFirstAttack && attacker.attacksThisTurn === 1) &&
        !(attacker.effectiveKeywords?.cannotBeBlockedByRaid && blocker.raided) &&
        !(attacker.effectiveKeywords?.cannotBeBlockedBy4000 && blocker.bp >= 4000) &&
        !(attacker.effectiveKeywords?.cannotBeBlockedByEnergy4 && blocker.energyRequired >= 4) &&
        !(blocker.effectiveKeywords?.cannotBlockBelowBase && blocker.bp < (blocker.card.baseBp ?? 0)) &&
        !(blocker.effectiveKeywords?.cannotBlockBelow3500 && attacker.bp <= 3500)
    );
}
function resolveCombatChoice(game: GameState, choice: EffectChoice): void {
    const combat = runtime(game).combat!;
    const attacker = findInstance(game, combat.attackerId),
        player = game[combat.defenderId];
    const ids = choice.option === "skip" ? [] : (choice.targetInstanceIds ?? []);
    if (
        ids.length > 1 ||
        ids.some(
            id => !player.frontLine.some(card => card.instanceId === id && canBlock(card, attacker)),
        )
    )
        throw new Error("Choose one active character to block, or skip.");
    const forced = player.frontLine.filter(card => canBlock(card, attacker) && mustBlockAttacker(game, card, attacker));
    if (forced.length && !forced.some(card => ids.includes(card.instanceId))) throw new Error("Choose a required blocker.");
    if (!ids.length && (attacker.effectiveKeywords?.mustBlockEach || attacker.effectiveKeywords?.mustBlock && attacker.attacksThisTurn === 1) && player.frontLine.some(c => canBlock(c, attacker))) throw new Error("Block the first attack if able.");
    if (!ids.length) combat.damageRemaining = Number(attacker.effectiveKeywords?.damage ?? 1);
    else {
        const blocker = findInstance(game, ids[0]);
        blocker.blocksThisTurn = (blocker.blocksThisTurn ?? 0) + 1;
        if (!blocker.effectiveKeywords?.doubleBlock || blocker.blocksThisTurn > 1) state(blocker, "resting");
        combat.blockerId = blocker.instanceId;
        combat.stage = "battle";
        queueTriggeredAbilities(game, combat.controllerId, attacker, "whenBlocked", blocker);
        queueTriggeredAbilities(game, combat.defenderId, blocker, "whenBlocking");
        refreshContinuousEffects(game);
        return;
    }
    combat.stage = "damage";
    if (!ids.length) queueTriggeredAbilities(game, combat.controllerId, attacker, "whenUnblocked");
    refreshContinuousEffects(game);
}

function resolveBattle(
    game: GameState,
    attacker: CardInstance,
    defender: CardInstance,
    controllerId: PlayerId,
    blocked: boolean,
): number {
    const suppressOpponentEffects =
        runtime(game).suppressOpponentBlockEffectsTurn === game.turn &&
        owner(game, defender) !== game.activePlayer;
    const impact = defender.effectiveKeywords?.nullifyImpact && !attacker.effectiveKeywords?.suppressNullifyImpact && !suppressOpponentEffects
        ? 0
        : Math.max(Number(attacker.effectiveKeywords?.impact ?? 0), attacker.attacksThisTurn === 2 && attacker.effectiveKeywords?.secondImpact ? 1 : 0);

    if (defender.bp <= attacker.bp) {
        queueTriggeredAbilities(game, controllerId, attacker, "whenAttacksAndWins", defender);
        for (const ally of [...game[owner(game, attacker)].frontLine, ...game[owner(game, attacker)].energyLine])
            queueTriggeredAbilities(game, owner(game, attacker), ally, "allyWins", attacker);
        for (const ally of [...game[owner(game, defender)].frontLine, ...game[owner(game, defender)].energyLine])
            queueTriggeredAbilities(game, owner(game, defender), ally, "allyLosesBattle");
        if (attacker.effectiveKeywords?.winReactivates && !runtime(game).used.includes(attacker.instanceId + ":battleWin")) {
            state(attacker, "active");
            runtime(game).used.push(attacker.instanceId + ":battleWin");
        }
        const defenderOwner = owner(game, defender);
        const combat = runtime(game).combat;
        if(attacker.effectiveKeywords?.removeBattleLoser){
            defender.battleSidelinedTurn=game.turn;
            moveWithEffects(defender,game[defenderOwner].removal,"top",{game,source:attacker,controllerId});
            return impact;
        }
        if (attacker.effectiveKeywords?.moveLoserToEnergy && combat) {
            const defenderPlayer = game[defenderOwner];
            if (defenderPlayer.energyLine.length >= 4) {
                combat.stage = "energyLineReplacement";
                combat.replacementTargetId = defender.instanceId;
                combat.damageRemaining = impact;
                runtime(game).pending = {
                    sourceInstanceId: attacker.instanceId,
                    abilityIndex: -2,
                    status: "requiresTarget",
                    message: "Choose an energy-line card to remove before moving the losing character.",
                    targetInstanceIds: defenderPlayer.energyLine.map(card => card.instanceId),
                    choiceCards: defenderPlayer.energyLine.map(card => ({
                        instanceId: card.instanceId,
                        cardId: card.card.id,
                    })),
                    minimumTargets: 1,
                    maximumTargets: 1,
                    choiceController: defenderOwner,
                };
                return impact;
            }
            moveWithEffects(defender, defenderPlayer.energyLine, "top", {
                game,
                source: attacker,
                controllerId,
            });
            return impact;
        }
        const whiteGoreinu = game[defenderOwner].energyLine.find(
            card => card.card.id === "HTR-2-026",
        );
        if (
            combat &&
            defender.card.name === "Goreinu" &&
            defender.bp >= 500 &&
            whiteGoreinu
        ) {
            combat.stage = "sidelineReplacement";
            combat.replacementTargetId = defender.instanceId;
            combat.replacementId = whiteGoreinu.instanceId;
            combat.damageRemaining = impact;
            runtime(game).pending = {
                sourceInstanceId: attacker.instanceId,
                abilityIndex: -2,
                status: "requiresChoice",
                message: "Use White Goreinu's replacement effect?",
                choices: [
                    { id: "yes", label: "Yes, sideline White Goreinu instead" },
                    { id: "no", label: "No, sideline Goreinu" },
                ],
                choiceController: defenderOwner,
            };
            return impact;
        }
        defender.battleSidelinedTurn = game.turn;
        applyCardAction(
            [defender],
            { action: "sideline" },
            { game, source: attacker, controllerId },
        );
        return impact;
    }
    queueTriggeredAbilities(game, controllerId, attacker, "whenAttacksAndLoses");
    for (const ally of [...game[controllerId].frontLine, ...game[controllerId].energyLine])
        queueTriggeredAbilities(game, controllerId, ally, "allyLosesBattle");
    const defenderController = owner(game, defender);
    if (defender.effectiveKeywords?.storeOnWin) {
        const deck = game[defenderController].deck;
        if (deck.length) putUnder(defender, deck[deck.length-1]);
    }
    for (const ally of [...game[defenderController].frontLine, ...game[defenderController].energyLine])
        queueTriggeredAbilities(game, defenderController, ally, "allyWins", defender);
    if (
        blocked &&
        (!defender.effectiveKeywords?.doubleBlock || (defender.blocksThisTurn ?? 0) >= 2)
    )
        state(defender, "resting");
    return 0;
}
function resolveCombatSidelineReplacement(game: GameState, choice: EffectChoice): void {
    const combat = runtime(game).combat!;
    if (choice.option !== "yes" && choice.option !== "no")
        throw new Error("Choose whether to use White Goreinu's replacement effect.");
    const target = findInstance(game, combat.replacementTargetId ?? "");
    const whiteGoreinu = findInstance(game, combat.replacementId ?? "");
    const defenderOwner = owner(game, target);
    if (
        !game[defenderOwner].frontLine.includes(target) ||
        target.bp < 500 ||
        !game[defenderOwner].energyLine.includes(whiteGoreinu)
    )
        throw new Error("White Goreinu's replacement effect is no longer available.");
    const source = findInstance(game, combat.attackerId);
    if (choice.option === "yes") {
        moveWithEffects(whiteGoreinu, game[defenderOwner].sideline, "top", {
            game,
            source,
            controllerId: combat.controllerId,
        });
        moveWithEffects(target, game[defenderOwner].energyLine, "top", {
            game,
            source,
            controllerId: combat.controllerId,
        });
    } else {
        target.battleSidelinedTurn = game.turn;
        applyCardAction(
            [target],
            { action: "sideline" },
            { game, source, controllerId: combat.controllerId },
        );
    }
    delete combat.replacementId;
    delete combat.replacementTargetId;
    combat.stage = "damage";
}

// Interpret the shared ability data. Choices pause a serializable queue, so completed steps never replay.
import type {
    Ability,
    CardAction,
    CardFilter,
    Condition,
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
import { move, state, gameOver } from "./gameActions";
export type { EffectChoice, EffectResolution, PlayerId } from "../../shared/src/effectTypes";

export interface EffectContext {
    game: GameState;
    controllerId: PlayerId;
    source: CardInstance;
    execution?: AbilityExecution;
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
export function getPlayerId(game: GameState, player: PlayerState): PlayerId {
    const id = seats.find((id) => game[id] === player);
    if (!id) throw new Error("Player is not part of this game.");
    return id;
}
export function allInstances(game: GameState): CardInstance[] {
    return seats.flatMap((id) => zones.flatMap((zone) => game[id][zone]));
}
export function findInstance(game: GameState, id: string): CardInstance {
    const card = allInstances(game).find((card) => card.instanceId === id);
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
export function nameMatches(name: string, expected: string): boolean {
    return name.toLowerCase() === expected.toLowerCase();
}
export function hasCharacter(player: PlayerState, name: string): boolean {
    return [...player.frontLine, ...player.energyLine].some(
        (card) => card.card.type === "Character" && nameMatches(card.card.name, name),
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
export function evaluateValue(value: Value, context: EffectContext): number {
    if (typeof value === "number") return value;
    if ("if" in value)
        return evaluateValue(
            evaluateCondition(value.if, context) ? value.then : value.else,
            context,
        );
    return (
        getZoneCards(value.count.side, value.count.zones, context).filter((card) =>
            matchesCardFilter(card, value.count.filter, context),
        ).length *
            value.times +
        (value.plus ?? 0)
    );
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
        (!filter.types || filter.types.includes(card.card.type)) &&
        (!filter.colors || filter.colors.some((color) => color === card.card.color)) &&
        (!filter.names || filter.names.some((name) => nameMatches(card.card.name, name))) &&
        (!filter.traits || filter.traits.some((trait) => card.card.traits?.includes(trait))) &&
        range(card.bp, filter.bp) &&
        range(card.card.baseBp ?? 0, filter.originalBp) &&
        range(card.energyRequired, filter.energy) &&
        (!filter.state || card.active === (filter.state === "active")) &&
        (!filter.other || card !== context.source) &&
        (!filter.notTriggers || !filter.notTriggers.includes(card.card.trigger ?? "")) &&
        (!filter.onLine || context.game[owner(context.game, card)][filter.onLine].includes(card)) &&
        (!filter.raidTargetOfSource ||
            (card.card.type === "Character" &&
                nameMatches(card.card.name, context.source.card.raidTarget ?? "")))
    );
}
export function evaluateCondition(cond: Condition, context: EffectContext): boolean {
    const game = context.game;
    switch (cond.condition) {
        case "and":
            return cond.all.every((c) => evaluateCondition(c, context));
        case "or":
            return cond.any.some((c) => evaluateCondition(c, context));
        case "count":
            return compare(
                getZoneCards(cond.spec.side, cond.spec.zones, context).filter((card) =>
                    matchesCardFilter(card, cond.spec.filter, context),
                ).length,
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
        case "playedEventThisTurn":
            return runtime(game).playedEvents.some(
                (h) => h.turn === game.turn && h.side === context.controllerId,
            );
        case "sentToSidelineThisTurn":
            return runtime(game).history.some(
                (h) => h.turn === game.turn && h.side === context.controllerId,
            );
        case "meetsEnergy":
            return (
                game[context.controllerId].energyLine.reduce(
                    (n, card) => n + card.energyGeneration,
                    0,
                ) >= context.source.energyRequired
            );
    }
}
export function resolveTargetRef(target: TargetRef, context: EffectContext): CardInstance[] {
    return target.ref === "self"
        ? [context.source]
        : target.ref === "saved"
          ? (context.execution?.saved[target.key] ?? []).map((id) => findInstance(context.game, id))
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
        (!ability.requiresRaid || context.source.raided === true) &&
        (!ability.turn ||
            (context.game.activePlayer === context.controllerId) === (ability.turn === "self")) &&
        (ability.zone === "hand"
            ? player.hand.includes(context.source)
            : ability.timing === "trigger" ||
              ability.timing === "whenSidelined" ||
              inArea ||
              (ability.timing === "onPlay" && player.event.includes(context.source))) &&
        (!ability.condition || evaluateCondition(ability.condition, context))
    );
}
export function canActivateAbility(
    source: CardInstance,
    index: number,
    context: EffectContext,
): boolean {
    const ability = source.card.abilities?.[index];
    return (
        !!ability &&
        eligible(ability, context) &&
        (!ability.oncePerTurn ||
            !runtime(context.game).used.includes(`${source.instanceId}:${index}`)) &&
        (ability.costs ?? []).every((cost) =>
            cost.cost === "restSelf"
                ? source.active
                : [
                      ...context.game[context.controllerId].frontLine,
                      ...context.game[context.controllerId].energyLine,
                  ].includes(source),
        )
    );
}
export function payAbilityCosts(ability: Ability, context: EffectContext): void {
    for (const cost of ability.costs ?? []) {
        if (cost.cost === "restSelf") state(context.source, "resting");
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
    if (to === player.sideline && (card.location === player.hand || card.location === player.deck))
        runtime(context.game).history.push({
            key: card.location === player.hand ? "handToSideline" : "deckToSideline",
            side: id,
            caused: context.controllerId,
            turn: context.game.turn,
        });
}
export function moveWithEffects(
    card: CardInstance,
    to: CardInstance[],
    position: "top" | "bottom",
    context: EffectContext,
): void {
    const id = owner(context.game, card),
        player = context.game[id];
    const wasArea = [...player.frontLine, ...player.energyLine].includes(card);
    recordEffectHistory(card, to, context);
    move(card, card.location, to, position);
    card.faceUp = to !== player.deck && to !== player.life;
    if (wasArea && ![player.frontLine, player.energyLine].includes(to)) {
        card.statModifiers = [];
        card.frozen = false;
        runtime(context.game).timed = runtime(context.game).timed.filter(
            (effect) => effect.targetId !== card.instanceId,
        );
        if (card.stackedInstances?.length) {
            for (const stacked of card.stackedInstances) {
                stacked.cardStack = undefined;
                stacked.stackedInstances = undefined;
                stacked.statModifiers = [];
                stacked.raided = false;
                stacked.location = player.sideline;
                stacked.faceUp = true;
                stacked.active = false;
                stacked.frozen = false;
                player.sideline.push(stacked);
            }
            card.stackedInstances = undefined;
        }
        card.cardStack = undefined;
    }
    if (wasArea && to === player.sideline)
        queueTriggeredAbilities(context.game, id, card, "whenSidelined");
    if (wasArea && ![player.frontLine, player.energyLine].includes(to)) card.raided = false;
}
export function queueTriggeredAbilities(
    game: GameState,
    controllerId: PlayerId,
    source: CardInstance,
    timing: Ability["timing"],
): void {
    const orderGroup = runtime(game).nextId++;
    (source.card.abilities ?? []).forEach((ability, index) => {
        const context = { game, controllerId, source };
        if (ability.timing === timing && canActivateAbility(source, index, context)) {
            if (ability.oncePerTurn) runtime(game).used.push(`${source.instanceId}:${index}`);
            runtime(game).queue.push({
                sourceInstanceId: source.instanceId,
                controllerId,
                abilityIndex: index,
                ability,
                steps: [...(ability.steps ?? [])],
                selected: [],
                saved: {},
                did: false,
                orderGroup,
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
    if (
        runtime(game).queue.length ||
        source.card.abilities?.[index]?.timing !== "main" ||
        !game.gamePhase.startsWith("main") ||
        game.activePlayer !== controllerId ||
        !canActivateAbility(source, index, context)
    )
        throw new Error("This ability cannot be activated now.");
    const ability = source.card.abilities[index];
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
    payAbilityCosts(ability, context);
    refreshContinuousEffects(game);
    runtime(game).used.push(`${source.instanceId}:${index}`);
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
        ...(duration === "untilNextTurn"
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
        for (const card of allInstances(game))
            card.statModifiers = card.statModifiers.filter(
                (mod) => mod.duration === "permanent" || mod.duration === "whileActive",
            );
    } else {
        effects.used = [];
        effects.history = [];
        effects.playedEvents = [];
        for (const card of allInstances(game)) card.blocksThisTurn = 0;
    }
    refreshContinuousEffects(game);
}
export function applyCardAction(
    targets: CardInstance[],
    action: CardAction,
    context: EffectContext,
): void {
    if (action.action === "swapChosenPair") {
        if (targets.length !== 2) return;
        const [a, b] = targets,
            first = a.location,
            second = b.location;
        if (first === second) return;
        move(a, first, second, "top");
        move(b, second, first, "top");
        return;
    }
    for (const card of targets) {
        const player = context.game[owner(context.game, card)];
        switch (action.action) {
            case "rest":
                state(card, "resting");
                break;
            case "activate":
                state(card, "active");
                break;
            case "stayStuck":
                state(card, "frozen");
                break;
            case "sideline":
                moveWithEffects(card, player.sideline, "top", context);
                break;
            case "toHand":
                moveWithEffects(card, player.hand, "top", context);
                card.faceUp = true;
                break;
            case "toDeckBottom":
                moveWithEffects(card, player.deck, "bottom", context);
                break;
            case "toLife":
                moveWithEffects(card, player.life, "top", context);
                break;
            case "toFrontLine":
                if (player.frontLine.length < 4)
                    moveWithEffects(card, player.frontLine, "top", context);
                break;
            case "raidOnto": {
                const base = context.execution?.selected[0];
                if (!base) break;
                const target = findInstance(context.game, base);
                if (!matchesCardFilter(target, { raidTargetOfSource: true, other: true }, context))
                    throw new Error("Invalid raid target.");
                const line = target.location;
                card.cardStack = [...(target.cardStack ?? []), target.card];
                card.stackedInstances = [...(target.stackedInstances ?? []), target];
                line.splice(line.indexOf(target), 1);
                move(card, card.location, line, "top");
                card.raided = true;
                card.active = true;
                // Raid movement resolves before entry abilities, including front-line conditions.
                const steps: Step[] = [];
                if (line === player.energyLine && player.frontLine.length < 4)
                    steps.push({
                        do: "may",
                        prompt: "Move to the front line?",
                        then: [{ do: "act", target: { ref: "self" }, action: { action: "toFrontLine" } }],
                    });
                steps.push({ do: "onPlay" });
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
            case "bp":
                addTimedEffect(
                    card,
                    { ...action, n: evaluateValue(action.n, context) },
                    action.duration,
                    context,
                );
                break;
            case "keyword":
            case "energyGen":
            case "grant":
                addTimedEffect(card, action, action.duration, context);
                break;
        }
    }
}
export function applyContinuousMod(mod: ContinuousMod, context: EffectContext): void {
    const source = context.source;
    switch (mod.mod) {
        case "bp":
            for (const card of resolveTargetRef(mod.target, context))
                card.bp += evaluateValue(mod.n, context);
            break;
        case "keyword":
            for (const card of resolveTargetRef(mod.target, context))
                (card.effectiveKeywords ??= {})[mod.k] = mod.v;
            break;
        case "energyGen":
            source.energyGeneration += evaluateValue(mod.n, context);
            break;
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
        case "cannotAttack":
            source.cannotAttack = true;
            break;
    }
}
export function refreshContinuousEffects(game: GameState): void {
    const cards = allInstances(game);
    for (const card of cards) {
        card.bp = card.card.baseBp ?? 0;
        card.apCost = card.card.baseAp ?? 0;
        card.energyRequired = card.card.baseEnergyRequired ?? 0;
        card.energyGeneration = card.card.baseEnergyGeneration ?? 0;
        card.effectiveKeywords = Object.fromEntries([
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
            if (mod.stat === "bp") card.bp += mod.value;
            if (mod.stat === "ap") card.apCost += mod.value;
            if (mod.stat === "cost") card.energyRequired += mod.value;
            if (mod.stat === "gen") card.energyGeneration += mod.value;
        }
    }
    for (const effect of runtime(game).timed) {
        const card = cards.find((card) => card.instanceId === effect.targetId);
        if (!card) continue;
        const action = effect.action,
            context = { game, source: card, controllerId: effect.controllerId };
        if (action.action === "bp") card.bp += evaluateValue(action.n, context);
        if (action.action === "energyGen") card.energyGeneration += action.n;
        if (action.action === "keyword" && !action.add)
            (card.effectiveKeywords ??= {})[action.k] = action.v;
        if (action.action === "grant")
            for (const mod of action.mods) applyContinuousMod(mod, context);
    }
    for (const card of cards) {
        const context = { game, source: card, controllerId: owner(game, card) };
        for (const ability of card.card.abilities ?? [])
            if (!ability.timing && eligible(ability, context))
                for (const mod of ability.mods ?? []) applyContinuousMod(mod, context);
    }
    for (const effect of runtime(game).timed) {
        const action = effect.action;
        if (action.action !== "keyword" || !action.add) continue;
        const card = cards.find((card) => card.instanceId === effect.targetId);
        if (card)
            (card.effectiveKeywords ??= {})[action.k] =
                Number(card.effectiveKeywords?.[action.k] ?? 0) + Number(action.v);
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
        step.do === "mill"
            ? context.game[context.controllerId].deck.length >= evaluateValue(step.n, context)
            : step.do === "recover"
              ? context.game[context.controllerId].sideline.filter((card) =>
                    matchesCardFilter(card, step.filter, context),
                ).length >= evaluateValue(step.min, context)
              : step.do === "fromHand"
                ? context.game[sideId(step.side ?? "self", context)].hand.length >=
                  evaluateValue(step.min, context)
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
        case "if":
            prepend(evaluateCondition(step.cond, context) ? step.then : (step.else ?? []));
            break;
        case "may": {
            if (!canPaySteps(step.cost ?? [], context)) {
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
            const available = step.modes
                .map((mode, index) => ({ mode, index }))
                .filter(
                    ({ mode }) => !mode.condition || evaluateCondition(mode.condition, context),
                );
            const count = Math.min(
                available.length,
                step.countValue === undefined ? step.count : value(step.countValue),
            );
            if (!count) {
                execution.did = false;
                break;
            }
            if (!choice)
                return result(execution, {
                    status: "requiresChoice",
                    message: `Choose ${count} different abilities in resolution order.`,
                    choices: available.map(({ mode, index }) => ({
                        id: String(index),
                        label: mode.label,
                    })),
                    minimumTargets: count,
                    maximumTargets: count,
                    choiceController: context.controllerId,
                });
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
            prepend(ids.flatMap((id) => step.modes[Number(id)].steps));
            break;
        }
        case "draw":
        case "mill":
        case "deckToLife":
        case "lifeToSideline": {
            const from = step.do === "lifeToSideline" ? player.life : player.deck;
            const to =
                step.do === "draw"
                    ? player.hand
                    : step.do === "deckToLife"
                      ? player.life
                      : player.sideline;
            let moved = 0;
            for (let n = value(step.n); n > 0 && from.length; n--) {
                const card = from[from.length - 1];
                moveWithEffects(card, to, "top", context);
                if (to === player.hand) card.faceUp = true;
                moved++;
            }
            execution.did = moved > 0;
            break;
        }
        case "apActivate": {
            let n = value(step.n);
            for (const card of player.ap)
                if (n > 0 && card.faceUp && !card.active) {
                    card.active = true;
                    n--;
                }
            break;
        }
        case "select":
        case "fromHand":
        case "recover": {
            const side = step.do === "recover" ? "self" : (step.side ?? "self"),
                id = sideId(side, context),
                affected = context.game[id];
            const cards =
                step.do === "select"
                    ? getZoneCards(side, step.zones, context).filter((card) =>
                          matchesCardFilter(card, step.filter, context),
                      )
                    : step.do === "fromHand"
                      ? affected.hand
                      : affected.sideline.filter((card) =>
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
                    : step.do === "fromHand"
                      ? id
                      : context.controllerId;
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
            if (!Array.isArray(selected)) return selected;
            if (
                step.do === "select" &&
                step.groups &&
                (selected.length !== step.groups.length ||
                    !matchesGroups(selected, step.groups, context))
            )
                throw new Error("Choose one card from each required group.");
            execution.selected = selected.map((card) => card.instanceId);
            execution.did = selected.length > 0;
            if (step.do === "select" && step.saveAs)
                execution.saved[step.saveAs] = [...execution.selected];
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
            if (step.do === "recover")
                for (const card of selected)
                    moveWithEffects(card, affected[step.to], "top", context);
            break;
        }
        case "act":
            applyCardAction(resolveTargetRef(step.target, context), step.action, context);
            break;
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
            const cards = execution.lookIds.map((id) => findInstance(context.game, id));
            if (!cards.length) {
                execution.did = false;
                execution.lookIds = undefined;
                execution.lookPicked = undefined;
                break;
            }
            if (step.pick && !execution.lookPicked) {
                const candidates = cards.filter((card) =>
                    matchesCardFilter(card, step.pick?.filter, context),
                );
                const maximum = Math.min(candidates.length, value(step.pick.max));
                const minimum = Math.min(candidates.length, step.pick.min ?? 0);
                const names = step.pick.filter?.names?.join(" or ") ?? "matching card(s)";
                const message =
                    maximum === 0
                        ? `Look at the top ${cards.length} cards. No cards match this ability. Continue to place the remaining cards ${step.rest === "sideline" ? "in your sideline" : "on the bottom of your deck"}.`
                        : `Look at the top ${cards.length} cards. Choose ${minimum === 0 ? "up to " : ""}${maximum} ${names} to add to your hand.`;
                if (!choice)
                    return result(execution, {
                        status: "requiresTarget",
                        message,
                        targetInstanceIds: candidates.map((card) => card.instanceId),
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
                for (const card of selected) moveWithEffects(card, player.hand, "top", context);
                execution.lookIds = execution.lookIds.filter(
                    (id) => !execution.selected.includes(id),
                );
                execution.lookPicked = true;
                if (step.rest === "arrange" && execution.lookIds.length)
                    return result(execution, {
                        status: "requiresChoice",
                        message:
                            "Place the remaining cards on the bottom of your deck in your chosen order.",
                        choiceController: context.controllerId,
                        arrange: true,
                        bottomOnly: !!step.pick,
                        choiceCards: execution.lookIds.map((id) => ({
                            instanceId: id,
                            cardId: findInstance(context.game, id).card.id,
                        })),
                        targetInstanceIds: execution.lookIds,
                        choices: [],
                    });
            }
            const rest = execution.lookIds.map((id) => findInstance(context.game, id));
            if (step.rest === "sideline")
                for (const card of rest) moveWithEffects(card, player.sideline, "top", context);
            else if (rest.length) {
                if (
                    !choice ||
                    (choice.topInstanceIds === undefined && choice.bottomInstanceIds === undefined)
                )
                    return result(execution, {
                        status: "requiresChoice",
                        message: step.pick
                            ? "Place the remaining cards on the bottom of your deck in your chosen order."
                            : "Choose which cards stay on top and which go to the bottom, in your chosen order.",
                        choiceController: context.controllerId,
                        arrange: true,
                        bottomOnly: !!step.pick,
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
                if (step.pick && top.length)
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
            if (effects.ordering !== undefined && choice) {
                const chosen = siblings.find(
                    (item) => String(item.abilityIndex) === choice?.option,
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
                        id: String(item.abilityIndex),
                        label: `Ability ${item.abilityIndex + 1}`,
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
        effects.queue.shift();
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
            moveWithEffects(source, game[execution.controllerId].sideline, "top", {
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
    if (effects.combat?.stage === "block" && effects.pending.abilityIndex === -2) {
        resolveCombatChoice(game, choice);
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
    const custom = source.card.abilities?.filter((ability) => ability.timing === "trigger") ?? [];
    const abilities = custom.length
        ? custom
        : source.card.trigger && SHARED_TRIGGERS[source.card.trigger]
          ? [SHARED_TRIGGERS[source.card.trigger]!]
          : [];
          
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

export function queueEndTurnDiscard(game: GameState, playerId: PlayerId): boolean {
    const player = game[playerId];
    if (player.hand.length <= 8) return false;
    const excess = player.hand.length - 8;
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
export function beginCombat(
    game: GameState,
    controllerId: PlayerId,
    attacker: CardInstance,
    snipeTargetId?: string,
): void {
    const defenderId = controllerId === "player1" ? "player2" : "player1";
    if (
        snipeTargetId &&
        (!attacker.effectiveKeywords?.snipe ||
            !game[defenderId].frontLine.some(
                (card) => card.instanceId === snipeTargetId && card.card.type === "Character",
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
    const attacker = game[combat.controllerId].frontLine.find(
        (card) => card.instanceId === combat.attackerId,
    );
    if (!attacker || game.gamePhase === "gameOver") {
        delete effects.combat;
        return;
    }
    if (combat.stage === "effects" || combat.stage === "block") {
        if (combat.snipeTargetId) {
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
                combat.stage = "damage";
            } else delete effects.combat;
            return;
        }
        const blockers = game[combat.defenderId].frontLine.filter(
            (card) => card.card.type === "Character" && card.active,
        );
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
            minimumTargets: 0,
            maximumTargets: 1,
            optional: true,
            choiceController: combat.defenderId,
        };
        return;
    }
    if (combat.stage === "damage") {
        if (combat.damageRemaining <= 0) {
            const player = game[combat.defenderId];
            if (!player.life.length) {
                gameOver(game, combat.controllerId);
            }
            delete effects.combat;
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
function resolveCombatChoice(game: GameState, choice: EffectChoice): void {
    const combat = runtime(game).combat!;
    const attacker = findInstance(game, combat.attackerId),
        player = game[combat.defenderId];
    const ids = choice.option === "skip" ? [] : (choice.targetInstanceIds ?? []);
    if (
        ids.length > 1 ||
        ids.some(
            (id) =>
                !player.frontLine.some(
                    (card) =>
                        card.instanceId === id && card.active && card.card.type === "Character",
                ),
        )
    )
        throw new Error("Choose one active character to block, or skip.");
    if (!ids.length) combat.damageRemaining = Number(attacker.effectiveKeywords?.damage ?? 1);
    else {
        const blocker = findInstance(game, ids[0]);
        combat.damageRemaining = resolveBattle(game, attacker, blocker, combat.controllerId, true);
    }
    combat.stage = "damage";
    refreshContinuousEffects(game);
}

function resolveBattle(
    game: GameState,
    attacker: CardInstance,
    defender: CardInstance,
    controllerId: PlayerId,
    blocked: boolean,
): number {
    const impact = defender.effectiveKeywords?.nullifyImpact
        ? 0
        : Number(attacker.effectiveKeywords?.impact ?? 0);
    if (blocked) defender.blocksThisTurn = (defender.blocksThisTurn ?? 0) + 1;
    if (defender.bp <= attacker.bp) {
        applyCardAction(
            [defender],
            { action: "sideline" },
            { game, source: attacker, controllerId },
        );
        return impact;
    }
    if (
        blocked &&
        (!defender.effectiveKeywords?.doubleBlock || (defender.blocksThisTurn ?? 0) >= 2)
    )
        state(defender, "resting");
    return 0;
}

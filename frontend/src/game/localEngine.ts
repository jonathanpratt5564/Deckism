// Practice mode uses the same ability interpreter and action validation as online play.
import { cardsById } from "../../../shared/src/cards/index";
import type { CardInstance } from "../../../shared/src/card";
import type { GameState } from "../../../shared/src/gameTypes";
import type { MatchAction } from "../../../shared/src/match";
import { createGame } from "../../../engine/src/game";
import { processGameAction } from "../../../engine/src/actionProcessor";
import {
    canActivateAbility,
    refreshContinuousEffects,
    runtime,
} from "../../../engine/src/effectResolver";
import type { MatchChoice, MatchPrompt, MatchView, SideView, SlotView } from "./matchView";

export type Line = "frontLine" | "energyLine";
export interface PendingEffect {
    prompt: MatchPrompt;
    sourceId: string;
    abilityIndex: number;
    activate?: boolean;
}
export interface EngineResult {
    view: MatchView;
    pending: PendingEffect | null;
    error?: string;
}
export function apAvailable(side: SideView): number {
    return side.ap.filter((card) => card.faceUp && card.active).length;
}

function instance(slot: SlotView): CardInstance {
    return {
        instanceId: slot.instanceId,
        card: cardsById[slot.cardId],
        bp: slot.bp,
        energyGeneration: slot.gen,
        apCost: 0,
        energyRequired: 0,
        active: slot.active,
        faceUp: true,
        frozen: false,
        statModifiers: [],
        location: [],
    };
}
function gameFor(view: MatchView): GameState {
    if (view.engineState) return view.engineState;
    const game = createGame([], []);
    game.firstPlayer = "player1";
    game.secondPlayer = "player2";
    game.activePlayer = view.yourTurn ? "player1" : "player2";
    game.gamePhase = view.phase as GameState["gamePhase"];
    game.turn = view.turn;
    for (const [id, side] of [
        ["player1", view.you],
        ["player2", view.opponent],
    ] as const) {
        const player = game[id];
        for (const zone of ["hand", "frontLine", "energyLine"] as const)
            player[zone] = side[zone].map(instance);
        const filler = cardsById["JJK-1-035"];
        player.deck = Array.from({ length: side.deckCount }, (_, i) =>
            instance({
                instanceId: `${id}-deck-${i}`,
                cardId: filler.id,
                bp: filler.baseBp ?? 0,
                gen: 1,
                active: false,
            }),
        );
        player.life = Array.from({ length: side.lifeCount }, (_, i) =>
            instance({
                instanceId: `${id}-life-${i}`,
                cardId: filler.id,
                bp: filler.baseBp ?? 0,
                gen: 1,
                active: false,
            }),
        );
        if (id === "player2")
            player.hand = Array.from({ length: side.handCount }, (_, i) =>
                instance({
                    instanceId: `${id}-hand-${i}`,
                    cardId: filler.id,
                    bp: filler.baseBp ?? 0,
                    gen: 1,
                    active: false,
                }),
            );
        player.ap = side.ap.map((ap, i) => ({
            ...instance({
                instanceId: `${id}-ap-${i}`,
                cardId: "JJK-1-AP01",
                bp: 0,
                gen: 0,
                active: ap.active,
            }),
            faceUp: ap.faceUp,
        }));
        for (const zone of ["hand", "frontLine", "energyLine", "deck", "life", "ap"] as const)
            for (const card of player[zone]) card.location = player[zone];
    }
    refreshContinuousEffects(game);
    return game;
}
function project(view: MatchView, game: GameState): MatchView {
    const slot = (card: CardInstance): SlotView => ({
        instanceId: card.instanceId,
        cardId: card.card.id,
        bp: card.bp,
        gen: card.energyGeneration,
        active: card.active,
    });
    const side = (id: "player1" | "player2", previous: SideView): SideView => {
        const player = game[id];
        return {
            ...previous,
            hand: player.hand.map(slot),
            handCount: player.hand.length,
            deckCount: player.deck.length,
            lifeCount: player.life.length,
            frontLine: player.frontLine.map(slot),
            energyLine: player.energyLine.map(slot),
            ap: player.ap.map((card) => ({ faceUp: card.faceUp, active: card.active })),
            energyTotal: player.energyLine.reduce((n, card) => n + card.energyGeneration, 0),
            energyActive: player.energyLine
                .filter((card) => card.active)
                .reduce((n, card) => n + card.energyGeneration, 0),
        };
    };
    return {
        ...view,
        engineState: game,
        phase: game.gamePhase,
        turn: game.turn,
        yourTurn: game.activePlayer === "player1",
        you: side("player1", view.you),
        opponent: side("player2", view.opponent),
    };
}
export function pendingEffect(view: MatchView): PendingEffect | null {
    const prompt = view.engineState?.effects?.pending;
    return prompt
        ? {
              sourceId: prompt.sourceInstanceId,
              abilityIndex: prompt.abilityIndex,
              prompt: {
                  ...prompt,
                  message: prompt.message ?? "Resolve ability",
                  status: prompt.status === "requiresTarget" ? "requiresTarget" : "requiresChoice",
              },
          }
        : null;
}
function perform(
    view: MatchView,
    action: MatchAction,
    chooser?: "player1" | "player2",
): EngineResult {
    const candidate = structuredClone(gameFor(view));
    const result = processGameAction(candidate, chooser ?? "player1", action);
    if (!result.ok) return { view, pending: pendingEffect(view), error: result.error };
    const next = project(
        {
            ...view,
            log: [
                ...view.log,
                ...result.events.map((event) => `Turn ${candidate.turn} - ${event}`),
            ],
        },
        candidate,
    );
    return { view: next, pending: pendingEffect(next) };
}
export function legalDestinations(view: MatchView, slot: SlotView): Line[] {
    const game = gameFor(view),
        card = game.player1.hand.find((card) => card.instanceId === slot.instanceId);
    if (
        !card ||
        card.card.type !== "Character" ||
        !view.yourTurn ||
        !view.phase.startsWith("main") ||
        runtime(game).pending ||
        card.apCost > apAvailable(view.you) ||
        card.energyRequired > view.you.energyTotal
    )
        return [];
    return (["frontLine", "energyLine"] as Line[]).filter((line) => game.player1[line].length < 4);
}
export function playCard(view: MatchView, instanceId: string, line: Line): EngineResult {
    return perform(view, { type: "playCharacter", instanceId, line });
}
export function abilityPrompt(view: MatchView, instanceId: string): PendingEffect | null {
    const game = gameFor(view),
        source = [...game.player1.frontLine, ...game.player1.energyLine].find(
            (card) => card.instanceId === instanceId,
        );
    if (!source || !view.yourTurn || !view.phase.startsWith("main") || runtime(game).pending)
        return null;
    const index =
        source.card.abilities?.findIndex(
            (ability, i) =>
                ability.timing === "main" &&
                canActivateAbility(source, i, { game, source, controllerId: "player1" }),
        ) ?? -1;
    return index < 0
        ? null
        : {
              sourceId: instanceId,
              abilityIndex: index,
              activate: true,
              prompt: {
                  status: "requiresChoice",
                  message: `Activate ${source.card.name}'s ability?`,
                  choices: [
                      { id: "yes", label: "Yes" },
                      { id: "no", label: "No" },
                  ],
              },
          };
}
export function submitChoice(
    view: MatchView,
    pending: PendingEffect,
    choice: MatchChoice,
): EngineResult {
    if (pending.activate)
        return choice.option === "no"
            ? { view, pending: null }
            : perform(view, {
                  type: "activateAbility",
                  instanceId: pending.sourceId,
                  abilityIndex: pending.abilityIndex,
              });
    return perform(
        view,
        { type: "resolveEffect", choice },
        view.engineState?.effects?.pending?.choiceController,
    );
}
export function canMoveToFront(view: MatchView, instanceId: string): boolean {
    return (
        view.yourTurn &&
        view.phase.startsWith("move") &&
        view.you.frontLine.length < 4 &&
        view.you.energyLine.some((card) => card.instanceId === instanceId)
    );
}
export function moveToFront(view: MatchView, instanceId: string): EngineResult {
    return perform(view, { type: "moveToFront", instanceId });
}
export function nextPhase(view: MatchView): MatchView {
    return perform(view, { type: "advancePhase" }, gameFor(view).activePlayer).view;
}

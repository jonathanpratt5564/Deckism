// Practice-mode stand-in for the real engine.
// It speaks the same "language" as engine/src/effectResolver.ts:
//   - it hands the screen a MatchPrompt  (the engine's EffectResolution)
//   - it accepts a MatchChoice back      (the engine's EffectChoice)
// When the server is ready, Match.tsx swaps these function calls for
// socket messages and this file can be deleted.

import { cardsById } from "../../../shared/src/cards/index";
import { formatCard, MatchLogger } from "../../../shared/src/matchLog";
import type { ApCard, MatchChoice, MatchPrompt, MatchView, SideView, SlotView } from "./matchView";

export type Line = "frontLine" | "energyLine";

// A prompt plus what it belongs to (which card, which effect).
export interface PendingEffect {
    prompt: MatchPrompt;
    sourceId: string;
    effectId: string;
}

export interface EngineResult {
    view: MatchView;
    pending: PendingEffect | null;
    error?: string;
}

// Same phase order as engine/src/phases.ts
const PHASES = [
    "drawFirstPlayer", "moveFirstPlayer", "mainFirstPlayer", "attackFirstPlayer", "endFirstPlayer",
    "drawSecondPlayer", "moveSecondPlayer", "mainSecondPlayer", "attackSecondPlayer", "endSecondPlayer",
];

// ---------------- small helpers ----------------

function log(view: MatchView, text: string): MatchView {
    const logger = new MatchLogger(view.log);
    return { ...view, log: [...view.log, logger.append(view.turn, text)] };
}

function nameOf(slot: SlotView): string {
    return formatCard(slot.cardId);
}

function boardOf(side: SideView): SlotView[] {
    return [...side.frontLine, ...side.energyLine];
}

function updateSlot(side: SideView, id: string, change: (s: SlotView) => SlotView): SideView {
    const fix = (line: SlotView[]) => line.map((s) => (s.instanceId === id ? change(s) : s));
    return { ...side, frontLine: fix(side.frontLine), energyLine: fix(side.energyLine) };
}

function removeSlot(side: SideView, id: string): SideView {
    const keep = (line: SlotView[]) => line.filter((s) => s.instanceId !== id);
    return { ...side, frontLine: keep(side.frontLine), energyLine: keep(side.energyLine) };
}

// How many AP you can still spend this turn (face-up and active).
export function apAvailable(side: SideView): number {
    return side.ap.filter((a) => a.faceUp && a.active).length;
}

// Paying AP rests that many active AP cards (turns them sideways).
function spendAp(ap: ApCard[], cost: number): ApCard[] {
    let left = cost;
    return ap.map((a) => {
        if (left > 0 && a.faceUp && a.active) {
            left--;
            return { ...a, active: false };
        }
        return a;
    });
}

// Start of a player's turn: their cards and face-up AP stand back up.
function readySide(side: SideView): SideView {
    const ready = (line: SlotView[]) => line.map((s) => ({ ...s, active: true }));
    const gen = side.energyLine.reduce(
        (sum, s) => sum + (cardsById[s.cardId]?.baseEnergyGeneration ?? 0), 0);
    return {
        ...side,
        frontLine: ready(side.frontLine),
        energyLine: ready(side.energyLine),
        ap: side.ap.map((a) => (a.faceUp ? { ...a, active: true } : a)),
        energyTotal: gen,
        energyActive: gen,
    };
}

function isMyMain(view: MatchView): boolean {
    return view.yourTurn && view.phase.startsWith("main");
}

// ---------------- effects that need a target ----------------
// Messages and BP limits are copied from engine/src/effectResolver.ts.

interface TargetRule {
    message: string;
    min: number;
    max: number;
    candidates: (view: MatchView) => SlotView[];
    apply: (view: MatchView, target: SlotView) => MatchView;
}

function bounce(view: MatchView, target: SlotView): MatchView {
    const opponent = removeSlot(view.opponent, target.instanceId);
    return log(
        { ...view, opponent: { ...opponent, handCount: opponent.handCount + 1 } },
        `${nameOf(target)} was returned to the opponent's hand.`,
    );
}

function changeBp(amount: number) {
    return (view: MatchView, target: SlotView): MatchView =>
        log(
            { ...view, opponent: updateSlot(view.opponent, target.instanceId, (s) => ({ ...s, bp: s.bp + amount })) },
            `${nameOf(target)} got ${amount > 0 ? "+" : ""}${amount} BP this turn.`,
        );
}

function restTarget(view: MatchView, target: SlotView): MatchView {
    return log(
        { ...view, opponent: updateSlot(view.opponent, target.instanceId, (s) => ({ ...s, active: false })) },
        `${nameOf(target)} was rested and frozen.`,
    );
}

const TARGET_RULES: Record<string, TargetRule> = {
    bounce4000BPOnPlay: {
        message: "Choose up to 1 opposing Front Line character with 4000 BP or less to return to hand.",
        min: 0, max: 1,
        candidates: (v) => v.opponent.frontLine.filter((s) => s.bp <= 4000),
        apply: bounce,
    },
    // The real engine checks how many Sukuna's Fingers you have. Practice mode assumes 1.
    bounce3500BPOrSidelineOnPlay: {
        message: "Choose up to 1 opposing Front Line character with 3500 BP or less.",
        min: 0, max: 1,
        candidates: (v) => v.opponent.frontLine.filter((s) => s.bp <= 3500),
        apply: bounce,
    },
    bounce3000BPOnPlay: {
        message: "Choose up to 1 opposing character with 3000 BP or less to return to hand.",
        min: 0, max: 1,
        candidates: (v) => boardOf(v.opponent).filter((s) => s.bp <= 3000),
        apply: bounce,
    },
    minus1000BPOnPlay: {
        message: "Choose up to 1 opposing character with at least 1500 BP to give -1000 BP.",
        min: 0, max: 1,
        candidates: (v) => boardOf(v.opponent).filter((s) => s.bp >= 1500),
        apply: changeBp(-1000),
    },
    freezeOnPlay: {
        message: "Choose 1 opposing Front Line character to rest and freeze.",
        min: 1, max: 1,
        candidates: (v) => v.opponent.frontLine,
        apply: restTarget,
    },
    mainFrontLineMinus500BP: {
        message: "Choose up to 1 opposing character with 1000 or more BP. It loses 500 BP this turn.",
        min: 0, max: 1,
        candidates: (v) => boardOf(v.opponent).filter((s) => s.bp >= 1000),
        apply: changeBp(-500),
    },
};

function startTargetEffect(view: MatchView, sourceId: string, effectId: string): EngineResult {
    const rule = TARGET_RULES[effectId];
    if (!rule) {
        return { view: log(view, `(${effectId} isn't in practice mode yet.)`), pending: null };
    }

    const candidates = rule.candidates(view);
    if (candidates.length === 0) {
        return { view: log(view, "The effect had no legal targets."), pending: null };
    }

    return {
        view,
        pending: {
            sourceId,
            effectId,
            prompt: {
                status: "requiresTarget",
                message: rule.message,
                targetInstanceIds: candidates.map((c) => c.instanceId),
                minimumTargets: rule.min,
                maximumTargets: rule.max,
                optional: rule.min === 0,
            },
        },
    };
}

// ---------------- what the screen calls ----------------

// Where can this hand card be played right now? Empty list = not playable.
export function legalDestinations(view: MatchView, slot: SlotView): Line[] {
    const card = cardsById[slot.cardId];
    if (!card || card.type !== "Character" || !isMyMain(view)) return [];
    if ((card.baseAp ?? 0) > apAvailable(view.you)) return [];
    if ((card.baseEnergyRequired ?? 0) > view.you.energyTotal) return [];

    const lines: Line[] = [];
    if (view.you.frontLine.length < 4) lines.push("frontLine");
    if (view.you.energyLine.length < 4) lines.push("energyLine");
    return lines;
}

// Play a card from your hand to a line. May come back with a target prompt.
export function playCard(view: MatchView, instanceId: string, line: Line): EngineResult {
    const slot = view.you.hand.find((c) => c.instanceId === instanceId);
    if (!slot || !legalDestinations(view, slot).includes(line)) {
        return { view, pending: null, error: "You can't play that card there." };
    }

    const card = cardsById[slot.cardId];
    const gen = line === "energyLine" ? card.baseEnergyGeneration ?? 0 : 0;
    const you: SideView = {
        ...view.you,
        hand: view.you.hand.filter((c) => c.instanceId !== instanceId),
        handCount: view.you.handCount - 1,
        ap: spendAp(view.you.ap, card.baseAp ?? 0),
        frontLine: line === "frontLine" ? [...view.you.frontLine, slot] : view.you.frontLine,
        energyLine: line === "energyLine" ? [...view.you.energyLine, slot] : view.you.energyLine,
        energyTotal: view.you.energyTotal + gen,
        energyActive: view.you.energyActive + gen,
    };
    const lineName = line === "frontLine" ? "front line" : "energy line";
    const next = log({ ...view, you }, `You played ${formatCard(card.id)} to the ${lineName}.`);

    const onPlay = card.effects?.find((e) => e.timing === "onPlay");
    if (!onPlay) return { view: next, pending: null };
    return startTargetEffect(next, slot.instanceId, onPlay.effectId);
}

// Clicking one of your board cards: if it has a usable [Main] ability, ask Yes/No.
export function abilityPrompt(view: MatchView, instanceId: string): PendingEffect | null {
    if (!isMyMain(view) || view.abilitiesUsed.includes(instanceId)) return null;

    const slot = boardOf(view.you).find((s) => s.instanceId === instanceId);
    if (!slot) return null;

    const card = cardsById[slot.cardId];
    const effect = card?.effects?.find((e) => e.timing === "main");
    if (!effect) return null;

    // Ability costs/conditions
    if (effect.effectId === "mainRestSelfGainEnergy" && !slot.active) return null;
    if (
        effect.effectId === "mainFrontLineMinus500BP" &&
        !view.you.frontLine.some((s) => s.instanceId === instanceId)
    ) return null;

    return {
        sourceId: instanceId,
        effectId: effect.effectId,
        prompt: {
            status: "requiresChoice",
            message: `Activate ${card.name}'s ability?`,
            choices: [
                { id: "yes", label: "Yes" },
                { id: "no", label: "No" },
            ],
        },
    };
}

// The player answered a prompt. Same checks and error messages as the engine.
export function submitChoice(view: MatchView, pending: PendingEffect, choice: MatchChoice): EngineResult {
    const { prompt, sourceId, effectId } = pending;

    // ----- Yes / No -----
    if (prompt.status === "requiresChoice") {
        if (choice.option !== "yes" && choice.option !== "no") {
            return { view, pending, error: "Choose yes or no." };
        }
        if (choice.option === "no") return { view, pending: null };

        const used: MatchView = { ...view, abilitiesUsed: [...view.abilitiesUsed, sourceId] };

        if (effectId === "mainRestSelfGainEnergy") {
            const you = updateSlot(used.you, sourceId, (s) => ({ ...s, active: false }));
            const source = boardOf(view.you).find((s) => s.instanceId === sourceId);
            const card = source ? cardsById[source.cardId] : undefined;
            const effectMsg = card?.effectText
                ? `${nameOf(source!)} [main]: ${card.effectText}`
                : `${source ? nameOf(source) : "A card"} rested to gain 1 energy this turn.`;
            return {
                view: log(
                    { ...used, you: { ...you, energyTotal: you.energyTotal + 1, energyActive: you.energyActive + 1 } },
                    effectMsg,
                ),
                pending: null,
            };
        }

        return startTargetEffect(used, sourceId, effectId);
    }

    // ----- Targets -----
    const min = prompt.minimumTargets ?? 0;
    const max = prompt.maximumTargets ?? 1;

    if (choice.option === "skip" && min === 0) {
        return { view: log(view, "Effect skipped."), pending: null };
    }

    const ids = choice.targetInstanceIds ?? [];
    if (ids.length < min || ids.length > max || new Set(ids).size !== ids.length) {
        return { view, pending, error: `Choose between ${min} and ${max} legal targets.` };
    }
    if (ids.some((id) => !prompt.targetInstanceIds?.includes(id))) {
        return { view, pending, error: "The selected card is not a legal effect target." };
    }

    const rule = TARGET_RULES[effectId];
    let next = view;
    for (const id of ids) {
        const target = boardOf(next.opponent).find((s) => s.instanceId === id);
        if (rule && target) next = rule.apply(next, target);
    }

    const sourceSlot = boardOf(view.you).find((s) => s.instanceId === sourceId)
        ?? view.you.hand.find((s) => s.instanceId === sourceId)
        ?? boardOf(view.opponent).find((s) => s.instanceId === sourceId);
    if (sourceSlot) {
        const card = cardsById[sourceSlot.cardId];
        const effect = card?.effects?.find((e) => e.effectId === effectId);
        const timing = effect?.timing ?? "effect";
        if (card?.effectText && card.effectText !== "-") {
            next = log(next, `${nameOf(sourceSlot)} [${timing}]: ${card.effectText}`);
        }
    }

    return { view: next, pending: null };
}
export function canMoveToFront(view: MatchView, instanceId: string): boolean {
    if (!view.yourTurn || !view.phase.startsWith("move")) return false;
    if (view.you.frontLine.length >= 4) return false;
    const slot = view.you.energyLine.find((s) => s.instanceId === instanceId);
    return !!slot && cardsById[slot.cardId]?.type === "Character";
}

export function moveToFront(view: MatchView, instanceId: string): EngineResult {
    const slot = view.you.energyLine.find((s) => s.instanceId === instanceId);
    if (!slot || !canMoveToFront(view, instanceId)) {
        return { view, pending: null, error: "That card can't move to the front line right now." };
    }
    const you: SideView = {
        ...view.you,
        energyLine: view.you.energyLine.filter((s) => s.instanceId !== instanceId),
        frontLine: [...view.you.frontLine, slot],
        // it stops making energy once it leaves the energy line
        energyTotal: view.you.energyTotal - slot.gen,
        energyActive: view.you.energyActive - slot.gen,
    };
    return { view: log({ ...view, you }, `You moved ${nameOf(slot)} to the front line.`), pending: null };
}
// End Phase button. Same order as the engine; the opponent does nothing yet.
export function nextPhase(view: MatchView): MatchView {
    const i = PHASES.indexOf(view.phase);
    const phase = PHASES[(i + 1) % PHASES.length];
    const yourTurn = phase.endsWith("FirstPlayer");
    let next: MatchView = { ...view, phase, yourTurn };

    if (phase.startsWith("draw")) {
        // New turn: "this turn" BP changes wear off, once-per-turn abilities reset.
        const resetBp = (line: SlotView[]) =>
            line.map((s) => ({ ...s, bp: cardsById[s.cardId]?.baseBp ?? s.bp }));
        const resetSide = (side: SideView): SideView => ({
            ...side,
            frontLine: resetBp(side.frontLine),
            energyLine: resetBp(side.energyLine),
        });
        next = {
            ...next,
            turn: view.turn + 1,
            abilitiesUsed: [],
            you: resetSide(next.you),
            opponent: resetSide(next.opponent),
        };
        next = log(next, yourTurn ? "Your turn begins." : "Opponent's turn begins.");
    }

    // Start of a turn: that player's cards and AP get readied (engine's endTurn()).
    if (phase === "drawFirstPlayer") next = { ...next, you: readySide(next.you) };
    if (phase === "drawSecondPlayer") next = { ...next, opponent: readySide(next.opponent) };

    return next;
}

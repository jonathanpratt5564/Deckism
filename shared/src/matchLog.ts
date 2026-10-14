import { cardsById } from "./cards/index.js";

/**
 * formats a card identifier as "cardId (Character Name)" for text logging.
 * "JJK-1-038 (Yuji Itadori)"
 */
export function formatCard(cardId: string): string {
    const card = cardsById[cardId];
    return card?.name ? `${cardId} (${card.name})` : cardId;
}

/**
 * formats multiple card identifiers separated by commas.
 */
export function formatCards(cardIds: string[]): string {
    return cardIds.map(formatCard).join(", ");
}

export interface MatchLogEntry {
    id: number;
    turn: number;
    text: string;
    message: string;
}

export type PublicMatchEvent =
    | { type: "turnStart"; turn: number; player: string }
    | { type: "draw"; turn: number; player: string; count: number }
    | { type: "play"; turn: number; player: string; cardId: string; lineName: string }
    | { type: "move"; turn: number; player: string; cardId: string; lineName: string }
    | { type: "attack"; turn: number; player: string; attackerCardId: string; targetCardId?: string }
    | { type: "damage"; turn: number; player: string; amount: number }
    | { type: "reveal"; turn: number; player: string; cardIds: string[]; reason?: string }
    | { type: "effect"; turn: number; cardId: string; timing: string; effectText?: string }
    | { type: "publicMove"; turn: number; player: string; cardId: string; from: string; to: string };

/**
 * MatchLogger: consolidated public logger for match actions
 */
export class MatchLogger {
    private logs: MatchLogEntry[];

    constructor(initialLogs: (string | MatchLogEntry)[] = []) {
        this.logs = initialLogs.map((entry, index) => {
            if (typeof entry !== "string") return { ...entry };
            const turn = Number(entry.match(/^Turn\s+(\d+)/)?.[1] ?? 0);
            return {
                id: index + 1,
                turn,
                text: entry.replace(/^Turn\s+\d+\s+.+?\s+/, ""),
                message: entry,
            };
        });
    }

    //appends a generic public log line in sequential order
    append(turn: number, text: string): string {
        const entry = this.appendEntry(turn, text);
        return entry.message;
    }

    appendEntry(turn: number, text: string): MatchLogEntry {
        const entry = {
            id: this.logs.length + 1,
            turn,
            text,
            message: `Turn ${turn} - ${text}`,
        };
        this.logs.push(entry);
        return entry;
    }

    logPlay(turn: number, player: string, cardId: string, lineName: string): string {
        return this.append(turn, `${player} played ${formatCard(cardId)} to the ${lineName}.`);
    }

    logMove(turn: number, player: string, cardId: string, lineName: string): string {
        return this.append(turn, `${player} moved ${formatCard(cardId)} to the ${lineName}.`);
    }

    logAttack(turn: number, attacker: string, attackerCardId: string, targetCardId?: string): string {
        const src = formatCard(attackerCardId);
        if (targetCardId) {
            return this.append(turn, `${attacker} attacked ${formatCard(targetCardId)} with ${src}.`);
        }
        return this.append(turn, `${attacker} attacked with ${src}.`);
    }

    logDamage(turn: number, player: string, amount: number): string {
        return this.append(turn, `${player} took ${amount} damage.`);
    }

    logReveal(turn: number, player: string, cardIds: string[], reason = "an effect"): string {
        const formatted = formatCards(cardIds);
        return this.append(turn, `${player} revealed ${formatted} from ${reason}.`);
    }

    /**
     * card effect event: displays the card's effect text with its timing.
     * "JJK-1-038 (Yuji Itadori) [onPlay]: [When Played] Look at the top five cards of your deck..."
     */
    logEffect(turn: number, cardId: string, timing: string, effectText?: string): string {
        const src = formatCard(cardId);
        const card = cardsById[cardId];
        const text =
            effectText ??
            (timing === "trigger" ? card?.triggerText : card?.abilityText) ??
            "No effect text";
        return this.append(turn, `${src} [${timing}]: ${text}`);
    }

    logDraw(turn: number, player: string, count = 1): string {
        const countText = count === 1 ? "1 card" : `${count} cards`;
        return this.append(turn, `${player} drew ${countText}.`);
    }

    logTurnStart(turn: number, player: string): string {
        return this.append(turn, `${player}'s turn begins.`);
    }

    logPublicMove(turn: number, player: string, cardId: string, from: string, to: string): string {
        return this.append(turn, `${player} moved ${formatCard(cardId)} from ${from} to ${to}.`);
    }

    logEvent(event: PublicMatchEvent): string {
        switch (event.type) {
            case "turnStart":
                return this.logTurnStart(event.turn, event.player);
            case "draw":
                return this.logDraw(event.turn, event.player, event.count);
            case "play":
                return this.logPlay(event.turn, event.player, event.cardId, event.lineName);
            case "move":
                return this.logMove(event.turn, event.player, event.cardId, event.lineName);
            case "attack":
                return this.logAttack(event.turn, event.player, event.attackerCardId, event.targetCardId);
            case "damage":
                return this.logDamage(event.turn, event.player, event.amount);
            case "reveal":
                return this.logReveal(event.turn, event.player, event.cardIds, event.reason);
            case "effect":
                return this.logEffect(event.turn, event.cardId, event.timing, event.effectText);
            case "publicMove":
                return this.logPublicMove(event.turn, event.player, event.cardId, event.from, event.to);
        }
    }

    /**
     * returns the complete chronological history of public logs
     */
    getHistory(): string[] {
        return this.logs.map((entry) => entry.message);
    }

    getEntries(): MatchLogEntry[] {
        return this.logs.map((entry) => ({ ...entry }));
    }
}

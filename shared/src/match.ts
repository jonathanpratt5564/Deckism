import type { MatchLogEntry } from "./matchLog";
import type { PublicMatchEvent } from "./matchLog";

export type MatchPlayerId = "player1" | "player2";

export interface VisiblePlayer {
    id: MatchPlayerId;
    username: string;
    handCount: number;
    deckCount: number;
    lifeCount: number;
}

export interface MatchView {
    matchId: string;
    turn: number;
    phase: string;
    activePlayer: MatchPlayerId;
    players: Record<MatchPlayerId, VisiblePlayer>;
    log: string[];
    logEntries: MatchLogEntry[];
}

export interface MatchState extends MatchView {
    createdAt: string;
    updatedAt: string;
}

export interface MatchEventRequest {
    matchId: string;
    event: PublicMatchEvent;
}

export const MATCH_SOCKET_EVENTS = {
    create: "match:create",
    get: "match:get",
    recordEvent: "match:recordEvent",
    updated: "match:updated",
} as const;

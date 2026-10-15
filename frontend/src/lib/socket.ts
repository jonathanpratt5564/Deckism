import { io } from "socket.io-client";
import { supabase } from "./supabase";
import type { MatchActionReply, MatchActionRequest, MatchGameUpdate, MatchGameView, MatchPlayerSummary, PublicMatchState } from "../../../shared/src/match";

export type { MatchActionReply, MatchActionRequest, MatchGameUpdate, MatchGameView, MatchPlayerSummary, PublicMatchState };

export type LobbyMember = { id: string; username: string; isHost: boolean };
export type LobbyState = {
  code: string;
  maxPlayers: number;
  hostId: string;
  members: LobbyMember[];
};
export type LobbyReply = { ok: boolean; error?: string; lobby?: LobbyState };

export type MatchPlayer = MatchPlayerSummary;
export type ServerMatchState = PublicMatchState;
export type MatchReply = {
  ok: boolean;
  error?: string;
  queued?: boolean;
  cancelled?: boolean;
  waiting?: boolean;
  opponentRequestedRematch?: boolean;
  rematchRequested?: boolean;
  match?: ServerMatchState;
  gameView?: MatchGameView;
};

export const socket = io(import.meta.env.VITE_SERVER_URL ?? "http://localhost:3000", {
  //App connects this socket after confirming the user has a session
  autoConnect: false,
  auth: async (cb) => {
    const { data } = await supabase.auth.getSession();
    cb({ token: data.session?.access_token });
  },
});

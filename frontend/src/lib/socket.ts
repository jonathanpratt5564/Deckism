import { io } from "socket.io-client";
import { supabase } from "./supabase"; // change to match your actual file name

export type LobbyMember = { id: string; username: string; isHost: boolean };
export type LobbyState = {
  code: string;
  maxPlayers: number;
  hostId: string;
  members: LobbyMember[];
};
export type LobbyReply = { ok: boolean; error?: string; lobby?: LobbyState };

export const socket = io(import.meta.env.VITE_SERVER_URL ?? "http://localhost:3000", {
  auth: async (cb) => {
    const { data } = await supabase.auth.getSession();
    cb({ token: data.session?.access_token });
  },
});
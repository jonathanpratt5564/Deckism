import { supabase } from "./supabase";
import { apiFetch } from "./api";

export const signIn = (email: string, password: string) =>
    supabase.auth.signInWithPassword({ email, password });

export const signInAsGuest = () => supabase.auth.signInAnonymously();

export const signInWithGoogle = () =>
    supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: window.location.origin },
    });

export const signUp = (email: string, password: string, username: string) =>
    supabase.auth.signUp({
        email,
        password,
        options: { data: { username } }
    });

export async function signOut() {
    const { data: { session } } = await supabase.auth.getSession();
    if (session?.user.is_anonymous) {
        // Remove the temporary server-side account before clearing its token.
        await apiFetch("/guest-account", { method: "DELETE" });
    }
    return supabase.auth.signOut();
}

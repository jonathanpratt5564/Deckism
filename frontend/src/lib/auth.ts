import { supabase } from "./supabase";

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

export const signOut = () => supabase.auth.signOut();

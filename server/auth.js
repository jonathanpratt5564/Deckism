import { createRemoteJWKSet, jwtVerify } from "jose"; //JSOn Web Tokens
import { createClient } from "@supabase/supabase-js";

//Supabase client to query database
export const supabaseAdmin = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
);

//Retrieve supabase public keys and caches them
const JWKS = createRemoteJWKSet(
  new URL(`${process.env.SUPABASE_URL}/auth/v1/.well-known/jwks.json`)
);

const AUTH_CACHE_TTL_MS = 30_000;
const AUTH_CACHE_MAX_ENTRIES = 2000;
const authCache = new Map();
const inFlightAuth = new Map();

export function invalidateAuthCache(userId) {
  if (!userId) {
    authCache.clear();
    return;
  }
  for (const [token, entry] of authCache.entries()) {
    if (entry.user.id === userId) authCache.delete(token);
  }
}

//Returns { id, username } or throws
export async function authenticate(token) {
  if (!token) throw new Error("missing token"); //Reject missing tokens

  const now = Date.now();
  const cached = authCache.get(token);
  if (cached && cached.expiresAt > now) {
    return cached.user;
  }
  if (cached) authCache.delete(token);

  const pending = inFlightAuth.get(token);
  if (pending) return pending;

  const work = (async () => {
    //Validates user agaginst supabase url
    const { payload } = await jwtVerify(token, JWKS, { 
      issuer: `${process.env.SUPABASE_URL}/auth/v1`,
      audience: "authenticated",
    });

    //Grab user info
    const { data: profile, error } = await supabaseAdmin
      .from("profiles")
      .select("id, username")
      .eq("id", payload.sub)  //subject of token (ie. supabase auth id)
      .single();

    if (error || !profile?.username) throw new Error("no profile");

    const user = {
      id: profile.id,
      username: profile.username,
      isGuest: payload.is_anonymous === true,
    };
    const tokenExpMs = typeof payload.exp === "number" ? payload.exp * 1000 : now + AUTH_CACHE_TTL_MS;
    const expiresAt = Math.min(now + AUTH_CACHE_TTL_MS, tokenExpMs);
    if (expiresAt > now) {
      if (authCache.size >= AUTH_CACHE_MAX_ENTRIES) {
        const oldestKey = authCache.keys().next().value;
        if (oldestKey !== undefined) authCache.delete(oldestKey);
      }
      authCache.set(token, { user, expiresAt });
    }
    return user;
  })();

  inFlightAuth.set(token, work);
  try {
    return await work;
  } finally {
    inFlightAuth.delete(token);
  }
}

//Express middleware for HTTP routes
export async function requireAuth(req, res, next) {
  try {
    const authorization = req.headers.authorization;
    const match = authorization?.match(/^Bearer\s+(\S+)$/i);

    if (!match) {
      return res.status(401).json({ error: "unauthorized" });
    }

    const token = match[1]; //Read client auth header
    req.user = await authenticate(token); //Verifies the token and retrieves the profile
    next();
  } catch (error) {
    console.error("Authentication failed:", error);
    return res.status(401).json({ error: "unauthorized" }); //Reject if fail
  }
}

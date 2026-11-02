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

//Returns { id, username } or throws
export async function authenticate(token) {
  if (!token) throw new Error("missing token"); //Reject missing tokens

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

  return {
    id: profile.id,
    username: profile.username,
    isGuest: payload.is_anonymous === true,
  };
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


import { supabase } from "./supabase";

const API_URL = import.meta.env.VITE_API_URL;
let cachedAccessToken: string | null = null;

export function setSessionAccessToken(token: string | null): void {
  cachedAccessToken = token;
}

// Card art providers may prohibit browser hotlinking. The API relays only
// catalogued card images so the app can display them reliably.
export function cardImageUrl(cardId: string): string {
  return `${API_URL}/card-images/${encodeURIComponent(cardId)}`;
}

export async function apiFetch(
  path: string,
  options: RequestInit = {}
): Promise<Response> {
  let accessToken = cachedAccessToken;
  if (!accessToken) {
    const {
      data: { session },
      error,
    } = await supabase.auth.getSession();

    if (error || !session) {
      throw new Error("You must be logged in");
    }
    accessToken = session.access_token;
    cachedAccessToken = accessToken;
  }

  //Send the request with the access token
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      ...options.headers,
      Authorization: `Bearer ${accessToken}`,
    },
  });

  //Handle unsuccessful HTTP responses
  if (!response.ok) {
    let message = `API request failed: ${response.status}`;
    try {
      const body: unknown = await response.json();
      if (
        typeof body === "object" && body !== null &&
        "error" in body && typeof body.error === "string" && body.error.trim()
      ) {
        message = body.error;
      }
    } catch {
      //Keep the status fallback when the server does not return JSON.
    }
    throw new Error(message);
  }

  //Return the response for the caller to process
  return response;
}

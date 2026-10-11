
import { supabase } from "./supabase";

const API_URL = import.meta.env.VITE_API_URL;

export async function apiFetch(
  path: string,
  options: RequestInit = {}
): Promise<Response> {
  //Get the current Supabase session
  const {
    data: { session },
    error,
  } = await supabase.auth.getSession();

  //Make sure the user is logged in
  if (error || !session) {
    throw new Error("You must be logged in");
  }

  //Send the request with the access token
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      ...options.headers,
      Authorization: `Bearer ${session.access_token}`,
    },
  });

  //Handle unsuccessful HTTP responses
  if (!response.ok) {
    throw new Error(`API request failed: ${response.status}`);
  }

  //Return the response for the caller to process
  return response;
}

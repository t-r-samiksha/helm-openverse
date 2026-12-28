"use client";

import { supabase } from "@/lib/supabase";

/** fetch() for Helm's own API: attaches the signed-in user's access token. */
export async function apiFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const { data } = await supabase.auth.getSession(); // refreshes when expired
  const headers = new Headers(init.headers);
  if (data.session) headers.set("Authorization", `Bearer ${data.session.access_token}`);
  return fetch(input, { ...init, headers });
}

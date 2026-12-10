import "server-only";
import { createClient } from "@supabase/supabase-js";

// Supabase client for the SERVER only. It uses the secret key, which never
// reaches the browser (no NEXT_PUBLIC_ prefix).
export function db() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) {
    throw new Error("SUPABASE_URL or SUPABASE_SECRET_KEY is missing on the server.");
  }
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

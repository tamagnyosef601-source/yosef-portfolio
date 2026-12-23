import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "../database.types";
import { env } from "../env";

/** Skips the database rules. Only for work with no logged-in person: webhooks and rate limits. */
export function secretClient() {
  return createClient<Database>(env.supabaseUrl, env.supabaseSecret, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

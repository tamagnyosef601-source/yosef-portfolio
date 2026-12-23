import "server-only";
import { createClient } from "@supabase/supabase-js";
import { fetch as directFetch } from "undici";
import type { Database } from "../database.types";
import { env } from "../env";

/**
 * Reads as a visitor. The database rules only return published content to it.
 *
 * It uses a plain fetch because Next.js stores the answers of its own fetch between
 * builds, which could bring back old content after a new deployment. Finished pages are
 * still cached, and refreshed the moment you save something.
 */
export function publicClient() {
  return createClient<Database>(env.supabaseUrl, env.supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: directFetch as unknown as typeof fetch },
  });
}

import { createClient } from "@supabase/supabase-js";
import { execFileSync } from "node:child_process";

export const DB_URL = process.env.TEST_DB_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
export const EMAIL = "admin@example.test";
export const PASSWORD = "correct-horse-staple";
export const sql = (q: string) => execFileSync("psql", [DB_URL, "-v", "ON_ERROR_STOP=1", "-qAtc", q]).toString().trim();

/** Empties the LOCAL test database and creates one admin and one ordinary account. */
export async function resetDatabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  if (!/127\.0\.0\.1|localhost/.test(url) || !/127\.0\.0\.1|localhost/.test(DB_URL)) throw new Error("These tests erase data. They only run against a local Supabase.");
  sql("truncate public.videos, public.video_files, public.media, public.tags, public.site_content, public.rate_limits cascade; delete from auth.users;");
  const admin = createClient(url, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
  for (const email of [EMAIL, "stranger@example.test"]) {
    const { error } = await admin.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true });
    if (error) throw error;
  }
  sql(`select public.make_admin('${EMAIL}')`);
}

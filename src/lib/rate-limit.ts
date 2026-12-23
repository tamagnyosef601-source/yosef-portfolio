import "server-only";
import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { env } from "./env";
import { secretClient } from "./supabase/secret";

/** True while the caller is under the limit. Visitor addresses are stored only as a hash. */
export async function underRateLimit(action: string, max: number, windowSeconds: number, extra = "") {
  const h = await headers();
  const ip = h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const key = createHash("sha256").update(`${env.supabaseSecret}:${action}:${ip}:${extra}`).digest("hex");
  const { data, error } = await secretClient().rpc("hit_rate_limit", {
    p_key: key, p_max: max, p_window_seconds: windowSeconds,
  });
  if (error) {
    console.error("rate limit check failed", error.message);
    return false;
  }
  return data;
}

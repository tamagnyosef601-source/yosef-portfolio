import { z } from "zod";
import { webhookSignatureOk } from "@/lib/bunny";
import { env, missingBunnyEnv, missingEnv } from "@/lib/env";
import { syncFile } from "@/lib/files";
import { refreshSite } from "@/lib/refresh";
import { secretClient } from "@/lib/supabase/secret";

const schema = z.object({ VideoLibraryId: z.number(), VideoGuid: z.uuid(), Status: z.number() });

/**
 * Bunny calls this when a video is ready, even if the admin is closed.
 * The message is only a nudge: the real state is always fetched from Bunny.
 */
export async function POST(request: Request) {
  if (missingEnv().length || missingBunnyEnv().length) return new Response("Not set up", { status: 503 });
  const raw = await request.text();
  if (raw.length > 5000) return new Response("Too large", { status: 413 });
  if (!webhookSignatureOk(raw, request.headers.get("x-bunnystream-signature"))) return new Response("Bad signature", { status: 401 });
  let body: unknown;
  try { body = JSON.parse(raw); } catch { return new Response("Bad request", { status: 400 }); }
  const p = schema.safeParse(body);
  if (!p.success || String(p.data.VideoLibraryId) !== env.bunny.libraryId) return new Response("Ignored");
  const db = secretClient();
  const { data: file } = await db.from("video_files").select("id").eq("provider", "bunny").eq("provider_id", p.data.VideoGuid).maybeSingle();
  if (file && (await syncFile(db, file.id))) refreshSite();
  return new Response("OK");
}

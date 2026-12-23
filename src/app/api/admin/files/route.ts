import { z } from "zod";
import { getAdmin } from "@/lib/auth";
import { syncFile } from "@/lib/files";
import { refreshSite } from "@/lib/refresh";
import { sameOrigin } from "@/lib/same-origin";

/** The admin asks this every few seconds while Bunny prepares a video. */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return Response.json({ error: "This request came from another website." }, { status: 403 });
  const admin = await getAdmin();
  if (!admin) return Response.json({ error: "Log in again to continue." }, { status: 401 });
  const ids = z.array(z.uuid()).min(1).max(50).safeParse(await request.json().catch(() => null));
  if (!ids.success) return Response.json({ error: "Nothing to check." }, { status: 400 });
  const results = await Promise.allSettled(ids.data.map((id) => syncFile(admin.db, id)));
  if (results.some((r) => r.status === "fulfilled" && r.value)) refreshSite();
  for (const r of results) if (r.status === "rejected") console.error("video check failed", r.reason);
  const { data } = await admin.db.from("video_files").select("id,state,progress").in("id", ids.data);
  return Response.json({ files: data ?? [] });
}

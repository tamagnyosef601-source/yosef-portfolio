import { z } from "zod";
import { getAdmin } from "@/lib/auth";
import { dropImageIfUnused, ImageError, MAX_IMAGE_BYTES, storeImage } from "@/lib/images";
import { refreshSite } from "@/lib/refresh";
import { sameOrigin } from "@/lib/same-origin";
import { sameShape } from "@/lib/aspect";

const problem = (error: string, status = 400) => Response.json({ ok: false, error }, { status });
const query = z.object({ video: z.uuid(), file: z.uuid().nullable(), use: z.enum(["poster", "frame", "custom"]) });

/** Saves a thumbnail. "poster" is the automatic one that belongs to the file; the others belong to the project. */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return problem("This request came from another website.", 403);
  const admin = await getAdmin();
  if (!admin) return problem("Log in again to continue.", 401);
  const { db } = admin;
  const params = new URL(request.url).searchParams;
  const q = query.safeParse({ video: params.get("video"), file: params.get("file"), use: params.get("use") });
  if (!q.success) return problem("The request was incomplete.");
  if (Number(request.headers.get("content-length") ?? 0) > MAX_IMAGE_BYTES) return problem("This image is over 4 MB. Use a smaller one.", 413);
  const body = Buffer.from(await request.arrayBuffer());
  if (!body.length) return problem("The image was empty.");
  if (body.length > MAX_IMAGE_BYTES) return problem("This image is over 4 MB. Use a smaller one.", 413);

  const { data: video } = await db.from("videos")
    .select("id,title,thumbnail_id,file_id,file:video_files!videos_file_id_fkey(aspect)").eq("id", q.data.video).maybeSingle();
  if (!video) return problem("This video no longer exists.", 404);

  try {
    const img = await storeImage(db, body, video.title);
    if (q.data.use === "poster") {
      const fileId = q.data.file ?? video.file_id;
      const { data: file } = await db.from("video_files").select("poster_id").eq("id", fileId!).maybeSingle();
      if (!file) { await dropImageIfUnused(db, img.id); return problem("This video file no longer exists.", 404); }
      const { error } = await db.from("video_files").update({ poster_id: img.id }).eq("id", fileId!);
      if (error) throw new ImageError(error.message);
      await dropImageIfUnused(db, file.poster_id);
    } else {
      const aspect = (video.file as unknown as { aspect: number | null } | null)?.aspect;
      if (aspect && !sameShape(img.width / img.height, aspect)) {
        await dropImageIfUnused(db, img.id);
        return problem("This image is not the same shape as the video. Crop it first.");
      }
      const { error } = await db.from("videos").update({ thumbnail_id: img.id, thumbnail_source: q.data.use }).eq("id", video.id);
      if (error) throw new ImageError(error.message);
      await dropImageIfUnused(db, video.thumbnail_id);
    }
    refreshSite();
    return Response.json({ ok: true });
  } catch (e) {
    if (e instanceof ImageError) return problem(e.message);
    console.error("thumbnail failed", e);
    return problem("The thumbnail could not be saved. Try again.", 500);
  }
}

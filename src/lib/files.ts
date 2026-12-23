import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";
import { bunnyState, deleteBunnyVideo, fetchBunnyThumbnail, getBunnyVideo } from "./bunny";
import { dropImageIfUnused, storeImage } from "./images";
import { sameShape } from "./aspect";

type Db = SupabaseClient<Database>;

/** Deletes a video file here and at Bunny, unless another project still uses it. */
export async function dropFileIfUnused(db: Db, fileId: string | null | undefined): Promise<void> {
  if (!fileId) return;
  const { count, error } = await db.from("videos").select("id", { count: "exact", head: true })
    .or(`file_id.eq.${fileId},pending_file_id.eq.${fileId}`);
  if (error || count) return;
  const { data: file } = await db.from("video_files").select("provider,provider_id,poster_id").eq("id", fileId).maybeSingle();
  if (!file) return;
  if (file.provider === "bunny") await deleteBunnyVideo(file.provider_id);
  await db.from("video_files").delete().eq("id", fileId);
  await dropImageIfUnused(db, file.poster_id);
}

/**
 * Asks Bunny how a file is doing and saves the answer. Called by the admin while it is open
 * and by Bunny's webhook when it is not. Returns true if anything a visitor sees changed.
 */
export async function syncFile(db: Db, fileId: string): Promise<boolean> {
  const { data: file } = await db.from("video_files").select("*").eq("id", fileId).maybeSingle();
  if (!file || file.provider !== "bunny" || file.state === "ready") return false;
  const video = await getBunnyVideo(file.provider_id);
  if (!video) {
    await db.from("video_files").update({ state: "failed", error: "The file is no longer at Bunny. Upload it again." }).eq("id", fileId);
    return false;
  }
  const state = bunnyState(video);
  // While the browser is still sending, Bunny has nothing newer to tell us.
  if (state === "uploading") return false;

  const patch: Database["public"]["Tables"]["video_files"]["Update"] = {
    state,
    progress: state === "ready" ? 100 : Math.min(99, Math.max(0, Math.round(video.encodeProgress ?? 0))),
    error: state === "failed" ? "Bunny could not read this video. Export it again as MP4 (H.264) and replace the file." : null,
  };
  if (state === "ready") {
    if (!file.duration_seconds && video.length) patch.duration_seconds = video.length;
    if ((!file.width || !file.height) && video.width && video.height) {
      // Phone videos can be stored sideways with a "rotate me" note.
      const sideways = Math.abs(video.rotation ?? 0) % 180 === 90;
      patch.width = sideways ? video.height : video.width;
      patch.height = sideways ? video.width : video.height;
    }
  }
  const { data: saved, error } = await db.from("video_files").update(patch).eq("id", fileId).select("aspect,poster_id").single();
  if (error) throw new Error(error.message);
  if (state !== "ready") return false;

  if (!saved.poster_id) {
    const picture = await fetchBunnyThumbnail(video);
    if (picture) {
      const img = await storeImage(db, picture, "Automatic thumbnail", saved.aspect ?? undefined).catch(() => null);
      if (img) await db.from("video_files").update({ poster_id: img.id }).eq("id", fileId);
    }
  }
  await swapInReplacement(db, fileId, saved.aspect);
  return true;
}

/** The new file takes over only once it can play, so the live page never shows a gap. */
async function swapInReplacement(db: Db, fileId: string, aspect: number | null) {
  const { data: waiting } = await db.from("videos")
    .select("id,file_id,thumbnail_id,thumbnail:media(width,height)").eq("pending_file_id", fileId);
  for (const v of waiting ?? []) {
    const thumb = v.thumbnail as unknown as { width: number; height: number } | null;
    // A thumbnail in the old shape would be cut off, so fall back to the automatic one.
    const keep = !thumb || (aspect !== null && sameShape(thumb.width / thumb.height, aspect));
    await db.from("videos").update({
      file_id: fileId,
      pending_file_id: null,
      ...(keep ? {} : { thumbnail_id: null, thumbnail_source: "auto" }),
    }).eq("id", v.id);
    await dropFileIfUnused(db, v.file_id);
    if (!keep) await dropImageIfUnused(db, v.thumbnail_id);
  }
}

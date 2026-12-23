"use server";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { createBunnyVideo, deleteBunnyVideo, signUpload, type UploadPass } from "@/lib/bunny";
import { missingBunnyEnv } from "@/lib/env";
import { fetchEmbedThumbnail, lookUpEmbed, parseVideoLink } from "@/lib/embeds";
import { dropFileIfUnused, syncFile } from "@/lib/files";
import { dropImageIfUnused, storeImage } from "@/lib/images";
import { refreshSite } from "@/lib/refresh";
import { fail, type Result } from "@/lib/result";
import { slugify } from "@/lib/slug";
import type { SessionClient } from "@/lib/supabase/server";

const id = z.uuid();
const MAX_FILE = 20 * 1024 ** 3;
const message = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Try again.");

async function freeSlug(db: SessionClient, title: string): Promise<string> {
  const base = slugify(title);
  const { data } = await db.from("videos").select("slug").like("slug", `${base}%`);
  const taken = new Set(data?.map((r) => r.slug));
  if (!taken.has(base)) return base;
  let n = 2;
  while (taken.has(`${base}-${n}`)) n++;
  return `${base}-${n}`;
}

async function topPosition(db: SessionClient): Promise<number> {
  const { data } = await db.from("videos").select("position").order("position").limit(1).maybeSingle();
  return (data?.position ?? 1) - 1;
}

const uploadSchema = z.object({
  fileName: z.string().min(1).max(300).regex(/\.(mp4|m4v|mov|webm)$/i, "Use an MP4, MOV or WEBM file."),
  fileSize: z.number().int().min(1000, "This file is empty.").max(MAX_FILE, "This file is larger than 20 GB."),
  width: z.number().int().min(1).max(20000).nullable(),
  height: z.number().int().min(1).max(20000).nullable(),
  duration: z.number().min(0).max(360_000).nullable(),
  replaces: id.nullable(), // the project whose file is being replaced
});

/** Creates the project (as a draft) and gives the browser a pass to send the file straight to Bunny. */
export async function startUpload(input: z.input<typeof uploadSchema>): Promise<Result<{ videoId: string; fileId: string; pass: UploadPass }>> {
  const { db } = await requireAdmin();
  const p = uploadSchema.safeParse(input);
  if (!p.success) return fail(p.error.issues[0]!.message);
  const missing = missingBunnyEnv();
  if (missing.length) return fail(`Connect Bunny first. These settings are missing in Vercel: ${missing.join(", ")}.`);
  const title = p.data.fileName.replace(/\.[^.]+$/, "").replace(/[_]+/g, " ").trim().slice(0, 140) || "Untitled video";

  try {
    if (p.data.replaces) {
      const { data } = await db.from("videos").select("id").eq("id", p.data.replaces).maybeSingle();
      if (!data) return fail("This video no longer exists.");
    }
    const guid = await createBunnyVideo(title);
    const known = p.data.width && p.data.height;
    const { data: file, error } = await db.from("video_files").insert({
      provider: "bunny", provider_id: guid, state: "uploading",
      file_name: p.data.fileName, file_size: p.data.fileSize,
      width: known ? p.data.width : null, height: known ? p.data.height : null,
      duration_seconds: p.data.duration || null,
    }).select("id").single();
    if (error) {
      await deleteBunnyVideo(guid).catch(() => {});
      return fail(error.message);
    }
    let videoId = p.data.replaces;
    if (videoId) {
      const { data: before } = await db.from("videos").select("pending_file_id").eq("id", videoId).single();
      const { error: e } = await db.from("videos").update({ pending_file_id: file.id }).eq("id", videoId);
      if (e) return fail(e.message);
      await dropFileIfUnused(db, before?.pending_file_id).catch(console.error);
    } else {
      const { data: video, error: e } = await db.from("videos").insert({
        title, slug: await freeSlug(db, title), file_id: file.id, position: await topPosition(db),
      }).select("id").single();
      if (e) return fail(e.message);
      videoId = video.id;
    }
    refreshSite();
    return { ok: true, videoId, fileId: file.id, pass: signUpload(guid) };
  } catch (e) {
    return fail(message(e));
  }
}

/** A fresh pass for an upload that stopped, after checking it is the same file. */
export async function resumeUpload(fileId: string, fileName: string, fileSize: number): Promise<Result<{ pass: UploadPass }>> {
  const { db } = await requireAdmin();
  if (!id.safeParse(fileId).success) return fail("This upload no longer exists.");
  const { data: file } = await db.from("video_files").select("provider_id,file_name,file_size,state").eq("id", fileId).maybeSingle();
  if (!file) return fail("This upload no longer exists.");
  if (file.state !== "uploading") return fail("This upload already finished.");
  if (file.file_name !== fileName || file.file_size !== fileSize) return fail(`Choose the same file to continue: ${file.file_name}`);
  return { ok: true, pass: signUpload(file.provider_id) };
}

export async function finishUpload(fileId: string): Promise<Result> {
  const { db } = await requireAdmin();
  if (!id.safeParse(fileId).success) return fail("This upload no longer exists.");
  const { error } = await db.from("video_files").update({ state: "processing", progress: 0 }).eq("id", fileId).eq("state", "uploading");
  if (error) return fail(error.message);
  await syncFile(db, fileId).catch((e) => console.error("first check failed", e));
  refreshSite();
  return { ok: true };
}

/** Stops an upload and removes what was sent. A new project goes away; a replacement leaves the old file in place. */
export async function cancelUpload(fileId: string): Promise<Result> {
  const { db } = await requireAdmin();
  if (!id.safeParse(fileId).success) return fail("This upload no longer exists.");
  await db.from("videos").update({ pending_file_id: null }).eq("pending_file_id", fileId);
  const { data: videos } = await db.from("videos").select("id,thumbnail_id").eq("file_id", fileId);
  const { data: file } = await db.from("video_files").select("state").eq("id", fileId).maybeSingle();
  if (file && file.state !== "ready") {
    for (const v of videos ?? []) {
      await db.from("videos").delete().eq("id", v.id);
      await dropImageIfUnused(db, v.thumbnail_id);
    }
  }
  try {
    await dropFileIfUnused(db, fileId);
  } catch (e) {
    return fail(message(e));
  } finally {
    refreshSite();
  }
  return { ok: true };
}

export async function addLink(link: string): Promise<Result<{ videoId: string }>> {
  const { db } = await requireAdmin();
  const embed = parseVideoLink(link.slice(0, 500));
  if (!embed) return fail("Paste a full YouTube or Vimeo link, for example https://youtu.be/abc123.");
  try {
    const info = await lookUpEmbed(embed);
    const picture = await fetchEmbedThumbnail(info.thumbnails);
    const poster = picture ? await storeImage(db, picture, `${embed.provider} thumbnail`, info.width / info.height).catch(() => null) : null;
    const { data: file, error } = await db.from("video_files").insert({
      provider: embed.provider, provider_id: embed.id, state: "ready", progress: 100,
      width: info.width, height: info.height, duration_seconds: info.duration, poster_id: poster?.id ?? null,
    }).select("id").single();
    if (error) return fail(error.message);
    const { data: video, error: e } = await db.from("videos").insert({
      title: info.title, slug: await freeSlug(db, info.title), file_id: file.id, position: await topPosition(db),
    }).select("id").single();
    if (e) return fail(e.message);
    refreshSite();
    return { ok: true, videoId: video.id };
  } catch (e) {
    return fail(message(e));
  }
}

const detailsSchema = z.object({
  title: z.string().trim().min(1, "Add a title.").max(140, "Keep the title under 140 characters."),
  slug: z.string().trim().max(80).regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Use small letters, numbers and dashes."),
  description: z.string().trim().max(5000, "Keep the description under 5,000 characters."),
  categories: z.array(id).max(20),
  tags: z.array(z.string().trim().min(1).max(40, "Keep each tag under 40 characters.")).max(30, "Use 30 tags or fewer."),
});

export async function saveVideo(videoId: string, input: z.input<typeof detailsSchema>): Promise<Result<{ slug: string }>> {
  const { db } = await requireAdmin();
  const p = detailsSchema.safeParse(input);
  if (!p.success) {
    const fields = Object.fromEntries(p.error.issues.map((i) => [String(i.path[0]), i.message]));
    return fail("Some fields need fixing.", fields);
  }
  const { title, slug, description, categories, tags } = p.data;
  const { data: saved, error } = await db.from("videos").update({ title, slug, description }).eq("id", videoId).select("id");
  if (error?.code === "23505") return fail("Some fields need fixing.", { slug: "Another video already uses this link." });
  if (error) return fail(error.message);
  if (!saved.length) return fail("This video no longer exists.");

  const wanted = new Map(tags.map((t) => [slugify(t), t]));
  if (wanted.size) {
    const { error: e } = await db.from("tags").upsert([...wanted].map(([s, name]) => ({ slug: s, name })), { onConflict: "slug", ignoreDuplicates: true });
    if (e) return fail(e.message);
  }
  const { data: tagRows, error: tagError } = wanted.size
    ? await db.from("tags").select("id").in("slug", [...wanted.keys()]) : { data: [], error: null };
  if (tagError) return fail(tagError.message);

  // Add first, then remove what is no longer chosen, so a failure never leaves the video with nothing.
  const steps = [
    categories.length ? await db.from("video_categories").upsert(categories.map((c) => ({ video_id: videoId, category_id: c })), { ignoreDuplicates: true }) : null,
    tagRows.length ? await db.from("video_tags").upsert(tagRows.map((t) => ({ video_id: videoId, tag_id: t.id })), { ignoreDuplicates: true }) : null,
    await removeOthers(db, "video_categories", "category_id", videoId, categories),
    await removeOthers(db, "video_tags", "tag_id", videoId, tagRows.map((t) => t.id)),
  ];
  const bad = steps.find((s) => s?.error);
  if (bad?.error) return fail(bad.error.message);
  refreshSite();
  return { ok: true, slug };
}

function removeOthers(db: SessionClient, table: "video_categories" | "video_tags", column: string, videoId: string, keep: string[]) {
  const q = db.from(table).delete().eq("video_id", videoId);
  return keep.length ? q.filter(column, "not.in", `(${keep.join(",")})`) : q;
}

export async function setStatus(videoId: string, status: "published" | "hidden"): Promise<Result> {
  const { db } = await requireAdmin();
  if (!["published", "hidden"].includes(status)) return fail("Unknown status.");
  const { data, error } = await db.from("videos").update({ status }).eq("id", videoId).select("id");
  if (error) return fail(error.message);
  if (!data.length) return fail("This video no longer exists.");
  refreshSite();
  return { ok: true };
}

export async function setFeatured(videoId: string, featured: boolean): Promise<Result> {
  const { db } = await requireAdmin();
  const { data, error } = await db.from("videos").update({ featured: featured === true }).eq("id", videoId).select("id");
  if (error) return fail(error.message);
  if (!data.length) return fail("This video no longer exists.");
  refreshSite();
  return { ok: true };
}

export async function reorderVideos(ids: string[]): Promise<Result> {
  const { db } = await requireAdmin();
  const p = z.array(id).max(2000).safeParse(ids);
  if (!p.success) return fail("The order could not be read.");
  const { error } = await db.rpc("reorder_videos", { p_ids: p.data });
  if (error) return fail(error.message);
  refreshSite();
  return { ok: true };
}

/** The copy shares the same video file and pictures. They are only deleted when the last copy goes. */
export async function duplicateVideo(videoId: string): Promise<Result<{ videoId: string }>> {
  const { db } = await requireAdmin();
  const { data: v } = await db.from("videos")
    .select("title,description,file_id,thumbnail_id,thumbnail_source,position,video_categories(category_id),video_tags(tag_id)")
    .eq("id", videoId).maybeSingle();
  if (!v) return fail("This video no longer exists.");
  const title = `${v.title.slice(0, 130)} (copy)`;
  const { data: copy, error } = await db.from("videos").insert({
    title, slug: await freeSlug(db, title), description: v.description, file_id: v.file_id,
    thumbnail_id: v.thumbnail_id, thumbnail_source: v.thumbnail_source, position: v.position,
  }).select("id").single();
  if (error) return fail(error.message);
  const copies = [
    v.video_categories.length ? await db.from("video_categories").insert(v.video_categories.map((c) => ({ ...c, video_id: copy.id }))) : null,
    v.video_tags.length ? await db.from("video_tags").insert(v.video_tags.map((t) => ({ ...t, video_id: copy.id }))) : null,
  ];
  refreshSite();
  if (copies.some((c) => c?.error)) return fail("The copy was made, but its categories or tags were not. Open the copy to add them.");
  return { ok: true, videoId: copy.id };
}

export async function deleteVideo(videoId: string): Promise<Result> {
  const { db } = await requireAdmin();
  const { data: v } = await db.from("videos").select("file_id,pending_file_id,thumbnail_id").eq("id", videoId).maybeSingle();
  if (!v) return fail("This video was already deleted.");
  const { error } = await db.from("videos").delete().eq("id", videoId);
  if (error) return fail(error.message);
  refreshSite();
  try {
    await dropImageIfUnused(db, v.thumbnail_id);
    await dropFileIfUnused(db, v.pending_file_id);
    await dropFileIfUnused(db, v.file_id);
  } catch (e) {
    console.error("clean-up failed", e);
    return fail("The video is off your site, but Bunny did not delete the file. Delete it in Bunny to free the space.");
  }
  return { ok: true };
}

/** Corrects the shape by hand. Null goes back to what was detected. */
export async function setAspect(videoId: string, ratio: { w: number; h: number } | null): Promise<Result> {
  const { db } = await requireAdmin();
  const p = z.object({ w: z.number().positive().max(20000), h: z.number().positive().max(20000) })
    .refine((r) => r.w / r.h >= 0.2 && r.w / r.h <= 5, "That shape is too narrow. Check the two numbers.").nullable().safeParse(ratio);
  if (!p.success) return fail(p.error.issues[0]!.message);
  const { data: v } = await db.from("videos").select("file_id").eq("id", videoId).maybeSingle();
  if (!v?.file_id) return fail("This video has no file yet.");
  const { error } = await db.from("video_files").update({ aspect_w: p.data?.w ?? null, aspect_h: p.data?.h ?? null }).eq("id", v.file_id);
  if (error) return fail(error.message);
  refreshSite();
  return { ok: true };
}

export async function resetThumbnail(videoId: string): Promise<Result> {
  const { db } = await requireAdmin();
  const { data: v } = await db.from("videos").select("thumbnail_id").eq("id", videoId).maybeSingle();
  if (!v) return fail("This video no longer exists.");
  const { error } = await db.from("videos").update({ thumbnail_id: null, thumbnail_source: "auto" }).eq("id", videoId);
  if (error) return fail(error.message);
  await dropImageIfUnused(db, v.thumbnail_id);
  refreshSite();
  return { ok: true };
}

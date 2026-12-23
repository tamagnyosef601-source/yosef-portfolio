import "server-only";
import { IMG_COLUMNS, toPicture, type Img } from "./images";
import { sourceOf } from "./videos";
import type { SessionClient } from "./supabase/server";

const FILE = `id,provider,provider_id,state,progress,error,file_name,file_size,width,height,aspect_w,aspect,duration_seconds,poster:media(${IMG_COLUMNS})`;
const SELECT = `id,slug,title,description,status,featured,position,thumbnail_source,created_at,
  file:video_files!videos_file_id_fkey(${FILE}),
  pending:video_files!videos_pending_file_id_fkey(${FILE}),
  thumbnail:media(${IMG_COLUMNS}),
  video_categories(categories(id,name,position)),
  video_tags(tags(name))`;

type FileRow = {
  id: string; provider: "bunny" | "youtube" | "vimeo"; provider_id: string; state: "uploading" | "processing" | "ready" | "failed";
  progress: number; error: string | null; file_name: string | null; file_size: number | null; width: number | null; height: number | null;
  aspect_w: number | null; aspect: number | null; duration_seconds: number | null; poster: Img | null;
};
type Row = {
  id: string; slug: string; title: string; description: string; status: "draft" | "published" | "hidden"; featured: boolean;
  thumbnail_source: "auto" | "frame" | "custom"; file: FileRow | null; pending: FileRow | null; thumbnail: Img | null;
  video_categories: { categories: { id: string; name: string; position: number } | null }[]; video_tags: { tags: { name: string } | null }[];
};

const toFile = (f: FileRow | null) => f && {
  id: f.id, provider: f.provider, state: f.state, progress: f.progress, error: f.error, name: f.file_name, size: f.file_size,
  width: f.width, height: f.height, corrected: f.aspect_w !== null, aspect: f.aspect, duration: f.duration_seconds,
  source: f.state === "ready" ? sourceOf(f.provider, f.provider_id) : null,
};
const toVideo = (r: Row) => ({
  id: r.id, slug: r.slug, title: r.title, description: r.description, status: r.status, featured: r.featured,
  thumbnailSource: r.thumbnail_source, file: toFile(r.file), pending: toFile(r.pending),
  picture: toPicture(r.thumbnail ?? r.file?.poster),
  categories: r.video_categories.flatMap((c) => c.categories ?? []).sort((a, b) => a.position - b.position).map(({ id, name }) => ({ id, name })),
  tags: r.video_tags.flatMap((t) => t.tags?.name ?? []).sort(),
});
export type AdminVideo = ReturnType<typeof toVideo>;
export type AdminFile = NonNullable<AdminVideo["file"]>;

export async function listAdminVideos(db: SessionClient): Promise<AdminVideo[]> {
  const { data, error } = await db.from("videos").select(SELECT).order("featured", { ascending: false }).order("position").order("id").limit(1000);
  if (error) throw new Error(error.message);
  return (data as unknown as Row[]).map(toVideo);
}
export async function getAdminVideo(db: SessionClient, id: string): Promise<AdminVideo | null> {
  const { data, error } = await db.from("videos").select(SELECT).eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? toVideo(data as unknown as Row) : null;
}

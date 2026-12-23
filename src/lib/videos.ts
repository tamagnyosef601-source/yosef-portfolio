import "server-only";
import { cache } from "react";
import { bunnyPlaylist } from "./bunny";
import { missingEnv } from "./env";
import { IMG_COLUMNS, toPicture, type Img, type Picture } from "./images";
import { publicClient } from "./supabase/public";
import { shapeOf, type Shape } from "./aspect";

export type Source =
  | { kind: "hls"; url: string }
  | { kind: "youtube" | "vimeo"; id: string };

export type PublicVideo = {
  id: string;
  slug: string;
  title: string;
  description: string;
  featured: boolean;
  aspect: number;
  shape: Shape;
  duration: number | null;
  picture: Picture | null;
  source: Source;
  categories: string[]; // slugs
  categoryNames: string[];
  tags: string[];
  publishedAt: string | null;
};

const SELECT = `id,slug,title,description,featured,published_at,
  file:video_files!videos_file_id_fkey(provider,provider_id,aspect,duration_seconds,poster:media(${IMG_COLUMNS})),
  thumbnail:media(${IMG_COLUMNS}),
  video_categories(categories(slug,name,position)),
  video_tags(tags(name))` as const;

export function sourceOf(provider: string, providerId: string): Source {
  if (provider === "youtube" || provider === "vimeo") return { kind: provider, id: providerId };
  return { kind: "hls", url: bunnyPlaylist(providerId) };
}

type Row = {
  id: string; slug: string; title: string; description: string; featured: boolean; published_at: string | null;
  file: { provider: string; provider_id: string; aspect: number | null; duration_seconds: number | null; poster: Img | null } | null;
  thumbnail: Img | null;
  video_categories: { categories: { slug: string; name: string; position: number } | null }[];
  video_tags: { tags: { name: string } | null }[];
};

function toVideo(row: Row): PublicVideo | null {
  if (!row.file?.aspect) return null;
  const cats = row.video_categories.flatMap((c) => c.categories ?? []).sort((a, b) => a.position - b.position);
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    description: row.description,
    featured: row.featured,
    aspect: row.file.aspect,
    shape: shapeOf(row.file.aspect),
    duration: row.file.duration_seconds,
    picture: toPicture(row.thumbnail ?? row.file.poster),
    source: sourceOf(row.file.provider, row.file.provider_id),
    categories: cats.map((c) => c.slug),
    categoryNames: cats.map((c) => c.name),
    tags: row.video_tags.flatMap((t) => t.tags?.name ?? []),
    publishedAt: row.published_at,
  };
}

/**
 * While running, an error keeps the last good page online. During a build there is no
 * last good page, so start empty and let the first visit fill it in.
 */
function loadFailed(what: string, message: string): [] {
  if (process.env.NEXT_PHASE === "phase-production-build") {
    console.warn(`${what} could not be loaded during the build: ${message}`);
    return [];
  }
  throw new Error(`${what} could not be loaded: ${message}`);
}

export const getPublishedVideos = cache(async (): Promise<PublicVideo[]> => {
  if (missingEnv().length) return [];
  const { data, error } = await publicClient().from("videos").select(SELECT)
    .order("featured", { ascending: false }).order("position").order("id").limit(500);
  if (error) return loadFailed("Videos", error.message);
  return (data as unknown as Row[]).flatMap((r) => toVideo(r) ?? []);
});

export const getPublishedVideo = cache(async (slug: string): Promise<PublicVideo | null> => {
  if (missingEnv().length) return null;
  const { data, error } = await publicClient().from("videos").select(SELECT).eq("slug", slug).maybeSingle();
  if (error) throw new Error(`The video could not be loaded: ${error.message}`);
  return data ? toVideo(data as unknown as Row) : null;
});

export const getCategories = cache(async () => {
  if (missingEnv().length) return [];
  const { data, error } = await publicClient().from("categories").select("id,name,slug,position").order("position");
  if (error) return loadFailed("Categories", error.message);
  return data;
});

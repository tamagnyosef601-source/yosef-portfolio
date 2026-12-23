import "server-only";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";
import { env } from "./env";

type Db = SupabaseClient<Database>;
const WIDTHS = [360, 720, 1280, 1920];
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

export type Img = { id: string; width: number; height: number; widths: number[]; color: string };
export const IMG_COLUMNS = "id,width,height,widths,color" as const;

export class ImageError extends Error {}

/**
 * Checks an uploaded picture by actually decoding it, then stores fresh WebP copies.
 * The original bytes are never stored, so nothing hidden in the file can reach a visitor.
 */
export async function storeImage(db: Db, input: Buffer, name: string, cropTo?: number): Promise<Img> {
  let picture = sharp(input, { limitInputPixels: 60_000_000, failOn: "error" });
  try {
    const meta = await picture.metadata();
    if (!["jpeg", "png", "webp", "avif", "heif"].includes(meta.format ?? "")) throw new Error("format");
    const flat = await picture.rotate().toBuffer({ resolveWithObject: true });
    picture = sharp(flat.data);
    let { width, height } = flat.info;
    if (cropTo) {
      const w = Math.min(width, Math.round(height * cropTo));
      const h = Math.min(height, Math.round(width / cropTo));
      picture = sharp(await picture
        .extract({ left: Math.floor((width - w) / 2), top: Math.floor((height - h) / 2), width: w, height: h })
        .toBuffer());
      width = w;
      height = h;
    }
    const widths = [...WIDTHS.filter((w) => w < width), Math.min(width, 1920)];
    const id = randomUUID();
    const { data } = await picture.clone().resize(1, 1).removeAlpha().toColourspace("srgb").raw().toBuffer({ resolveWithObject: true });
    const color = `#${[0, 1, 2].map((i) => (data[i] ?? data[0]!).toString(16).padStart(2, "0")).join("")}`;
    const files = await Promise.all(
      widths.map(async (w) => ({ w, body: await picture.clone().resize({ width: w }).webp({ quality: 80 }).toBuffer() })),
    );
    for (const { w, body } of files) {
      const { error } = await db.storage.from("images").upload(`${id}/${w}.webp`, body, {
        contentType: "image/webp", cacheControl: "31536000",
      });
      if (error) throw new ImageError(`The image could not be saved: ${error.message}`);
    }
    const row: Img = { id, width, height, widths, color };
    const { error } = await db.from("media").insert({ ...row, name: name.slice(0, 200) });
    if (error) throw new ImageError(`The image could not be saved: ${error.message}`);
    return row;
  } catch (e) {
    if (e instanceof ImageError) throw e;
    throw new ImageError("This file is not a picture we can read. Use JPG, PNG or WEBP.");
  }
}

/** Deletes a picture unless a video still uses it (duplicates share pictures). */
export async function dropImageIfUnused(db: Db, id: string | null | undefined): Promise<void> {
  if (!id) return;
  const [thumbs, posters] = await Promise.all([
    db.from("videos").select("id", { count: "exact", head: true }).eq("thumbnail_id", id),
    db.from("video_files").select("id", { count: "exact", head: true }).eq("poster_id", id),
  ]);
  if (thumbs.error || posters.error || thumbs.count || posters.count) return;
  const { data } = await db.from("media").select("widths").eq("id", id).maybeSingle();
  if (!data) return;
  await db.storage.from("images").remove(data.widths.map((w) => `${id}/${w}.webp`));
  await db.from("media").delete().eq("id", id);
}

const url = (id: string, w: number) => `${env.supabaseUrl}/storage/v1/object/public/images/${id}/${w}.webp`;

export type Picture = { src: string; srcSet: string; width: number; height: number; color: string };
export function toPicture(img: Img | null | undefined): Picture | null {
  if (!img) return null;
  return {
    src: url(img.id, img.widths.find((w) => w >= 720) ?? img.widths.at(-1)!),
    srcSet: img.widths.map((w) => `${url(img.id, w)} ${w}w`).join(", "),
    width: img.width,
    height: img.height,
    color: img.color,
  };
}

import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { env } from "./env";

/** Bunny's numeric video states. */
const FINISHED = 4;
const ERROR = 5;
const UPLOAD_FAILED = 6;
const JIT_PLAYLISTS_READY = 8;

export type BunnyVideo = {
  guid: string;
  status: number;
  encodeProgress: number;
  length: number;
  width: number;
  height: number;
  rotation: number | null;
  thumbnailFileName: string | null;
};

async function api(path: string, init: RequestInit = {}): Promise<Response> {
  const { apiBase, libraryId, apiKey } = env.bunny;
  return fetch(`${apiBase}/library/${libraryId}${path}`, {
    ...init,
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
    headers: { AccessKey: apiKey, Accept: "application/json", "Content-Type": "application/json", ...init.headers },
  });
}

export async function createBunnyVideo(title: string): Promise<string> {
  const res = await api("/videos", { method: "POST", body: JSON.stringify({ title }) });
  if (res.status === 401 || res.status === 403) {
    throw new Error("Bunny refused the API key. Check BUNNY_LIBRARY_ID and BUNNY_API_KEY.");
  }
  if (!res.ok) throw new Error(`Bunny could not start the upload (error ${res.status}). Try again.`);
  return ((await res.json()) as { guid: string }).guid;
}

export async function getBunnyVideo(guid: string): Promise<BunnyVideo | null> {
  const res = await api(`/videos/${guid}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Bunny did not answer (error ${res.status}).`);
  return (await res.json()) as BunnyVideo;
}

export async function deleteBunnyVideo(guid: string): Promise<void> {
  const res = await api(`/videos/${guid}`, { method: "DELETE" });
  if (!res.ok && res.status !== 404) throw new Error(`Bunny could not delete the file (error ${res.status}).`);
}

/**
 * A pass for one upload to one video. The browser gets this, never the API key.
 * Signature: SHA256(library id + API key + expiry in seconds + video id).
 */
export function signUpload(guid: string) {
  const { apiBase, libraryId, apiKey } = env.bunny;
  const expires = Math.floor(Date.now() / 1000) + 48 * 3600; // long enough for 1 GB+ on slow internet
  return {
    endpoint: `${apiBase}/tusupload`,
    headers: {
      AuthorizationSignature: createHash("sha256").update(`${libraryId}${apiKey}${expires}${guid}`).digest("hex"),
      AuthorizationExpire: String(expires),
      VideoId: guid,
      LibraryId: libraryId,
    },
  };
}
export type UploadPass = ReturnType<typeof signUpload>;

export function bunnyState(v: BunnyVideo): "uploading" | "processing" | "ready" | "failed" {
  if (v.status === FINISHED || v.status === JIT_PLAYLISTS_READY) return "ready";
  if (v.status === ERROR || v.status === UPLOAD_FAILED) return "failed";
  return v.status === 0 ? "uploading" : "processing";
}

export const bunnyPlaylist = (guid: string) => `${env.bunny.cdnBase}/${guid}/playlist.m3u8`;

export async function fetchBunnyThumbnail(video: BunnyVideo): Promise<Buffer | null> {
  const res = await fetch(`${env.bunny.cdnBase}/${video.guid}/${video.thumbnailFileName || "thumbnail.jpg"}`, {
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
    headers: { Referer: `${env.siteUrl}/` }, // passes Bunny's allowed-domains check
  }).catch(() => null);
  return res?.ok ? Buffer.from(await res.arrayBuffer()) : null;
}

/**
 * Bunny signs webhooks: HMAC-SHA256 of the raw body with the library's read-only key.
 * Without the key set, the message is still safe to accept: it can only make the site
 * re-check, with Bunny, a video that is still being prepared.
 */
export function webhookSignatureOk(rawBody: string, signature: string | null): boolean {
  const key = env.bunny.readOnlyKey;
  if (!key) return true;
  if (!signature) return false;
  const expected = createHmac("sha256", key).update(rawBody).digest();
  const given = Buffer.from(signature, "hex");
  return given.length === expected.length && timingSafeEqual(given, expected);
}

import "server-only";

export type Embed = { provider: "youtube" | "vimeo"; id: string; lookup: string; vertical: boolean };

/** Accepts the links people actually copy: watch, share, Shorts, embed, private Vimeo. */
export function parseVideoLink(input: string): Embed | null {
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(input.trim()) ? input.trim() : `https://${input.trim()}`);
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^(www|m|music)\./, "").toLowerCase();
  const parts = url.pathname.split("/").filter(Boolean);
  if (host === "youtube.com" || host === "youtube-nocookie.com" || host === "youtu.be") {
    const id = host === "youtu.be" ? parts[0]
      : ["shorts", "embed", "live", "v"].includes(parts[0] ?? "") ? parts[1]
      : url.searchParams.get("v");
    if (!id || !/^[\w-]{11}$/.test(id)) return null;
    const vertical = parts[0] === "shorts";
    return { provider: "youtube", id, vertical, lookup: vertical ? `https://www.youtube.com/shorts/${id}` : `https://www.youtube.com/watch?v=${id}` };
  }
  if (host === "vimeo.com" || host === "player.vimeo.com") {
    const at = parts.findIndex((p) => /^\d{5,}$/.test(p));
    if (at < 0) return null;
    const secret = url.searchParams.get("h") ?? (/^[0-9a-f]{6,}$/i.test(parts[at + 1] ?? "") ? parts[at + 1] : null);
    const id = secret ? `${parts[at]}:${secret}` : parts[at]!;
    return { provider: "vimeo", id, vertical: false, lookup: `https://vimeo.com/${parts[at]}${secret ? `/${secret}` : ""}` };
  }
  return null;
}

export type EmbedInfo = { title: string; width: number; height: number; duration: number | null; thumbnails: string[] };

export async function lookUpEmbed(embed: Embed): Promise<EmbedInfo> {
  const base = embed.provider === "youtube"
    ? (process.env.YOUTUBE_OEMBED_BASE ?? "https://www.youtube.com/oembed")
    : (process.env.VIMEO_OEMBED_BASE ?? "https://vimeo.com/api/oembed.json");
  const site = embed.provider === "youtube" ? "YouTube" : "Vimeo";
  const res = await fetch(`${base}?format=json&url=${encodeURIComponent(embed.lookup)}`, {
    cache: "no-store", signal: AbortSignal.timeout(10_000),
  }).catch(() => null);
  if (!res) throw new Error(`${site} did not answer. Try again in a moment.`);
  if (!res.ok) throw new Error(`${site} says this video is private, deleted, or does not allow embedding.`);
  const d = (await res.json()) as { title?: string; width?: number; height?: number; duration?: number; thumbnail_url?: string };
  const yt = `https://i.ytimg.com/vi/${embed.id}`;
  return {
    title: d.title?.slice(0, 140) || "Untitled video",
    width: d.width && d.height ? d.width : embed.vertical ? 1080 : 1920,
    height: d.width && d.height ? d.height : embed.vertical ? 1920 : 1080,
    duration: d.duration ?? null,
    thumbnails: embed.provider === "youtube"
      ? [...(embed.vertical ? [`${yt}/oardefault.jpg`] : []), `${yt}/maxresdefault.jpg`, `${yt}/hqdefault.jpg`]
      : d.thumbnail_url ? [d.thumbnail_url.replace(/_\d+x\d+/, "_1280")] : [],
  };
}

export async function fetchEmbedThumbnail(urls: string[]): Promise<Buffer | null> {
  for (const url of urls) {
    if (!/^https:\/\/(i\.ytimg\.com|i\.vimeocdn\.com)\//.test(url)) continue;
    const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(10_000) }).catch(() => null);
    if (res?.ok) return Buffer.from(await res.arrayBuffer());
  }
  return null;
}

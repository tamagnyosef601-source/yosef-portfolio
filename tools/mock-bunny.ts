/**
 * A stand-in for Bunny Stream, for testing on your own computer. Never used in production.
 * It checks upload passes exactly like Bunny, accepts resumable (TUS) uploads, and makes a
 * real HLS stream with ffmpeg. Start it with: npm run mock:bunny
 */
import { spawn } from "node:child_process";
import { createHash, createHmac, randomUUID } from "node:crypto";
import { createWriteStream, existsSync, mkdirSync, rmSync, statSync, createReadStream } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { extname, join, normalize } from "node:path";

const PORT = Number(process.env.MOCK_BUNNY_PORT ?? 4100);
const KEY = process.env.BUNNY_API_KEY ?? "local-test-key";
const READ_KEY = process.env.BUNNY_READONLY_API_KEY ?? "local-readonly-key";
const LIBRARY = process.env.BUNNY_LIBRARY_ID ?? "4242";
const WEBHOOK = process.env.MOCK_WEBHOOK_URL;
const ROOT = join(process.cwd(), ".mock-bunny");
rmSync(ROOT, { recursive: true, force: true });
mkdirSync(ROOT, { recursive: true });

type Video = { guid: string; title: string; status: number; encodeProgress: number; length: number; width: number; height: number; rotation: number | null; thumbnailFileName: string; size: number; sent: number };
const videos = new Map<string, Video>();
/** Test controls: slow the upload down, cut connections, or pause preparing. */
const test = { bytesPerSecond: 0, patches: 0, bytesReceived: 0, holdEncoding: false };
const sockets = new Set<ServerResponse>();

const json = (res: ServerResponse, code: number, body: unknown) => { res.writeHead(code, { "Content-Type": "application/json" }); res.end(JSON.stringify(body)); };
const readBody = async (req: IncomingMessage) => { const c: Buffer[] = []; for await (const x of req) c.push(x as Buffer); return Buffer.concat(c).toString(); };
const run = (cmd: string, args: string[]) => new Promise<string>((ok, no) => {
  const p = spawn(cmd, args); let out = ""; let err = "";
  p.stdout.on("data", (d) => (out += d)); p.stderr.on("data", (d) => (err += d));
  p.on("close", (c) => (c === 0 ? ok(out) : no(new Error(err.slice(-500)))));
});

async function encode(v: Video) {
  const dir = join(ROOT, v.guid);
  const src = join(dir, "source");
  try {
    v.status = 3; v.encodeProgress = 10;
    const probe = JSON.parse(await run("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height:stream_side_data=rotation:format=duration", "-of", "json", src]));
    v.width = probe.streams[0].width; v.height = probe.streams[0].height; v.length = Math.round(Number(probe.format.duration));
    v.rotation = probe.streams[0].side_data_list?.find((s: { rotation?: number }) => s.rotation !== undefined)?.rotation ?? 0;
    while (test.holdEncoding) await new Promise((r) => setTimeout(r, 100));
    v.encodeProgress = 50;
    await run("ffmpeg", ["-v", "error", "-y", "-i", src, "-vf", "scale=-2:'min(720,ih)'", "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", "-g", "30", "-c:a", "aac", "-f", "hls", "-hls_time", "2", "-hls_playlist_type", "vod", join(dir, "playlist.m3u8")]);
    await run("ffmpeg", ["-v", "error", "-y", "-ss", String(Math.min(1, v.length / 3)), "-i", src, "-frames:v", "1", join(dir, "thumbnail.jpg")]);
    v.status = 4; v.encodeProgress = 100;
  } catch (e) {
    console.error("encode failed", e); v.status = 5;
  }
  if (WEBHOOK) {
    const body = JSON.stringify({ VideoLibraryId: Number(LIBRARY), VideoGuid: v.guid, Status: v.status === 4 ? 3 : 5 });
    await fetch(WEBHOOK, { method: "POST", body, headers: { "X-BunnyStream-Signature": createHmac("sha256", READ_KEY).update(body).digest("hex") } }).catch(() => {});
  }
}

function passOk(req: IncomingMessage): Video | null {
  const h = (n: string) => String(req.headers[n] ?? "");
  const [sig, exp, guid, lib] = [h("authorizationsignature"), h("authorizationexpire"), h("videoid"), h("libraryid")];
  if (lib !== LIBRARY || Number(exp) < Date.now() / 1000) return null;
  if (sig !== createHash("sha256").update(`${lib}${KEY}${exp}${guid}`).digest("hex")) return null;
  return videos.get(guid) ?? null;
}

const TYPES: Record<string, string> = { ".m3u8": "application/vnd.apple.mpegurl", ".ts": "video/mp2t", ".jpg": "image/jpeg" };

createServer(async (req, res) => {
  const url = new URL(req.url!, `http://localhost:${PORT}`);
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "*, AuthorizationSignature, AuthorizationExpire, VideoId, LibraryId, Tus-Resumable, Upload-Length, Upload-Offset, Upload-Metadata, Content-Type");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, HEAD, PATCH, DELETE, OPTIONS");
  res.setHeader("Access-Control-Expose-Headers", "Location, Upload-Offset, Upload-Length, Tus-Resumable");
  if (req.method === "OPTIONS") { res.writeHead(204); return res.end(); }

  if (url.pathname === "/test") {
    if (req.method === "POST") Object.assign(test, JSON.parse(await readBody(req)));
    return json(res, 200, { ...test, videos: [...videos.values()] });
  }
  if (url.pathname === "/test/cut") { for (const s of sockets) s.destroy(); return json(res, 200, { cut: sockets.size }); }

  // Delivery
  if (url.pathname.startsWith("/cdn/")) {
    const file = join(ROOT, normalize(url.pathname.slice(5)).replace(/^(\.\.[/\\])+/, ""));
    if (!existsSync(file) || !statSync(file).isFile() || file.endsWith("source")) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { "Content-Type": TYPES[extname(file)] ?? "application/octet-stream", "Content-Length": statSync(file).size });
    return createReadStream(file).pipe(res);
  }

  // Resumable upload
  if (url.pathname === "/tusupload" || url.pathname.startsWith("/tusupload/")) {
    res.setHeader("Tus-Resumable", "1.0.0");
    const v = passOk(req);
    if (!v) { res.writeHead(401); return res.end("Invalid signature"); }
    if (req.method === "POST") {
      v.size = Number(req.headers["upload-length"]); v.sent = 0;
      mkdirSync(join(ROOT, v.guid), { recursive: true });
      res.writeHead(201, { Location: `http://localhost:${PORT}/tusupload/${v.guid}` }); return res.end();
    }
    if (req.method === "HEAD") { res.writeHead(200, { "Upload-Offset": v.sent, "Upload-Length": v.size, "Cache-Control": "no-store" }); return res.end(); }
    if (req.method === "PATCH") {
      if (Number(req.headers["upload-offset"]) !== v.sent) { res.writeHead(409); return res.end(); }
      test.patches++; sockets.add(res);
      const out = createWriteStream(join(ROOT, v.guid, "source"), { flags: "a" });
      try {
        for await (const chunk of req) {
          const b = chunk as Buffer;
          await new Promise<void>((ok, no) => out.write(b, (e) => (e ? no(e) : ok())));
          v.sent += b.length; test.bytesReceived += b.length;
          if (test.bytesPerSecond) await new Promise((r) => setTimeout(r, (b.length / test.bytesPerSecond) * 1000));
        }
      } catch { /* connection cut: what arrived is kept, like Bunny */ }
      await new Promise((r) => out.end(r)); sockets.delete(res);
      if (res.destroyed) return;
      res.writeHead(204, { "Upload-Offset": v.sent }); res.end();
      if (v.sent === v.size) { v.status = 1; void encode(v); }
      return;
    }
  }

  // Management
  const m = url.pathname.match(/^\/library\/(\w+)\/videos(?:\/([\w-]+))?$/);
  if (m) {
    if (req.headers.accesskey !== KEY || m[1] !== LIBRARY) return json(res, 401, { message: "Unauthorized" });
    if (req.method === "POST" && !m[2]) {
      const guid = randomUUID();
      videos.set(guid, { guid, title: JSON.parse(await readBody(req)).title, status: 0, encodeProgress: 0, length: 0, width: 0, height: 0, rotation: null, thumbnailFileName: "thumbnail.jpg", size: 0, sent: 0 });
      return json(res, 200, videos.get(guid));
    }
    const v = m[2] ? videos.get(m[2]) : undefined;
    if (!v) return json(res, 404, { message: "Not found" });
    if (req.method === "GET") return json(res, 200, v);
    if (req.method === "DELETE") { videos.delete(v.guid); rmSync(join(ROOT, v.guid), { recursive: true, force: true }); return json(res, 200, { success: true }); }
  }
  json(res, 404, { message: "Not found" });
}).listen(PORT, () => console.log(`Mock Bunny on http://localhost:${PORT}`));

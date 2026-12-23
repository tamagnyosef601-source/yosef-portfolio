/**
 * Reads size, rotation and length straight from an MP4 or MOV file's header.
 * Used when the browser cannot play the file (iPhone HEVC in some browsers, ProRes),
 * so the shape is still right. Only a few kilobytes are read, even for a 4 GB file.
 */
export type VideoInfo = { width: number; height: number; duration: number };

type Box = { type: string; start: number; end: number };

async function bytes(file: Blob, start: number, length: number): Promise<DataView> {
  return new DataView(await file.slice(start, start + length).arrayBuffer());
}
const name = (v: DataView, at: number) =>
  String.fromCharCode(v.getUint8(at), v.getUint8(at + 1), v.getUint8(at + 2), v.getUint8(at + 3));

async function topLevelMoov(file: Blob): Promise<Box | null> {
  let at = 0;
  for (let i = 0; i < 10_000 && at + 8 <= file.size; i++) {
    const v = await bytes(file, at, 16);
    let size = v.getUint32(0);
    let head = 8;
    if (size === 1 && v.byteLength >= 16) { size = Number(v.getBigUint64(8)); head = 16; }
    if (size === 0) size = file.size - at;
    if (size < head) return null;
    if (name(v, 4) === "moov") return { type: "moov", start: at + head, end: at + size };
    at += size;
  }
  return null;
}

function children(v: DataView, start: number, end: number): Box[] {
  const out: Box[] = [];
  let at = start;
  while (at + 8 <= end) {
    let size = v.getUint32(at);
    let head = 8;
    if (size === 1 && at + 16 <= end) { size = Number(v.getBigUint64(at + 8)); head = 16; }
    if (size === 0) size = end - at;
    if (size < head || at + size > end) break;
    out.push({ type: name(v, at + 4), start: at + head, end: at + size });
    at += size;
  }
  return out;
}

export async function readMp4Info(file: Blob): Promise<VideoInfo | null> {
  const moov = await topLevelMoov(file);
  if (!moov || moov.end - moov.start > 64 * 1024 * 1024) return null;
  const v = await bytes(file, moov.start, moov.end - moov.start);
  const boxes = children(v, 0, v.byteLength);

  let duration = 0;
  const mvhd = boxes.find((b) => b.type === "mvhd");
  if (mvhd) {
    const long = v.getUint8(mvhd.start) === 1;
    const scale = v.getUint32(mvhd.start + (long ? 20 : 12));
    const ticks = long ? Number(v.getBigUint64(mvhd.start + 24)) : v.getUint32(mvhd.start + 16);
    if (scale) duration = ticks / scale;
  }

  let best: VideoInfo | null = null;
  for (const trak of boxes.filter((b) => b.type === "trak")) {
    const inner = children(v, trak.start, trak.end);
    const tkhd = inner.find((b) => b.type === "tkhd");
    const mdia = inner.find((b) => b.type === "mdia");
    const hdlr = mdia && children(v, mdia.start, mdia.end).find((b) => b.type === "hdlr");
    if (!tkhd || !hdlr || name(v, hdlr.start + 8) !== "vide") continue;
    const matrix = tkhd.start + (v.getUint8(tkhd.start) === 1 ? 52 : 40);
    const a = v.getInt32(matrix) / 65536;
    const b = v.getInt32(matrix + 4) / 65536;
    const w = v.getUint32(matrix + 36) / 65536;
    const h = v.getUint32(matrix + 40) / 65536;
    if (!w || !h) continue;
    const sideways = Math.abs(b) > Math.abs(a); // 90 or 270 degrees: phone held upright
    const info = { width: Math.round(sideways ? h : w), height: Math.round(sideways ? w : h), duration };
    if (!best || info.width * info.height > best.width * best.height) best = info;
  }
  return best;
}

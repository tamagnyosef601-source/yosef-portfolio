import { readMp4Info, type VideoInfo } from "./mp4";

export const ACCEPT = "video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm,.m4v";
const EXTENSIONS = /\.(mp4|m4v|mov|webm)$/i;

export function fileProblem(file: File): string | null {
  if (!EXTENSIONS.test(file.name)) return "Use an MP4, MOV or WEBM file.";
  if (file.size < 1000) return "This file is empty.";
  return null;
}

function waitFor(el: HTMLVideoElement, event: string, ms: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const done = (fn: () => void) => () => {
      clearTimeout(timer);
      el.removeEventListener(event, ok);
      el.removeEventListener("error", bad);
      fn();
    };
    const ok = done(resolve);
    const bad = done(() => reject(new Error("unreadable")));
    const timer = setTimeout(bad, ms);
    el.addEventListener(event, ok);
    el.addEventListener("error", bad);
  });
}

/** Moves to a moment and copies that frame at full size. */
export async function grabFrame(video: HTMLVideoElement, time?: number): Promise<Blob> {
  if (time !== undefined && Math.abs(video.currentTime - time) > 0.01) {
    const seeked = waitFor(video, "seeked", 15_000);
    video.currentTime = time;
    await seeked;
  }
  if (video.readyState < 2) await waitFor(video, "loadeddata", 15_000);
  const scale = Math.min(1, 1920 / Math.max(video.videoWidth, video.videoHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(video.videoWidth * scale);
  canvas.height = Math.round(video.videoHeight * scale);
  canvas.getContext("2d")!.drawImage(video, 0, 0, canvas.width, canvas.height);
  return canvasToJpeg(canvas);
}

export function canvasToJpeg(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("The frame could not be copied."))), "image/jpeg", 0.9));
}

/** Size, length and a first thumbnail, read on the device before anything is sent. */
export async function probe(file: File): Promise<{ info: VideoInfo | null; frame: Blob | null }> {
  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  let info: VideoInfo | null = null;
  let frame: Blob | null = null;
  try {
    const ready = waitFor(video, "loadedmetadata", 12_000);
    video.src = url;
    await ready;
    // Browsers already turn rotated phone videos the right way up here.
    if (video.videoWidth && video.videoHeight) {
      info = {
        width: video.videoWidth,
        height: video.videoHeight,
        duration: Number.isFinite(video.duration) ? video.duration : 0,
      };
      frame = await grabFrame(video, Math.min(1, info.duration * 0.25)).catch(() => null);
    }
  } catch {
    // Falls through to reading the file header.
  } finally {
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(url);
  }
  if (!info && !/\.webm$/i.test(file.name)) info = await readMp4Info(file).catch(() => null);
  return { info, frame };
}

/** Shape maths, shared by the site, the admin and the tests. */

export type Shape = "vertical" | "square" | "horizontal";

export function shapeOf(aspect: number): Shape {
  if (aspect > 1.05) return "horizontal";
  if (aspect < 0.95) return "vertical";
  return "square";
}

export const COMMON_RATIOS = [
  { label: "9:16", w: 9, h: 16 },
  { label: "4:5", w: 4, h: 5 },
  { label: "1:1", w: 1, h: 1 },
  { label: "16:9", w: 16, h: 9 },
] as const;

/** "9:16" for 1080x1920, "2.39:1" for anything unusual. */
export function ratioLabel(aspect: number): string {
  const close = COMMON_RATIOS.find((r) => Math.abs(r.w / r.h / aspect - 1) < 0.01);
  if (close) return close.label;
  return aspect >= 1 ? `${trim(aspect)}:1` : `1:${trim(1 / aspect)}`;
}
const trim = (n: number) => String(Math.round(n * 100) / 100);

/** Within 1.5%, the difference is a pixel of rounding. Beyond that the picture would be cut. */
export const sameShape = (a: number, b: number) => Math.abs(a / b - 1) <= 0.015;

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1e6) return `${Math.max(1, Math.round(bytes / 1e3))} KB`;
  if (bytes < 1e9) return `${Math.round(bytes / 1e6)} MB`;
  return `${(bytes / 1e9).toFixed(2)} GB`;
}

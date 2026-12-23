import widths from "./archivo-widths.json";

/**
 * Fits each headline line to the same measure. Short lines get wide letters,
 * long lines get narrow letters: one typeface showing tall, square and wide.
 * Letter widths were measured from the font file, so the server gets it right
 * and the browser never has to resize anything.
 */
const stops = widths.stops;
const glyphs = widths.glyphs as Record<string, number[]>;
const CEILING = 0.24; // no line taller than about a quarter of the measure

/** Wide letters can sit closer together. Narrow ones need their space. */
const trackingAt = (stretch: number) => -0.035 * ((stretch - stops[0]!) / (stops[stops.length - 1]! - stops[0]!));

function lineWidth(line: string, stretch: number): number {
  let i = stops.findIndex((s) => s >= stretch);
  if (i <= 0) i = 1;
  const a = stops[i - 1]!;
  const b = stops[i]!;
  const t = (stretch - a) / (b - a);
  const tracking = trackingAt(stretch);
  let sum = 0;
  for (const ch of line) {
    const g = glyphs[ch] ?? glyphs["n"]!;
    sum += g[i - 1]! + (g[i]! - g[i - 1]!) * t + tracking;
  }
  return sum - tracking;
}

export type FittedLine = { text: string; stretch: number; size: number; tracking: number };

/** size is a share of the measure: 0.1 means 10% of the headline block's width. */
export function fitHeadline(text: string): FittedLine[] {
  const lines = text.split(/\r?\n/).map((l) => l.trim().replace(/\s+/g, " ")).filter(Boolean).slice(0, 6);
  if (!lines.length) return [];
  const min = stops[0]!;
  const max = stops[stops.length - 1]!;
  const mean = Math.exp(lines.reduce((s, l) => s + Math.log(1 / lineWidth(l, 100)), 0) / lines.length);
  return lines.map((line) => {
    let lo = min;
    let hi = max;
    const goal = 1 / mean;
    if (lineWidth(line, min) >= goal) hi = min;
    else if (lineWidth(line, max) <= goal) lo = max;
    else for (let i = 0; i < 24; i++) {
      const mid = (lo + hi) / 2;
      if (lineWidth(line, mid) < goal) lo = mid; else hi = mid;
    }
    const stretch = Math.round(((lo + hi) / 2) * 10) / 10;
    // 0.5% spare so rounding can never push the last letter onto a new line.
    const size = Math.min(CEILING, 0.995 / lineWidth(line, stretch));
    return { text: line, stretch, size: Math.round(size * 1e5) / 1e5, tracking: Math.round(trackingAt(stretch) * 1e4) / 1e4 };
  });
}

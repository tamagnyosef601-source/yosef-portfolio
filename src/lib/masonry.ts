/**
 * Masonry that keeps true shapes, reserves its space before anything loads,
 * and keeps order (featured first, left to right).
 *
 * A card's top edge is: (sum of 1/aspect above it) * column width + (cards above it) * (caption + gap).
 * Both numbers are known on the server, so CSS calc() does the rest at any screen width.
 */
export type Placement = { col: number; ratio: number; count: number };
export type Layout = { items: Placement[]; ratio: number; count: number };

/** Caption + gap, as a share of the column width. Only used to pick the shortest column. */
const CAPTION_SHARE = 0.24;

export function placeMasonry(aspects: number[], columns: number): Layout {
  const cols = Array.from({ length: columns }, () => ({ ratio: 0, count: 0 }));
  const height = (c: { ratio: number; count: number }) => c.ratio + c.count * CAPTION_SHARE;
  const items = aspects.map((aspect) => {
    let col = 0;
    for (let i = 1; i < columns; i++) if (height(cols[i]!) < height(cols[col]!) - 0.001) col = i;
    const target = cols[col]!;
    const placed = { col, ratio: target.ratio, count: target.count };
    target.ratio += 1 / aspect;
    target.count += 1;
    return placed;
  });
  const tallest = cols.reduce((a, b) => (height(b) > height(a) ? b : a), cols[0]!);
  return { items, ratio: tallest.ratio, count: tallest.count };
}

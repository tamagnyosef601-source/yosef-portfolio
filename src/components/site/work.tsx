"use client";
import { useDeferredValue, useEffect, useMemo, useState, type CSSProperties } from "react";
import type { PublicVideo } from "@/lib/videos";
import type { Shape } from "@/lib/aspect";
import { placeMasonry } from "@/lib/masonry";
import { Close, Frame, Search } from "../icons";
import { VideoCard } from "./video-card";

const SHAPES: { value: Shape; label: string }[] = [
  { value: "vertical", label: "Vertical" },
  { value: "horizontal", label: "Horizontal" },
  { value: "square", label: "Square" },
];

type Props = {
  videos: PublicVideo[];
  categories: { name: string; slug: string }[];
  text: { heading: string; search: string; empty: string; noMatches: string };
};

export function Work({ videos, categories, text }: Props) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [shape, setShape] = useState<Shape | "">("");
  const search = useDeferredValue(query);

  // Filters live in the address, so a filtered view can be shared and the back button keeps it.
  useEffect(() => {
    const p = new URLSearchParams(location.search);
    setQuery(p.get("q") ?? "");
    setCategory(p.get("category") ?? "");
    setShape((SHAPES.find((s) => s.value === p.get("shape"))?.value ?? ""));
  }, []);
  const update = (next: { q?: string; category?: string; shape?: Shape | "" }) => {
    const p = new URLSearchParams(location.search);
    for (const [k, v] of Object.entries(next)) if (v) p.set(k, v); else p.delete(k);
    history.replaceState(null, "", `${location.pathname}${p.size ? `?${p}` : ""}${location.hash}`);
    if (next.q !== undefined) setQuery(next.q);
    if (next.category !== undefined) setCategory(next.category);
    if (next.shape !== undefined) setShape(next.shape);
  };

  const shown = useMemo(() => {
    const words = search.toLowerCase().split(/\s+/).filter(Boolean);
    return videos.filter((v) => {
      if (category && !v.categories.includes(category)) return false;
      if (shape && v.shape !== shape) return false;
      const text = [v.title, v.description, ...v.categoryNames, ...v.tags].join(" ").toLowerCase();
      return words.every((w) => text.includes(w));
    });
  }, [videos, search, category, shape]);

  // Only offer filters that lead somewhere.
  const usedCategories = categories.filter((c) => videos.some((v) => v.categories.includes(c.slug)));
  const usedShapes = SHAPES.filter((s) => videos.some((v) => v.shape === s.value));
  const filtering = Boolean(query || category || shape);

  return (
    <>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between sm:gap-10">
        <h2 id="work-title" className="text-3xl sm:text-5xl">{text.heading}</h2>
        {videos.length > 0 && (
          <div className="flex items-center gap-2">
            {usedShapes.length > 1 && (
              <div role="group" aria-label="Shape" className="flex gap-1">
                {usedShapes.map((s) => (
                  <button key={s.value} type="button" className="chip w-11 justify-center px-0" aria-pressed={shape === s.value}
                    aria-label={s.label} title={s.label} onClick={() => update({ shape: shape === s.value ? "" : s.value })}>
                    <Frame shape={s.value} />
                  </button>
                ))}
              </div>
            )}
            <div className="relative min-w-0 flex-1 sm:w-64">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-soft" />
              <input type="search" value={query} onChange={(e) => update({ q: e.target.value })} aria-label={text.search}
                placeholder={text.search} className="input rounded-full pl-10 pr-3 [&::-webkit-search-cancel-button]:hidden" />
              {query && (
                <button type="button" aria-label="Clear search" onClick={() => update({ q: "" })}
                  className="absolute right-0 top-0 grid size-11 place-items-center rounded-full"><Close width={16} height={16} /></button>
              )}
            </div>
          </div>
        )}
      </div>
      {videos.length === 0 ? (
        <p className="mt-6 max-w-[50ch] text-lg text-soft">{text.empty}</p>
      ) : (
        <>
          {usedCategories.length > 1 && (
            <div role="group" aria-label="Category" className="no-scrollbar -mx-4 mt-4 flex gap-2 overflow-x-auto px-4 py-1 sm:mx-0 sm:mt-6 sm:flex-wrap sm:px-0">
              <button type="button" className="chip" aria-pressed={!category} onClick={() => update({ category: "" })}>All</button>
              {usedCategories.map((c) => (
                <button key={c.slug} type="button" className="chip" aria-pressed={category === c.slug}
                  onClick={() => update({ category: category === c.slug ? "" : c.slug })}>{c.name}</button>
              ))}
            </div>
          )}
          <div className="h-6 sm:h-8" />
          <p className="sr-only" role="status">{filtering ? `${shown.length} of ${videos.length} videos` : ""}</p>
          {shown.length ? <Masonry videos={shown} /> : (
            <div className="py-10">
              <p className="text-lg text-soft">{text.noMatches}</p>
              <button type="button" className="btn mt-5" onClick={() => update({ q: "", category: "", shape: "" })}>Clear filters</button>
            </div>
          )}
        </>
      )}
    </>
  );
}

function Masonry({ videos }: { videos: PublicVideo[] }) {
  const layouts = useMemo(() => {
    const aspects = videos.map((v) => v.aspect);
    return ([2, 3, 4] as const).map((n) => ({ n, ...placeMasonry(aspects, n) }));
  }, [videos]);
  const box = Object.fromEntries(layouts.flatMap((l) => [[`--hr${l.n}`, l.ratio.toFixed(5)], [`--hk${l.n}`, l.count]]));
  return (
    <div className="masonry-frame">
      <ul className="masonry" style={box as CSSProperties}>
        {videos.map((v, i) => {
          const spot = Object.fromEntries(layouts.flatMap((l) => {
            const p = l.items[i]!;
            return [[`--c${l.n}`, p.col], [`--r${l.n}`, p.ratio.toFixed(5)], [`--k${l.n}`, p.count]];
          }));
          return <li key={v.id} style={spot as CSSProperties}><VideoCard video={v} eager={i < 4} /></li>;
        })}
      </ul>
    </div>
  );
}

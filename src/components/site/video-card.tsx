"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { PublicVideo } from "@/lib/videos";
import { formatDuration } from "@/lib/aspect";
import { attachStream } from "@/lib/client/play";
import { Play } from "../icons";

export function VideoCard({ video, eager }: { video: PublicVideo; eager?: boolean }) {
  const [preview, setPreview] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const start = (e: React.PointerEvent) => {
    if (e.pointerType !== "mouse" || video.source.kind !== "hls") return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    timer.current = setTimeout(() => setPreview(true), 180); // skip videos the mouse only passes over
  };
  const stop = () => {
    clearTimeout(timer.current);
    setPreview(false);
  };

  return (
    <Link href={`/work/${video.slug}`} prefetch={false} className="group block" onPointerEnter={start} onPointerLeave={stop}>
      <div className="relative overflow-hidden" style={{ aspectRatio: video.aspect, background: video.picture?.color ?? "var(--raised)" }} data-frame>
        {video.picture && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={video.picture.src} srcSet={video.picture.srcSet} alt="" width={video.picture.width} height={video.picture.height}
            sizes="(min-width: 1400px) 25vw, (min-width: 800px) 33vw, 50vw"
            loading={eager ? "eager" : "lazy"} fetchPriority={eager ? "high" : "auto"} decoding="async"
            className="absolute inset-0 size-full object-cover" />
        )}
        {preview && video.source.kind === "hls" && <Preview url={video.source.url} />}
      </div>
      <div className="mt-2.5 leading-snug">
        <h3 className="line-clamp-2 text-base font-semibold leading-snug tracking-normal underline-offset-4 [font-stretch:100%] group-hover:underline sm:line-clamp-1" title={video.title}>{video.title}</h3>
        <p className="flex items-center justify-between gap-2 text-sm text-soft">
          {video.categoryNames[0] && <span className="truncate">{video.categoryNames[0]}</span>}
          {video.duration ? <span className="flex flex-none items-center gap-0.5 tabular-nums"><Play width={13} height={13} />{formatDuration(video.duration)}</span> : null}
        </p>
      </div>
    </Link>
  );
}

/** Silent preview with an editor's playhead crossing the frame. */
function Preview({ url }: { url: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const head = useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const video = ref.current!;
    let detach = () => {};
    let gone = false;
    let raf = 0;
    void attachStream(video, url, { quality: "lowest" }).then((d) => {
      if (gone) return d();
      detach = d;
      video.play().catch(() => {});
    });
    const tick = () => {
      if (head.current && video.duration) head.current.style.left = `${(video.currentTime / video.duration) * 100}%`;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => { gone = true; cancelAnimationFrame(raf); detach(); };
  }, [url]);

  return (
    <div className={`absolute inset-0 transition-opacity duration-200 ${playing ? "opacity-100" : "opacity-0"}`} aria-hidden="true">
      <video ref={ref} muted loop playsInline tabIndex={-1} onPlaying={() => setPlaying(true)} className="size-full object-cover" />
      <div ref={head} className="playhead" />
    </div>
  );
}

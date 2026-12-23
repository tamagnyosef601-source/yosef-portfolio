"use client";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { Source } from "@/lib/videos";
import type { Picture } from "@/lib/images";
import { attachStream } from "@/lib/client/play";
import { Play } from "../icons";

type Props = { source: Source; aspect: number; title: string; picture: Picture | null };

export function Player({ source, aspect, title, picture }: Props) {
  const [started, setStarted] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = ref.current;
    if (!started || source.kind !== "hls" || !video) return;
    let detach = () => {};
    let gone = false;
    void attachStream(video, source.url, { onError: setError }).then((d) => {
      if (gone) return d();
      detach = d;
      video.play().catch(() => {}); // blocked autoplay: the controls are there
      video.focus();
    });
    return () => { gone = true; detach(); };
  }, [started, attempt, source]);

  return (
    <div className="player" style={{ "--aspect": aspect } as CSSProperties} data-player>
      {!started && (
        <button type="button" onClick={() => setStarted(true)} aria-label={`Play ${title}`} className="group" style={{ background: picture?.color ?? "#000" }}>
          {picture && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={picture.src} srcSet={picture.srcSet} sizes="(min-width: 900px) 70vw, 100vw" alt="" fetchPriority="high"
              className="absolute inset-0 size-full object-cover" />
          )}
          <span className="absolute left-1/2 top-1/2 grid size-20 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-accent text-on-accent transition-transform group-hover:scale-105">
            <Play width={36} height={36} />
          </span>
        </button>
      )}
      {started && source.kind === "hls" && (
        <video ref={ref} controls playsInline poster={picture?.src} aria-label={title} className="object-contain" />
      )}
      {started && source.kind !== "hls" && (
        <iframe title={title} src={embedUrl(source)} allow="autoplay; fullscreen; picture-in-picture; encrypted-media" allowFullScreen className="border-0" />
      )}
      {error && (
        <div role="alert" className="grid place-content-center gap-4 bg-black p-6 text-center text-white">
          <p>{error}</p>
          <button type="button" className="btn btn-main justify-self-center" onClick={() => { setError(""); setAttempt((n) => n + 1); }}>Try again</button>
        </div>
      )}
    </div>
  );
}

function embedUrl(source: Extract<Source, { id: string }>): string {
  if (source.kind === "youtube") return `https://www.youtube-nocookie.com/embed/${source.id}?autoplay=1&rel=0&playsinline=1`;
  const [id, secret] = source.id.split(":");
  return `https://player.vimeo.com/video/${id}?autoplay=1&dnt=1${secret ? `&h=${secret}` : ""}`;
}

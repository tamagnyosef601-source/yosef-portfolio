"use client";
import { useEffect, useRef, useState } from "react";
import { Close, Pause, Play } from "../icons";
import { Headline } from "./headline";

export type HeroProps = {
  headline: string; intro: string; availability: string;
  workButton: string; hireButton: string; hireHref: string;
  reelLabel: string; video: string; poster: string;
  stats: { value: string; label: string }[];
};

/** The first screen: your footage fills it, and it stays dark in both themes. */
export function Hero(p: HeroProps) {
  const loop = useRef<HTMLVideoElement>(null);
  const reel = useRef<HTMLDialogElement>(null);
  const reelVideo = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const stats = p.stats.filter((s) => s.value.trim() && s.label.trim());

  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    loop.current?.play().catch(() => {}); // the still picture stays if the phone refuses
  }, []);

  const openReel = () => {
    loop.current?.pause();
    reel.current?.showModal();
    reelVideo.current?.play().catch(() => {});
  };
  const closed = () => {
    reelVideo.current?.pause();
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) loop.current?.play().catch(() => {});
  };

  return (
    <section className="hero on-film" data-hero aria-label="Introduction">
      <video ref={loop} className="hero-film" src={p.video} poster={p.poster} muted loop playsInline preload="metadata"
        aria-hidden="true" tabIndex={-1} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} />
      <div className="hero-shade" />
      <div className="shell hero-body">
        <div className="hero-copy">
          {p.availability && <p className="mb-5 flex items-center gap-2.5 font-semibold"><span className="size-2.5 rounded-full bg-accent" />{p.availability}</p>}
          <Headline text={p.headline} />
          {p.intro && <p className="mt-6 max-w-[42ch] text-lg leading-normal sm:text-xl sm:leading-normal">{p.intro}</p>}
          <div className="mt-7 flex flex-wrap gap-3">
            <a href="#work" className="btn btn-main min-h-13 px-5 sm:px-7">{p.workButton}</a>
            <a href={p.hireHref} className="btn hidden min-h-13 px-7 min-[900px]:inline-flex">{p.hireButton}</a>
            <button type="button" onClick={openReel} className="btn min-h-13 gap-1.5 px-4 min-[900px]:hidden"><Play />{p.reelLabel}</button>
          </div>
        </div>
        <div className="hero-reel">
          <button type="button" onClick={openReel} className="group hidden min-[900px]:flex items-center gap-4 rounded-full pr-3 text-left font-semibold">
            <span className="grid size-16 place-items-center rounded-full bg-white text-black transition-transform group-hover:scale-105"><Play width={28} height={28} /></span>
            {p.reelLabel}
          </button>
          <button type="button" className="btn btn-icon border-white/50" aria-label={playing ? "Pause background video" : "Play background video"}
            onClick={() => (playing ? loop.current?.pause() : loop.current?.play())}>{playing ? <Pause width={18} height={18} /> : <Play width={18} height={18} />}</button>
        </div>
      </div>
      {stats.length > 0 && (
        <dl className="shell hero-stats">
          {stats.map((s) => <div key={s.label} className="flex flex-col-reverse"><dt className="text-white/75">{s.label}</dt><dd className="text-3xl font-extrabold leading-none tracking-tight [font-stretch:118%] sm:text-4xl">{s.value}</dd></div>)}
        </dl>
      )}
      <dialog ref={reel} onClose={closed} aria-label={p.reelLabel} className="reel" onClick={(e) => e.target === e.currentTarget && reel.current?.close()}>
        <video ref={reelVideo} src={p.video} poster={p.poster} controls playsInline preload="none" />
        <button type="button" className="btn btn-icon reel-close" aria-label="Close" onClick={() => reel.current?.close()}><Close /></button>
      </dialog>
    </section>
  );
}

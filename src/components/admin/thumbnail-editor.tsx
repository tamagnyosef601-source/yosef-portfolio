"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type { AdminVideo } from "@/lib/admin-videos";
import { formatDuration, sameShape } from "@/lib/aspect";
import { attachStream } from "@/lib/client/play";
import { canvasToJpeg, grabFrame } from "@/lib/client/probe";
import { resetThumbnail } from "@/app/admin/actions/videos";
import { useUi } from "./ui";
import { sendImage, useUploads } from "./uploads";

type Mode = "view" | "frame" | "crop";

export function ThumbnailEditor({ video: v }: { video: AdminVideo }) {
  const [mode, setMode] = useState<Mode>("view");
  const [crop, setCrop] = useState<ImageBitmap | null>(null);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const { toast } = useUi();
  const { localFile } = useUploads();
  const router = useRouter();
  const aspect = v.file?.aspect ?? null;
  const local = localFile(v.file?.id);
  const canPick = Boolean(aspect && (local || v.file?.source?.kind === "hls"));
  const mismatch = Boolean(v.picture && aspect && !sameShape(v.picture.width / v.picture.height, aspect));

  const save = useCallback(async (blob: Blob, use: "frame" | "custom") => {
    setBusy(true);
    try {
      await sendImage(blob, { video: v.id, use });
      toast("Thumbnail saved.");
      setMode("view");
      setCrop(null);
      router.refresh();
    } catch (e) {
      toast(e instanceof Error ? e.message : "The thumbnail could not be saved. Try again.", true);
    } finally {
      setBusy(false);
    }
  }, [router, toast, v.id]);

  const open = async (source: Blob) => {
    if (!aspect) return toast("Set the video's shape first.", true);
    let image: ImageBitmap;
    try {
      image = await createImageBitmap(source, { imageOrientation: "from-image" });
    } catch {
      return toast("This picture could not be opened. Use JPG, PNG or WEBP.", true);
    }
    if (sameShape(image.width / image.height, aspect)) return save(await draw(image, 0, 0, image.width, image.height), "custom");
    setCrop(image);
    setMode("crop");
  };

  return (
    <section className="panel" aria-labelledby="thumb-title">
      <h2 id="thumb-title" className="mb-4 text-xl">Thumbnail</h2>
      {mode === "view" && (
        <>
          {v.picture ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={v.picture.src} alt="Current thumbnail" width={v.picture.width} height={v.picture.height} className="mx-auto h-auto max-h-72 w-auto" />
          ) : <p className="text-soft">{v.file?.state === "ready" ? "No thumbnail yet. Pick a frame or upload an image." : "One is made automatically when the video is ready. You can also upload your own now."}</p>}
          {mismatch && (
            <div className="mt-4 rounded-xl border-[1.5px] border-bad p-3" role="status">
              <p>This picture is not the same shape as the video, so its edges are cut off on your site.</p>
              <button type="button" className="btn btn-small mt-2" onClick={async () => {
                const res = await fetch(v.picture!.srcSet.split(", ").at(-1)!.split(" ")[0]!).catch(() => null);
                if (!res?.ok) return toast("The picture could not be loaded. Try again.", true);
                await open(await res.blob());
              }}>Crop to fit</button>
            </div>
          )}
          <div className="mt-5 flex flex-wrap gap-2">
            <button type="button" className="btn" disabled={!canPick || busy} onClick={() => setMode("frame")}>Pick a frame</button>
            <button type="button" className="btn" disabled={busy} onClick={() => input.current?.click()}>Upload image</button>
            {v.thumbnailSource !== "auto" && (
              <button type="button" className="btn" disabled={busy} onClick={async () => {
                setBusy(true);
                const r = await resetThumbnail(v.id).catch(() => null);
                setBusy(false);
                toast(r?.ok ? "Using the automatic thumbnail." : r?.error ?? "The site did not answer. Try again.", !r?.ok);
                router.refresh();
              }}>Use automatic</button>
            )}
            <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" hidden data-testid="thumb-input" onChange={(e) => { const f = e.target.files?.[0]; if (f) void open(f); e.target.value = ""; }} />
          </div>
        </>
      )}
      {mode === "frame" && aspect && <FramePicker file={local} url={v.file?.source?.kind === "hls" ? v.file.source.url : undefined} aspect={aspect} busy={busy}
        onUse={async (b) => {
          // Files with an unusual shape correction need the same crop as any other picture.
          const image = await createImageBitmap(b);
          if (sameShape(image.width / image.height, aspect)) await save(b, "frame");
          else { setCrop(image); setMode("crop"); }
        }} onCancel={() => setMode("view")} />}
      {mode === "crop" && crop && aspect && <Cropper image={crop} aspect={aspect} busy={busy} onUse={(b) => void save(b, "custom")} onCancel={() => { setMode("view"); setCrop(null); }} />}
    </section>
  );
}

function draw(image: ImageBitmap, x: number, y: number, w: number, h: number): Promise<Blob> {
  const scale = Math.min(1, 1920 / Math.max(w, h));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  canvas.getContext("2d")!.drawImage(image, x, y, w, h, 0, 0, canvas.width, canvas.height);
  return canvasToJpeg(canvas);
}

function FramePicker({ file, url, aspect, busy, onUse, onCancel }: {
  file?: File; url?: string; aspect: number; busy: boolean; onUse: (b: Blob) => Promise<void>; onCancel: () => void;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const [length, setLength] = useState(0);
  const [time, setTime] = useState(0);
  const [error, setError] = useState("");
  const { toast } = useUi();
  useEffect(() => {
    const video = ref.current!;
    if (file) {
      const src = URL.createObjectURL(file);
      video.src = src;
      return () => { video.removeAttribute("src"); video.load(); URL.revokeObjectURL(src); };
    }
    if (!url) return;
    let detach = () => {};
    let gone = false;
    void attachStream(video, url, { quality: "highest", onError: setError }).then((d) => { if (gone) d(); else detach = d; });
    return () => { gone = true; detach(); };
  }, [file, url]);
  const seek = (t: number) => { setTime(t); if (ref.current) ref.current.currentTime = t; };
  return (
    <div>
      <div className="relative mx-auto bg-black" style={{ aspectRatio: aspect, width: `min(100%, calc(55svh * ${aspect}))` }}>
        <video ref={ref} muted playsInline preload="auto" crossOrigin="anonymous" className="absolute inset-0 size-full object-contain"
          onLoadedMetadata={(e) => { setLength(e.currentTarget.duration); seek(Math.min(1, e.currentTarget.duration / 4)); }}
          onError={() => file && setError("This browser cannot show this file yet. Pick a frame when Bunny has prepared it.")} />
      </div>
      {error ? <p role="alert" className="field-error mt-3">{error}</p> : (
        <div className="mt-4 grid gap-1">
          <label htmlFor="frame-time" className="flex justify-between font-semibold"><span>Moment</span><span className="tabular-nums">{formatDuration(time)}</span></label>
          <input id="frame-time" type="range" min={0} max={Math.max(0.1, length - 0.05)} step={1 / 30} value={time} disabled={!length} onChange={(e) => seek(Number(e.target.value))} className="h-11 w-full accent-text" />
        </div>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className="btn btn-main" disabled={busy || !length || Boolean(error)} onClick={async () => {
          try { await onUse(await grabFrame(ref.current!, ref.current!.currentTime)); } catch { toast("The frame could not be copied. Move the slider a little and try again.", true); }
        }}>{busy ? "Saving" : "Use this frame"}</button>
        <button type="button" className="btn" onClick={onCancel}>Cancel</button>
      </div>
    </div>
  );
}

/** Fixed window in the video's shape. The picture moves behind it, so the result always fits. */
function Cropper({ image, aspect, busy, onUse, onCancel }: { image: ImageBitmap; aspect: number; busy: boolean; onUse: (b: Blob) => void; onCancel: () => void }) {
  // Largest window of the right shape that fits inside the picture, in picture pixels.
  const fullW = Math.min(image.width, image.height * aspect);
  const [zoom, setZoom] = useState(1);
  const [centre, setCentre] = useState({ x: image.width / 2, y: image.height / 2 });
  const frame = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const w = fullW / zoom;
  const h = w / aspect;
  const x = Math.min(Math.max(centre.x - w / 2, 0), image.width - w);
  const y = Math.min(Math.max(centre.y - h / 2, 0), image.height - h);
  const move = (dx: number, dy: number) => setCentre({
    x: Math.min(Math.max(x + w / 2 + dx, w / 2), image.width - w / 2),
    y: Math.min(Math.max(y + h / 2 + dy, h / 2), image.height - h / 2),
  });
  useEffect(() => {
    const c = canvas.current!;
    c.width = Math.round(Math.min(900, 900 * aspect));
    c.height = Math.round(c.width / aspect);
    c.getContext("2d")!.drawImage(image, x, y, w, h, 0, 0, c.width, c.height);
  }, [image, x, y, w, h, aspect]);
  const keys: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  return (
    <div>
      <p className="mb-3 text-soft">This picture is a different shape from the video. Drag it to choose what shows.</p>
      <div ref={frame} tabIndex={0} role="group" aria-label="Crop area. Drag, or use the arrow keys, to move the picture." data-testid="cropper"
        className="mx-auto cursor-move touch-none overflow-hidden bg-black" style={{ aspectRatio: aspect, width: `min(100%, calc(55svh * ${aspect}))` }}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = { x: e.clientX, y: e.clientY }; }}
        onPointerMove={(e) => {
          if (!drag.current) return;
          const scale = w / frame.current!.clientWidth;
          move((drag.current.x - e.clientX) * scale, (drag.current.y - e.clientY) * scale);
          drag.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}
        onKeyDown={(e) => { const k = keys[e.key]; if (k) { e.preventDefault(); move(k[0] * w * 0.02, k[1] * w * 0.02); } }}>
        <canvas ref={canvas} className="block size-full" />
      </div>
      <label htmlFor="zoom" className="mt-4 block font-semibold">Zoom</label>
      <input id="zoom" type="range" min={1} max={4} step={0.01} value={zoom} onChange={(e) => { setCentre({ x: x + w / 2, y: y + h / 2 }); setZoom(Number(e.target.value)); }} className="h-11 w-full accent-text" />
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className="btn btn-main" disabled={busy} onClick={async () => onUse(await draw(image, x, y, w, h))}>{busy ? "Saving" : "Use this crop"}</button>
        <button type="button" className="btn" onClick={onCancel}>Cancel</button>
      </div>
    </div>
  );
}

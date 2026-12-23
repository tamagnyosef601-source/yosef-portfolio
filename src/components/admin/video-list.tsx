"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { AdminVideo } from "@/lib/admin-videos";
import type { Result } from "@/lib/result";
import { formatDuration, ratioLabel } from "@/lib/aspect";
import { ACCEPT } from "@/lib/client/probe";
import { addLink, deleteVideo, duplicateVideo, reorderVideos, setFeatured, setStatus } from "@/app/admin/actions/videos";
import { Copy, Eye, EyeOff, Pencil, Star, Trash, Upload } from "../icons";
import { SortableList } from "./sortable";
import { useUi } from "./ui";
import { useUploads } from "./uploads";
import { useWatchFiles } from "./watch-files";

const LOST = "The site did not answer. Check your connection and try again.";

export function VideoList({ videos, missing }: { videos: AdminVideo[]; missing: string[] }) {
  const [list, setList] = useState(videos);
  useEffect(() => setList(videos), [videos]);
  useWatchFiles(videos);
  const { toast } = useUi();
  const featured = list.filter((v) => v.featured);
  const rest = list.filter((v) => !v.featured);

  const reorder = async (next: AdminVideo[]) => {
    const before = list;
    setList(next);
    const r = await reorderVideos(next.map((v) => v.id)).catch(() => null);
    if (!r?.ok) { setList(before); return toast(r?.error ?? LOST, true); }
    toast("Order saved.");
  };

  return (
    <>
      <h1 className="text-3xl sm:text-4xl">Videos</h1>
      {missing.length > 0 && (
        <p className="panel mt-5"><strong>Connect Bunny to upload files.</strong> Missing settings: {missing.join(", ")}. See docs/SETUP.md, step 2. YouTube and Vimeo links work without it.</p>
      )}
      <AddVideos disabled={missing.length > 0} />
      {list.length === 0 ? (
        <p className="mt-10 text-lg text-soft">No videos yet. Choose a file above. It starts as a draft, so nothing shows on your site until you publish it.</p>
      ) : (
        <div className="mt-8 grid gap-8">
          {featured.length > 0 && (
            <section aria-labelledby="featured-title">
              <h2 id="featured-title" className="text-xl">Featured</h2>
              <p className="field-hint mb-3 mt-1">These always come first on your site.</p>
              <SortableList items={featured} label={(v) => v.title} onReorder={(f) => void reorder([...f, ...rest])} render={(v, h) => <VideoRow video={v} handle={h} />} />
            </section>
          )}
          {rest.length > 0 && (
            <section aria-labelledby="rest-title">
              <h2 id="rest-title" className="text-xl">{featured.length ? "All other videos" : "All videos"}</h2>
              <p className="field-hint mb-3 mt-1">Drag to change the order on your site.</p>
              <SortableList items={rest} label={(v) => v.title} onReorder={(r) => void reorder([...featured, ...r])} render={(v, h) => <VideoRow video={v} handle={h} />} />
            </section>
          )}
        </div>
      )}
    </>
  );
}

function AddVideos({ disabled }: { disabled: boolean }) {
  const { add } = useUploads();
  const { toast } = useUi();
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const depth = useRef(0);

  // The whole page accepts a drop, so the target is impossible to miss.
  useEffect(() => {
    if (disabled) return;
    const hasFiles = (e: DragEvent) => e.dataTransfer?.types.includes("Files");
    const enter = (e: DragEvent) => { if (hasFiles(e)) { depth.current++; setOver(true); } };
    const leave = (e: DragEvent) => { if (hasFiles(e) && --depth.current <= 0) { depth.current = 0; setOver(false); } };
    const move = (e: DragEvent) => { if (hasFiles(e)) e.preventDefault(); };
    const drop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth.current = 0;
      setOver(false);
      add([...e.dataTransfer!.files]);
    };
    addEventListener("dragenter", enter); addEventListener("dragleave", leave); addEventListener("dragover", move); addEventListener("drop", drop);
    return () => { removeEventListener("dragenter", enter); removeEventListener("dragleave", leave); removeEventListener("dragover", move); removeEventListener("drop", drop); };
  }, [add, disabled]);

  return (
    <section className="mt-6 grid gap-3" aria-label="Add videos">
      <div className={`grid justify-items-center gap-3 border-2 border-dashed px-4 py-8 text-center transition-colors ${over ? "border-text bg-raised" : "border-control"}`} data-dropzone>
        <button type="button" className="btn btn-main min-h-12 px-6" disabled={disabled} onClick={() => input.current?.click()}><Upload />Choose videos</button>
        <p className="text-soft">{over ? "Drop to upload" : "Or drop files anywhere on this page. MP4, MOV or WEBM, several at once."}</p>
        <input ref={input} type="file" accept={ACCEPT} multiple hidden data-testid="file-input" onChange={(e) => { add([...(e.target.files ?? [])]); e.target.value = ""; }} />
      </div>
      <form className="flex gap-2" onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        const r = await addLink(link).catch(() => null);
        setBusy(false);
        if (!r?.ok) return toast(r?.error ?? LOST, true);
        setLink("");
        toast("Video added as a draft.");
        router.push(`/admin/videos/${r.videoId}`);
      }}>
        <input className="input" type="text" inputMode="url" value={link} onChange={(e) => setLink(e.target.value)} placeholder="Or paste a YouTube or Vimeo link" aria-label="YouTube or Vimeo link" />
        <button className="btn" disabled={busy || !link.trim()}>{busy ? "Adding" : "Add link"}</button>
      </form>
    </section>
  );
}

function VideoRow({ video: v, handle }: { video: AdminVideo; handle: ReactNode }) {
  const { toast, ask } = useUi();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const run = async (job: () => Promise<Result>, done: string) => {
    setBusy(true);
    const r = await job().catch(() => null);
    setBusy(false);
    toast(r?.ok ? done : r?.error ?? LOST, !r?.ok);
    router.refresh();
  };
  const live = v.status === "published";
  const aspect = v.file?.aspect ?? 1;
  return (
    <article className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-raised p-2 sm:flex-nowrap" aria-label={v.title} data-video={v.id}>
      {handle}
      <Link href={`/admin/videos/${v.id}`} tabIndex={-1} aria-hidden="true" className="grid size-16 flex-none place-items-center">
        <span className="block bg-line bg-cover bg-center" style={{
          aspectRatio: aspect, [aspect >= 1 ? "width" : "height"]: "4rem",
          backgroundImage: v.picture ? `url(${v.picture.srcSet.split(" ")[0]})` : undefined,
        }} />
      </Link>
      <div className="min-w-0 flex-1 basis-40">
        <Link href={`/admin/videos/${v.id}`} className="line-clamp-1 font-semibold underline-offset-4 hover:underline">{v.title}</Link>
        <FileStatus video={v} />
      </div>
      <div className="flex w-full items-center justify-end sm:w-auto">
        <button type="button" disabled={busy} className={`btn btn-small mr-1 ${live ? "" : "btn-main"}`}
          onClick={() => void run(() => setStatus(v.id, live ? "hidden" : "published"), live ? "Hidden. It is off your site." : v.file?.state === "ready" ? "Published. It is on your site." : "Published. It appears on your site when the video is ready.")}>
          {live ? <><EyeOff width={17} height={17} />Hide</> : <><Eye width={17} height={17} />Publish</>}
        </button>
        <button type="button" disabled={busy} className="btn btn-icon border-transparent" aria-pressed={v.featured} aria-label={v.featured ? `Stop featuring ${v.title}` : `Feature ${v.title}`} title={v.featured ? "Stop featuring" : "Feature"}
          onClick={() => void run(() => setFeatured(v.id, !v.featured), v.featured ? "No longer featured." : "Featured. It now comes first.")}><Star filled={v.featured} /></button>
        <Link href={`/admin/videos/${v.id}`} className="btn btn-icon border-transparent" aria-label={`Edit ${v.title}`} title="Edit"><Pencil /></Link>
        <button type="button" disabled={busy} className="btn btn-icon border-transparent" aria-label={`Duplicate ${v.title}`} title="Duplicate"
          onClick={() => void run(() => duplicateVideo(v.id), "Copied as a draft.")}><Copy /></button>
        <button type="button" disabled={busy} className="btn btn-icon border-transparent" aria-label={`Delete ${v.title}`} title="Delete"
          onClick={async () => {
            if (await ask({ title: "Delete this video?", body: `"${v.title}" and its file are deleted for good. To take it off your site and keep it, use Hide.`, confirm: "Delete video" }))
              await run(() => deleteVideo(v.id), "Video deleted.");
          }}><Trash /></button>
      </div>
    </article>
  );
}

const STATUS = { draft: "Draft", published: "On your site", hidden: "Hidden" };

function FileStatus({ video: v }: { video: AdminVideo }) {
  const { jobs, resumeWith } = useUploads();
  const input = useRef<HTMLInputElement>(null);
  const file = v.pending ?? v.file;
  const job = jobs.find((j) => j.fileId === file?.id);
  if (!file) return <p className="text-sm text-bad">No video file. Open it to add one.</p>;
  if (file.state === "uploading" && !job) {
    return (
      <p className="text-sm">
        <span className="text-bad">Upload stopped. </span>
        <button type="button" className="font-semibold underline underline-offset-4" onClick={() => input.current?.click()}>Choose the same file to continue</button>
        <input ref={input} type="file" accept={ACCEPT} hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void resumeWith(file.id, v.id, f); e.target.value = ""; }} />
      </p>
    );
  }
  if (file.state === "failed") return <p className="line-clamp-2 text-sm text-bad">{file.error}</p>;
  const what = file.state === "uploading" ? "Uploading" : file.state === "processing" ? (file.progress ? `Bunny is preparing it, ${file.progress}%` : "Bunny is preparing it") : null;
  return (
    <p className="flex flex-wrap gap-x-4 text-sm text-soft">
      <span className={v.status === "published" ? "font-semibold text-good" : ""}>{STATUS[v.status]}</span>
      {what ? <span role="status">{v.pending ? `New file: ${what.toLowerCase()}` : what}</span> : (
        <>
          {file.aspect && <span className="tabular-nums">{ratioLabel(file.aspect)}</span>}
          {file.duration ? <span className="tabular-nums">{formatDuration(file.duration)}</span> : null}
          <span className="max-w-60 truncate">{v.categories.map((c) => c.name).join(", ")}</span>
        </>
      )}
    </p>
  );
}

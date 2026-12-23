"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { AdminVideo } from "@/lib/admin-videos";
import type { Result } from "@/lib/result";
import { COMMON_RATIOS, formatBytes, formatDuration, ratioLabel } from "@/lib/aspect";
import { ACCEPT } from "@/lib/client/probe";
import { slugify } from "@/lib/slug";
import { deleteVideo, saveVideo, setAspect, setFeatured, setStatus } from "@/app/admin/actions/videos";
import { Back, Close, External, Star, Upload } from "../icons";
import { Player } from "../site/player";
import { SaveBar } from "./site-form";
import { ThumbnailEditor } from "./thumbnail-editor";
import { Field, useUi } from "./ui";
import { useUploads } from "./uploads";
import { useWatchFiles } from "./watch-files";

const LOST = "The site did not answer. Check your connection and try again.";
type Props = { video: AdminVideo; categories: { id: string; name: string }[]; allTags: string[] };

export function VideoEditor({ video: v, categories, allTags }: Props) {
  const initial = { title: v.title, slug: v.slug, description: v.description, categories: v.categories.map((c) => c.id), tags: v.tags };
  const [form, setForm] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [tag, setTag] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const { toast, ask } = useUi();
  const router = useRouter();
  useWatchFiles([v]);
  const dirty = JSON.stringify(form) !== JSON.stringify(saved);
  const set = (p: Partial<typeof form>) => setForm((f) => ({ ...f, ...p }));
  // A draft's link follows its title until it has been shared.
  const linkFollowsTitle = v.status === "draft" && saved.slug.startsWith(slugify(saved.title)) && form.slug === saved.slug;

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener("beforeunload", warn);
    return () => removeEventListener("beforeunload", warn);
  }, [dirty]);

  const run = async (job: () => Promise<Result>, done: string) => {
    setBusy(true);
    const r = await job().catch(() => null);
    setBusy(false);
    toast(r?.ok ? done : r?.error ?? LOST, !r?.ok);
    router.refresh();
    return Boolean(r?.ok);
  };
  const save = async (): Promise<boolean> => {
    const typed = tag.trim() && !form.tags.includes(tag.trim()) ? [...form.tags, tag.trim()] : form.tags;
    const next = { ...form, title: form.title.trim(), tags: typed, slug: linkFollowsTitle && form.title !== saved.title ? slugify(form.title) : form.slug };
    setBusy(true);
    const r = await saveVideo(v.id, next).catch(() => null);
    setBusy(false);
    setErrors((r && !r.ok && r.fields) || {});
    if (!r?.ok) { toast(r?.error ?? LOST, true); return false; }
    setForm(next);
    setSaved(next);
    setTag("");
    toast("Changes saved.");
    router.refresh();
    return true;
  };
  const live = v.status === "published";
  const publish = async () => {
    if (!live && dirty && !(await save())) return;
    await run(() => setStatus(v.id, live ? "hidden" : "published"), live ? "Hidden. It is off your site." : v.file?.state === "ready" ? "Published. It is on your site." : "Published. It appears on your site when the video is ready.");
  };
  const addTag = () => {
    const t = tag.trim().replace(/,$/, "").trim();
    if (t && !form.tags.some((x) => x.toLowerCase() === t.toLowerCase())) set({ tags: [...form.tags, t] });
    setTag("");
  };

  return (
    <>
      <Link href="/admin/videos" className="btn -ml-3 mb-2 border-transparent px-3" onClick={async (e) => {
        if (!dirty) return;
        e.preventDefault();
        if (await ask({ title: "Leave without saving?", body: "Your changes on this page are lost.", confirm: "Leave" })) router.push("/admin/videos");
      }}><Back />All videos</Link>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="mr-auto min-w-0 text-3xl [overflow-wrap:anywhere] sm:text-4xl">{saved.title}</h1>
        {live && v.file?.state === "ready" && <a href={`/work/${v.slug}`} target="_blank" className="btn"><External />View on site</a>}
        <button type="button" className="btn" aria-pressed={v.featured} disabled={busy} onClick={() => void run(() => setFeatured(v.id, !v.featured), v.featured ? "No longer featured." : "Featured. It now comes first.")}>
          <Star filled={v.featured} />{v.featured ? "Featured" : "Feature"}
        </button>
        <button type="button" className={`btn ${live ? "" : "btn-main"}`} disabled={busy} onClick={() => void publish()}>{live ? "Hide" : "Publish"}</button>
      </div>
      <p className="mt-2 text-soft">{live ? "This video is on your site." : v.status === "hidden" ? "Hidden. Only you can see this video." : "Draft. Only you can see this video."}</p>

      <div className="mt-6 grid items-start gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <div className="grid gap-5">
          <FilePanel video={v} run={run} />
          <ThumbnailEditor video={v} />
        </div>
        <form className="grid gap-5" noValidate onSubmit={(e) => { e.preventDefault(); void save(); }}>
          <section className="panel grid gap-5">
            <h2 className="text-xl">Details</h2>
            <Field id="title" label="Title" error={errors.title}>
              <input id="title" className="input" value={form.title} maxLength={140} onChange={(e) => set({ title: e.target.value })} aria-invalid={Boolean(errors.title)} />
            </Field>
            <Field id="description" label="Description" hint="Shown next to the video." error={errors.description}>
              <textarea id="description" className="input" rows={5} value={form.description} onChange={(e) => set({ description: e.target.value })} />
            </Field>
            <fieldset>
              <legend className="field-label mb-2">Categories</legend>
              <div className="flex flex-wrap gap-2">
                {categories.map((c) => (
                  <label key={c.id} className="chip cursor-pointer">
                    <input type="checkbox" className="sr-only" checked={form.categories.includes(c.id)}
                      onChange={(e) => set({ categories: e.target.checked ? [...form.categories, c.id] : form.categories.filter((x) => x !== c.id) })} />{c.name}
                  </label>
                ))}
              </div>
            </fieldset>
            <Field id="tag" label="Tags" hint="Press Enter after each tag. Visitors can find the video by these words." error={errors.tags}>
              {form.tags.length > 0 && (
                <ul className="flex flex-wrap gap-2">
                  {form.tags.map((t) => (
                    <li key={t} className="chip pr-1.5">{t}<button type="button" aria-label={`Remove ${t}`} className="grid size-8 place-items-center rounded-full" onClick={() => set({ tags: form.tags.filter((x) => x !== t) })}><Close width={15} height={15} /></button></li>
                  ))}
                </ul>
              )}
              <input id="tag" className="input" value={tag} list="all-tags" maxLength={40} enterKeyHint="done" onChange={(e) => setTag(e.target.value)} onBlur={addTag}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); addTag(); } }} />
              <datalist id="all-tags">{allTags.filter((t) => !form.tags.includes(t)).map((t) => <option key={t} value={t} />)}</datalist>
            </Field>
            <Field id="slug" label="Link" error={errors.slug} hint={live ? "Links you already shared stop working if you change this." : "The end of this video's address."}>
              <div className="flex items-center gap-2"><span className="text-soft">/work/</span>
                <input id="slug" className="input" value={form.slug} maxLength={80} autoCapitalize="none" autoCorrect="off" spellCheck={false} onChange={(e) => set({ slug: e.target.value.toLowerCase() })} aria-invalid={Boolean(errors.slug)} /></div>
            </Field>
          </section>
          <SaveBar dirty={dirty || Boolean(tag.trim())} busy={busy} />
          <button type="button" className="btn justify-self-start border-bad text-bad" disabled={busy} onClick={async () => {
            if (!(await ask({ title: "Delete this video?", body: `"${saved.title}" and its file are deleted for good. To take it off your site and keep it, use Hide.`, confirm: "Delete video" }))) return;
            if (await run(() => deleteVideo(v.id), "Video deleted.")) router.push("/admin/videos");
          }}>Delete video</button>
        </form>
      </div>
    </>
  );
}

function FilePanel({ video: v, run }: { video: AdminVideo; run: (job: () => Promise<Result>, done: string) => Promise<boolean> }) {
  const { add, jobs } = useUploads();
  const input = useRef<HTMLInputElement>(null);
  const [custom, setCustom] = useState({ w: "", h: "" });
  const [showCustom, setShowCustom] = useState(false);
  const f = v.file;
  const current = f?.aspect ? ratioLabel(f.aspect) : null;
  const uploading = jobs.some((j) => j.fileId && (j.fileId === f?.id || j.fileId === v.pending?.id));
  const setRatio = (r: { w: number; h: number } | null) => run(() => setAspect(v.id, r), r ? `Shape set to ${r.w}:${r.h}.` : "Back to the detected shape.");
  return (
    <section className="panel" aria-labelledby="file-title">
      <h2 id="file-title" className="mb-4 text-xl">Video</h2>
      <div className="grid justify-items-center [&_.player]:max-h-[60svh] [&_.player]:w-[min(100%,calc(60svh*var(--aspect)))]">
        {f?.source && f.aspect ? <Player key={f.id + f.aspect} source={f.source} aspect={f.aspect} title={v.title} picture={v.picture} /> : (
          <div className="grid w-full place-content-center bg-page p-10 text-center text-soft" role="status">
            {f?.state === "failed" ? <span className="text-bad">{f.error}</span>
              : f?.state === "ready" ? "The shape could not be detected. Choose it below."
              : f?.state === "processing" ? `Bunny is preparing the video${f.progress ? `, ${f.progress}%` : ""}. You can fill in the details now.`
              : uploading ? "Uploading. You can fill in the details now." : f ? "The upload stopped. Continue it from the Videos page." : "This video has no file. Add one below."}
          </div>
        )}
      </div>
      {f && (
        <dl className="mt-4 flex flex-wrap gap-x-8 gap-y-2 text-[0.9375rem]">
          {current && <div><dt className="text-soft">Shape</dt><dd className="font-semibold">{current}{f.corrected ? ", set by you" : ""}</dd></div>}
          {f.width && f.height && <div><dt className="text-soft">Size</dt><dd className="font-semibold tabular-nums">{f.width} × {f.height}</dd></div>}
          {f.duration ? <div><dt className="text-soft">Length</dt><dd className="font-semibold tabular-nums">{formatDuration(f.duration)}</dd></div> : null}
          {f.size && <div><dt className="text-soft">File</dt><dd className="font-semibold [overflow-wrap:anywhere]">{f.name}, {formatBytes(f.size)}</dd></div>}
        </dl>
      )}
      {f && f.state !== "failed" && (
        <fieldset className="mt-5">
          <legend className="field-label mb-1">Is the shape wrong?</legend>
          <p className="field-hint mb-2">The shape is read from the file. Only change it if the video looks stretched or has bars.</p>
          <div className="flex flex-wrap gap-2">
            {COMMON_RATIOS.map((r) => <button key={r.label} type="button" className="chip" aria-pressed={current === r.label} onClick={() => void setRatio({ w: r.w, h: r.h })}>{r.label}</button>)}
            <button type="button" className="chip" aria-expanded={showCustom} onClick={() => setShowCustom((s) => !s)}>Other</button>
            {f.corrected && <button type="button" className="btn" onClick={() => void setRatio(null)}>Use detected shape</button>}
          </div>
          {showCustom && (
            <div className="mt-3 flex items-center gap-2">
              <input className="input w-24" inputMode="decimal" aria-label="Width" placeholder="Width" value={custom.w} onChange={(e) => setCustom({ ...custom, w: e.target.value })} />
              <span>:</span>
              <input className="input w-24" inputMode="decimal" aria-label="Height" placeholder="Height" value={custom.h} onChange={(e) => setCustom({ ...custom, h: e.target.value })} />
              <button type="button" className="btn" disabled={!(Number(custom.w) > 0 && Number(custom.h) > 0)} onClick={() => void setRatio({ w: Number(custom.w), h: Number(custom.h) })}>Set shape</button>
            </div>
          )}
        </fieldset>
      )}
      <div className="mt-5">
        <button type="button" className="btn" disabled={uploading} onClick={() => input.current?.click()}><Upload />{f ? "Replace video file" : "Add video file"}</button>
        <p className="field-hint mt-2">{v.pending ? "The new file is on its way. The old one stays on your site until it is ready." : "The title, link and everything else stay the same."}</p>
        <input ref={input} type="file" accept={ACCEPT} hidden data-testid="replace-input" onChange={(e) => { const file = e.target.files?.[0]; if (file) add([file], v.id); e.target.value = ""; }} />
      </div>
    </section>
  );
}

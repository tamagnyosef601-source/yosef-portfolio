"use client";
import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Upload as TusUpload } from "tus-js-client";
import { cancelUpload, finishUpload, resumeUpload, startUpload } from "@/app/admin/actions/videos";
import { formatBytes } from "@/lib/aspect";
import { fileProblem, probe } from "@/lib/client/probe";
import type { UploadPass } from "@/lib/bunny";
import { Close, Pause, Play, Refresh } from "../icons";
import { useUi } from "./ui";

/**
 * Sends files from this device straight to Bunny in pieces. If the internet drops, the
 * phone locks or the page closes, it carries on from the last piece instead of from zero.
 * It lives above every admin page, so you can keep editing while files upload.
 */
export type Job = {
  key: string;
  file: File;
  replaces: string | null;
  state: "reading" | "waiting" | "uploading" | "paused" | "offline" | "error" | "finishing";
  sent: number;
  error?: string;
  aspect?: number;
  frameUrl?: string;
  fileId?: string;
  videoId?: string;
};
type Uploads = {
  jobs: Job[];
  add: (files: Iterable<File>, replaces?: string) => void;
  resumeWith: (fileId: string, videoId: string, file: File) => Promise<void>;
  localFile: (fileId: string | null | undefined) => File | undefined;
};
const Ctx = createContext<Uploads | null>(null);
export const useUploads = () => useContext(Ctx)!;

const CHUNK = 16 * 1024 * 1024;
const AT_ONCE = 2;

export async function sendImage(blob: Blob, q: { video: string; use: "poster" | "frame" | "custom"; file?: string }) {
  const params = new URLSearchParams({ video: q.video, use: q.use, ...(q.file ? { file: q.file } : {}) });
  const res = await fetch(`/api/admin/images?${params}`, { method: "POST", body: blob, headers: { "Content-Type": blob.type || "image/jpeg" } });
  const body = (await res.json().catch(() => null)) as { ok: boolean; error?: string } | null;
  if (!body?.ok) throw new Error(body?.error ?? "The thumbnail could not be saved. Try again.");
}

export function UploadsProvider({ children }: { children: ReactNode }) {
  const [jobs, setJobs] = useState<Job[]>([]);
  const live = useRef(new Map<string, { upload?: TusUpload; pass?: UploadPass; frame?: Blob | null }>());
  const list = useRef<Job[]>([]);
  const files = useRef(new Map<string, File>());
  const router = useRouter();
  const { toast, ask } = useUi();

  const write = useCallback((fn: (jobs: Job[]) => Job[]) => { list.current = fn(list.current); setJobs(list.current); }, []);
  const patch = useCallback((key: string, p: Partial<Job>) => write((l) => l.map((j) => (j.key === key ? { ...j, ...p } : j))), [write]);
  const find = (key: string) => list.current.find((j) => j.key === key);

  const remove = useCallback((key: string) => {
    const job = find(key);
    if (job?.frameUrl) URL.revokeObjectURL(job.frameUrl);
    live.current.delete(key);
    write((l) => l.filter((j) => j.key !== key));
  }, [write]);

  const send = useCallback(async (key: string) => {
    const job = find(key);
    const it = live.current.get(key);
    if (!job?.fileId || !it?.pass) return;
    const fileId = job.fileId;
    if (it.upload) { patch(key, { state: "uploading", error: undefined }); it.upload.start(); return; }
    const tus = await import("tus-js-client");
    const upload = new tus.Upload(job.file, {
      endpoint: it.pass.endpoint,
      headers: it.pass.headers,
      metadata: { filetype: job.file.type || "video/mp4", title: job.file.name },
      chunkSize: CHUNK,
      retryDelays: [0, 1000, 3000, 5000, 10_000, 20_000, 30_000],
      fingerprint: async () => `portfolio-upload-${fileId}`, // finds the unfinished upload after a refresh
      removeFingerprintOnSuccess: true,
      onProgress: (sent) => patch(key, { sent }),
      onError: (e) => {
        if (!navigator.onLine) return patch(key, { state: "offline" });
        console.error(e);
        patch(key, { state: "error", error: "The connection to Bunny broke. Nothing is lost: press Retry to continue." });
        pump();
      },
      onSuccess: () => {
        void (async () => {
          patch(key, { state: "finishing" });
          const done = await finishUpload(fileId).catch(() => null);
          if (!done?.ok) return patch(key, { state: "error", error: done?.error ?? "The file is uploaded, but the site did not answer. Press Retry." });
          toast(`${job.file.name} uploaded. Bunny is preparing it now.`);
          remove(key);
          router.refresh();
          pump();
        })();
      },
    });
    it.upload = upload;
    const earlier = await upload.findPreviousUploads();
    if (earlier[0]) upload.resumeFromPreviousUpload(earlier[0]);
    if (find(key)?.state !== "uploading") return; // paused while getting ready
    upload.start();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [patch, remove, router, toast]);

  /** Starts the next waiting file when there is room. */
  const pump = useCallback(() => {
    const active = list.current.filter((j) => j.state === "uploading" || j.state === "finishing").length;
    for (const j of list.current.filter((x) => x.state === "waiting").slice(0, Math.max(0, AT_ONCE - active))) {
      patch(j.key, { state: "uploading" });
      void send(j.key);
    }
  }, [patch, send]);

  const prepare = useCallback(async (key: string) => {
    const job = find(key);
    if (!job) return;
    patch(key, { state: "reading", error: undefined });
    const { info, frame } = await probe(job.file);
    if (!find(key)) return;
    patch(key, { aspect: info ? info.width / info.height : undefined, frameUrl: frame ? URL.createObjectURL(frame) : undefined });
    const res = await startUpload({
      fileName: job.file.name, fileSize: job.file.size,
      width: info?.width ?? null, height: info?.height ?? null, duration: info?.duration ?? null,
      replaces: job.replaces,
    }).catch(() => null);
    if (!res?.ok) return patch(key, { state: "error", error: res?.error ?? "The site did not answer. Check your connection, then press Retry." });
    if (!find(key)) return void cancelUpload(res.fileId);
    live.current.set(key, { pass: res.pass });
    files.current.set(res.fileId, job.file);
    patch(key, { state: "waiting", fileId: res.fileId, videoId: res.videoId });
    router.refresh();
    pump();
    if (frame) {
      await sendImage(frame, { video: res.videoId, use: "poster", file: res.fileId })
        .then(() => router.refresh())
        .catch(() => {}); // Bunny makes one when the video is ready
    }
  }, [patch, pump, router]);

  const add = useCallback((incoming: Iterable<File>, replaces?: string) => {
    void (async () => {
      for (const file of incoming) {
        const problem = fileProblem(file);
        if (problem) { toast(`${file.name}: ${problem}`, true); continue; }
        const key = crypto.randomUUID();
        write((l) => [...l, { key, file, replaces: replaces ?? null, state: "reading", sent: 0 }]);
        await prepare(key); // one at a time, so phones do not run out of memory reading several videos
      }
    })();
  }, [prepare, toast, write]);

  const resumeWith = useCallback(async (fileId: string, videoId: string, file: File) => {
    if (list.current.some((j) => j.fileId === fileId)) return;
    const res = await resumeUpload(fileId, file.name, file.size).catch(() => null);
    if (!res?.ok) return toast(res?.error ?? "The site did not answer. Check your connection.", true);
    const key = crypto.randomUUID();
    live.current.set(key, { pass: res.pass });
    files.current.set(fileId, file);
    write((l) => [...l, { key, file, fileId, videoId, replaces: null, state: "waiting", sent: 0 }]);
    pump();
    void probe(file).then(({ info, frame }) => patch(key, {
      aspect: info ? info.width / info.height : undefined, frameUrl: frame ? URL.createObjectURL(frame) : undefined,
    }));
  }, [patch, pump, toast, write]);

  const pause = (job: Job) => { void live.current.get(job.key)?.upload?.abort(); patch(job.key, { state: "paused" }); pump(); };
  const retry = (job: Job) => {
    if (!job.fileId) return void prepare(job.key);
    patch(job.key, { state: "uploading", error: undefined });
    void send(job.key);
  };
  const cancel = async (job: Job) => {
    const yes = await ask({ title: "Cancel this upload?", body: `${job.file.name} stops here, and the part already sent is deleted.`, confirm: "Cancel upload" });
    if (!yes) return;
    void live.current.get(job.key)?.upload?.abort();
    remove(job.key);
    if (job.fileId) {
      const res = await cancelUpload(job.fileId).catch(() => null);
      if (!res?.ok) toast(res?.error ?? "The site did not answer. Delete the video from the list.", true);
      router.refresh();
    }
    pump();
  };

  // Carry on by itself when the internet comes back.
  useEffect(() => {
    const online = () => {
      for (const j of list.current.filter((x) => x.state === "offline")) { patch(j.key, { state: "uploading" }); void send(j.key); }
    };
    const offline = () => {
      for (const j of list.current.filter((x) => x.state === "uploading")) {
        void live.current.get(j.key)?.upload?.abort();
        patch(j.key, { state: "offline" });
      }
    };
    addEventListener("online", online);
    addEventListener("offline", offline);
    return () => { removeEventListener("online", online); removeEventListener("offline", offline); };
  }, [patch, send]);

  const busy = jobs.some((j) => ["uploading", "waiting", "reading", "finishing"].includes(j.state));
  useEffect(() => {
    if (!busy) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener("beforeunload", warn);
    // Keep a phone's screen on: phones stop uploads when they lock.
    let lock: WakeLockSentinel | undefined;
    const hold = () => { if (document.visibilityState === "visible") navigator.wakeLock?.request("screen").then((l) => { lock = l; }).catch(() => {}); };
    hold();
    document.addEventListener("visibilitychange", hold);
    return () => { removeEventListener("beforeunload", warn); document.removeEventListener("visibilitychange", hold); void lock?.release(); };
  }, [busy]);

  const value = useMemo<Uploads>(() => ({ jobs, add, resumeWith, localFile: (id) => (id ? files.current.get(id) : undefined) }), [jobs, add, resumeWith]);

  return (
    <Ctx.Provider value={value}>
      {jobs.length > 0 && (
        <section aria-label="Uploads" className="panel mb-6">
          <h2 className="text-lg">{jobs.length === 1 ? "Uploading 1 video" : `Uploading ${jobs.length} videos`}</h2>
          <p className="field-hint mt-1">Keep this tab open. You can still edit and move around the admin.</p>
          <ul className="mt-4 grid gap-4">
            {jobs.map((j) => {
              const percent = Math.min(100, Math.floor((j.sent / j.file.size) * 100));
              return (
                <li key={j.key} className="flex items-center gap-4" data-upload={j.state}>
                  <div className="grid h-16 w-16 flex-none place-items-center">
                    <div className="max-h-16 max-w-16 bg-line bg-cover" style={{
                      aspectRatio: j.aspect ?? 1, [(j.aspect ?? 1) >= 1 ? "width" : "height"]: "4rem",
                      backgroundImage: j.frameUrl ? `url(${j.frameUrl})` : undefined,
                    }} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{j.file.name}</p>
                    <p className={`text-sm ${j.state === "error" ? "text-bad" : "text-soft"}`} role={j.state === "error" ? "alert" : undefined}>{status(j, percent)}</p>
                    <div role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label={`${j.file.name} upload`} className="mt-2 h-1.5 overflow-hidden rounded-full bg-line">
                      <div className="h-full bg-accent transition-[width]" style={{ width: `${percent}%` }} />
                    </div>
                  </div>
                  <div className="flex flex-none">
                    {j.state === "uploading" && <IconButton label="Pause" onClick={() => pause(j)}><Pause /></IconButton>}
                    {j.state === "paused" && <IconButton label="Continue" onClick={() => retry(j)}><Play /></IconButton>}
                    {j.state === "error" && <IconButton label="Retry" onClick={() => retry(j)}><Refresh /></IconButton>}
                    {j.state !== "finishing" && <IconButton label="Cancel upload" onClick={() => void cancel(j)}><Close /></IconButton>}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {children}
    </Ctx.Provider>
  );
}

function IconButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return <button type="button" className="btn btn-icon border-transparent" aria-label={label} title={label} onClick={onClick}>{children}</button>;
}

function status(j: Job, percent: number): string {
  const size = formatBytes(j.file.size);
  switch (j.state) {
    case "reading": return "Reading its shape and length";
    case "waiting": return `${size}, waiting for its turn`;
    case "uploading": return `${percent}% of ${size}`;
    case "paused": return `Paused at ${percent}%`;
    case "offline": return `No internet. It continues from ${percent}% when you are back online.`;
    case "finishing": return "Finishing";
    case "error": return j.error ?? "Something went wrong.";
  }
}

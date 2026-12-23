"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import type { AdminVideo } from "@/lib/admin-videos";

/** While Bunny is preparing videos, checks on them and updates the page when something changes. */
export function useWatchFiles(videos: AdminVideo[]) {
  const router = useRouter();
  const files = videos.flatMap((v) => [v.file, v.pending]).filter((f) => f?.state === "processing");
  const ids = [...new Set(files.map((f) => f!.id))].sort().join(",");
  const seen = files.map((f) => `${f!.id}${f!.state}${f!.progress}`).sort().join(",");
  useEffect(() => {
    if (!ids) return;
    let timer: ReturnType<typeof setTimeout>;
    let gone = false;
    const check = async () => {
      if (document.visibilityState === "visible") {
        const res = await fetch("/api/admin/files", { method: "POST", body: JSON.stringify(ids.split(",")) }).catch(() => null);
        const body = res?.ok ? ((await res.json()) as { files: { id: string; state: string; progress: number }[] }) : null;
        if (!gone && body && body.files.map((f) => `${f.id}${f.state}${f.progress}`).sort().join(",") !== seen) router.refresh();
      }
      if (!gone) timer = setTimeout(check, 4000);
    };
    timer = setTimeout(check, 2000);
    return () => { gone = true; clearTimeout(timer); };
  }, [ids, seen, router]);
}

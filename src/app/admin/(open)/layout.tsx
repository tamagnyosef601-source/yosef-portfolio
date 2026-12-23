import type { ReactNode } from "react";
import { missingEnv } from "@/lib/env";
export default function OpenLayout({ children }: { children: ReactNode }) {
  const missing = missingEnv();
  return (
    <main className="mx-auto grid min-h-svh w-[min(26rem,calc(100vw-2rem))] content-center gap-7 py-10">
      {missing.length ? <><h1 className="text-3xl">Connect the database first</h1><p className="text-soft">Missing settings: {missing.join(", ")}. See docs/SETUP.md.</p></> : children}
    </main>
  );
}

import type { ReactNode } from "react";
import { Footer, Header } from "@/components/site/header";
import { getBasics } from "@/lib/content";
import { missingEnv } from "@/lib/env";

export default async function SiteLayout({ children }: { children: ReactNode }) {
  const missing = missingEnv();
  if (missing.length) {
    return (
      <main className="shell max-w-3xl py-24">
        <h1 className="text-4xl">Almost there: connect the database</h1>
        <p className="mt-4 text-soft">Add these settings in Vercel under Settings, Environment Variables. Then redeploy.</p>
        <ul className="panel mt-6 grid gap-2 font-semibold">{missing.map((m) => <li key={m}>{m}</li>)}</ul>
        <p className="mt-6 text-soft">Step-by-step help is in docs/SETUP.md.</p>
      </main>
    );
  }
  const basics = await getBasics();
  return (
    <>
      <a href="#main" className="btn btn-main sr-only fixed left-3 top-3 z-50 focus:not-sr-only focus:fixed">Skip to content</a>
      <Header basics={basics} />
      <main id="main" tabIndex={-1} className="min-h-[70svh] outline-none">{children}</main>
      <Footer basics={basics} />
    </>
  );
}

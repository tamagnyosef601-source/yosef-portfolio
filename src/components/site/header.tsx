import Link from "next/link";
import type { Basics } from "@/lib/content";
import { ThemeToggle } from "../theme-toggle";

export function Header({ basics }: { basics: Basics }) {
  return (
    <header className="sticky top-0 z-30 bg-page pt-[env(safe-area-inset-top)]">
      <div className="shell flex h-16 items-center gap-2">
        <Link href="/" className="mr-auto text-xl font-extrabold tracking-tight [font-stretch:125%]">{basics.name}</Link>
        <nav aria-label="Main">
          <Link href="/#work" className="btn border-transparent px-4">{basics.workHeading}</Link>
        </nav>
        <ThemeToggle />
        {basics.email && <a className="btn btn-main" href={`mailto:${basics.email}`}>{basics.hireButton}</a>}
      </div>
    </header>
  );
}

export function Footer({ basics }: { basics: Basics }) {
  return (
    <footer className="shell mt-24 flex flex-wrap items-center justify-between gap-x-8 gap-y-3 border-t border-line py-8 text-soft">
      <p>{basics.footer}</p>
      {basics.email && <a className="font-semibold text-text underline underline-offset-4" href={`mailto:${basics.email}`}>{basics.email}</a>}
    </footer>
  );
}

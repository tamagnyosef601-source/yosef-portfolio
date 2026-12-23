"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Close, Menu } from "../icons";
import { ThemeToggle } from "../theme-toggle";

type Props = { name: string; links: { label: string; href: string }[]; action: { label: string; href: string } | null };

/** Clear over the film, solid once you scroll past it. */
export function TopBar({ name, links, action }: Props) {
  const [over, setOver] = useState(true);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const hero = document.querySelector("[data-hero]");
    if (!hero) return setOver(false);
    const o = new IntersectionObserver(([e]) => setOver(e!.isIntersecting), { rootMargin: "-72px 0px 0px 0px" });
    o.observe(hero);
    return () => o.disconnect();
  }, []);
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    addEventListener("keydown", esc);
    return () => removeEventListener("keydown", esc);
  }, [open]);

  return (
    <header className={`top-bar ${over && !open ? "on-film" : "is-solid"}`}>
      <div className="shell flex h-18 items-center gap-2">
        <Link href="/" className="mr-auto text-xl font-extrabold tracking-tight [font-stretch:125%]">{name}</Link>
        <nav aria-label="Main" className="hidden lg:block">
          <ul className="flex">{links.map((l) => <li key={l.href}><Link href={l.href} className="btn border-transparent px-4 font-medium">{l.label}</Link></li>)}</ul>
        </nav>
        <ThemeToggle />
        {action && <Link href={action.href} className="btn btn-main">{action.label}</Link>}
        <button type="button" className="btn btn-icon border-transparent lg:hidden" aria-expanded={open} aria-controls="phone-menu"
          aria-label={open ? "Close menu" : "Open menu"} onClick={() => setOpen(!open)}>{open ? <Close /> : <Menu />}</button>
      </div>
      {open && (
        <nav id="phone-menu" aria-label="Main" className="phone-menu lg:hidden">
          <ul className="shell">{links.map((l) => <li key={l.href} className="border-t border-line"><Link href={l.href} onClick={() => setOpen(false)} className="block py-3.5 text-2xl font-bold [font-stretch:112%]">{l.label}</Link></li>)}</ul>
        </nav>
      )}
    </header>
  );
}

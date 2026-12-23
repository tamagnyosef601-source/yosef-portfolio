"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { logout } from "@/app/admin/actions/auth";
import { ThemeToggle } from "../theme-toggle";
import { External } from "../icons";

const LINKS = [
  { href: "/admin/videos", label: "Videos" },
  { href: "/admin/categories", label: "Categories" },
  { href: "/admin/site", label: "Site text" },
  { href: "/admin/account", label: "Account" },
];

export function AdminNav({ name }: { name: string }) {
  const path = usePathname();
  const items = LINKS.map((l) => ({ ...l, current: path.startsWith(l.href) }));
  return (
    <>
      <header className="sticky top-0 z-30 border-b border-line bg-page pt-[env(safe-area-inset-top)]">
        <div className="shell flex h-16 max-w-6xl items-center gap-1">
          <p className="mr-4 text-lg font-extrabold [font-stretch:125%]">{name}</p>
          <nav aria-label="Admin" className="hidden gap-1 md:flex">
            {items.map((l) => (
              <Link key={l.href} href={l.href} aria-current={l.current ? "page" : undefined}
                className={`btn border-transparent px-4 ${l.current ? "bg-text text-page hover:bg-text!" : ""}`}>{l.label}</Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center">
            <ThemeToggle />
            <a href="/" target="_blank" className="btn btn-icon border-transparent" aria-label="Open your site in a new tab" title="Open your site"><External /></a>
            <form action={logout}><button className="btn border-transparent px-3">Log out</button></form>
          </div>
        </div>
      </header>
      <nav aria-label="Admin" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-line bg-page pb-[env(safe-area-inset-bottom)] md:hidden">
        {items.map((l) => (
          <Link key={l.href} href={l.href} aria-current={l.current ? "page" : undefined}
            className={`grid min-h-14 place-items-center border-t-[3px] text-[0.8125rem] font-semibold ${l.current ? "border-accent" : "border-transparent text-soft"}`}>{l.label}</Link>
        ))}
      </nav>
    </>
  );
}

import type { Basics } from "@/lib/content";
import { TopBar } from "./top-bar";

export function Header({ basics }: { basics: Basics }) {
  const links = ["Work", "AI video", "Pricing", "Reviews", "Contact"].map((label) => ({ label, href: `/#${label.toLowerCase().replace(" ", "-")}` }));
  return <TopBar name={basics.name} links={links} action={{ label: basics.hireButton, href: "/#contact" }} />;
}

export function Footer({ basics }: { basics: Basics }) {
  return (
    <footer className="shell mt-24 flex flex-wrap items-center justify-between gap-x-8 gap-y-3 border-t border-line py-8 text-soft">
      <p>{basics.footer}</p>
      {basics.email && <a className="font-semibold text-text underline underline-offset-4" href={`mailto:${basics.email}`}>{basics.email}</a>}
    </footer>
  );
}

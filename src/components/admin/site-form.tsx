"use client";
import { useEffect, useState, type CSSProperties } from "react";
import type { Basics } from "@/lib/content";
import { inkOn } from "@/lib/color";
import { saveBasics } from "@/app/admin/actions/site";
import { Headline } from "../site/headline";
import { Field, useUi } from "./ui";

type Key = keyof Basics;
const GROUPS: { title: string; fields: { key: Key; label: string; hint?: string; rows?: number; type?: string }[] }[] = [
  { title: "Top of the page", fields: [
    { key: "name", label: "Your name", hint: "Shown in the menu and in Google titles." },
    { key: "headline", label: "Headline", rows: 3, hint: "Each line stretches to the same width. Short lines get wide letters, long lines get narrow ones." },
    { key: "intro", label: "Intro", rows: 3 },
    { key: "workButton", label: "Button to your work", hint: "Leave empty to hide it." },
    { key: "hireButton", label: "Hire button" },
    { key: "email", label: "Contact email", type: "email", hint: "The hire button opens an email to this address. It stays hidden until you add one." },
  ] },
  { title: "Work section", fields: [
    { key: "workHeading", label: "Heading", hint: "Also used in the menu." },
    { key: "searchLabel", label: "Search box text" },
    { key: "noMatches", label: "Message when nothing matches the filters" },
    { key: "emptyWork", label: "Message when there are no videos yet" },
  ] },
  { title: "Footer", fields: [{ key: "footer", label: "Footer text" }] },
  { title: "Google and sharing", fields: [
    { key: "seoTitle", label: "Page title", hint: "Up to 70 characters." },
    { key: "seoDescription", label: "Page description", rows: 2, hint: "Up to 200 characters." },
  ] },
];

export function SiteForm({ basics }: { basics: Basics }) {
  const [v, setV] = useState<Basics>(basics);
  const [saved, setSaved] = useState(basics);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const { toast } = useUi();
  const dirty = JSON.stringify(v) !== JSON.stringify(saved);
  const set = (key: Key, value: string) => setV((x) => ({ ...x, [key]: value }));

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener("beforeunload", warn);
    return () => removeEventListener("beforeunload", warn);
  }, [dirty]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const res = await saveBasics(v).catch(() => null);
    setBusy(false);
    setErrors((res && !res.ok && res.fields) || {});
    if (!res?.ok) return toast(res?.error ?? "The site did not answer. Check your connection and save again.", true);
    setSaved(v);
    document.documentElement.style.setProperty("--accent", v.accent);
    document.documentElement.style.setProperty("--on-accent", inkOn(v.accent));
    toast("Saved. Your site is updated.");
  };

  return (
    <form onSubmit={save} noValidate className="mt-6 grid gap-5">
      <section className="panel">
        <h2 className="mb-4 text-xl">Preview</h2>
        <div className="bg-page p-4"><Headline as="p" text={v.headline || " "} />
          <div className="mt-4 flex gap-3" style={{ "--accent": v.accent, "--on-accent": inkOn(v.accent) } as CSSProperties}>
            {v.workButton && <span className="btn btn-main">{v.workButton}</span>}{v.hireButton && <span className="btn">{v.hireButton}</span>}
          </div>
        </div>
      </section>
      {GROUPS.map((g) => (
        <section key={g.title} className="panel grid gap-5">
          <h2 className="text-xl">{g.title}</h2>
          {g.fields.map((f) => {
            const props = {
              id: f.key, value: v[f.key], className: "input", "aria-invalid": Boolean(errors[f.key]),
              "aria-describedby": [f.hint && `${f.key}-hint`, errors[f.key] && `${f.key}-error`].filter(Boolean).join(" ") || undefined,
              onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => set(f.key, e.target.value),
            };
            return <Field key={f.key} id={f.key} label={f.label} hint={f.hint} error={errors[f.key]}>{f.rows ? <textarea {...props} rows={f.rows} /> : <input {...props} type={f.type ?? "text"} />}</Field>;
          })}
        </section>
      ))}
      <section className="panel grid gap-5">
        <h2 className="text-xl">Colour and theme</h2>
        <Field id="accent" label="Accent colour" hint="Used on main buttons and the playhead. Text on top switches between black and white so it stays readable." error={errors.accent}>
          <div className="flex items-center gap-3">
            <input id="accent" type="color" value={v.accent} onChange={(e) => set("accent", e.target.value)} className="h-11 w-16 cursor-pointer rounded-lg border-[1.5px] border-control bg-transparent p-1" />
            <span className="tabular-nums">{v.accent}</span>
          </div>
        </Field>
        <fieldset>
          <legend className="field-label mb-2">Theme for new visitors</legend>
          <div className="flex gap-2">
            {(["dark", "light"] as const).map((t) => (
              <label key={t} className="chip cursor-pointer"><input type="radio" name="theme" className="sr-only" checked={v.theme === t} onChange={() => set("theme", t)} />{t === "dark" ? "Dark" : "Light"}</label>
            ))}
          </div>
        </fieldset>
      </section>
      <SaveBar dirty={dirty} busy={busy} />
    </form>
  );
}

export function SaveBar({ dirty, busy }: { dirty: boolean; busy: boolean }) {
  return (
    <div className="sticky bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-20 -mx-1 flex items-center justify-between gap-4 border-t border-line bg-page px-1 py-3 md:bottom-0">
      <p className="text-soft" role="status">{dirty ? "You have unsaved changes." : "Everything is saved."}</p>
      <button type="submit" className="btn btn-main" disabled={busy || !dirty}>{busy ? "Saving" : "Save changes"}</button>
    </div>
  );
}

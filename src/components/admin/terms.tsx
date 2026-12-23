"use client";
import { useEffect, useState, type ReactNode } from "react";
import { addCategory, deleteTerm, renameTerm, reorderCategories } from "@/app/admin/actions/site";
import type { Result } from "@/lib/result";
import { Pencil, Trash } from "../icons";
import { SortableList } from "./sortable";
import { useUi } from "./ui";

type Term = { id: string; name: string; count: number };
const LOST = "The site did not answer. Check your connection and try again.";

export function Terms({ categories, tags }: { categories: Term[]; tags: Term[] }) {
  const [order, setOrder] = useState(categories);
  useEffect(() => setOrder(categories), [categories]);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const { toast } = useUi();
  const run = async (job: Promise<Result>, done: string) => {
    const r = await job.catch(() => null);
    toast(r?.ok ? done : r?.error ?? LOST, !r?.ok);
    return Boolean(r?.ok);
  };
  return (
    <div className="mt-6 grid items-start gap-5 lg:grid-cols-2">
      <section className="panel">
        <h2 className="text-xl">Categories</h2>
        <p className="field-hint mb-5 mt-1">These are the filter buttons on your site, in this order. A category shows once a published video uses it.</p>
        <SortableList items={order} label={(c) => c.name} onReorder={(next) => {
          const before = order;
          setOrder(next);
          void run(reorderCategories(next.map((c) => c.id)), "Order saved.").then((ok) => { if (!ok) setOrder(before); });
        }} render={(c, handle) => <TermRow term={c} kind="categories" handle={handle} run={run} />} />
        <form className="mt-5 flex gap-2" onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          if (await run(addCategory(name), "Category added.")) setName("");
          setBusy(false);
        }}>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="New category" aria-label="New category name" maxLength={40} />
          <button className="btn" disabled={busy || !name.trim()}>Add</button>
        </form>
      </section>
      <section className="panel">
        <h2 className="text-xl">Tags</h2>
        <p className="field-hint mb-5 mt-1">Tags help visitors find a video with search. Add new ones while editing a video.</p>
        {tags.length ? <ul className="grid gap-2">{tags.map((t) => <li key={t.id}><TermRow term={t} kind="tags" run={run} /></li>)}</ul> : <p className="text-soft">No tags yet.</p>}
      </section>
    </div>
  );
}

function TermRow({ term, kind, handle, run }: { term: Term; kind: "categories" | "tags"; handle?: ReactNode; run: (job: Promise<Result>, done: string) => Promise<boolean> }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(term.name);
  const { ask } = useUi();
  return (
    <div className="flex min-h-14 items-center gap-1 rounded-xl bg-page px-2">
      {handle}
      {editing ? (
        <form className="flex flex-1 gap-2" onSubmit={async (e) => { e.preventDefault(); if (await run(renameTerm(kind, term.id, name), "Name saved.")) setEditing(false); }}>
          <input autoFocus className="input" value={name} onChange={(e) => setName(e.target.value)} aria-label={`New name for ${term.name}`} maxLength={40}
            onKeyDown={(e) => { if (e.key === "Escape") { setEditing(false); setName(term.name); } }} />
          <button className="btn btn-main">Save</button>
        </form>
      ) : (
        <>
          <span className="min-w-0 flex-1 truncate px-2 font-semibold">{term.name}</span>
          <span className="flex-none text-sm text-soft">{term.count === 1 ? "1 video" : `${term.count} videos`}</span>
          <button type="button" className="btn btn-icon border-transparent" aria-label={`Rename ${term.name}`} onClick={() => setEditing(true)}><Pencil /></button>
          <button type="button" className="btn btn-icon border-transparent" aria-label={`Delete ${term.name}`} onClick={async () => {
            const used = term.count ? ` It is removed from ${term.count === 1 ? "1 video" : `${term.count} videos`}. The videos stay.` : "";
            if (await ask({ title: `Delete ${term.name}?`, body: `This cannot be undone.${used}`, confirm: "Delete" })) await run(deleteTerm(kind, term.id), "Deleted.");
          }}><Trash /></button>
        </>
      )}
    </div>
  );
}

"use server";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { basicsSchema } from "@/lib/content";
import { refreshSite } from "@/lib/refresh";
import { fail, type Result } from "@/lib/result";
import { slugify } from "@/lib/slug";

export async function saveBasics(input: Record<string, string>): Promise<Result> {
  const { db } = await requireAdmin();
  const p = basicsSchema.safeParse(input);
  if (!p.success) return fail("Some fields need fixing.", Object.fromEntries(p.error.issues.map((i) => [String(i.path[0]), i.message])));
  const { error } = await db.from("site_content").upsert({ key: "basics", value: p.data });
  if (error) return fail(error.message);
  refreshSite();
  return { ok: true };
}

const name = z.string().trim().min(1, "Type a name first.").max(40, "Keep it under 40 characters.");
const table = z.enum(["categories", "tags"]);

export async function addCategory(raw: string): Promise<Result> {
  const { db } = await requireAdmin();
  const p = name.safeParse(raw);
  if (!p.success) return fail(p.error.issues[0]!.message);
  const { data: last } = await db.from("categories").select("position").order("position", { ascending: false }).limit(1).maybeSingle();
  const { error } = await db.from("categories").insert({ name: p.data, slug: slugify(p.data), position: (last?.position ?? 0) + 1 });
  if (error) return fail(error.code === "23505" ? `You already have "${p.data}".` : error.message);
  refreshSite();
  return { ok: true };
}

export async function renameTerm(kind: "categories" | "tags", id: string, raw: string): Promise<Result> {
  const { db } = await requireAdmin();
  const p = name.safeParse(raw);
  if (!p.success) return fail(p.error.issues[0]!.message);
  const { error } = await db.from(table.parse(kind)).update({ name: p.data, slug: slugify(p.data) }).eq("id", id);
  if (error) return fail(error.code === "23505" ? `You already have "${p.data}".` : error.message);
  refreshSite();
  return { ok: true };
}

export async function deleteTerm(kind: "categories" | "tags", id: string): Promise<Result> {
  const { db } = await requireAdmin();
  const { error } = await db.from(table.parse(kind)).delete().eq("id", id);
  if (error) return fail(error.message);
  refreshSite();
  return { ok: true };
}

export async function reorderCategories(ids: string[]): Promise<Result> {
  const { db } = await requireAdmin();
  const { error } = await db.rpc("reorder_categories", { p_ids: z.array(z.uuid()).max(200).parse(ids) });
  if (error) return fail(error.message);
  refreshSite();
  return { ok: true };
}

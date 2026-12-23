import { Terms } from "@/components/admin/terms";
import { requireAdmin } from "@/lib/auth";

export default async function CategoriesPage() {
  const { db } = await requireAdmin();
  const [cats, tags] = await Promise.all([
    db.from("categories").select("id,name,video_categories(count)").order("position"),
    db.from("tags").select("id,name,video_tags(count)").order("name"),
  ]);
  if (cats.error || tags.error) throw new Error((cats.error ?? tags.error)!.message);
  return (
    <>
      <h1 className="text-3xl sm:text-4xl">Categories and tags</h1>
      <Terms
        categories={cats.data.map((c) => ({ id: c.id, name: c.name, count: c.video_categories[0]?.count ?? 0 }))}
        tags={tags.data.map((t) => ({ id: t.id, name: t.name, count: t.video_tags[0]?.count ?? 0 }))}
      />
    </>
  );
}

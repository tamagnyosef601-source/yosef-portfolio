import { notFound } from "next/navigation";
import { z } from "zod";
import { VideoEditor } from "@/components/admin/video-editor";
import { getAdminVideo } from "@/lib/admin-videos";
import { requireAdmin } from "@/lib/auth";

export default async function EditVideoPage({ params }: { params: Promise<{ id: string }> }) {
  const { db } = await requireAdmin();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const [video, categories, tags] = await Promise.all([
    getAdminVideo(db, id),
    db.from("categories").select("id,name").order("position"),
    db.from("tags").select("name").order("name"),
  ]);
  if (!video) notFound();
  return <VideoEditor key={video.id} video={video} categories={categories.data ?? []} allTags={tags.data?.map((t) => t.name) ?? []} />;
}

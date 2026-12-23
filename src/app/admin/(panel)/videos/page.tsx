import { VideoList } from "@/components/admin/video-list";
import { listAdminVideos } from "@/lib/admin-videos";
import { requireAdmin } from "@/lib/auth";
import { missingBunnyEnv } from "@/lib/env";

export default async function VideosPage() {
  const { db } = await requireAdmin();
  return <VideoList videos={await listAdminVideos(db)} missing={missingBunnyEnv()} />;
}

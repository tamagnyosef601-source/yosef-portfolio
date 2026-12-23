import { SiteForm } from "@/components/admin/site-form";
import { requireAdmin } from "@/lib/auth";
import { getBasics } from "@/lib/content";

export default async function SitePage() {
  await requireAdmin();
  return <><h1 className="text-3xl sm:text-4xl">Site text</h1><SiteForm basics={await getBasics()} /></>;
}

import type { ReactNode } from "react";
import { AdminNav } from "@/components/admin/nav";
import { UiProvider } from "@/components/admin/ui";
import { UploadsProvider } from "@/components/admin/uploads";
import { requireAdmin } from "@/lib/auth";
import { getBasics } from "@/lib/content";

export default async function PanelLayout({ children }: { children: ReactNode }) {
  await requireAdmin();
  const basics = await getBasics();
  return (
    <UiProvider>
      <AdminNav name={basics.name} />
      <main className="shell max-w-6xl pb-32 pt-7 md:pb-20"><UploadsProvider>{children}</UploadsProvider></main>
    </UiProvider>
  );
}

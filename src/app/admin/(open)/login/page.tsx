import { LoginForm } from "@/components/admin/auth-forms";
import { redirect } from "next/navigation";
import { getAdmin } from "@/lib/auth";
export default async function Page() {
  if (await getAdmin()) redirect("/admin");
  return <><h1 className="text-4xl">Log in</h1><LoginForm /></>;
}

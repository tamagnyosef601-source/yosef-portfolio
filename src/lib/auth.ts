import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { missingEnv } from "./env";
import { sessionClient } from "./supabase/server";

/** The logged-in admin, or null. Asks Supabase each time, so a stolen or old cookie is not enough. */
export const getAdmin = cache(async () => {
  if (missingEnv().length) return null;
  const db = await sessionClient();
  const { data } = await db.auth.getUser();
  if (!data.user) return null;
  const { data: isAdmin } = await db.rpc("is_admin");
  return isAdmin ? { db, user: data.user } : null;
});

/** First line of every admin page and every admin action. */
export async function requireAdmin() {
  const admin = await getAdmin();
  if (!admin) redirect("/admin/login");
  return admin;
}

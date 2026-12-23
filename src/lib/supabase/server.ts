import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { Database } from "../database.types";
import { env } from "../env";

export const sessionCookieOptions = {
  httpOnly: true, // page scripts can never read the login
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production" && !env.siteUrl.startsWith("http://localhost"),
  path: "/",
};

/** Acts as whoever is logged in. The database rules still decide what is allowed. */
export async function sessionClient() {
  const store = await cookies();
  return createServerClient<Database>(env.supabaseUrl, env.supabaseKey, {
    cookieOptions: sessionCookieOptions,
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          for (const { name, value, options } of list) store.set(name, value, options);
        } catch {
          // Pages cannot set cookies. src/proxy.ts refreshes the session instead.
        }
      },
    },
  });
}
export type SessionClient = Awaited<ReturnType<typeof sessionClient>>;

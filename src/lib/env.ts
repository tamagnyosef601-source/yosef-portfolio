import "server-only";

const read = (name: string) => process.env[name]?.trim() || undefined;

/** Names of required settings that are missing, so the site can say what to fix instead of crashing. */
export function missingEnv(): string[] {
  return [
    "NEXT_PUBLIC_SUPABASE_URL",
    "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
    "SUPABASE_SECRET_KEY",
  ].filter((name) => !read(name));
}

export function missingBunnyEnv(): string[] {
  return ["BUNNY_LIBRARY_ID", "BUNNY_API_KEY", "BUNNY_CDN_HOSTNAME"].filter((name) => !read(name));
}

function required(name: string): string {
  const value = read(name);
  if (!value) throw new Error(`Missing environment variable: ${name}`);
  return value;
}

export const env = {
  get siteUrl() {
    const url =
      read("NEXT_PUBLIC_SITE_URL") ??
      (read("VERCEL_PROJECT_PRODUCTION_URL") && `https://${read("VERCEL_PROJECT_PRODUCTION_URL")}`) ??
      "http://localhost:3000";
    return url.replace(/\/+$/, "");
  },
  get supabaseUrl() { return required("NEXT_PUBLIC_SUPABASE_URL"); },
  get supabaseKey() { return required("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"); },
  get supabaseSecret() { return required("SUPABASE_SECRET_KEY"); },
  get bunny() {
    const host = required("BUNNY_CDN_HOSTNAME").replace(/^https?:\/\//, "").replace(/\/+$/, "");
    return {
      libraryId: required("BUNNY_LIBRARY_ID"),
      apiKey: required("BUNNY_API_KEY"),
      readOnlyKey: read("BUNNY_READONLY_API_KEY"),
      apiBase: read("BUNNY_API_BASE") ?? "https://video.bunnycdn.com",
      cdnBase: read("BUNNY_CDN_BASE") ?? `https://${host}`,
    };
  },
};

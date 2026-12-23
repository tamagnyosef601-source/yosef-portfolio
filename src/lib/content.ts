import "server-only";
import { cache } from "react";
import { z } from "zod";
import { env, missingEnv } from "./env";
import { publicClient } from "./supabase/public";

const line = (max: number) => z.string().trim().max(max);

/** Every word and setting shown on the Phase 1 site. The defaults are only used until you save your own. */
export const basicsSchema = z.object({
  name: line(60).min(1, "Add your name."),
  headline: line(200).min(1, "Add a headline."),
  intro: line(400),
  workButton: line(40),
  hireButton: line(40),
  email: z.union([z.literal(""), z.email("This email address does not look right.")]),
  workHeading: line(80),
  searchLabel: line(60),
  emptyWork: line(200),
  noMatches: line(200),
  footer: line(200),
  accent: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Pick a colour.").transform((s) => s.toLowerCase()),
  theme: z.enum(["dark", "light"]),
  seoTitle: line(70),
  seoDescription: line(200),
});
export type Basics = z.infer<typeof basicsSchema>;

export const defaultBasics: Basics = {
  name: "Yosef",
  headline: "Video ads\nand AI video,\nfirst cut in 24–48 hours",
  intro: "I edit short-form ads, VSLs and UGC-style content, and I make AI-generated video. Flat price per project.",
  workButton: "View my work",
  hireButton: "Hire me",
  email: "",
  workHeading: "Work",
  searchLabel: "Search videos",
  emptyWork: "The first videos are on their way.",
  noMatches: "No videos match. Clear the filters to see everything.",
  footer: "Yosef. Freelance video editor and AI content creator, GMT+3.",
  accent: "#ffcb05",
  theme: "dark",
  seoTitle: "Yosef, video editor and AI content creator",
  seoDescription: "Short-form ads, VSLs, UGC-style content and AI-generated video. First cut in 24 to 48 hours, flat price per project.",
};

export const getBasics = cache(async (): Promise<Basics> => {
  if (missingEnv().length) return defaultBasics;
  const { data, error } = await publicClient().from("site_content").select("value").eq("key", "basics").maybeSingle();
  if (error) {
    console.error("site text could not be loaded", error.message);
    return defaultBasics;
  }
  const merged = basicsSchema.safeParse({ ...defaultBasics, ...((data?.value as object) ?? {}) });
  return merged.success ? merged.data : defaultBasics;
});

export const siteUrl = () => env.siteUrl;

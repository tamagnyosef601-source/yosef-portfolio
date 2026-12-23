import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, it } from "vitest";
import { EMAIL, PASSWORD, resetDatabase, sql } from "../e2e/admin-user";

/** Talks to the database directly, the way an attacker with the public key would. */
process.loadEnvFile(".env.local");
const make = () => createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } });
let visitor: SupabaseClient; let stranger: SupabaseClient; let admin: SupabaseClient;
const TABLES = ["admins", "site_content", "media", "video_files", "videos", "categories", "tags", "video_categories", "video_tags", "rate_limits"];
const ids: Record<string, string> = {};

beforeAll(async () => {
  await resetDatabase();
  visitor = make(); stranger = make(); admin = make();
  expect((await stranger.auth.signInWithPassword({ email: "stranger@example.test", password: PASSWORD })).error).toBeNull();
  expect((await admin.auth.signInWithPassword({ email: EMAIL, password: PASSWORD })).error).toBeNull();
  const media = (n: string) => sql(`insert into media (name,width,height,widths) values ('${n}',720,1280,'{720}') returning id`);
  const file = (state: string, poster: string) => sql(`insert into video_files (provider,provider_id,state,width,height,file_name,poster_id) values ('bunny','secret-${state}-${poster.slice(0, 4)}','${state}',720,1280,'private-name.mp4','${poster}') returning id`);
  for (const [slug, status, state] of [["live", "published", "ready"], ["draft", "draft", "ready"], ["hidden", "hidden", "ready"], ["cooking", "published", "processing"]] as const) {
    ids[`m-${slug}`] = media(slug);
    ids[`f-${slug}`] = file(state, ids[`m-${slug}`]!);
    ids[slug] = sql(`insert into videos (slug,title,status,file_id) values ('${slug}','${slug}','${status}','${ids[`f-${slug}`]}') returning id`);
    const tag = sql(`insert into tags (name,slug) values ('${slug}','${slug}') returning id`);
    sql(`insert into video_tags values ('${ids[slug]}','${tag}')`);
  }
});

describe("visitors", () => {
  it("see only published videos that are ready", async () => {
    expect((await visitor.from("videos").select("slug")).data).toEqual([{ slug: "live" }]);
    expect((await visitor.from("video_files").select("id")).data).toEqual([{ id: ids["f-live"] }]);
    expect((await visitor.from("media").select("name")).data).toEqual([{ name: "live" }]);
    expect((await visitor.from("tags").select("name")).data).toEqual([{ name: "live" }]);
    expect((await visitor.from("video_tags").select("video_id")).data).toEqual([{ video_id: ids.live }]);
  });
  it("cannot read private columns", async () => {
    for (const c of ["file_name", "file_size", "error", "progress"]) expect((await visitor.from("video_files").select(c)).error?.code).toBe("42501");
    expect((await visitor.from("videos").select("pending_file_id")).error?.code).toBe("42501");
    expect((await visitor.from("videos").select("*")).error?.code).toBe("42501");
  });
  it("cannot read the admin list or rate limits", async () => {
    for (const t of ["admins", "rate_limits"]) expect((await visitor.from(t).select("*")).error?.code).toBe("42501");
  });
});

describe.each([["a visitor", () => visitor], ["a logged-in account that is not the admin", () => stranger]])("%s", (_n, who) => {
  it("cannot change any table", async () => {
    for (const t of TABLES) {
      const before = sql(`select md5(coalesce(string_agg(x::text, ',' order by x::text), '')) from public.${t} x`);
      const c = who().from(t);
      const key = ({ admins: "user_id", site_content: "key", rate_limits: "key", video_tags: "video_id", video_categories: "video_id" } as Record<string, string>)[t] ?? "id";
      await c.delete().not(key, "is", null);
      await c.update({ name: "hacked", title: "hacked", value: {}, status: "published" }).not(key, "is", null);
      await who().from(t).update({ position: 99 }).not(key, "is", null);
      const add = await who().from(t).insert({ name: "x", slug: "x", title: "x", key: "x", value: {} });
      expect(add.error, t).not.toBeNull();
      expect(sql(`select md5(coalesce(string_agg(x::text, ',' order by x::text), '')) from public.${t} x`), t).toBe(before);
    }
  });
  it("cannot make itself admin or call server functions", async () => {
    for (const [fn, args] of [["make_admin", { p_email: "stranger@example.test" }], ["hit_rate_limit", { p_key: "a", p_max: 1, p_window_seconds: 1 }]] as const)
      expect((await who().rpc(fn, args)).error?.code).toBe("42501");
    await who().rpc("reorder_videos", { p_ids: [ids.live] });
    expect(sql("select position from videos where slug='live'")).toBe("0");
    expect(sql("select count(*) from admins")).toBe("1");
  });
  it("cannot add, list or delete images in storage", async () => {
    const s = who().storage.from("images");
    expect((await s.upload("x/360.webp", new Blob(["x"], { type: "image/webp" }))).error).not.toBeNull();
    const own = await admin.storage.from("images").upload(`t-${Math.random()}/360.webp`, new Blob(["x"], { type: "image/webp" }));
    expect(own.error).toBeNull();
    expect((await s.list()).data ?? []).toEqual([]);
    await s.remove([own.data!.path]);
    expect(sql(`select count(*) from storage.objects where name='${own.data!.path}'`)).toBe("1");
    await admin.storage.from("images").remove([own.data!.path]);
  });
});

describe("accounts", () => {
  it("a stranger's account sees no videos at all through the admin role", async () => {
    expect((await stranger.from("videos").select("slug")).data).toEqual([]);
    expect((await stranger.rpc("is_admin")).data).toBe(false);
  });
  it("nobody can sign up", async () => {
    const r = await make().auth.signUp({ email: "new@example.test", password: PASSWORD });
    expect(r.error).not.toBeNull();
  });
  it("the admin sees everything", async () => {
    expect((await admin.from("videos").select("slug").order("slug")).data?.map((v) => v.slug)).toEqual(["cooking", "draft", "hidden", "live"]);
    expect((await admin.from("admins").select("*")).error?.code).toBe("42501");
  });
});

describe("rate limit", () => {
  it("counts, blocks, then opens again", () => {
    const hit = (w = 60) => sql(`select hit_rate_limit('k',2,${w})`);
    expect([hit(), hit(), hit()]).toEqual(["t", "t", "f"]);
    sql("update rate_limits set window_start = now() - interval '2 minutes' where key='k'");
    expect(hit()).toBe("t");
  });
});

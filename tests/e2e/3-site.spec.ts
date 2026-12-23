import AxeBuilder from "@axe-core/playwright";
import { devices, expect, test } from "@playwright/test";
import { openAdmin } from "./helpers";

test("search, category and shape filters", async ({ page }) => {
  await page.goto("/");
  const cards = page.locator("#work li");
  const all = await cards.count();
  expect(all).toBeGreaterThanOrEqual(5);
  await page.getByLabel("Search videos").fill("sneakers"); // a tag
  await expect(cards).toHaveCount(1);
  await page.getByRole("button", { name: "Clear search" }).click();
  await expect(cards).toHaveCount(all);
  await page.getByRole("button", { name: "Square" }).click();
  await expect(cards).toHaveCount(1);
  await expect(page).toHaveURL(/shape=square/);
  await page.reload();
  await expect(cards).toHaveCount(1); // the link keeps the filter
  await page.getByLabel("Search videos").fill("nothing like this");
  await expect(page.getByText("No videos match.")).toBeVisible();
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(cards).toHaveCount(all);
});

test("cards never overlap or leave their shape at any width", async ({ page }) => {
  await page.goto("/");
  for (const width of [320, 390, 799, 800, 1100, 1399, 1400, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await page.waitForTimeout(400);
    const r = await page.evaluate(() => {
      const boxes = [...document.querySelectorAll("#work li")].map((e) => e.getBoundingClientRect());
      const hits = boxes.some((a, i) => boxes.some((b, j) => j > i && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1));
      const list = document.querySelector(".masonry")!.getBoundingClientRect();
      const spill = Math.max(...boxes.map((b) => b.bottom)) - list.bottom;
      const lines = [...document.querySelectorAll(".headline span")].map((s) => { const g = document.createRange(); g.selectNodeContents(s); return g.getBoundingClientRect().right - s.parentElement!.getBoundingClientRect().right; });
      return { hits, spill, sideways: document.documentElement.scrollWidth - innerWidth, headline: Math.max(...lines) };
    });
    expect(r, `at ${width}px`).toMatchObject({ hits: false });
    expect(r.spill, `at ${width}px`).toBeLessThanOrEqual(1);
    expect(r.sideways, `at ${width}px`).toBeLessThanOrEqual(0);
    expect(r.headline, `at ${width}px`).toBeLessThanOrEqual(0.5);
  }
});

test("nothing jumps while the page loads", async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { cls: number }).cls = 0;
    new PerformanceObserver((l) => { for (const e of l.getEntries() as unknown as { value: number; hadRecentInput: boolean }[]) if (!e.hadRecentInput) (window as unknown as { cls: number }).cls += e.value; }).observe({ type: "layout-shift", buffered: true });
  });
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  expect(await page.evaluate(() => (window as unknown as { cls: number }).cls)).toBeLessThan(0.02);
});

test("no video is downloaded until it is needed; hover plays silently on desktop only", async ({ page, browser }) => {
  const streams: string[] = [];
  page.on("request", (r) => { if (/\.(m3u8|ts|mp4)/.test(r.url())) streams.push(r.url()); });
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  expect(streams).toEqual([]);
  await page.locator("#work li a").first().hover();
  const v = page.locator("#work li video").first();
  await expect.poll(() => v.evaluate((x: HTMLVideoElement) => x.currentTime)).toBeGreaterThan(0.1);
  expect(await v.evaluate((x: HTMLVideoElement) => x.muted)).toBe(true);
  await page.mouse.move(0, 0);
  await expect(page.locator("#work li video")).toHaveCount(0);

  const calm = await (await browser.newContext({ reducedMotion: "reduce" })).newPage();
  await calm.goto("/");
  await calm.locator("#work li a").first().hover();
  await calm.waitForTimeout(600);
  await expect(calm.locator("#work li video")).toHaveCount(0);
});

test("the theme switch is remembered", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.getByRole("button", { name: "Switch between dark and light" }).click();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
});

test("site text, colour and theme save and show up straight away", async ({ page, browser }) => {
  await openAdmin(page);
  await page.goto("/admin/site");
  await page.getByLabel("Headline").fill("SAMPLE headline\nin two lines");
  await page.getByLabel("Contact email").fill("not an email");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("This email address does not look right.")).toBeVisible();
  await page.getByLabel("Contact email").fill("hello@example.test");
  await page.getByLabel("Accent colour").fill("#0b3d91");
  await page.getByText("Light", { exact: true }).click();
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Saved. Your site is updated.")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Headline")).toHaveValue("SAMPLE headline\nin two lines");

  const visitor = await browser.newPage();
  await visitor.goto("/");
  await expect(visitor.getByRole("heading", { level: 1 })).toContainText("SAMPLE headline");
  await expect(visitor.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(visitor.getByRole("link", { name: "Hire me" }).first()).toHaveAttribute("href", "mailto:hello@example.test");
  await expect(visitor.getByRole("link", { name: "Hire me" }).first()).toHaveCSS("color", "rgb(255, 255, 255)");

  await page.getByLabel("Headline").fill("Video ads\nand AI video,\nfirst cut in 24–48 hours");
  await page.getByLabel("Contact email").fill("");
  await page.getByLabel("Accent colour").fill("#ffcb05");
  await page.getByText("Dark", { exact: true }).click();
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Everything is saved.")).toBeVisible();
});

test("categories: add, rename, reorder, delete", async ({ page }) => {
  await openAdmin(page);
  await page.goto("/admin/categories");
  await page.getByLabel("New category name").fill("SAMPLE trailers");
  await page.getByRole("button", { name: "Add" }).click();
  await expect(page.getByText("Category added.")).toBeVisible();
  await page.getByLabel("New category name").fill("sample trailers");
  await page.getByRole("button", { name: "Add" }).click();
  await expect(page.getByText('You already have "sample trailers".')).toBeVisible();
  await page.getByRole("button", { name: "Rename SAMPLE trailers" }).click();
  await page.getByLabel("New name for SAMPLE trailers").fill("SAMPLE teasers");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("button", { name: "Delete SAMPLE teasers" })).toBeVisible();
  await page.getByRole("button", { name: "Move SAMPLE teasers" }).focus();
  await page.keyboard.press("Space"); await page.waitForTimeout(250);
  await page.keyboard.press("ArrowUp"); await page.waitForTimeout(250);
  await page.keyboard.press("Space");
  await expect(page.getByText("Order saved.")).toBeVisible();
  await page.getByRole("button", { name: "Delete SAMPLE teasers" }).click();
  await page.locator("dialog").getByRole("button", { name: "Delete" }).click();
  await expect(page.getByRole("button", { name: "Delete SAMPLE teasers" })).toHaveCount(0);
});

test("unknown addresses get the designed 404 page", async ({ page }) => {
  for (const path of ["/nope", "/work/nope", "/a/b/c"]) {
    expect((await page.goto(path))!.status(), path).toBe(404);
    await expect(page.getByRole("link", { name: "See all videos" })).toBeVisible();
  }
});

test("accessibility checks pass in both themes, on phone and desktop", async ({ browser }) => {
  const { defaultBrowserType: _, ...iphone } = devices["iPhone 13"];
  for (const options of [iphone, { viewport: { width: 1280, height: 800 } }]) {
    const context = await browser.newContext({ ...options, reducedMotion: "reduce" });
    const page = await context.newPage();
    await openAdmin(page);
    for (const path of ["/", "/work/sample-vertical-ad", "/admin/videos", "/admin/site", "/admin/categories", "/admin/account", "edit"]) {
      if (path === "edit") { await page.goto("/admin/videos"); await page.getByRole("link", { name: "Edit SAMPLE summer ad" }).click(); await expect(page.getByLabel("Title")).toBeVisible(); }
      else { await page.goto(path); await expect(page.locator("h1")).toBeVisible(); }
      for (const theme of ["dark", "light"]) {
        await page.evaluate((t) => { document.documentElement.dataset.theme = t; }, theme);
        await page.waitForTimeout(50);
        const { violations } = await new AxeBuilder({ page }).analyze();
        expect(violations.map((v) => `${path} ${theme} ${v.id}: ${v.nodes[0]?.html.slice(0, 160)}`)).toEqual([]);
      }
    }
    await context.close();
  }
});

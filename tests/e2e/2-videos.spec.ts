import { devices, expect, test, type Page } from "@playwright/test";
import { copyFileSync, appendFileSync, rmSync } from "node:fs";
import { sql } from "./admin-user";
import { bunny, cutConnections, file, openAdmin, ready, row, upload } from "./helpers";

/** Compares the box, the thumbnail and the playing video with the real shape. */
async function expectTrueShape(page: Page, slug: string, aspect: number) {
  await page.goto("/");
  const card = page.locator(`a[href="/work/${slug}"] [data-frame]`);
  await card.scrollIntoViewIfNeeded();
  const box = (await card.boundingBox())!;
  expect(box.width / box.height).toBeCloseTo(aspect, 1);
  const img = card.locator("img");
  await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true);
  expect(await img.evaluate((i: HTMLImageElement) => i.naturalWidth / i.naturalHeight)).toBeCloseTo(aspect, 1);

  await page.goto(`/work/${slug}`);
  await page.getByRole("button", { name: /^Play / }).click();
  const video = page.locator("[data-player] video");
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime), { timeout: 15_000 }).toBeGreaterThan(0.2);
  const shapes = await video.evaluate((v: HTMLVideoElement) => {
    const r = v.getBoundingClientRect();
    return { box: r.width / r.height, video: v.videoWidth / v.videoHeight, fits: r.width <= innerWidth && r.height <= innerHeight };
  });
  expect(shapes.box / shapes.video).toBeCloseTo(1, 1); // same shape means no black bars
  expect(shapes.fits).toBe(true);
}

test("from a phone: upload a vertical video, publish it, see it in a tall box", async ({ browser }) => {
  const { defaultBrowserType: _, ...iphone } = devices["iPhone 13"];
  const context = await browser.newContext(iphone);
  const page = await context.newPage();
  await openAdmin(page);
  await upload(page, "vertical ad.mp4", "SAMPLE vertical ad");
  await ready(page, "SAMPLE vertical ad");

  await page.goto("/");
  await expect(page.locator('a[href="/work/sample-vertical-ad"]')).toHaveCount(0); // drafts stay private
  expect((await page.goto("/work/sample-vertical-ad"))!.status()).toBe(404);

  await page.goto("/admin/videos");
  await row(page, "SAMPLE vertical ad").getByRole("button", { name: "Publish" }).tap();
  await expect(page.getByText("Published. It is on your site.")).toBeVisible();
  await expectTrueShape(page, "sample-vertical-ad", 9 / 16);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await context.close();
});

test("several files at once, every shape, including a sideways phone clip and WEBM", async ({ page }) => {
  await openAdmin(page);
  await page.getByTestId("file-input").setInputFiles(["skincare UGC.mp4", "square promo.mp4", "wide VSL.mp4", "phone clip.mov", "web clip.webm"].map(file));
  for (const title of ["skincare UGC", "square promo", "wide VSL", "phone clip", "web clip"]) {
    await expect(row(page, `SAMPLE ${title}`)).toBeVisible();
    await ready(page, `SAMPLE ${title}`);
  }
  for (const [title, slug, aspect] of [["skincare UGC", "skincare-ugc", 0.8], ["square promo", "square-promo", 1], ["wide VSL", "wide-vsl", 16 / 9], ["phone clip", "phone-clip", 9 / 16], ["web clip", "web-clip", 16 / 9]] as const) {
    await row(page, `SAMPLE ${title}`).getByRole("button", { name: "Publish" }).click();
    await expect(row(page, `SAMPLE ${title}`)).toContainText("On your site");
    await expectTrueShape(page, `sample-${slug}`, aspect);
    await page.goto("/admin/videos");
  }
});

test("pause, a cut connection and a page refresh never restart an upload", async ({ page }) => {
  // A playable video with 60 MB of padding, so there is time to interrupt it.
  const big = "tests/fixtures/SAMPLE big file.mp4";
  copyFileSync(file("vertical ad.mp4"), big);
  const pad = Buffer.alloc(60 * 1024 * 1024); pad.writeUInt32BE(pad.length, 0); pad.write("free", 4);
  appendFileSync(big, pad);
  const mine = async () => { const v = (await bunny()).videos.at(-1)!; return v; };
  try {
    await bunny({ bytesPerSecond: 12_000_000, bytesReceived: 0 });
    await openAdmin(page);
    await page.getByTestId("file-input").setInputFiles(big);
    await expect.poll(async () => (await mine()).sent).toBeGreaterThan(5_000_000);

    await page.getByRole("button", { name: "Pause" }).click();
    await expect(page.getByText(/Paused at \d+%/)).toBeVisible();
    await page.waitForTimeout(500);
    const paused = (await mine()).sent;
    await page.waitForTimeout(700);
    expect((await mine()).sent).toBe(paused);
    await page.getByRole("button", { name: "Continue" }).click();
    await expect.poll(async () => (await mine()).sent).toBeGreaterThan(paused + 3_000_000);

    await cutConnections(); // the internet drops for a moment
    const cut = (await mine()).sent;
    await expect.poll(async () => (await mine()).sent, { timeout: 20_000 }).toBeGreaterThan(cut + 3_000_000);

    page.on("dialog", (d) => void d.accept());
    await page.reload(); // the page closes completely
    const beforeRefresh = (await mine()).sent;
    await expect(row(page, "SAMPLE big file")).toContainText("Upload stopped");
    await row(page, "SAMPLE big file").locator("input[type=file]").setInputFiles(file("wide VSL.mp4"));
    await expect(page.getByText("Choose the same file to continue: SAMPLE big file.mp4")).toBeVisible();
    await bunny({ bytesPerSecond: 0 });
    await row(page, "SAMPLE big file").locator("input[type=file]").setInputFiles(big);
    await ready(page, "SAMPLE big file");
    expect(beforeRefresh).toBeGreaterThan(8_000_000);
    const { bytesReceived } = await bunny();
    const v = await mine();
    expect(v.sent).toBe(v.size);
    expect(bytesReceived).toBe(v.size); // not one byte was sent twice
  } finally {
    await bunny({ bytesPerSecond: 0 });
    rmSync(big, { force: true });
  }
  await row(page, "SAMPLE big file").getByRole("button", { name: /^Delete/ }).click();
  await page.getByRole("button", { name: "Delete video" }).click();
  await expect(row(page, "SAMPLE big file")).toHaveCount(0);
});

test("wrong files are refused with a reason, and an upload can be cancelled", async ({ page }) => {
  await openAdmin(page);
  await page.getByTestId("file-input").setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.alloc(2000) });
  await expect(page.getByText("notes.txt: Use an MP4, MOV or WEBM file.")).toBeVisible();
  const before = (await bunny()).videos.length;
  await bunny({ bytesPerSecond: 100_000 });
  await page.getByTestId("file-input").setInputFiles(file("wide VSL.mp4"));
  await expect(page.getByText(/\d+% of 2 MB/)).toBeVisible();
  await page.locator("[data-upload]").getByRole("button", { name: "Cancel upload" }).click();
  await page.locator("dialog").getByRole("button", { name: "Cancel upload" }).click();
  await expect(page.locator("[data-upload]")).toHaveCount(0);
  await bunny({ bytesPerSecond: 0 });
  await expect.poll(async () => (await bunny()).videos.length).toBe(before); // nothing left behind at Bunny
  await expect(row(page, "SAMPLE wide VSL")).toHaveCount(1);
});

test("a broken video says what to do", async ({ page }) => {
  await openAdmin(page);
  await page.getByTestId("file-input").setInputFiles({ name: "SAMPLE broken.mp4", mimeType: "video/mp4", buffer: Buffer.alloc(50_000, 7) });
  await expect(row(page, "SAMPLE broken")).toContainText("Bunny could not read this video", { timeout: 30_000 });
  await row(page, "SAMPLE broken").getByRole("button", { name: /^Delete/ }).click();
  await page.getByRole("button", { name: "Delete video" }).click();
  await expect(row(page, "SAMPLE broken")).toHaveCount(0);
});

test("details save and stay after a refresh", async ({ page }) => {
  await openAdmin(page);
  await page.getByRole("link", { name: "Edit SAMPLE vertical ad" }).click();
  await page.getByLabel("Title").fill("SAMPLE summer ad");
  await page.getByLabel("Description").fill("SAMPLE text.\nSecond line.");
  await page.getByText("Ads", { exact: true }).click();
  await page.getByText("Shorts", { exact: true }).click();
  await page.getByLabel("Tags").fill("sneakers");
  await page.getByLabel("Tags").press("Enter");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Changes saved.")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Title")).toHaveValue("SAMPLE summer ad");
  await expect(page.getByLabel("Description")).toHaveValue("SAMPLE text.\nSecond line.");
  await expect(page.getByRole("checkbox", { name: "Ads" })).toBeChecked();
  await expect(page.getByRole("button", { name: "Remove sneakers" })).toBeVisible();
  // Taking things away saves too.
  await page.getByText("Shorts", { exact: true }).click();
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Everything is saved.")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("checkbox", { name: "Shorts" })).not.toBeChecked();

  await page.getByLabel("Link").fill("sample-wide-vsl");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Another video already uses this link.")).toBeVisible();
  await page.getByLabel("Title").fill("");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Add a title.")).toBeVisible();

  await page.goto("/work/sample-vertical-ad"); // the shared link still works
  await expect(page.getByRole("heading", { name: "SAMPLE summer ad" })).toBeVisible();
  await expect(page.getByText("Second line.")).toBeVisible();
});

test("thumbnails: pick a frame, upload with crop, go back to automatic", async ({ page }) => {
  await openAdmin(page);
  await page.getByRole("link", { name: "Edit SAMPLE summer ad" }).click();
  const thumb = page.getByAltText("Current thumbnail");
  const auto = await thumb.getAttribute("src");
  await page.getByRole("button", { name: "Pick a frame" }).click();
  await expect(page.getByLabel("Moment")).toBeEnabled();
  await page.getByLabel("Moment").fill("4");
  await page.getByRole("button", { name: "Use this frame" }).click();
  await expect(page.getByText("Thumbnail saved.")).toBeVisible();
  await expect.poll(() => thumb.getAttribute("src")).not.toBe(auto);
  const picked = await thumb.getAttribute("src");

  await page.getByTestId("thumb-input").setInputFiles(file("wide picture.jpg")); // wide picture, tall video
  const crop = page.getByTestId("cropper");
  await expect(crop).toBeVisible();
  const box = (await crop.boundingBox())!;
  expect(box.width / box.height).toBeCloseTo(9 / 16, 1);
  await page.mouse.move(box.x + 50, box.y + 50); await page.mouse.down(); await page.mouse.move(box.x + 5, box.y + 50, { steps: 4 }); await page.mouse.up();
  await crop.press("ArrowRight");
  await page.getByLabel("Zoom").fill("1.5");
  await page.getByRole("button", { name: "Use this crop" }).click();
  await expect(crop).toHaveCount(0);
  await expect.poll(() => thumb.getAttribute("src")).not.toBe(picked);
  expect(await thumb.evaluate((i: HTMLImageElement) => i.naturalWidth / i.naturalHeight)).toBeCloseTo(9 / 16, 1);
  await page.goto("/");
  const onSite = page.locator('a[href="/work/sample-vertical-ad"] img');
  expect(await onSite.getAttribute("src")).not.toBe(auto);

  await page.goBack();
  await page.getByRole("button", { name: "Use automatic" }).click();
  await expect.poll(() => thumb.getAttribute("src")).toBe(auto);
  // Old pictures are cleaned up, not left to fill your storage.
  expect(sql("select count(*) from media where id not in (select poster_id from video_files where poster_id is not null union select thumbnail_id from videos where thumbnail_id is not null)")).toBe("0");
});

test("the server refuses fake pictures and wrong shapes", async ({ page }) => {
  await openAdmin(page);
  const id = sql("select id from videos where slug='sample-vertical-ad'");
  const headers = { origin: "http://localhost:3000", "content-type": "image/jpeg" };
  const fake = await page.request.post(`/api/admin/images?use=custom&video=${id}`, { headers, data: "<script>alert(1)</script>" });
  expect(await fake.json()).toMatchObject({ ok: false, error: expect.stringContaining("not a picture") });
  const svg = await page.request.post(`/api/admin/images?use=custom&video=${id}`, { headers, data: '<svg xmlns="http://www.w3.org/2000/svg" width="9" height="16"/>' });
  expect(await svg.json()).toMatchObject({ ok: false });
  const { readFileSync } = await import("node:fs");
  const wide = await page.request.post(`/api/admin/images?use=custom&video=${id}`, { headers, data: readFileSync(file("wide picture.jpg")) });
  expect(await wide.json()).toMatchObject({ ok: false, error: expect.stringContaining("not the same shape") });
});

test("correct the shape by hand, then go back", async ({ page }) => {
  await openAdmin(page);
  await page.getByRole("link", { name: "Edit SAMPLE square promo" }).click();
  await page.getByRole("button", { name: "4:5" }).click();
  await expect(page.getByText("4:5, set by you")).toBeVisible();
  await expect(page.getByText("This picture is not the same shape as the video")).toBeVisible();
  await page.getByRole("button", { name: "Crop to fit" }).click();
  await page.getByRole("button", { name: "Use this crop" }).click();
  await expect(page.getByText("Thumbnail saved.")).toBeVisible();
  await expect(page.getByText("This picture is not the same shape")).toHaveCount(0);
  await page.goto("/");
  const box = (await page.locator('a[href="/work/sample-square-promo"] [data-frame]').boundingBox())!;
  expect(box.width / box.height).toBeCloseTo(0.8, 1);
  await page.goBack();
  await page.getByRole("button", { name: "Use detected shape" }).click();
  await expect(page.getByText("Back to the detected shape.")).toBeVisible();
  await page.getByRole("button", { name: "Use automatic" }).click();
  await expect(page.getByText("Using the automatic thumbnail.")).toBeVisible();
});

test("replace the file: same page and title, no gap on the live site, new shape", async ({ page, browser }) => {
  await openAdmin(page);
  const oldGuid = sql("select provider_id from video_files f join videos v on v.file_id=f.id where slug='sample-web-clip'");
  await page.getByRole("link", { name: "Edit SAMPLE web clip" }).click();
  await bunny({ holdEncoding: true });
  await page.getByTestId("replace-input").setInputFiles(file("skincare UGC.mp4"));
  await expect(page.getByText("The old one stays on your site until it is ready.")).toBeVisible();
  await expect(page.locator("[data-upload]")).toHaveCount(0);
  const visitor = await browser.newPage();
  await visitor.goto("/work/sample-web-clip");
  const live = async () => { await visitor.reload(); const b = (await visitor.locator("[data-player]").boundingBox())!; return b.width / b.height; };
  expect(await live()).toBeCloseTo(16 / 9, 1);
  await bunny({ holdEncoding: false });
  await expect.poll(live, { timeout: 30_000 }).toBeCloseTo(0.8, 1);
  await expect(visitor.getByRole("heading", { name: "SAMPLE web clip" })).toBeVisible();
  expect((await bunny()).videos.some((v) => v.guid === oldGuid)).toBe(false); // the old file is gone from Bunny
});

test("Bunny's message publishes a video even with the admin closed", async ({ page, browser }) => {
  await bunny({ holdEncoding: true });
  await openAdmin(page);
  await upload(page, "wide VSL.mp4", "SAMPLE wide VSL");
  await expect(page.locator("[data-upload]")).toHaveCount(0);
  const slug = sql("select slug from videos v join video_files f on f.id=v.file_id where state='processing'");
  await page.goto("/admin/videos");
  await page.locator("[data-video]").first().getByRole("button", { name: "Publish" }).click();
  await expect(page.getByText("It appears on your site when the video is ready.")).toBeVisible();
  await page.close();
  const visitor = await browser.newPage();
  expect((await visitor.goto(`/work/${slug}`))!.status()).toBe(404);
  await bunny({ holdEncoding: false });
  await expect.poll(async () => (await visitor.goto(`/work/${slug}`))!.status(), { timeout: 20_000 }).toBe(200);
  sql(`delete from videos where slug='${slug}'`);
});

test("feature, reorder, duplicate, hide and delete", async ({ page }) => {
  await openAdmin(page);
  const order = async () => { await page.goto("/"); return page.locator("#work li h3").allInnerTexts(); };
  await row(page, "SAMPLE wide VSL").getByRole("button", { name: "Feature SAMPLE wide VSL" }).click();
  await expect(page.getByRole("heading", { name: "Featured" })).toBeVisible();
  expect((await order())[0]).toBe("SAMPLE wide VSL");

  await page.goto("/admin/videos");
  const rest = page.locator("section[aria-labelledby=rest-title] [data-video]");
  const firstTitle = await rest.first().getAttribute("aria-label");
  await page.getByRole("button", { name: `Move ${firstTitle}` }).focus();
  await page.keyboard.press("Space"); await page.waitForTimeout(250);
  await page.keyboard.press("ArrowDown"); await page.waitForTimeout(250);
  await page.keyboard.press("Space");
  await expect(page.getByText("Order saved.")).toBeVisible();
  await page.reload();
  await expect(rest.nth(1)).toHaveAttribute("aria-label", firstTitle!);
  // With the mouse, back again.
  await page.waitForLoadState("networkidle");
  await rest.nth(1).scrollIntoViewIfNeeded();
  const grip = (await page.getByRole("button", { name: `Move ${firstTitle}` }).boundingBox())!;
  const top = (await rest.first().boundingBox())!;
  await page.mouse.move(grip.x + 10, grip.y + 15); await page.mouse.down(); await page.mouse.move(grip.x + 10, top.y + 5, { steps: 12 }); await page.mouse.up();
  await expect(rest.first()).toHaveAttribute("aria-label", firstTitle!);
  await expect(page.getByText("Order saved.")).toBeVisible();
  expect((await order())[1]).toBe(firstTitle);

  await page.goto("/admin/videos");
  await row(page, "SAMPLE summer ad").getByRole("button", { name: /^Duplicate/ }).click();
  const copy = row(page, "SAMPLE summer ad (copy)");
  await expect(copy).toContainText("Draft");
  await expect(copy).toContainText("Ads");
  // Deleting the copy must not break the original: they share one file.
  await copy.getByRole("button", { name: /^Delete/ }).click();
  await page.locator("dialog").getByRole("button", { name: "Cancel" }).click();
  await expect(copy).toBeVisible();
  await copy.getByRole("button", { name: /^Delete/ }).click();
  await page.getByRole("button", { name: "Delete video" }).click();
  await expect(copy).toHaveCount(0);
  await expectTrueShape(page, "sample-vertical-ad", 9 / 16);

  await page.goto("/admin/videos");
  await row(page, "SAMPLE summer ad").getByRole("button", { name: "Hide" }).click();
  await expect(row(page, "SAMPLE summer ad")).toContainText("Hidden");
  expect(await order()).not.toContain("SAMPLE summer ad");
  await page.goto("/admin/videos");
  await row(page, "SAMPLE summer ad").getByRole("button", { name: "Publish" }).click();
  await expect(row(page, "SAMPLE summer ad")).toContainText("On your site");
});

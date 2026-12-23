import { expect, test } from "@playwright/test";
import { EMAIL, PASSWORD, sql } from "./admin-user";
import { clearMail, login, mailLink, openAdmin } from "./helpers";

test("a logged-out visitor cannot open the admin or its addresses", async ({ page, request }) => {
  for (const path of ["/admin", "/admin/videos", "/admin/site", "/admin/account", "/admin/categories", "/admin/videos/00000000-0000-4000-8000-000000000000"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/admin\/login$/);
  }
  const headers = { origin: "http://localhost:3000" };
  expect((await request.post("/api/admin/files", { data: [], headers })).status()).toBe(401);
  expect((await request.post("/api/admin/images?use=custom", { data: "x", headers })).status()).toBe(401);
  expect((await request.post("/api/webhooks/bunny", { data: { VideoGuid: "x" } })).status()).toBe(401);
});

test("a made-up login cookie does not work", async ({ page, context }) => {
  await context.addCookies([{ name: "sb-127-auth-token", value: "base64-eyJhY2Nlc3NfdG9rZW4iOiJhLmIuYyJ9", domain: "localhost", path: "/" }]);
  await page.goto("/admin/videos");
  await expect(page).toHaveURL(/\/admin\/login$/);
});

test("wrong passwords and other accounts are refused with the same words", async ({ page }) => {
  await login(page, "not-the-password");
  await expect(page.getByText("The email or password is wrong.")).toBeVisible();
  await expect(page.getByLabel("Email")).toHaveValue(EMAIL);
  await login(page, PASSWORD, "stranger@example.test");
  await expect(page.getByText("The email or password is wrong.")).toBeVisible();
  await page.goto("/admin/videos");
  await expect(page).toHaveURL(/\/admin\/login$/);
});

test("guessing passwords gets blocked", async ({ page }) => {
  await login(page, "guess-1");
  for (let i = 2; i <= 9; i++) {
    await page.getByLabel("Password").fill(`guess-${i}`);
    const answer = page.waitForResponse((r) => r.request().method() === "POST");
    await page.getByRole("button", { name: "Log in" }).click();
    await answer;
  }
  await expect(page.getByText("Too many tries.")).toBeVisible();
  sql("delete from rate_limits");
});

test("the login cookie is hidden from page scripts, and logging out ends it", async ({ page, context }) => {
  await openAdmin(page);
  const cookies = (await context.cookies()).filter((c) => c.name.startsWith("sb-"));
  expect(cookies.length).toBeGreaterThan(0);
  expect(cookies.every((c) => c.httpOnly)).toBe(true);
  // Another website cannot use the login.
  const res = await page.request.post("/api/admin/files", { data: [], headers: { origin: "https://evil.example" } });
  expect(res.status()).toBe(403);
  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page).toHaveURL(/\/admin\/login$/);
  await page.goto("/admin/videos");
  await expect(page).toHaveURL(/\/admin\/login$/);
});

test("password reset works from a different browser, once", async ({ page, browser }) => {
  await clearMail();
  await page.goto("/admin/forgot");
  await page.getByLabel("Your admin email").fill(EMAIL);
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByText("a link is on its way")).toBeVisible();
  const link = await mailLink(EMAIL, "/admin/reset?token_hash=");

  const phone = await (await browser.newContext()).newPage();
  await phone.goto(link);
  await phone.getByLabel("New password", { exact: true }).fill("short");
  await phone.getByLabel("New password again").fill("short");
  await phone.getByRole("button", { name: "Save password" }).click();
  await expect(phone.getByText("Use at least 10 characters.")).toBeVisible();
  await phone.getByLabel("New password", { exact: true }).fill("a-brand-new-password");
  await phone.getByLabel("New password again").fill("a-brand-new-password");
  await phone.getByRole("button", { name: "Save password" }).click();
  await expect(phone.getByRole("heading", { name: "Videos", exact: true })).toBeVisible();

  const again = await (await browser.newContext()).newPage();
  await again.goto(link);
  await again.getByLabel("New password", { exact: true }).fill("stolen-link-password");
  await again.getByLabel("New password again").fill("stolen-link-password");
  await again.getByRole("button", { name: "Save password" }).click();
  await expect(again.getByText("This link has expired or was already used.")).toBeVisible();

  // Change it back from the Account page.
  await phone.goto("/admin/account");
  await phone.getByLabel("Current password").first().fill("wrong-current-pass");
  await phone.getByLabel("New password", { exact: true }).fill(PASSWORD);
  await phone.getByLabel("New password again").fill(PASSWORD);
  await phone.getByRole("button", { name: "Change password" }).click();
  await expect(phone.getByText("Your current password is wrong.")).toBeVisible();
  await phone.getByLabel("Current password").first().fill("a-brand-new-password");
  await phone.getByRole("button", { name: "Change password" }).click();
  await expect(phone.getByText("Password changed.")).toBeVisible();
  await openAdmin(page);
});

test.afterAll(() => {
  // Whatever happened above, the other tests need the original login.
  sql(`update auth.users set email='${EMAIL}' where email='new-admin@example.test'; update auth.identities set identity_data = identity_data || '{"email":"${EMAIL}"}' where identity_data->>'email'='new-admin@example.test'`);
});

test("changing the email needs both inboxes", async ({ page }) => {
  await openAdmin(page);
  await clearMail();
  await page.goto("/admin/account");
  await page.getByLabel("New email").fill("new-admin@example.test");
  await page.getByLabel("Current password").last().fill(PASSWORD);
  await page.getByRole("button", { name: "Send confirmation links" }).click();
  await expect(page.getByText("Check both inboxes.")).toBeVisible();
  await page.goto(await mailLink(EMAIL, "/admin/confirm-email"));
  await page.getByRole("button", { name: "Confirm email change" }).click();
  await expect(page.getByText("Now open the link in your other inbox")).toBeVisible();
  expect(sql("select email from auth.users join admins on user_id = id")).toBe(EMAIL);
  await page.goto(await mailLink("new-admin@example.test", "/admin/confirm-email"));
  await page.getByRole("button", { name: "Confirm email change" }).click();
  await expect(page.getByText("Done. Use your new email")).toBeVisible();
  expect(sql("select email from auth.users join admins on user_id = id")).toBe("new-admin@example.test");
});

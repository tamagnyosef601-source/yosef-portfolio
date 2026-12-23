import { expect, type Page } from "@playwright/test";
import { EMAIL, PASSWORD, sql } from "./admin-user";

export const file = (name: string) => `tests/fixtures/SAMPLE ${name}`;
export const row = (page: Page, title: string) => page.locator("[data-video]").filter({ has: page.getByRole("link", { name: title, exact: true }) });
export const bunny = async (body?: object) =>
  (await fetch("http://localhost:4100/test", body ? { method: "POST", body: JSON.stringify(body) } : {})).json() as Promise<{ bytesReceived: number; patches: number; videos: { guid: string; sent: number; size: number }[] }>;
export const cutConnections = () => fetch("http://localhost:4100/test/cut", { method: "POST" });

export async function login(page: Page, password = PASSWORD, email = EMAIL) {
  sql("delete from rate_limits");
  await page.goto("/admin/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
}
export async function openAdmin(page: Page) {
  await login(page);
  await expect(page.getByRole("heading", { name: "Videos", exact: true })).toBeVisible();
}
export async function upload(page: Page, name: string, title: string) {
  await page.getByTestId("file-input").setInputFiles(file(name));
  await expect(row(page, title)).toBeVisible();
}
export async function ready(page: Page, title: string) {
  await expect(row(page, title)).not.toContainText(/preparing|Uploading|stopped/, { timeout: 30_000 });
  await expect(page.locator("[data-upload]")).toHaveCount(0);
}
/** The latest email sent to an address, from the local test inbox. */
export async function mailLink(to: string, contains: string): Promise<string> {
  for (let i = 0; i < 40; i++) {
    const list = (await (await fetch(`http://127.0.0.1:54324/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`)).json()) as { messages: { ID: string; To: { Address: string }[] }[] };
    for (const m of (list.messages ?? []).filter((x) => x.To.some((t) => t.Address === to))) {
      const mail = (await (await fetch(`http://127.0.0.1:54324/api/v1/message/${m.ID}`)).json()) as { HTML: string };
      const link = mail.HTML.match(/href="([^"]+)"/)?.[1]?.replace(/&amp;/g, "&");
      if (link?.includes(contains)) return link;
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`No email with ${contains} for ${to}`);
}
export const clearMail = () => fetch("http://127.0.0.1:54324/api/v1/messages", { method: "DELETE" });

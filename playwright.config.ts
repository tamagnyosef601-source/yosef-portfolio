import { defineConfig } from "@playwright/test";
process.loadEnvFile(".env.local");
const PORT = 3000;

/** Needs a local Supabase (npx supabase start). It erases that local database first. */
export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "./tests/e2e/setup.ts",
  workers: 1, // the tests share one database
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: [["list"]],
  use: { baseURL: `http://localhost:${PORT}`, screenshot: "only-on-failure" },
  webServer: [
    { command: "npm run mock:bunny", url: "http://localhost:4100/test", reuseExistingServer: true, env: { MOCK_WEBHOOK_URL: `http://localhost:${PORT}/api/webhooks/bunny` } },
    { command: "npm run build && npm run start", url: `http://localhost:${PORT}/robots.txt`, reuseExistingServer: true, timeout: 120_000 },
  ],
});

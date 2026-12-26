import { existsSync } from "node:fs";
import { defineConfig } from "@playwright/test";
import { requireTestDatabaseUrl } from "./test/test-database-url";

if (existsSync(".env")) process.loadEnvFile(".env");

// ブラウザの操作のテストでも、開発用の DB には接続しない
const testDatabaseUrl = requireTestDatabaseUrl(process.env.TEST_DATABASE_URL);
const baseURL = "http://127.0.0.1:3100";

export default defineConfig({
  testDir: "./e2e",
  globalSetup: "./test/global-setup.ts",
  workers: 1,
  reporter: "list",
  use: {
    baseURL,
    // PC に入っている Chrome を使う(ブラウザのダウンロードをしない)
    channel: "chrome",
  },
  webServer: {
    // 開発サーバーと混ざらないように、build したものを別のポートで起動する
    command: "npm run build && npm run start -- -p 3100",
    url: baseURL,
    reuseExistingServer: false,
    env: { DATABASE_URL: testDatabaseUrl },
    timeout: 120_000,
  },
});

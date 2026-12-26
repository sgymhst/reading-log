import { existsSync } from "node:fs";
import { defineConfig } from "drizzle-kit";

// drizzle-kit は .env を自動で読まないため、ここで読み込む(公開先では環境変数が直接渡る)
if (existsSync(".env")) process.loadEnvFile(".env");

export default defineConfig({
  dialect: "postgresql",
  schema: "./db/schema.ts",
  out: "./drizzle",
  dbCredentials: { url: process.env.DATABASE_URL! },
});

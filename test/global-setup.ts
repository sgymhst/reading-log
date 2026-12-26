// テストの前に1回だけ実行する。テスト用の DB が無ければ作り、マイグレーションを適用する
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Client } from "pg";
import { requireTestDatabaseUrl } from "./test-database-url";

export default async function setup() {
  const testUrl = requireTestDatabaseUrl(process.env.TEST_DATABASE_URL);
  const name = new URL(testUrl).pathname.slice(1);
  if (!/^[a-z0-9_]+$/.test(name)) throw new Error(`DB 名に使えない文字があります: ${name}`);

  const adminUrl = new URL(testUrl);
  adminUrl.pathname = "/postgres";
  const admin = new Client({ connectionString: adminUrl.toString() });
  await admin.connect();
  try {
    const found = await admin.query("select 1 from pg_database where datname = $1", [name]);
    if (found.rowCount === 0) await admin.query(`create database "${name}"`);
  } finally {
    await admin.end();
  }

  const db = drizzle(testUrl);
  try {
    await migrate(db, { migrationsFolder: "drizzle" });
  } finally {
    await db.$client.end();
  }
}

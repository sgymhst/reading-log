// EC2 の上で、アプリを切り替える前にマイグレーションを流す(設計書 6-2)。
// 適用の記録は drizzle-kit migrate と同じ表に残るので、適用済みの SQL は流れない
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
try {
  await client.connect();
  await migrate(drizzle(client), { migrationsFolder: new URL("./drizzle", import.meta.url).pathname });
  console.log("migration done");
} catch (error) {
  // 接続文字列(パスワードを含む)は出さない
  console.error("migration failed:", error.cause?.message ?? error.message);
  process.exitCode = 1;
} finally {
  await client.end();
}

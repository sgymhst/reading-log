import { drizzle } from "drizzle-orm/node-postgres";
import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { requireTestDatabaseUrl } from "./test-database-url";

describe("テスト用の DB の安全装置", () => {
  it.each([
    ["開発用の DB", "postgresql://u:p@127.0.0.1:5433/reading_log"],
    ["手元以外のサーバー", "postgresql://u:p@example.neon.tech/reading_log_test"],
    ["接続先を上書きする指定", "postgresql://u:p@127.0.0.1:5433/reading_log_test?host=example.neon.tech"],
    ["指定なし", undefined],
  ])("%s は拒む", (_label, url) => {
    expect(() => requireTestDatabaseUrl(url)).toThrow();
  });

  it("テストは reading_log_test につながり、テーブルがある", async () => {
    const db = drizzle(process.env.DATABASE_URL!);
    try {
      const result = await db.execute(sql`select current_database() as name, to_regclass('public.books')::text as books`);
      expect(result.rows[0]).toEqual({ name: "reading_log_test", books: "books" });
    } finally {
      await db.$client.end();
    }
  });
});

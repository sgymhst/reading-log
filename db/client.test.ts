// API から使う DB の接続の決まりを固定する
import { sql } from "drizzle-orm";
import { describe, expect, it, vi } from "vitest";
import { getDb } from "./client";

describe("DB の接続", () => {
  it("DATABASE_URL が無ければ、読み込みは通り、使うときに失敗する", () => {
    vi.stubEnv("DATABASE_URL", "");
    try {
      expect(() => getDb()).toThrow("DATABASE_URL がありません");
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("つながり、同じ接続を使い回す", async () => {
    const db = getDb();
    expect(getDb()).toBe(db);
    try {
      const result = await db.execute(sql`select current_database() as name`);
      expect(result.rows[0]).toEqual({ name: "reading_log_test" });
    } finally {
      await db.$client.end();
    }
  });
});

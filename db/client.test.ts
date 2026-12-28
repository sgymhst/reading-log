// API から使う DB の接続の決まりを固定する
import { sql } from "drizzle-orm";
import { Client } from "pg";
import { afterAll, describe, expect, it, vi } from "vitest";
import { getDb } from "./client";

describe("DB の接続", () => {
  afterAll(async () => {
    await getDb().$client.end();
  });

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
    const result = await db.execute(sql`select current_database() as name`);
    expect(result.rows[0]).toEqual({ name: "reading_log_test" });
  });

  it("DB 側から切られても、拾ってログに残し、次の問い合わせは成功する", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const other = new Client({ connectionString: process.env.DATABASE_URL });
    try {
      const { rows } = await getDb().execute(sql`select pg_backend_pid() as pid`);
      await other.connect();
      // このテストが使った接続だけを切る
      await other.query("select pg_terminate_backend($1)", [rows[0].pid]);

      await vi.waitFor(() => expect(log).toHaveBeenCalled());
      // エラーには接続の情報が付くので、message の文字列だけを出していることも確かめる
      expect(log.mock.calls[0]).toEqual(["DB の接続が切れました", expect.any(String)]);
      const after = await getDb().execute(sql`select 1 as ok`);
      expect(after.rows[0]).toEqual({ ok: 1 });
    } finally {
      await other.end();
      log.mockRestore();
    }
  });
});

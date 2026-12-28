// API から使う DB の接続。接続は1つにまとめて使い回す。
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

// 開発サーバーはファイルを保存するたびに読み直すので、globalThis に置いて接続が増えないようにする
const globalForDb = globalThis as unknown as { db?: NodePgDatabase & { $client: Pool } };

// 読み込んだ時点では接続しない。DATABASE_URL の無い環境(Vercel のプレビュー)でも build できるようにする
export function getDb() {
  if (!globalForDb.db) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL がありません");
    const pool = new Pool({ connectionString: url });
    // 使っていない接続を DB 側が切ると error が出る。受け手が無いとプロセスが落ちうる。
    // エラーには接続の情報が付くので、message だけを残す。切れた接続は Pool が捨て、次は張り直す
    pool.on("error", (error) => console.error("DB の接続が切れました", error.message));
    globalForDb.db = drizzle(pool);
  }
  return globalForDb.db;
}

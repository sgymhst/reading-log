// テストは DB の中身を消すので、手元の _test で終わる DB 以外には接続させない
export function requireTestDatabaseUrl(value: string | undefined): string {
  if (!value) throw new Error("TEST_DATABASE_URL がありません。.env.example を参考に .env に追加してください");
  const url = new URL(value);
  const isLocal = url.hostname === "127.0.0.1" || url.hostname === "localhost";
  // ?host= などの指定は接続先を上書きできるので、まとめて拒む
  if (!isLocal || !url.pathname.endsWith("_test") || url.search) {
    throw new Error(`テストに使えない接続先です: ${url.hostname}${url.pathname}`);
  }
  return value;
}

# 読書記録管理アプリ

読んだ本・読みたい本を記録する Web アプリ。設計は [docs](docs/) を参照。

## 手元で動かす

Node.js 26 と Docker が必要。ブラウザのテストには Google Chrome も必要。

```bash
npm ci
cp .env.example .env
docker compose up -d --wait   # PostgreSQL を 127.0.0.1:5433 で起動
npm run db:migrate            # テーブルを作る
npm run dev
```

http://127.0.0.1:3000 を開く。

DB を止めるときは `docker compose stop`。`docker compose down -v` は記録も消える。

## テーブルを変えるとき

1. `db/schema.ts` を書き換える
2. `npm run db:generate` で差分の SQL を作り、内容を読む
3. `npm run db:migrate` で適用する

適用済みの SQL ファイルは書き換えず、新しく作る。

## 確認のコマンド

```bash
npm run lint
npm run typecheck
npm run build
```

## テスト

先に `docker compose up -d --wait` で DB を起動する。以前に `.env` を作っていた場合は、`.env.example` の `TEST_DATABASE_URL` を追加する。

```bash
npm test           # Vitest(DB の決まりなど)
npm run test:e2e   # Playwright(入っている Chrome で画面を確かめる)
```

テストは開発用とは別の DB `reading_log_test` を使う(無ければ自動で作る)。テストは DB の中身を消すので、手元の `_test` で終わる DB 以外には接続しない。
`test:e2e` はアプリを build して 3100 番で起動する。

# 読書記録管理アプリ

読んだ本・読みたい本を記録する Web アプリ。設計は [docs](docs/) を参照。

## 手元で動かす

Node.js 26 と Docker が必要。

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

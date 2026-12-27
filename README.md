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

## 公開

公開先は https://reading-log-gamma-ruddy.vercel.app/ 。アプリは Vercel(Hobby)、DB は Neon(Free)の PostgreSQL 18 で、どちらも Singapore に置く(アプリ側の地域は `vercel.json` で指定)。

master にマージすると、Vercel が自動で公開する。

### 最初の設定

1. Neon で PostgreSQL 18、地域 AWS Asia Pacific (Singapore) のプロジェクトを作る
2. 下の「Neon にマイグレーションを適用する」を実行する
3. Vercel でこのリポジトリを Import する
4. Vercel の環境変数 `DATABASE_URL` に、Neon の接続文字列(Connection pooling **オン**)を入れる。対象は **Production だけ**にする(プレビューから本番の DB を書き換えないため)。設定は次の公開から反映される

### Neon にマイグレーションを適用する

自動では適用されない。テーブルを変える PR は、**マージする前に**適用する(マージすると新しいコードがすぐ公開されるため)。列の削除や名前の変更は、公開中の古いコードが壊れるので、手順を別に考える。

Neon の「Connect」で Connection pooling を**オフ**にして接続文字列をコピーし、PowerShell で実行する。

```powershell
$env:DATABASE_URL = Read-Host "接続文字列"   # この行だけ先に実行し、聞かれたら貼り付ける
npm run db:migrate
Remove-Item Env:DATABASE_URL               # 失敗したときも実行する
```

接続文字列にはパスワードが含まれる。ファイル、コミット、Issue、チャットには書かない。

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

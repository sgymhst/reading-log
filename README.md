# 読書記録管理アプリ

読んだ本・読みたい本を記録する Web アプリ。

公開先: https://reading-log-gamma-ruddy.vercel.app/

同じアプリを [AWS で公開する構成](#aws-版展示用)も作っています(展示用で、常には動かしていません)。

![読書記録の一覧画面。上に魚、水草、沈没船などがいる水槽、下に本のタイトル・著者・状態・評価の表](docs/images/list.png)

## できること

- **登録**: タイトル(必須)、著者、ジャンル、出版社、読書状態(読みたい・読書中・読了)、読了日、評価(★1〜★5)、感想メモ(2000文字まで)
- **一覧**: 新しく登録した順に表示
- **詳細**: 1冊の全項目を表示
- **編集**と**削除**(削除は確認してから)
- **検索**: タイトル、著者、ジャンル、出版社、感想メモの部分一致
- **水槽**: 読了の冊数で魚や小物が増え、記録の間が空くとにごる

## 水槽の変化

水槽は、読了の冊数で育ち、最後に記録を登録・更新してから日がたつと汚れます。条件は [画面設計書 7-1](docs/画面設計書.md#7-1-水槽の育ち方と汚れ方) にまとめています。

**最初の水槽**(読了 0〜2冊)

![最初の水槽。オレンジの魚が1匹と水草だけ](docs/images/tank-start.png)

**育った水槽**(読了 30冊)

![育った水槽。4色の魚と、沈没船、貝殻、宝箱、竜宮城、サンゴ、石がある](docs/images/tank-grown.png)

**汚れた水槽**(読了 30冊のまま、31日間記録がない)

![汚れた水槽。水が緑ににごり、苔が出ている](docs/images/tank-dirty.png)

画像は見本データで撮ったものです。撮り直すときは、DB を起動して、PowerShell で次を実行します。

```powershell
$env:README_IMAGES = "1"; npx playwright test readme-images; Remove-Item Env:README_IMAGES
```

## 使うときの注意

これはデモ版です。**大事な記録や個人情報は入れないでください。**

- ログインはありません。記録はブラウザの cookie で区別するので、別のブラウザや端末からは見えません
- cookie を消すと、それまでの記録にたどり着けなくなります。元に戻す方法はありません
- cookie の期限は、最後に使ってから400日です

## 使っている技術

| 分野 | 技術 |
|---|---|
| 画面と API | Next.js 16、React 19、TypeScript |
| DB | PostgreSQL 18、Drizzle ORM |
| 入力の確認 | Zod |
| テスト | Vitest、Testing Library、Playwright |
| CI と公開 | GitHub Actions、Vercel、Neon |
| AWS 版(展示用) | CloudFront、EC2(Nginx)、RDS、S3、SSM、Terraform |

選んだ理由は [技術選定書](docs/技術選定書.md) にまとめています。

## 文書

| 文書 | 内容 |
|---|---|
| [要件定義書](docs/要件定義書.md) | 何を作るか。機能とデータの条件 |
| [画面設計書](docs/画面設計書.md) | 画面の構成と動き([試作の HTML](docs/prototype/) もあります) |
| [API設計書](docs/API設計書.md) | 画面とサーバーがやり取りする約束 |
| [技術選定書](docs/技術選定書.md) | 使う技術と、その理由 |
| [AWS 構成設計書](docs/AWS構成設計書.md) | AWS 版の構成と、その理由 |
| [infra の手順書](infra/README.md) | AWS の環境を作る・反映する・消す手順 |
| [機能詳細](docs/機能詳細.md) | 機能ごとのまとめと受け入れ基準 |
| [品質チェック報告書](docs/品質チェック報告書.md) | 必須の機能ができた時点の診断の記録 |
| [品質チェック報告書(2回目)](docs/品質チェック報告書_2.md) | AWS 対応後の診断の記録 |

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

## AWS 版(展示用)

Terraform で AWS に環境を作り、同じアプリを公開できる。見せる期間だけ作り、終わったら消す。**消すと記録はすべて失われる。** Vercel 版とはデータを共有しない。画面には試用版であることの注意を出す。

```mermaid
flowchart LR
    user["ブラウザ"] -->|HTTPS| cf["CloudFront"] --> ec2["EC2<br/>Nginx と Next.js"] --> rds[("RDS PostgreSQL")]
```

- 構成と理由: [AWS 構成設計書](docs/AWS構成設計書.md)
- 作る・反映する・消す手順: [infra/README.md](infra/README.md)

## 確認のコマンド

```bash
npm run lint
npm run typecheck
npm run build
```

## テスト

先に `docker compose up -d --wait` で DB を起動する。以前に `.env` を作っていた場合は、`.env.example` の `TEST_DATABASE_URL` を追加する。

```bash
npm test           # Vitest(入力の確認、API、画面の部品、DB の決まり)
npm run test:e2e   # Playwright(入っている Chrome で画面を確かめる)
```

テストは開発用とは別の DB `reading_log_test` を使う(無ければ自動で作る)。テストは DB の中身を消すので、手元の `_test` で終わる DB 以外には接続しない。
`test:e2e` はアプリを build して 3100 番で起動する。

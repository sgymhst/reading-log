# infra: AWS の実行環境

Terraform で、読書記録管理アプリの展示用の環境を AWS に作ります。構成と理由は [AWS 構成設計書](../docs/AWS構成設計書.md) を見てください。

**作ると料金(無料プランのクレジット)がかかります。`destroy` すると、登録された記録はすべて失われます。**

`apply` しただけでは、画面は 502 になります。続けてアプリを反映してください。

## 使い方

Terraform 1.11 以上、AWS CLI、Docker、git が必要です。認証は `AWS_PROFILE` で渡します。`deploy.ps1` は `-AwsProfile` でも指定できます(優先順は `-AwsProfile`、`AWS_PROFILE`、`schedule-app-tf`)。

```powershell
cd infra/app
copy backend.hcl.example backend.hcl    # tfstate 用のバケット名を書く(コミットしない)
terraform init -backend-config=backend.hcl
terraform plan                          # 作る内容を必ず確認する
terraform apply                         # 表示される site_url が公開の URL
terraform destroy                       # 使い終わったら消す
```

## アプリの反映

リポジトリの直下で実行します。

```powershell
.\scripts\deploy.ps1
```

commit 済みのファイルから手元の Docker でビルドし、S3 経由で EC2 に置きます。EC2 の上でマイグレーションを流してから、アプリを切り替えます。マイグレーションに失敗した場合と、新しいアプリが応答しない場合は、古いアプリのままです。最後に、CloudFront 経由で応答することと、EC2 に直接つながらないことを確かめます。

## 設定を変えたとき

`apply` が成功しても、動いているサーバーに届かない変更があります。起動スクリプト(`user_data.sh.tftpl`)は、サーバーを作った最初の1回しか実行されないためです。

| 変えるもの | すること |
|---|---|
| `node_version` と `node_sha256`、起動スクリプトの中身(Nginx の回数制限など) | `terraform apply "-replace=aws_instance.app"` でサーバーを作り直し、続けて `deploy.ps1` で反映する |
| `db_password_version` | `apply` の後に `deploy.ps1` で反映し直す(アプリは起動のときにパスワードを読む) |
| `db_instance_class` | 次のメンテナンスの時間まで反映されない(`apply_immediately` を指定していないため) |

サーバーを作り直しても、DB の記録は残ります。反映するまでの間、画面は 502 になります。`"-replace=..."` の引用符は省かないでください(Windows PowerShell 5.1 では引数が2つに割れます)。`node_version` は `scripts/aws/Dockerfile` の版とそろえます(ずれるとテストが失敗します)。

この表はコードと AWS、Terraform の仕様から判断したもので、AWS 上では試していません。

## 困ったとき

| 症状 | 確かめること |
|---|---|
| `AuthFailure` や認証の期限切れ | `aws login --profile schedule-app` をやり直す |
| 反映で SSM Run Command だけが `AccessDenied` になる | AWS コンソールからサインアウトして `aws login --profile schedule-app` をやり直す。サインインが古いと起きた(2026-12-31、開始から約25時間) |
| `first boot script failed` | Session Manager でサーバーに入り、`/var/log/user-data.log` を読む |
| `new app did not answer, rolling back` | サーバーの `journalctl -u reading-log` を読む |

## 公開するとき

- 見る人に、**試用版で、記録は後で消えること**と、**個人情報を入力しないこと**を伝える
- 使い終わったら `terraform destroy` で消す

## テスト

どれも AWS には接続しません。CI でも実行します。

| 確かめること | コマンド |
|---|---|
| 入口の制限、キャッシュ、権限などの設定 | `terraform -chdir=infra/app test` |
| 起動スクリプト(秘密のヘッダー、回数制限、ファイルの権限) | `bash infra/test/boot-test.sh`(Docker が必要) |
| 成果物の作成と反映(TLS の DB、登録から削除まで、失敗時に古いアプリが残ること) | `bash infra/test/release-test.sh`(Docker が必要。commit 済みのファイルをビルドする) |

IAM の権限、systemd、CloudFront、RDS への接続は、実際に `apply` して確かめます(設計書 10 章)。

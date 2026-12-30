# infra: AWS の実行環境

Terraform で、読書記録管理アプリの展示用の環境を AWS に作ります。構成と理由は [AWS 構成設計書](../docs/AWS構成設計書.md) を見てください。

**作ると料金(無料プランのクレジット)がかかります。`destroy` すると、登録された記録はすべて失われます。**

アプリを配置する手順は、まだありません(Issue #73)。`apply` しただけでは、画面は 502 になります。

## 使い方

Terraform 1.11 以上と AWS CLI が必要です。認証は `AWS_PROFILE` で渡します。

```powershell
cd infra/app
copy backend.hcl.example backend.hcl    # tfstate 用のバケット名を書く(コミットしない)
terraform init -backend-config=backend.hcl
terraform plan                          # 作る内容を必ず確認する
terraform apply                         # 表示される site_url が公開の URL
terraform destroy                       # 使い終わったら消す
```

## テスト

どちらも AWS には接続しません。CI でも実行します。

| 確かめること | コマンド |
|---|---|
| 入口の制限、キャッシュ、権限などの設定 | `terraform -chdir=infra/app test` |
| 起動スクリプト(秘密のヘッダー、回数制限、ファイルの権限) | `bash infra/test/boot-test.sh`(Docker が必要) |

IAM の権限、systemd、CloudFront、RDS への接続は、実際に `apply` して確かめます(設計書 10 章)。

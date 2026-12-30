#!/bin/bash
# EC2 の起動スクリプト(infra/app/user_data.sh.tftpl)を、AWS を使わずにコンテナで実行して確かめる。
#
# 必要なもの: Docker、Terraform、インターネット(パッケージ、Node.js、CA 証明書を取得する)
# 実行: bash infra/test/boot-test.sh
#
# アプリは代わりの小さなサーバーに置き換える。
# 確かめないもの: IAM の権限、SSM からの取得、systemd、スワップ、セキュリティグループ、CloudFront、RDS への接続
set -euo pipefail

root=$(cd "$(dirname "$0")/../.." && pwd)
work=$(mktemp -d)
app=boot-test-$$
cleanup() {
  docker rm -f "$app" >/dev/null 2>&1 || true
  rm -rf "$work"
}
trap cleanup EXIT

# Terraform 本体と同じ templatefile で user_data を作る。版とハッシュ値は variables.tf の値を使う
mkdir "$work/render" "$work/params"
cp "$root/infra/app/user_data.sh.tftpl" "$root/infra/app/variables.tf" "$work/render/"
cat >"$work/render/main.tf" <<'TF'
output "user_data" {
  value = templatefile("${path.module}/user_data.sh.tftpl", {
    region       = var.region
    prefix       = "/reading-log"
    node_version = var.node_version
    node_sha256  = var.node_sha256
  })
}
output "node_version" {
  value = var.node_version
}
TF
(cd "$work/render" && terraform init -input=false >/dev/null && terraform apply -auto-approve -input=false >/dev/null &&
  terraform output -raw user_data >../user_data && terraform output -raw node_version >../params/node-version)

cp -r "$root/infra/test/in-container.sh" "$root/infra/test/stubs" "$work/"
# 下の値はテスト専用
printf '%s' testOriginSecret0123456789abcdefghijklmnopqrstuv >"$work/params/origin-secret"
printf '%s' db.example.internal >"$work/params/db-host"
printf '%s' reading_log >"$work/params/db-username"
printf '%s' testpassword >"$work/params/db-password"

docker run -d --name "$app" amazonlinux:2023 sleep infinity >/dev/null
# Git Bash がコンテナ内のパスを Windows のパスに書き換えないようにする
export MSYS_NO_PATHCONV=1
(cd "$work" && docker cp . "$app:/work")
docker exec "$app" bash /work/in-container.sh

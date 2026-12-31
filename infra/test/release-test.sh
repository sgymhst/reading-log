#!/bin/bash
# 本物の成果物を作り、EC2 の代わりのコンテナに反映して、TLS の PostgreSQL につないで確かめる。
#
# 必要なもの: Docker、Terraform、git、インターネット
# 実行: bash infra/test/release-test.sh [git の ref(既定は HEAD。commit 済みのファイルだけがビルドされる)]
#
# 確かめないもの: IAM の権限、SSM、S3、systemd、CloudFront、本物の RDS
set -euo pipefail

root=$(cd "$(dirname "$0")/../.." && pwd)
ref=${1:-HEAD}
work=$(mktemp -d)
net=release-test-$$
app=$net-app
db=$net-db
cleanup() {
  docker rm -f "$app" "$db" >/dev/null 2>&1 || true
  docker network rm "$net" >/dev/null 2>&1 || true
  rm -rf "$work"
}
trap cleanup EXIT

mkdir "$work/src" "$work/out" "$work/render" "$work/params"
git -C "$root" archive --format=tar "$ref" | tar -xf - -C "$work/src"
docker build -q -f "$work/src/scripts/aws/Dockerfile" --output "type=local,dest=$work/out" "$work/src"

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
TF
(cd "$work/render" && terraform init -input=false >/dev/null && terraform apply -auto-approve -input=false >/dev/null &&
  terraform output -raw user_data >../user_data)

cp -r "$root/infra/test/in-release.sh" "$root/infra/test/stubs" "$work/"
cp "$work/out/release.tar.gz" "$work/"
# 下の値はテスト専用
printf '%s' testOriginSecret0123456789abcdefghijklmnopqrstuv >"$work/params/origin-secret"
printf '%s' "$db" >"$work/params/db-host"
printf '%s' reading_log >"$work/params/db-username"
printf '%s' testpassword >"$work/params/db-password"

export MSYS_NO_PATHCONV=1
docker network create "$net" >/dev/null
docker run -d --name "$db" --network "$net" \
  -e POSTGRES_DB=reading_log -e POSTGRES_USER=reading_log -e POSTGRES_PASSWORD=testpassword postgres:18 >/dev/null
for _ in $(seq 1 30); do
  docker exec "$db" pg_isready -q -h 127.0.0.1 -U reading_log && break
  sleep 2
done
# RDS の代わりに、テスト用の CA で TLS を有効にする。接続先の名前も証明書で確かめられるようにする
docker exec -u postgres "$db" bash -c "
  cd \$PGDATA
  openssl req -x509 -newkey rsa:2048 -nodes -days 1 -keyout ca.key -out ca.crt -subj /CN=test-ca 2>/dev/null
  openssl req -newkey rsa:2048 -nodes -keyout server.key -out server.csr -subj /CN=$db 2>/dev/null
  openssl x509 -req -in server.csr -CA ca.crt -CAkey ca.key -CAcreateserial -days 1 -out server.crt \
    -extfile <(echo subjectAltName=DNS:$db) 2>/dev/null
  chmod 600 server.key
  psql -q -U reading_log -d reading_log -c 'ALTER SYSTEM SET ssl = on' -c 'SELECT pg_reload_conf()' >/dev/null
"
docker exec "$db" bash -c 'cat $PGDATA/ca.crt' >"$work/test-ca.pem"

docker run -d --name "$app" --network "$net" amazonlinux:2023 sleep infinity >/dev/null
(cd "$work" && docker cp . "$app:/work")
docker exec "$app" bash /work/in-release.sh

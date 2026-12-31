#!/bin/bash
# EC2 の上で root が実行し、成果物を反映する。使い方: install.sh <release.tar.gz>
# マイグレーションに失敗したら古いアプリのまま。新しいアプリが応答しなければ古いアプリに戻す
set -euo pipefail
base=/opt/reading-log

rm -rf "$base/new"
mkdir -p "$base/new"
tar -xzf "$1" -C "$base/new"
chown -R app:app "$base/new"

DATABASE_URL=$(/usr/local/bin/reading-log-db-url)
export DATABASE_URL
(cd "$base/new/migrate" && runuser -u app -- /opt/node/bin/node migrate.mjs)
unset DATABASE_URL

# 応答の確認。cookie の無い一覧の取得は、DB を読んで 200 を返す
healthy() {
  for _ in $(seq 1 30); do
    [ "$(curl -s -m 5 -o /dev/null -w '%{http_code}' http://127.0.0.1:3000/api/books)" = 200 ] && return 0
    sleep 2
  done
  return 1
}

rm -rf "$base/old"
mv "$base/app" "$base/old"
mv "$base/new/app" "$base/app"
systemctl restart reading-log

if ! healthy; then
  echo "new app did not answer, rolling back" >&2
  journalctl -u reading-log -n 40 --no-pager >&2 || true
  rm -rf "$base/app"
  mv "$base/old" "$base/app"
  systemctl restart reading-log
  # 戻した後に応答するまで待ち、戻せたかどうかを伝える
  if healthy; then
    echo "rolled back: the previous app is answering" >&2
  else
    echo "rollback: the previous app is NOT answering" >&2
  fi
  exit 1
fi
rm -rf "$base/old" "$base/new"
echo "app is answering"

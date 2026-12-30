#!/bin/bash
# boot-test.sh がコンテナの中で実行する。user_data を実行して、外から見える振る舞いを確かめる
set -uo pipefail

printf 'minrate=1\ntimeout=300\nretries=10\n' >>/etc/dnf/dnf.conf
# コンテナの素のイメージには、EC2 の Amazon Linux にある道具の一部がない
dnf install -y -q shadow-utils hostname procps-ng util-linux >/dev/null || exit 1
cp /work/stubs/aws /work/stubs/systemctl /usr/local/bin/
chmod 755 /usr/local/bin/aws /usr/local/bin/systemctl
cp -r /work/params /params
touch /swapfile # コンテナではスワップを作れないので、作成ずみに見せる

bash /work/user_data || { echo "FAIL: user_data が失敗した"; cat /var/log/user-data.log; exit 1; }

# アプリの代わり。受け取ったヘッダーと、起動時の設定を返す
cat >/opt/reading-log/app/server.js <<'JS'
require("http")
  .createServer((req, res) => {
    req.resume();
    req.on("end", () =>
      res.end(JSON.stringify({ headers: req.headers, databaseUrl: process.env.DATABASE_URL, nodeEnv: process.env.NODE_ENV })),
    );
  })
  .listen(Number(process.env.PORT), process.env.HOSTNAME);
JS
chown -R app:app /opt/reading-log
nginx || exit 1
su -s /bin/bash app -c /usr/local/bin/reading-log-run >/tmp/app.log 2>&1 &
for _ in $(seq 1 30); do
  curl -s -o /dev/null http://127.0.0.1:3000/ && break
  sleep 1
done

failed=0
expect() { # $1: 項目名 $2: 期待値 $3: 実際の値
  if [ "$2" = "$3" ]; then
    echo "ok   $1 ($3)"
  else
    echo "FAIL $1: expected=$2 actual=$3"
    failed=1
  fi
}

SECRET=(-H "X-Origin-Secret: $(cat /params/origin-secret)")
code() { curl -s -o /dev/null -w '%{http_code}' "$@"; }
# CloudFront が X-Forwarded-For の最後に利用者の IP を足した状態をまねる
post() { code "${SECRET[@]}" -H "X-Forwarded-For: $1" -X POST -d '{}' http://127.0.0.1/api/books; }

expect "Node.js の版" "v$(cat /params/node-version)" "$(/opt/node/bin/node -v)"
expect "秘密のヘッダーなしは拒否" 403 "$(code http://127.0.0.1/)"
expect "違う秘密の値は拒否" 403 "$(code -H 'X-Origin-Secret: wrong' http://127.0.0.1/)"
expect "秘密のヘッダーがあれば通る" 200 "$(code "${SECRET[@]}" http://127.0.0.1/)"

body=$(curl -s "${SECRET[@]}" http://127.0.0.1/)
expect "秘密の値はアプリに渡らない" 0 "$(grep -c x-origin-secret <<<"$body")"
expect "接続文字列が組み立てられる" 1 \
  "$(grep -cF 'postgresql://reading_log:testpassword@db.example.internal:5432/reading_log?sslmode=verify-full&sslrootcert=/etc/reading-log/rds-ca.pem' <<<"$body")"
expect "本番の設定で起動する" 1 "$(grep -c '"nodeEnv":"production"' <<<"$body")"

expect "登録は 10 回まで通る" "200 200 200 200 200 200 200 200 200 200" \
  "$(out=""; for _ in $(seq 1 10); do out="$out $(post 198.51.100.1)"; done; echo ${out# })"
expect "11 回目は 429" 429 "$(post 198.51.100.1)"
expect "X-Forwarded-For の前に値を足しても避けられない" 429 "$(post '203.0.113.99, 198.51.100.1')"
expect "別の利用者は通る" 200 "$(post 198.51.100.2)"
expect "編集も制限される" 429 "$(code "${SECRET[@]}" -H 'X-Forwarded-For: 198.51.100.1' -X PUT -d '{}' http://127.0.0.1/api/books/1)"
expect "削除も制限される" 429 "$(code "${SECRET[@]}" -H 'X-Forwarded-For: 198.51.100.1' -X DELETE http://127.0.0.1/api/books/1)"
expect "読み込みは制限されない" 30 \
  "$(for _ in $(seq 1 30); do code "${SECRET[@]}" -H 'X-Forwarded-For: 198.51.100.1' http://127.0.0.1/api/books; echo; done | grep -c 200)"
expect "64KB を超える本文は拒否" 413 \
  "$(head -c 70000 /dev/zero | code "${SECRET[@]}" -H 'X-Forwarded-For: 198.51.100.3' --data-binary @- http://127.0.0.1/api/books)"

expect "3000 番は外から届かない" 000 "$(curl -s -m 5 -o /dev/null -w '%{http_code}' "http://$(hostname -i):3000/")"
expect "秘密の値のファイルの権限" "640 root:nginx" "$(stat -c '%a %U:%G' /etc/nginx/origin-secret.conf)"
expect "nginx.conf に秘密の値を書かない" 0 "$(grep -c testOriginSecret /etc/nginx/nginx.conf)"
expect "起動ログに秘密の値が残らない" 0 "$(grep -cE 'testOriginSecret|testpassword' /var/log/user-data.log)"
expect "RDS の CA 証明書がある" 1 "$(grep -c -m1 'BEGIN CERTIFICATE' /etc/reading-log/rds-ca.pem)"

exit $failed

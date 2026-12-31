#!/bin/bash
# release-test.sh がコンテナの中で実行する
set -uo pipefail

printf 'minrate=1\ntimeout=300\nretries=10\n' >>/etc/dnf/dnf.conf
dnf install -y -q shadow-utils hostname procps-ng util-linux >/dev/null || exit 1
cp /work/stubs/aws /usr/local/bin/
# コンテナには systemd がないので、restart のときだけ、アプリを起動し直す偽の systemctl にする
cat >/usr/local/bin/systemctl <<'STUB'
#!/bin/bash
[ "$1" = restart ] || exit 0
pkill -u app -f 'server.js|next-server'
while pgrep -u app >/dev/null; do sleep 0.5; done
if [ -f /opt/reading-log/app/server.js ]; then
  setsid runuser -u app -- /usr/local/bin/reading-log-run >>/tmp/app.log 2>&1 </dev/null &
fi
STUB
chmod 755 /usr/local/bin/aws /usr/local/bin/systemctl
cp -r /work/params /params
touch /swapfile

bash /work/user_data >/dev/null 2>&1 || { echo "FAIL: user_data が失敗した"; cat /var/log/user-data.log; exit 1; }
nginx || exit 1
# RDS の CA の代わり
cp /work/test-ca.pem /etc/reading-log/rds-ca.pem

failed=0
expect() { # $1: 項目名 $2: 期待値 $3: 実際の値
  if [ "$2" = "$3" ]; then
    echo "ok   $1 ($3)"
  else
    echo "FAIL $1: expected=$2 actual=$3"
    failed=1
  fi
}

tar -xzf /work/release.tar.gz -C /tmp ./install.sh
bash /tmp/install.sh /work/release.tar.gz >/tmp/install.log 2>&1
expect "初回の反映が成功する" 0 "$?"
[ "$failed" = 0 ] || { cat /tmp/install.log /tmp/app.log; exit 1; }

SECRET=(-H "X-Origin-Secret: $(cat /params/origin-secret)" -H 'X-Forwarded-For: 198.51.100.1')
JSON=(-H 'Content-Type: application/json')
B=http://127.0.0.1
code() { curl -s -o /dev/null -w '%{http_code}' "${SECRET[@]}" "$@"; }
book() { printf '{"title":"%s","author":null,"genre":null,"publisher":null,"status":"done","finished_on":null,"rating":null,"memo":null}' "$1"; }

expect "画面が開ける" 200 "$(code $B/)"
asset=$(curl -s "${SECRET[@]}" $B/ | grep -o '/_next/static/[^"\\]*\.js' | head -1)
expect "JavaScript が配信される" 200 "$(code "$B$asset")"

created=$(curl -s -D /tmp/headers "${SECRET[@]}" "${JSON[@]}" -d "$(book release-test)" $B/api/books)
expect "登録できる" 1 "$(grep -c release-test <<<"$created")"
id=$(grep -o '"id":[0-9]*' <<<"$created" | cut -d: -f2)
cookie=$(grep -i '^set-cookie:' /tmp/headers | grep -o 'owner=[^;]*')
expect "cookie は Secure と HttpOnly" 1 "$(grep -i '^set-cookie:' /tmp/headers | grep -i secure | grep -ci httponly)"
mine=(-H "Cookie: $cookie")
expect "本人の一覧に出る" 1 "$(curl -s "${SECRET[@]}" "${mine[@]}" $B/api/books | grep -c release-test)"
expect "別のブラウザには出ない" '{"books":[]}' "$(curl -s "${SECRET[@]}" $B/api/books)"
expect "別のブラウザは番号を指定しても読めない" 404 "$(code $B/api/books/$id)"
# 詳細はサーバーで毎回描くので、ビルド時に埋め込めていないと、この画面だけ注意が消える
for path in / /books/$id; do
  expect "試用版の注意が出る($path)" yes "$(curl -s "${SECRET[@]}" "$B$path" | grep -q '個人情報は入力しないでください' && echo yes || echo no)"
done
expect "編集できる" 200 "$(code "${mine[@]}" "${JSON[@]}" -X PUT -d "$(book edited-title)" $B/api/books/$id)"

bash /tmp/install.sh /work/release.tar.gz >/tmp/install.log 2>&1
expect "もう一度反映できる(適用済みの SQL は流れない)" 0 "$?"
expect "反映し直してもデータが残る" 1 "$(curl -s "${SECRET[@]}" "${mine[@]}" $B/api/books | grep -c edited-title)"

# 失敗する成果物を2つ作って、古いアプリが残ることを確かめる
mkdir /tmp/bad && tar -xzf /work/release.tar.gz -C /tmp/bad
echo "process.exit(1)" >/tmp/bad/app/server.js
tar -czf /tmp/broken-app.tar.gz -C /tmp/bad .
bash /tmp/install.sh /tmp/broken-app.tar.gz >/tmp/install.log 2>&1
expect "起動しないアプリの反映は失敗になる" 1 "$?"
expect "古いアプリに戻る" 1 "$(curl -s "${SECRET[@]}" "${mine[@]}" $B/api/books | grep -c edited-title)"

rm -rf /tmp/bad2 && cp -r /tmp/bad /tmp/bad2
# 適用済みの番号より新しい、壊れたマイグレーションを足す
node_bin=/opt/node/bin/node
$node_bin -e '
  const fs = require("fs");
  const dir = "/tmp/bad2/migrate/drizzle";
  const journal = JSON.parse(fs.readFileSync(dir + "/meta/_journal.json"));
  journal.entries.push({ idx: journal.entries.length, version: "7", when: Date.now(), tag: "9999_broken", breakpoints: true });
  fs.writeFileSync(dir + "/meta/_journal.json", JSON.stringify(journal));
  fs.writeFileSync(dir + "/9999_broken.sql", "THIS IS NOT SQL;");
'
tar -czf /tmp/broken-sql.tar.gz -C /tmp/bad2 .
bash /tmp/install.sh /tmp/broken-sql.tar.gz >/tmp/install.log 2>&1
expect "マイグレーションの失敗は反映の失敗になる" 1 "$?"
expect "失敗のログにパスワードが出ない" 0 "$(grep -c testpassword /tmp/install.log)"
expect "古いアプリが動き続ける" 1 "$(curl -s "${SECRET[@]}" "${mine[@]}" $B/api/books | grep -c edited-title)"

expect "削除できる" 204 "$(code "${mine[@]}" -X DELETE $B/api/books/$id)"

# 接続先の名前が証明書と違えば、つながらない(verify-full)
printf '%s' "$(getent hosts "$(cat /params/db-host)" | awk '{print $1}')" >/params/db-host
bash /tmp/install.sh /work/release.tar.gz >/tmp/install.log 2>&1
expect "証明書の名前が違う DB には接続しない" 1 "$?"

exit $failed

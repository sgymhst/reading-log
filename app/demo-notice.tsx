// 期間を区切って公開する版(AWS)だけに出す注意(AWS構成設計書 9章)。
// NEXT_PUBLIC_ の値はビルドのときに埋め込まれるので、実行するサーバー側の設定は要らない
export function DemoNotice() {
  if (process.env.NEXT_PUBLIC_DEMO_NOTICE !== "1") return null;
  return <p className="notice">試用版です。記録は後で消えます。個人情報は入力しないでください。</p>;
}
